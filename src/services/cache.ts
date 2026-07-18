/**
 * IndexedDB 缓存服务
 * 使用 Dexie.js 简化 IndexedDB 操作，缓存游戏元数据、成就等
 */
import Dexie, { type Table } from 'dexie'

interface CachedGameMeta {
  appId: number
  coverUrl: string
  tags: string[]
  genres: string[]
  categories: string[]
  headerImage: string
  cachedAt: number
}

interface CachedAchievements {
  appId: number
  data: unknown
  cachedAt: number
}

class SteamCacheDB extends Dexie {
  gameMeta!: Table<CachedGameMeta, number>
  achievements!: Table<CachedAchievements, number>

  constructor() {
    super('SteamAnalysisCache')
    this.version(3).stores({
      gameMeta: 'appId',
      achievements: 'appId'
    }).upgrade(async tx => {
      // v2→v3: 清除旧缓存（修复俄语标签泄漏问题，translateTag 已增强西里尔字母检测）
      await tx.table('gameMeta').clear()
    })
  }
}

const db = new SteamCacheDB()

/** 缓存有效期：7 天 */
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000

/** 获取缓存的游戏元数据 */
export async function getCachedGameMeta(appId: number): Promise<CachedGameMeta | null> {
  const cached = await db.gameMeta.get(appId)
  if (!cached) return null
  if (Date.now() - cached.cachedAt > CACHE_TTL) {
    await db.gameMeta.delete(appId)
    return null
  }
  return cached
}

/** 缓存游戏元数据 */
export async function cacheGameMeta(
  appId: number,
  data: Omit<CachedGameMeta, 'appId' | 'cachedAt'>
): Promise<void> {
  await db.gameMeta.put({
    appId,
    ...data,
    cachedAt: Date.now()
  })
}

/** 批量缓存游戏元数据 */
export async function cacheGameMetaBatch(
  items: Array<{ appId: number; data: Omit<CachedGameMeta, 'appId' | 'cachedAt'> }>
): Promise<void> {
  await db.gameMeta.bulkPut(
    items.map(({ appId, data }) => ({
      appId,
      ...data,
      cachedAt: Date.now()
    }))
  )
}

/** 获取缓存的成就数据 */
export async function getCachedAchievements(appId: number): Promise<unknown | null> {
  const cached = await db.achievements.get(appId)
  if (!cached) return null
  if (Date.now() - cached.cachedAt > CACHE_TTL) {
    await db.achievements.delete(appId)
    return null
  }
  return cached.data
}

/** 缓存成就数据 */
export async function cacheAchievements(appId: number, data: unknown): Promise<void> {
  await db.achievements.put({
    appId,
    data,
    cachedAt: Date.now()
  })
}

/** 清除所有缓存（IndexedDB） */
export async function clearAllCache(): Promise<void> {
  await db.gameMeta.clear()
  await db.achievements.clear()
}

/** 清除全部应用数据（IndexedDB + localStorage + 代理配置） */
export async function clearAllData(): Promise<void> {
  // IndexedDB
  await db.gameMeta.clear()
  await db.achievements.clear()

  // localStorage（Zustand persist stores）
  try { localStorage.removeItem('steam-analysis-settings') } catch { /* ignore */ }
  try { localStorage.removeItem('steam-analysis-plans') } catch { /* ignore */ }

  // 代理配置文件
  try {
    if (window.electronAPI?.invoke) {
      await window.electronAPI.invoke('proxy:clear')
    }
  } catch { /* ignore */ }
}

/** 获取缓存大小信息 */
export async function getCacheInfo(): Promise<{ gameMetaCount: number; achievementCount: number }> {
  const gameMetaCount = await db.gameMeta.count()
  const achievementCount = await db.achievements.count()
  return { gameMetaCount, achievementCount }
}
