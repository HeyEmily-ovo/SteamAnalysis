import { create } from 'zustand'
import type {
  CachedLibrarySnapshot,
  GameAchievementInfo,
  LibraryErrorCode,
  LibraryErrorState,
  LibrarySyncProgress,
  LibrarySyncStage,
  OwnedGame,
  OwnedGameCore,
  PlayerSummary,
  SyncCounter
} from '@/types'
import { useSettingsStore } from './settings-store'
import { usePlanStore } from './plan-store'

interface LibraryPerformanceMetrics {
  snapshotReadyMs: number | null
  coreReadyMs: number | null
  metadataCompleteMs: number | null
  achievementCompleteMs: number | null
  syncCompleteMs: number | null
  metadataCacheHits: number
  achievementCacheHits: number
}

export interface LibraryState {
  /** 仅表示当前没有任何可用核心列表。 */
  loading: boolean
  /** 后台核心或扩展同步仍在运行。 */
  syncing: boolean
  syncStage: LibrarySyncStage
  syncProgress: LibrarySyncProgress
  syncWarning: LibraryErrorState | null
  error: LibraryErrorState | null
  playerSummary: PlayerSummary | null
  games: OwnedGame[]
  lastUpdated: number | null
  progress: number
  progressText: string
  performanceMetrics: LibraryPerformanceMetrics
  loadLibrary: () => Promise<void>
  refreshLibrary: () => Promise<void>
  clearLibrary: () => void
}

const emptyCounter = (): SyncCounter => ({ completed: 0, total: 0, failed: 0 })
const emptySyncProgress = (): LibrarySyncProgress => ({
  metadata: emptyCounter(),
  achievements: emptyCounter()
})
const emptyMetrics = (): LibraryPerformanceMetrics => ({
  snapshotReadyMs: null,
  coreReadyMs: null,
  metadataCompleteMs: null,
  achievementCompleteMs: null,
  syncCompleteMs: null,
  metadataCacheHits: 0,
  achievementCacheHits: 0
})

let activeRunId = 0
let activeController: AbortController | null = null
let activeSyncPromise: Promise<void> | null = null
let loadedSteamId: string | null = null

function createLibraryError(code: LibraryErrorCode, message?: string): LibraryErrorState {
  return { code, message }
}

function classifyError(error: unknown): LibraryErrorState {
  const message = error instanceof Error ? error.message : String(error)
  if (message === 'network_unreachable' || message.includes('Failed to fetch') || message.includes('NetworkError')) {
    return createLibraryError('network_error', message)
  }
  if (message.includes('timeout') || message.includes('超时')) return createLibraryError('timeout_error', message)
  if (message.includes('403') || message.includes('拒绝')) return createLibraryError('forbidden_error', message)
  if (message.includes('429') || message.includes('频繁')) return createLibraryError('rate_limit_error', message)
  if (/\b50[0-9]\b/.test(message) || message.includes('Steam 服务器')) return createLibraryError('server_error', message)
  return createLibraryError('unknown_error', message)
}

