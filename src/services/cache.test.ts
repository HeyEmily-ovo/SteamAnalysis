import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '@/test/fixtures'

const DB_NAME = 'SteamAnalysisCache'
let openedCache: typeof import('./cache') | null = null

async function loadCache(): Promise<typeof import('./cache')> {
  openedCache = await import('./cache')
  return openedCache
}

beforeEach(async () => {
  vi.resetModules()
  await Dexie.delete(DB_NAME)
})

afterEach(() => {
  openedCache?.closeCacheDatabase()
  openedCache = null
})

describe('Steam 缓存 v5', () => {
  it('从 v3 升级时保留旧元数据并建立按账号隔离的成就表', async () => {
    const legacy = new Dexie(DB_NAME)
    legacy.version(3).stores({ gameMeta: 'appId', achievements: 'appId' })
    await legacy.open()
    await legacy.table('gameMeta').put({ appId: 1, coverUrl: '', tags: [], genres: [], categories: [], headerImage: '', cachedAt: Date.now() })
    await legacy.table('achievements').put({ appId: 1, data: { total: 0, unlocked: 0, achievements: [] }, cachedAt: Date.now() })
    legacy.close()

    const Cache = await loadCache()
    expect(await Cache.getCacheInfo()).toEqual({ gameMetaCount: 1, achievementCount: 0, snapshotCount: 0 })
    await Cache.saveLibrarySnapshot({ steamId: 'mock-id', playerSummary: null, games: [] })
    expect((await Cache.getLibrarySnapshot('mock-id'))?.steamId).toBe('mock-id')
  })

  it('不同 SteamID 的成就缓存互不串扰', async () => {
    const Cache = await loadCache()
    await Cache.cacheAchievementsBatch('steam-a', [{
      appId: 42,
      data: { total: 10, unlocked: 8, achievements: [] }
    }])
    await Cache.cacheAchievementsBatch('steam-b', [{
      appId: 42,
      data: { total: 10, unlocked: 2, achievements: [] }
    }])

    const a = await Cache.getCachedAchievementsBatch('steam-a', [42])
    const b = await Cache.getCachedAchievementsBatch('steam-b', [42])
    const c = await Cache.getCachedAchievementsBatch('steam-c', [42])

    expect(a.get(42)).toMatchObject({ status: 'fresh', data: { data: { unlocked: 8 } } })
    expect(b.get(42)).toMatchObject({ status: 'fresh', data: { data: { unlocked: 2 } } })
    expect(c.get(42)?.status).toBe('missing')
  })

  it('批量读取区分新鲜、过期、负缓存和缺失，且不删除过期项', async () => {
    const Cache = await loadCache()
    const writer = new Dexie(DB_NAME)
    writer.version(5).stores({
      gameMeta: 'appId',
      playerAchievements: '[steamId+appId], steamId',
      librarySnapshots: 'steamId'
    })
    await writer.open()
    const now = Date.now()
    await writer.table('gameMeta').bulkPut([
      { appId: 1, coverUrl: '', tags: [], genres: [], categories: [], headerImage: '', cachedAt: now },
      { appId: 2, coverUrl: '', tags: [], genres: [], categories: [], headerImage: '', cachedAt: now - Cache.STORE_META_TTL - 1 },
      { appId: 3, coverUrl: '', tags: [], genres: [], categories: [], headerImage: '', cachedAt: now, negative: true, retryAfter: now + 1000 }
    ])
    writer.close()

    const result = await Cache.getCachedGameMetaBatch([1, 2, 3, 4], now)
    expect(result.get(1)?.status).toBe('fresh')
    expect(result.get(2)?.status).toBe('stale')
    expect(result.get(3)?.status).toBe('negative')
    expect(result.get(4)?.status).toBe('missing')
    expect((await Cache.getCacheInfo()).gameMetaCount).toBe(3)
  })

  it('快照保持核心字段，清理缓存时一并删除', async () => {
    const Cache = await loadCache()
    const game = createGame({ communityVisibleStats: true })
    await Cache.saveLibrarySnapshot({
      steamId: 'mock-id',
      playerSummary: null,
      games: [{
        appId: game.appId,
        name: game.name,
        playtimeForever: game.playtimeForever,
        playtime2Weeks: game.playtime2Weeks,
        playtimeWindows: game.playtimeWindows,
        playtimeMac: game.playtimeMac,
        playtimeLinux: game.playtimeLinux,
        iconUrl: game.iconUrl,
        communityVisibleStats: game.communityVisibleStats
      }]
    })
    expect((await Cache.getLibrarySnapshot('mock-id'))?.games[0].communityVisibleStats).toBe(true)
    await Cache.clearAllCache()
    expect(await Cache.getCacheInfo()).toEqual({ gameMetaCount: 0, achievementCount: 0, snapshotCount: 0 })
  })

  it('Store 与成就负缓存使用不同到期时间', async () => {
    const Cache = await loadCache()
    expect(Cache.STORE_NEGATIVE_TTL).toBe(7 * 24 * 60 * 60 * 1000)
    expect(Cache.ACHIEVEMENT_NEGATIVE_TTL).toBe(24 * 60 * 60 * 1000)
    expect(Cache.STORE_NEGATIVE_TTL).toBeGreaterThan(Cache.ACHIEVEMENT_NEGATIVE_TTL)
  })
})
