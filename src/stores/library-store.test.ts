import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '@/test/fixtures'
import type { CachedLibrarySnapshot, GameAchievementInfo, OwnedGame } from '@/types'

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void } {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

const mocks = vi.hoisted(() => ({
  resolveSteamId: vi.fn(),
  getPlayerSummaries: vi.fn(),
  getOwnedGames: vi.fn(),
  getStoreAppDetails: vi.fn(),
  getPlayerAchievements: vi.fn(),
  getLibrarySnapshot: vi.fn(),
  saveLibrarySnapshot: vi.fn(),
  getCachedGameMetaBatch: vi.fn(),
  getCachedAchievementsBatch: vi.fn(),
  cacheGameMetaBatch: vi.fn(),
  cacheGameMetaNegative: vi.fn(),
  cacheAchievementsBatch: vi.fn(),
  cacheAchievementsNegative: vi.fn()
}))

vi.mock('@/services/steam-api', () => ({
  resolveSteamId: mocks.resolveSteamId,
  getPlayerSummaries: mocks.getPlayerSummaries,
  getOwnedGames: mocks.getOwnedGames,
  getStoreAppDetails: mocks.getStoreAppDetails,
  getPlayerAchievements: mocks.getPlayerAchievements,
  resetSteamRequestMetrics: vi.fn(),
  getSteamRequestMetrics: vi.fn(() => ({
    webApi: { attempts: 2, retries: 0, rateLimited: 0, failed: 0 },
    storeApi: { attempts: 0, retries: 0, rateLimited: 0, failed: 0 }
  }))
}))

vi.mock('@/services/cache', () => ({
  getLibrarySnapshot: mocks.getLibrarySnapshot,
  saveLibrarySnapshot: mocks.saveLibrarySnapshot,
  getCachedGameMetaBatch: mocks.getCachedGameMetaBatch,
  getCachedAchievementsBatch: mocks.getCachedAchievementsBatch,
  cacheGameMetaBatch: mocks.cacheGameMetaBatch,
  cacheGameMetaNegative: mocks.cacheGameMetaNegative,
  cacheAchievementsBatch: mocks.cacheAchievementsBatch,
  cacheAchievementsNegative: mocks.cacheAchievementsNegative
}))

import { useLibraryStore, waitForLibrarySync } from './library-store'
import { usePlanStore } from './plan-store'
import { useSettingsStore } from './settings-store'

const game = createGame({ appId: 42, name: '成就测试', communityVisibleStats: true })
const summary = {
  steamId: 'mock-id', personaName: '测试玩家', profileUrl: '', avatar: '',
  avatarMedium: '', avatarFull: '', personaState: 1
}

function snapshotOf(games: OwnedGame[]): CachedLibrarySnapshot {
  return {
    steamId: 'mock-id',
    playerSummary: summary,
    cachedAt: Date.now() - 1000,
    games: games.map(item => ({
      appId: item.appId,
      name: item.name,
      playtimeForever: item.playtimeForever,
      playtime2Weeks: item.playtime2Weeks,
      playtimeWindows: item.playtimeWindows,
      playtimeMac: item.playtimeMac,
      playtimeLinux: item.playtimeLinux,
      iconUrl: item.iconUrl,
      rtimeLastPlayed: item.rtimeLastPlayed,
      communityVisibleStats: item.communityVisibleStats
    }))
  }
}

describe('游戏库分层同步状态', () => {
  beforeEach(() => {
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: 'mock-id', isConfigured: true })
    useLibraryStore.getState().clearLibrary()
    usePlanStore.getState().clearAll()
    mocks.resolveSteamId.mockReset().mockImplementation(async (_key: string, id: string) => id)
    mocks.getLibrarySnapshot.mockReset().mockResolvedValue(null)
    mocks.getPlayerSummaries.mockReset().mockResolvedValue([summary])
    mocks.getOwnedGames.mockReset().mockResolvedValue([game])
    mocks.getStoreAppDetails.mockReset().mockResolvedValue(null)
    mocks.getPlayerAchievements.mockReset().mockResolvedValue(null)
    mocks.getCachedGameMetaBatch.mockReset().mockImplementation(async (ids: number[]) => new Map(ids.map(id => [id, { status: 'missing' }])))
    mocks.getCachedAchievementsBatch.mockReset().mockImplementation(async (_steamId: string, ids: number[]) => new Map(ids.map(id => [id, { status: 'missing' }])))
    mocks.saveLibrarySnapshot.mockReset().mockImplementation(async (value: Omit<CachedLibrarySnapshot, 'cachedAt'>) => ({ ...value, cachedAt: Date.now() }))
    mocks.cacheGameMetaBatch.mockReset().mockResolvedValue([])
    mocks.cacheGameMetaNegative.mockReset().mockResolvedValue(undefined)
    mocks.cacheAchievementsBatch.mockReset().mockResolvedValue([])
    mocks.cacheAchievementsNegative.mockReset().mockResolvedValue(undefined)
  })

  it('有快照时网络尚未返回也立即可操作', async () => {
    const core = deferred<OwnedGame[]>()
    mocks.getLibrarySnapshot.mockResolvedValue(snapshotOf([game]))
    mocks.getOwnedGames.mockReturnValue(core.promise)

    const loading = useLibraryStore.getState().loadLibrary()
    await vi.waitFor(() => expect(useLibraryStore.getState().games).toHaveLength(1))
    expect(useLibraryStore.getState()).toMatchObject({ loading: false, syncing: true, syncStage: 'core' })
    expect(useLibraryStore.getState().performanceMetrics.snapshotReadyMs).not.toBeNull()

    core.resolve([game])
    await loading
    await waitForLibrarySync()
  })

  it('无快照时核心列表不等待扩展请求即可出现', async () => {
    const store = deferred<null>()
    mocks.getStoreAppDetails.mockReturnValue(store.promise)

    await useLibraryStore.getState().loadLibrary()
    expect(useLibraryStore.getState().games).toHaveLength(1)
    expect(useLibraryStore.getState()).toMatchObject({ loading: false, syncing: true })
    expect(useLibraryStore.getState().games[0].coverUrl).toContain('/42/library_600x900_2x.jpg')

    store.resolve(null)
    await waitForLibrarySync()
  })

  it('玩家信息失败但游戏列表成功时继续展示', async () => {
    mocks.getPlayerSummaries.mockRejectedValue(new Error('玩家信息暂时不可用'))
    await useLibraryStore.getState().loadLibrary()
    expect(useLibraryStore.getState().games).toHaveLength(1)
    expect(useLibraryStore.getState().error).toBeNull()
    await waitForLibrarySync()
  })

  it('刷新期间保留旧游戏和玩家信息', async () => {
    const core = deferred<OwnedGame[]>()
    useLibraryStore.setState({ games: [game], playerSummary: summary, loading: false })
    mocks.getOwnedGames.mockReturnValue(core.promise)

    const refreshing = useLibraryStore.getState().refreshLibrary()
    expect(useLibraryStore.getState().games).toEqual([game])
    expect(useLibraryStore.getState().playerSummary).toEqual(summary)
    expect(useLibraryStore.getState().loading).toBe(false)

    core.resolve([game])
    await refreshing
    await waitForLibrarySync()
  })

  it('核心失败且有快照时产生非阻断警告', async () => {
    mocks.getLibrarySnapshot.mockResolvedValue(snapshotOf([game]))
    mocks.getOwnedGames.mockRejectedValue(new Error('network_unreachable'))

    await useLibraryStore.getState().loadLibrary()
    expect(useLibraryStore.getState().games).toHaveLength(1)
    expect(useLibraryStore.getState().error).toBeNull()
    expect(useLibraryStore.getState().syncWarning?.code).toBe('network_error')
  })

  it('核心失败且无快照时保留阻断错误', async () => {
    mocks.getOwnedGames.mockRejectedValue(new Error('network_unreachable'))
    await useLibraryStore.getState().loadLibrary()
    expect(useLibraryStore.getState().games).toHaveLength(0)
    expect(useLibraryStore.getState().error?.code).toBe('network_error')
  })

  it('新 runId 阻止旧核心请求覆盖新一轮结果', async () => {
    const oldCore = deferred<OwnedGame[]>()
    const newGame = createGame({ appId: 99, name: '新一轮游戏' })
    mocks.getOwnedGames.mockReturnValueOnce(oldCore.promise).mockResolvedValueOnce([newGame])

    const first = useLibraryStore.getState().loadLibrary()
    await vi.waitFor(() => expect(mocks.getOwnedGames).toHaveBeenCalledTimes(1))
    const second = useLibraryStore.getState().refreshLibrary()
    await second
    expect(useLibraryStore.getState().games[0].appId).toBe(99)

    oldCore.resolve([game])
    await first
    expect(useLibraryStore.getState().games[0].appId).toBe(99)
    await waitForLibrarySync()
  })

  it('成就渐进更新创建新的游戏数组引用', async () => {
    const achievement: GameAchievementInfo = { total: 1, unlocked: 1, achievements: [] }
    mocks.getPlayerAchievements.mockResolvedValue(achievement)
    const references: OwnedGame[][] = []
    const unsubscribe = useLibraryStore.subscribe(state => {
      if (state.games.length > 0 && references.at(-1) !== state.games) references.push(state.games)
    })

    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()
    unsubscribe()

    expect(references.length).toBeGreaterThanOrEqual(2)
    expect(references.at(-1)).not.toBe(references.at(-2))
    expect(useLibraryStore.getState().games[0].achievements?.unlocked).toBe(1)
  })

  it('元数据渐进出现且部分失败只产生非阻断警告', async () => {
    mocks.getStoreAppDetails.mockResolvedValueOnce({
      coverUrl: game.coverUrl,
      headerImage: game.headerImage || '',
      tags: ['动作'],
      genres: ['动作'],
      categories: []
    })
    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()
    expect(useLibraryStore.getState().games[0].tags).toEqual(['动作'])
    expect(useLibraryStore.getState().syncWarning).toBeNull()

    useLibraryStore.getState().clearLibrary()
    mocks.getStoreAppDetails.mockRejectedValue(new Error('Store 暂时不可用'))
    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()
    expect(useLibraryStore.getState().games).toHaveLength(1)
    expect(useLibraryStore.getState().error).toBeNull()
    expect(useLibraryStore.getState().syncWarning?.message).toContain('部分资料更新失败')
  })

  it('自定义 URL 会先解析为 SteamID64 再加载并自动检查计划完成度', async () => {
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: 'custom-vanity', isConfigured: true })
    mocks.resolveSteamId.mockResolvedValueOnce('76561198000000001')
    usePlanStore.getState().addPlan({
      appId: game.appId,
      gameName: game.name,
      coverUrl: game.coverUrl,
      targetMinutes: 60,
      currentMinutes: 0
    })

    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()

    expect(mocks.resolveSteamId).toHaveBeenCalledWith('mock-key', 'custom-vanity', expect.anything())
    expect(mocks.getOwnedGames).toHaveBeenCalledWith('mock-key', '76561198000000001', true, true, expect.anything())
    expect(usePlanStore.getState().plans[0].completed).toBe(true)
  })

  it('切换账号时清空旧账号内存数据，不把旧账号成就混入新账号', async () => {
    const accountAGame = createGame({ appId: 42, name: '共同游戏', achievements: { total: 10, unlocked: 9, achievements: [] } })
    mocks.getOwnedGames.mockResolvedValueOnce([accountAGame])
    mocks.getPlayerAchievements.mockResolvedValueOnce({ total: 10, unlocked: 9, achievements: [] })
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: '76561198000000001', isConfigured: true })
    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()
    expect(useLibraryStore.getState().games[0].achievements?.unlocked).toBe(9)

    const accountBGame = createGame({ appId: 42, name: '共同游戏', achievements: undefined })
    mocks.getOwnedGames.mockResolvedValueOnce([accountBGame])
    mocks.getPlayerAchievements.mockResolvedValueOnce(null)
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: '76561198000000002', isConfigured: true })
    await useLibraryStore.getState().loadLibrary()
    await waitForLibrarySync()

    expect(useLibraryStore.getState().games[0].achievements).toBeUndefined()
  })
})