function deterministicCover(appId: number): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900_2x.jpg`
}

function coreToGame(core: OwnedGameCore): OwnedGame {
  return {
    ...core,
    coverUrl: deterministicCover(core.appId),
    headerImage: '',
    tags: [],
    categories: []
  }
}

function gameToCore(game: OwnedGame): OwnedGameCore {
  return {
    appId: game.appId,
    name: game.name,
    playtimeForever: game.playtimeForever,
    playtime2Weeks: game.playtime2Weeks,
    playtimeWindows: game.playtimeWindows,
    playtimeMac: game.playtimeMac,
    playtimeLinux: game.playtimeLinux,
    iconUrl: game.iconUrl,
    contentDescriptorIds: game.contentDescriptorIds,
    rtimeLastPlayed: game.rtimeLastPlayed,
    communityVisibleStats: game.communityVisibleStats
  }
}

function mergeCoreWithExisting(coreGames: OwnedGame[], existing: OwnedGame[]): OwnedGame[] {
  const existingById = new Map(existing.map(game => [game.appId, game]))
  return coreGames.map(game => {
    const previous = existingById.get(game.appId)
    return {
      ...game,
      coverUrl: previous?.coverUrl || game.coverUrl || deterministicCover(game.appId),
      headerImage: previous?.headerImage,
      tags: previous?.tags || [],
      categories: previous?.categories || [],
      achievements: previous?.achievements
    }
  }).sort((a, b) => b.playtimeForever - a.playtimeForever)
}

function metadataPriority(a: OwnedGame, b: OwnedGame): number {
  const activeDiff = Number(b.playtime2Weeks > 0) - Number(a.playtime2Weeks > 0)
  if (activeDiff !== 0) return activeDiff
  const recentDiff = (b.rtimeLastPlayed || 0) - (a.rtimeLastPlayed || 0)
  if (recentDiff !== 0) return recentDiff
  return b.playtimeForever - a.playtimeForever
}

function elapsed(startedAt: number): number {
  return Math.round(performance.now() - startedAt)
}

function isCurrent(runId: number, signal: AbortSignal): boolean {
  return runId === activeRunId && !signal.aborted
}

async function restoreSnapshot(
  snapshot: CachedLibrarySnapshot,
  Cache: typeof import('@/services/cache')
): Promise<OwnedGame[]> {
  const appIds = snapshot.games.map(game => game.appId)
  const [metaLookups, achievementLookups] = await Promise.all([
    Cache.getCachedGameMetaBatch(appIds),
    Cache.getCachedAchievementsBatch(snapshot.steamId, appIds)
  ])

  return snapshot.games.map(core => {
    const game = coreToGame(core)
    const meta = metaLookups.get(core.appId)
    const achievements = achievementLookups.get(core.appId)
    if (meta?.status === 'fresh' || meta?.status === 'stale') {
      game.coverUrl = meta.data.coverUrl || game.coverUrl
      game.headerImage = meta.data.headerImage
      game.tags = meta.data.tags
      game.categories = meta.data.categories
    }
    if (achievements?.status === 'fresh' || achievements?.status === 'stale') {
      game.achievements = achievements.data.data || undefined
    }
    return game
  }).sort((a, b) => b.playtimeForever - a.playtimeForever)
}

async function runExtensionSync(
  runId: number,
  signal: AbortSignal,
  startedAt: number,
  apiKey: string,
  steamId: string,
  SteamAPI: typeof import('@/services/steam-api'),
  Cache: typeof import('@/services/cache'),
  set: (partial: Partial<LibraryState>) => void,
  get: () => LibraryState
): Promise<void> {
  const gamesAtStart = get().games
  const metadataGames = [...gamesAtStart].sort(metadataPriority)
  const achievementGames = [...gamesAtStart]
    .filter(game => game.playtimeForever > 0 || game.communityVisibleStats === true)
    .sort((a, b) => b.playtimeForever - a.playtimeForever)
    .slice(0, 50)
  const activeAchievementIds = new Set(
    achievementGames
      .filter((game, index) => game.playtime2Weeks > 0 || index < 20)
      .map(game => game.appId)
  )

  let metadataFinished = false

  const syncMetadata = async (): Promise<void> => {
    const lookups = await Cache.getCachedGameMetaBatch(metadataGames.map(game => game.appId))
    if (!isCurrent(runId, signal)) return

    const cachedPatches = new Map<number, import('@/services/cache').CachedGameMeta>()
    const queued: OwnedGame[] = []
    let cacheHits = 0
    for (const game of metadataGames) {
      const lookup = lookups.get(game.appId)
      if (lookup?.status === 'fresh' || lookup?.status === 'stale') {
        cachedPatches.set(game.appId, lookup.data)
        cacheHits += 1
      }
      if (!lookup || lookup.status === 'missing' || lookup.status === 'stale') queued.push(game)
    }

    if (cachedPatches.size > 0) {
      set({
        games: get().games.map(game => {
          const meta = cachedPatches.get(game.appId)
          return meta ? {
            ...game,
            coverUrl: meta.coverUrl || game.coverUrl,
            headerImage: meta.headerImage,
            tags: meta.tags,
            categories: meta.categories
          } : game
        })
      })
    }

    set({
      syncStage: 'metadata',
      syncProgress: { ...get().syncProgress, metadata: { completed: 0, total: queued.length, failed: 0 } },
      performanceMetrics: { ...get().performanceMetrics, metadataCacheHits: cacheHits }
    })

    let completed = 0
    let failed = 0
    for (let offset = 0; offset < queued.length && isCurrent(runId, signal); offset += 20) {
      const chunk = queued.slice(offset, offset + 20)
      const results = await Promise.allSettled(chunk.map(async game => ({
        appId: game.appId,
        data: await SteamAPI.getStoreAppDetails(game.appId, {
          signal,
          priority: game.playtime2Weeks > 0 ? 'high' : 'normal'
        })
      })))
      if (!isCurrent(runId, signal)) return

      const valid: Array<{ appId: number; data: NonNullable<Awaited<ReturnType<typeof SteamAPI.getStoreAppDetails>>> }> = []
      const negative: number[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          if (result.value.data) valid.push({ appId: result.value.appId, data: result.value.data })
          else negative.push(result.value.appId)
        } else if (!(result.reason instanceof DOMException && result.reason.name === 'AbortError')) {
          failed += 1
        }
      }

      const [writeFailures] = await Promise.all([
        valid.length > 0 ? Cache.cacheGameMetaBatch(valid) : Promise.resolve([]),
        ...negative.map(appId => Cache.cacheGameMetaNegative(appId))
      ])
      failed += writeFailures.length
      const patches = new Map(valid.map(item => [item.appId, item.data]))
      if (patches.size > 0 && isCurrent(runId, signal)) {
        set({
          games: get().games.map(game => {
            const meta = patches.get(game.appId)
            return meta ? { ...game, ...meta } : game
          })
        })
      }
      completed += results.length
      set({
        syncProgress: { ...get().syncProgress, metadata: { completed, total: queued.length, failed } },
        progress: queued.length > 0 ? 30 + Math.round((completed / queued.length) * 45) : 75,
        progressText: `正在更新游戏资料 ${completed} / ${queued.length}`
      })
    }
    metadataFinished = true
    if (isCurrent(runId, signal)) {
      set({ performanceMetrics: { ...get().performanceMetrics, metadataCompleteMs: elapsed(startedAt) } })
    }
  }

  const syncAchievements = async (): Promise<void> => {
    const lookups = await Cache.getCachedAchievementsBatch(
      steamId,
      achievementGames.map(game => game.appId),
      activeAchievementIds
    )
    if (!isCurrent(runId, signal)) return

    const cached = new Map<number, GameAchievementInfo>()
    const queued: OwnedGame[] = []
    let cacheHits = 0
    for (const game of achievementGames) {
      const lookup = lookups.get(game.appId)
      if ((lookup?.status === 'fresh' || lookup?.status === 'stale') && lookup.data.data) {
        cached.set(game.appId, lookup.data.data)
        cacheHits += 1
      }
      if (game.communityVisibleStats !== false && (!lookup || lookup.status === 'missing' || lookup.status === 'stale')) {
        queued.push(game)
      }
    }

    if (cached.size > 0) {
      set({ games: get().games.map(game => cached.has(game.appId) ? { ...game, achievements: cached.get(game.appId) } : game) })
    }
    set({
      syncProgress: { ...get().syncProgress, achievements: { completed: 0, total: queued.length, failed: 0 } },
      performanceMetrics: { ...get().performanceMetrics, achievementCacheHits: cacheHits }
    })

    let completed = 0
    let failed = 0
    for (let offset = 0; offset < queued.length && isCurrent(runId, signal); offset += 10) {
      const chunk = queued.slice(offset, offset + 10)
      const results = await Promise.allSettled(chunk.map(async game => ({
        appId: game.appId,
        data: await SteamAPI.getPlayerAchievements(apiKey, steamId, game.appId, {
          signal,
          priority: activeAchievementIds.has(game.appId) ? 'high' : 'normal'
        })
      })))
      if (!isCurrent(runId, signal)) return

      const valid: Array<{ appId: number; data: GameAchievementInfo }> = []
      const negative: number[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          if (result.value.data) valid.push({ appId: result.value.appId, data: result.value.data })
          else negative.push(result.value.appId)
        } else if (!(result.reason instanceof DOMException && result.reason.name === 'AbortError')) {
          failed += 1
        }
      }

      const [writeFailures] = await Promise.all([
        valid.length > 0 ? Cache.cacheAchievementsBatch(steamId, valid) : Promise.resolve([]),
        ...negative.map(appId => Cache.cacheAchievementsNegative(steamId, appId))
      ])
      failed += writeFailures.length
      const patches = new Map(valid.map(item => [item.appId, item.data]))
      if (patches.size > 0 && isCurrent(runId, signal)) {
        set({
          games: get().games.map(game => patches.has(game.appId)
            ? { ...game, achievements: patches.get(game.appId) }
            : game)
        })
      }
      completed += results.length
      set({
        syncStage: metadataFinished ? 'achievements' : get().syncStage,
        syncProgress: { ...get().syncProgress, achievements: { completed, total: queued.length, failed } },
        progress: metadataFinished && queued.length > 0 ? 75 + Math.round((completed / queued.length) * 25) : get().progress,
        progressText: metadataFinished ? `正在同步成就 ${completed} / ${queued.length}` : get().progressText
      })
    }
    if (isCurrent(runId, signal)) {
      set({ performanceMetrics: { ...get().performanceMetrics, achievementCompleteMs: elapsed(startedAt) } })
    }
  }

  await Promise.all([syncMetadata(), syncAchievements()])
  if (!isCurrent(runId, signal)) return

  const progress = get().syncProgress
  const failed = progress.metadata.failed + progress.achievements.failed
  const completedAt = Date.now()
  const metrics = SteamAPI.getSteamRequestMetrics()
  set({
    syncing: false,
    syncStage: 'complete',
    syncWarning: failed > 0 ? createLibraryError('unknown_error', '部分资料更新失败，可稍后重试') : null,
    progress: 100,
    progressText: failed > 0 ? '部分资料更新失败，可稍后重试' : '同步完成',
    lastUpdated: completedAt,
    performanceMetrics: { ...get().performanceMetrics, syncCompleteMs: elapsed(startedAt) }
  })
  const performanceMetrics = get().performanceMetrics
  window.electronAPI?.invoke(
    'log',
    `同步指标: 游戏=${get().games.length}, 快照毫秒=${performanceMetrics.snapshotReadyMs ?? -1}, 核心毫秒=${performanceMetrics.coreReadyMs ?? -1}, 元数据毫秒=${performanceMetrics.metadataCompleteMs ?? -1}, 成就毫秒=${performanceMetrics.achievementCompleteMs ?? -1}, 总毫秒=${performanceMetrics.syncCompleteMs ?? -1}, 元数据缓存=${performanceMetrics.metadataCacheHits}, 成就缓存=${performanceMetrics.achievementCacheHits}, Web请求=${metrics.webApi.attempts}, Store请求=${metrics.storeApi.attempts}, 429=${metrics.webApi.rateLimited + metrics.storeApi.rateLimited}`
  )
}

export async function waitForLibrarySync(): Promise<void> {
  await activeSyncPromise
}

export const useLibraryStore = create<LibraryState>()((set, get) => ({
  loading: false,
  syncing: false,
  syncStage: 'idle',
  syncProgress: emptySyncProgress(),
  syncWarning: null,
  error: null,
  playerSummary: null,
  games: [],
  lastUpdated: null,
  progress: 0,
  progressText: '',
  performanceMetrics: emptyMetrics(),

  loadLibrary: async () => {
    const rawSettings = useSettingsStore.getState()
    const apiKey = rawSettings.apiKey.trim()
    const rawSteamId = rawSettings.steamId.trim()
    if (!apiKey || !rawSteamId) {
      set({ error: createLibraryError('not_configured', '请先在设置中配置 Steam API Key 和 SteamID') })
      return
    }

    activeController?.abort()
    const controller = new AbortController()
    activeController = controller
    const runId = ++activeRunId
    const startedAt = performance.now()
    const switchedAccount = loadedSteamId !== null && loadedSteamId !== rawSteamId
    if (switchedAccount) {
      loadedSteamId = null
      set({ games: [], playerSummary: null, lastUpdated: null })
    }
    const hadExistingGames = !switchedAccount && get().games.length > 0
    activeSyncPromise = null

    set({
      loading: !hadExistingGames,
      syncing: true,
      syncStage: 'core',
      syncProgress: emptySyncProgress(),
      syncWarning: null,
      error: null,
      progress: hadExistingGames ? 10 : 0,
      progressText: '正在更新核心游戏库...',
      performanceMetrics: emptyMetrics()
    })

    try {
      const [SteamAPI, Cache] = await Promise.all([
        import('@/services/steam-api'),
        import('@/services/cache')
      ])
      SteamAPI.resetSteamRequestMetrics()

      if (!hadExistingGames) {
        const snapshot = await Cache.getLibrarySnapshot(rawSteamId)
        if (snapshot && isCurrent(runId, controller.signal)) {
          const games = await restoreSnapshot(snapshot, Cache)
          if (isCurrent(runId, controller.signal)) {
            loadedSteamId = snapshot.steamId
            set({
              games,
              playerSummary: snapshot.playerSummary,
              lastUpdated: snapshot.cachedAt,
              loading: false,
              progress: 10,
              progressText: '已恢复本地快照，正在后台校验...',
              performanceMetrics: { ...get().performanceMetrics, snapshotReadyMs: elapsed(startedAt) }
            })
          }
        }
      }

      // 将自定义 URL 或 STEAM_0:X:Y 解析为 17 位 SteamID64
      let resolvedSteamId = rawSteamId
      if (!/^\d{17}$/.test(rawSteamId) && typeof SteamAPI.resolveSteamId === 'function') {
        resolvedSteamId = await SteamAPI.resolveSteamId(apiKey, rawSteamId, {
          signal: controller.signal,
          priority: 'high'
        })
        if (!isCurrent(runId, controller.signal)) return
        if (resolvedSteamId !== rawSteamId && get().games.length === 0) {
          const resolvedSnapshot = await Cache.getLibrarySnapshot(resolvedSteamId)
          if (resolvedSnapshot && isCurrent(runId, controller.signal)) {
            const restored = await restoreSnapshot(resolvedSnapshot, Cache)
            if (isCurrent(runId, controller.signal)) {
              loadedSteamId = resolvedSnapshot.steamId
              set({
                games: restored,
                playerSummary: resolvedSnapshot.playerSummary,
                lastUpdated: resolvedSnapshot.cachedAt,
                loading: false,
                progress: 10,
                progressText: '已恢复本地快照，正在后台校验...',
                performanceMetrics: { ...get().performanceMetrics, snapshotReadyMs: elapsed(startedAt) }
              })
            }
          }
        }
      }

      const [summaryResult, gamesResult] = await Promise.allSettled([
        SteamAPI.getPlayerSummaries(apiKey, [resolvedSteamId], { signal: controller.signal, priority: 'high' }),
        SteamAPI.getOwnedGames(apiKey, resolvedSteamId, true, true, { signal: controller.signal, priority: 'high' })
      ])
      if (!isCurrent(runId, controller.signal)) return

      if (gamesResult.status === 'rejected') {
        const error = classifyError(gamesResult.reason)
        if (get().games.length > 0) {
          set({ loading: false, syncing: false, syncStage: 'complete', syncWarning: error, progressText: '核心数据更新失败，继续使用本地快照' })
        } else {
          set({ loading: false, syncing: false, syncStage: 'complete', error, progress: 0, progressText: '' })
        }
        return
      }

      if (gamesResult.value.length === 0) {
        const error = createLibraryError('game_details_private')
        if (get().games.length > 0) {
          set({ loading: false, syncing: false, syncStage: 'complete', syncWarning: error })
        } else {
          set({ loading: false, syncing: false, syncStage: 'complete', error })
        }
        return
      }

      const summary = summaryResult.status === 'fulfilled' ? summaryResult.value[0] || null : get().playerSummary
      const sameAccountExisting = (loadedSteamId === null || loadedSteamId === resolvedSteamId) ? get().games : []
      const games = mergeCoreWithExisting(gamesResult.value, sameAccountExisting)
      loadedSteamId = resolvedSteamId
      set({
        games,
        playerSummary: summary,
        loading: false,
        progress: 30,
        progressText: `已获取 ${games.length} 款游戏，正在后台补全资料...`,
        performanceMetrics: { ...get().performanceMetrics, coreReadyMs: elapsed(startedAt) }
      })

      // 自动检查游戏计划是否达标
      const { checkCompletion } = usePlanStore.getState()
      for (const game of games) {
        checkCompletion(game.appId, game.playtimeForever)
      }

      const saved = await Cache.saveLibrarySnapshot({
        steamId: resolvedSteamId,
        playerSummary: summary,
        games: games.map(gameToCore)
      })
      if (!isCurrent(runId, controller.signal)) return
      set({ lastUpdated: saved.cachedAt })

      activeSyncPromise = runExtensionSync(
        runId,
        controller.signal,
        startedAt,
        apiKey,
        resolvedSteamId,
        SteamAPI,
        Cache,
        set,
        get
      ).catch(error => {
        if (!isCurrent(runId, controller.signal)) return
        set({
          loading: false,
          syncing: false,
          syncStage: 'complete',
          syncWarning: classifyError(error),
          progressText: '部分资料更新失败，可稍后重试'
        })
      })
    } catch (error) {
      if (!isCurrent(runId, controller.signal)) return
      const stateError = classifyError(error)
      if (get().games.length > 0) {
        set({ loading: false, syncing: false, syncStage: 'complete', syncWarning: stateError })
      } else {
        set({ loading: false, syncing: false, syncStage: 'complete', error: stateError })
      }
    }
  },

  refreshLibrary: async () => {
    set({ syncWarning: null })
    await get().loadLibrary()
  },

  clearLibrary: () => {
    activeController?.abort()
    activeController = null
    activeRunId += 1
    activeSyncPromise = null
    loadedSteamId = null
    set({
      games: [],
      playerSummary: null,
      lastUpdated: null,
      loading: false,
      syncing: false,
      syncStage: 'idle',
      syncProgress: emptySyncProgress(),
      syncWarning: null,
      error: null,
      progress: 0,
      progressText: '',
      performanceMetrics: emptyMetrics()
    })
  }
}))
