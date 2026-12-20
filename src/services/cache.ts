/** IndexedDB 缓存服务：快照、元数据、成就与负缓存。 */
import Dexie, { type Table } from 'dexie'
import type { CachedLibrarySnapshot, GameAchievementInfo } from '@/types'

export interface CachedGameMeta {
  appId: number
  coverUrl: string
  tags: string[]
  genres: string[]
  categories: string[]
  headerImage: string
  cachedAt: number
  negative?: boolean
  retryAfter?: number
}

export interface CachedAchievements {
  steamId: string
  appId: number
  data: GameAchievementInfo | null
  cachedAt: number
  negative?: boolean
  retryAfter?: number
}

export type CacheLookup<T> =
  | { status: 'fresh'; data: T }
  | { status: 'stale'; data: T }
  | { status: 'negative'; retryAfter: number }
  | { status: 'missing' }

class SteamCacheDB extends Dexie {
  gameMeta!: Table<CachedGameMeta, number>
  playerAchievements!: Table<CachedAchievements, [string, number]>
  librarySnapshots!: Table<CachedLibrarySnapshot, string>

  constructor() {
    super('SteamAnalysisCache')
    this.version(3).stores({ gameMeta: 'appId', achievements: 'appId' }).upgrade(async tx => {
      // v2→v3 历史迁移：修复旧语言污染缓存。
      await tx.table('gameMeta').clear()
    })
    this.version(4).stores({
      gameMeta: 'appId',
      achievements: 'appId',
      librarySnapshots: 'steamId'
    })
    this.version(5).stores({
      gameMeta: 'appId',
      achievements: null,
      playerAchievements: '[steamId+appId], steamId',
      librarySnapshots: 'steamId'
    })
  }
}

const db = new SteamCacheDB()

/** 释放数据库连接，供应用退出或隔离测试使用。 */
export function closeCacheDatabase(): void {
  db.close()
}

export const STORE_META_TTL = 30 * 24 * 60 * 60 * 1000
export const ACTIVE_ACHIEVEMENT_TTL = 24 * 60 * 60 * 1000
export const INACTIVE_ACHIEVEMENT_TTL = 7 * 24 * 60 * 60 * 1000
export const STORE_NEGATIVE_TTL = 7 * 24 * 60 * 60 * 1000
export const ACHIEVEMENT_NEGATIVE_TTL = 24 * 60 * 60 * 1000

function classify<T extends { cachedAt: number; negative?: boolean; retryAfter?: number }>(
  item: T | undefined,
  ttl: number,
  now: number
): CacheLookup<T> {
  if (!item) return { status: 'missing' }
  if (item.negative && (item.retryAfter || 0) > now) {
    return { status: 'negative', retryAfter: item.retryAfter! }
  }
  if (item.negative) return { status: 'missing' }
  return now - item.cachedAt <= ttl
    ? { status: 'fresh', data: item }
    : { status: 'stale', data: item }
}

export async function getLibrarySnapshot(steamId: string): Promise<CachedLibrarySnapshot | null> {
  return (await db.librarySnapshots.get(steamId)) || null
}

export async function saveLibrarySnapshot(
  snapshot: Omit<CachedLibrarySnapshot, 'cachedAt'>
): Promise<CachedLibrarySnapshot> {
  const value = { ...snapshot, cachedAt: Date.now() }
  await db.librarySnapshots.put(value)
  return value
}

export async function getCachedGameMetaBatch(
  appIds: number[],
  now = Date.now()
): Promise<Map<number, CacheLookup<CachedGameMeta>>> {
  const values = await db.gameMeta.bulkGet(appIds)
  return new Map(appIds.map((appId, index) => [appId, classify(values[index], STORE_META_TTL, now)]))
}

export async function getCachedAchievementsBatch(
  steamId: string,
  appIds: number[],
  activeAppIds: ReadonlySet<number> = new Set(),
  now = Date.now()
): Promise<Map<number, CacheLookup<CachedAchievements>>> {
  const keys = appIds.map(appId => [steamId, appId] as [string, number])
  const values = await db.playerAchievements.bulkGet(keys)
  return new Map(appIds.map((appId, index) => [
    appId,
    classify(values[index], activeAppIds.has(appId) ? ACTIVE_ACHIEVEMENT_TTL : INACTIVE_ACHIEVEMENT_TTL, now)
  ]))
}

