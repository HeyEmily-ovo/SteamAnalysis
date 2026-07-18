import { create } from 'zustand'
import type { OwnedGame, PlayerSummary, GameAchievementInfo, LibraryErrorCode, LibraryErrorState } from '@/types'
import { useSettingsStore } from './settings-store'

/** 批量获取的并发数控制 */
const CONCURRENCY = 3

interface LibraryState {
  /** 加载状态 */
  loading: boolean
  error: LibraryErrorState | null
  /** 玩家基本信息 */
  playerSummary: PlayerSummary | null
  /** 游戏列表 */
  games: OwnedGame[]
  /** 上次更新时间 */
  lastUpdated: number | null
  /** 加载进度（0-100） */
  progress: number
  /** 进度描述文字 */
  progressText: string

  /** 加载游戏库 */
  loadLibrary: () => Promise<void>
  /** 刷新游戏库 */
  refreshLibrary: () => Promise<void>
  /** 清空游戏库 */
  clearLibrary: () => void
}

function createLibraryError(code: LibraryErrorCode, message?: string): LibraryErrorState {
  return { code, message }
}

export const useLibraryStore = create<LibraryState>()((set, get) => ({
  loading: false,
  error: null,
  playerSummary: null,
  games: [],
  lastUpdated: null,
  progress: 0,
  progressText: '',

  loadLibrary: async () => {
    const { apiKey, steamId } = useSettingsStore.getState()
    if (!apiKey || !steamId) {
      set({ error: createLibraryError('not_configured', '请先在设置中配置 Steam API Key 和 SteamID') })
      return
    }

    set({ loading: true, error: null, progress: 0, progressText: '正在检测网络连接...' })

    try {
      const [SteamAPI, Cache, { translateTags }] = await Promise.all([
        import('@/services/steam-api'),
        import('@/services/cache'),
        import('@/utils/tags-zh')
      ])

      // === 网络连通性预检 ===
      const netCheck = await SteamAPI.checkNetworkConnectivity()
      if (!netCheck.reachable) {
        set({
          loading: false,
          error: createLibraryError('network_error'),
          progress: 0,
          progressText: ''
        })
        return
      }

      // 1. 获取玩家信息
      set({ progressText: '正在获取玩家信息...' })
      const [summary] = await SteamAPI.getPlayerSummaries(apiKey, [steamId])
      set({ playerSummary: summary, progress: 10, progressText: '正在获取游戏列表...' })

      // 2. 获取游戏列表
      const games = await SteamAPI.getOwnedGames(apiKey, steamId)

      // 检测隐私设置问题
      if (games.length === 0) {
        set({
          loading: false,
          error: createLibraryError('game_details_private'),
          progress: 0,
          progressText: ''
        })
        return
      }

      set({ progress: 30, progressText: `已获取 ${games.length} 个游戏，正在加载详情...` })

      // 3. 批量获取游戏封面和标签（使用缓存 + 错误容忍）
      const total = games.length
      const enriched: OwnedGame[] = []

      // 分批处理，单批失败不中断整体
      for (let i = 0; i < games.length; i += CONCURRENCY) {
        const batch = games.slice(i, i + CONCURRENCY)
        const batchResults = await Promise.allSettled(
          batch.map(async (game) => {
            let meta = await Cache.getCachedGameMeta(game.appId)
            if (!meta) {
              const storeData = await SteamAPI.getStoreAppDetails(game.appId)
              if (storeData) {
                await Cache.cacheGameMeta(game.appId, {
                  coverUrl: storeData.coverUrl,
                  tags: storeData.tags,
                  genres: storeData.genres,
                  categories: storeData.categories,
                  headerImage: storeData.headerImage
                })
                meta = {
                  appId: game.appId,
                  ...storeData,
                  cachedAt: Date.now()
                }
              }
            }
            return {
              ...game,
              // 封面 URL：使用 library_600x900_2x.jpg（1200×1800 高分辨率）
              // 不降级到 iconUrl（32×32），小图标放大后极度模糊
              coverUrl: meta?.coverUrl || '',
              headerImage: meta?.headerImage,
              // 从缓存读取时再次翻译标签（纵深防御：缓存中可能有旧版未翻译的俄语等标签）
              tags: meta?.tags ? translateTags(meta.tags) : [],
              categories: meta?.categories ? translateTags(meta.categories) : []
            }
          })
        )

        // 即使单个游戏 fail 也不丢数据，使用原始数据
        for (const result of batchResults) {
          if (result.status === 'fulfilled') {
            enriched.push(result.value)
          }
        }

        const percent = 30 + Math.floor(((i + batch.length) / total) * 50)
        set({
          progress: percent,
          progressText: `加载游戏详情中... ${Math.min(i + CONCURRENCY, total)} / ${total}`
        })
      }

      // 4. 按游玩时长排序
      enriched.sort((a, b) => b.playtimeForever - a.playtimeForever)

      // 先 set 一次让 UI 展示游戏列表，成就后续加载
      set({
        games: [...enriched],
        progress: 80,
        progressText: '正在加载成就数据...',
      })

      // 5. 加载成就数据（仅 Top 50 游戏，避免 API 过载）
      const topGames = enriched.slice(0, 50)
      let achievementLoaded = 0
      await Promise.allSettled(
        topGames.map(async (game) => {
          // 优先从缓存读取成就
          let achievements = await Cache.getCachedAchievements(game.appId) as GameAchievementInfo | null
          if (!achievements) {
            achievements = await SteamAPI.getPlayerAchievements(apiKey, steamId, game.appId)
            if (achievements) {
              await Cache.cacheAchievements(game.appId, achievements)
            }
          }
          if (achievements) {
            game.achievements = achievements
            achievementLoaded++
          }
          return game
        })
      )

      // 关键：创建新数组引用触发 Zustand/React 重渲染
      // enriched 数组中的 game 对象已原地更新了 achievements，但需要新引用通知状态变更
      set({
        games: [...enriched],
        progress: 100,
        progressText: `加载完成！${achievementLoaded > 0 ? ` 已加载 ${achievementLoaded} 款游戏成就` : ''}`,
        lastUpdated: Date.now(),
        loading: false
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : '加载游戏库失败'

      // 精细分类错误类型，给 UI 层提供准确的状态码
      if (message === 'network_unreachable') {
        set({ error: createLibraryError('network_error', message), loading: false })
      } else if (message.includes('timeout') || message.includes('超时')) {
        set({ error: createLibraryError('timeout_error', message), loading: false })
      } else if (message.includes('403') || message.includes('拒绝')) {
        set({ error: createLibraryError('forbidden_error', message), loading: false })
      } else if (message.includes('429') || message.includes('频繁')) {
        set({ error: createLibraryError('rate_limit_error', message), loading: false })
      } else if (message.includes('500') || message.includes('Steam 服务器')) {
        set({ error: createLibraryError('server_error', message), loading: false })
      } else if (message.includes('Failed to fetch') || message.includes('NetworkError')) {
        set({ error: createLibraryError('network_error', message), loading: false })
      } else {
        set({ error: createLibraryError('unknown_error', message), loading: false })
      }
    }
  },

  refreshLibrary: async () => {
    // 刷新时重置网络检查，以适应用户可能切换了网络/代理
    const SteamAPI = await import('@/services/steam-api')
    SteamAPI.resetNetworkCheck()
    set({ games: [], playerSummary: null, lastUpdated: null })
    await get().loadLibrary()
  },

  clearLibrary: () => {
    set({
      games: [],
      playerSummary: null,
      lastUpdated: null,
      error: null,
      progress: 0,
      progressText: ''
    })
  }
}))
