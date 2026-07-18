import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '@/test/fixtures'

const game = createGame({ appId: 42, name: '成就测试' })

vi.mock('@/services/steam-api', () => ({
  checkNetworkConnectivity: vi.fn().mockResolvedValue({ reachable: true }),
  getPlayerSummaries: vi.fn().mockResolvedValue([{
    steamId: 'mock-id',
    personaName: '测试玩家',
    profileUrl: '',
    avatar: '',
    avatarMedium: '',
    avatarFull: '',
    personaState: 1
  }]),
  getOwnedGames: vi.fn().mockResolvedValue([game]),
  getStoreAppDetails: vi.fn().mockResolvedValue(null),
  getPlayerAchievements: vi.fn().mockResolvedValue({
    total: 1,
    unlocked: 1,
    achievements: []
  }),
  resetNetworkCheck: vi.fn()
}))

vi.mock('@/services/cache', () => ({
  getCachedGameMeta: vi.fn().mockResolvedValue({
    appId: 42,
    coverUrl: game.coverUrl,
    headerImage: game.headerImage,
    tags: game.tags,
    categories: [],
    cachedAt: Date.now()
  }),
  cacheGameMeta: vi.fn(),
  getCachedAchievements: vi.fn().mockResolvedValue(null),
  cacheAchievements: vi.fn()
}))

import { useLibraryStore } from './library-store'
import { useSettingsStore } from './settings-store'

describe('游戏库状态', () => {
  beforeEach(() => {
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: 'mock-id', isConfigured: true })
    useLibraryStore.getState().clearLibrary()
  })

  it('成就更新后创建新的游戏数组引用', async () => {
    const references: unknown[][] = []
    const unsubscribe = useLibraryStore.subscribe((state) => {
      if (state.games.length > 0) references.push(state.games)
    })

    await useLibraryStore.getState().loadLibrary()
    unsubscribe()

    expect(references.length).toBeGreaterThanOrEqual(2)
    expect(references.at(-1)).not.toBe(references.at(-2))
    expect(useLibraryStore.getState().games[0].achievements?.unlocked).toBe(1)
  })
})