export async function getCachedGameMeta(appId: number): Promise<CachedGameMeta | null> {
  const lookup = (await getCachedGameMetaBatch([appId])).get(appId)
  return lookup?.status === 'fresh' || lookup?.status === 'stale' ? lookup.data : null
}

export async function cacheGameMeta(
  appId: number,
  data: Omit<CachedGameMeta, 'appId' | 'cachedAt' | 'negative' | 'retryAfter'>
): Promise<void> {
  await db.gameMeta.put({ appId, ...data, cachedAt: Date.now() })
}

export async function cacheGameMetaBatch(
  items: Array<{ appId: number; data: Omit<CachedGameMeta, 'appId' | 'cachedAt' | 'negative' | 'retryAfter'> }>
): Promise<number[]> {
  const cachedAt = Date.now()
  const values = items.map(({ appId, data }) => ({ appId, ...data, cachedAt }))
  try {
    await db.gameMeta.bulkPut(values)
    return []
  } catch {
    const results = await Promise.allSettled(values.map(value => db.gameMeta.put(value)))
    return items.filter((_, index) => results[index].status === 'rejected').map(item => item.appId)
  }
}

export async function cacheGameMetaNegative(appId: number): Promise<void> {
  const now = Date.now()
  await db.gameMeta.put({
    appId, coverUrl: '', tags: [], genres: [], categories: [], headerImage: '',
    cachedAt: now, negative: true, retryAfter: now + STORE_NEGATIVE_TTL
  })
}

export async function getCachedAchievements(steamId: string, appId: number): Promise<GameAchievementInfo | null> {
  const lookup = (await getCachedAchievementsBatch(steamId, [appId])).get(appId)
  return lookup?.status === 'fresh' || lookup?.status === 'stale' ? lookup.data.data : null
}

export async function cacheAchievements(steamId: string, appId: number, data: GameAchievementInfo): Promise<void> {
  await db.playerAchievements.put({ steamId, appId, data, cachedAt: Date.now() })
}

export async function cacheAchievementsBatch(
  steamId: string,
  items: Array<{ appId: number; data: GameAchievementInfo }>
): Promise<number[]> {
  const cachedAt = Date.now()
  const values = items.map(({ appId, data }) => ({ steamId, appId, data, cachedAt }))
  try {
    await db.playerAchievements.bulkPut(values)
    return []
  } catch {
    const results = await Promise.allSettled(values.map(value => db.playerAchievements.put(value)))
    return items.filter((_, index) => results[index].status === 'rejected').map(item => item.appId)
  }
}

export async function cacheAchievementsNegative(steamId: string, appId: number): Promise<void> {
  const now = Date.now()
  await db.playerAchievements.put({
    steamId, appId, data: null, cachedAt: now, negative: true, retryAfter: now + ACHIEVEMENT_NEGATIVE_TTL
  })
}

export async function clearAllCache(): Promise<void> {
  await Promise.all([db.gameMeta.clear(), db.playerAchievements.clear(), db.librarySnapshots.clear()])
}

export async function clearAllData(): Promise<void> {
  await clearAllCache()
  try { localStorage.removeItem('steam-analysis-settings') } catch { /* 忽略 */ }
  try { localStorage.removeItem('steam-analysis-plans') } catch { /* 忽略 */ }
  try {
    if (window.electronAPI?.invoke) await window.electronAPI.invoke('proxy:clear')
  } catch { /* 忽略 */ }
}

export async function getCacheInfo(): Promise<{
  gameMetaCount: number
  achievementCount: number
  snapshotCount: number
}> {
  const [gameMetaCount, achievementCount, snapshotCount] = await Promise.all([
    db.gameMeta.count(), db.playerAchievements.count(), db.librarySnapshots.count()
  ])
  return { gameMetaCount, achievementCount, snapshotCount }
}
