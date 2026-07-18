import type { OwnedGame } from '@/types'

export function createGame(overrides: Partial<OwnedGame> = {}): OwnedGame {
  const appId = overrides.appId ?? 1
  return {
    appId,
    name: `测试游戏 ${appId}`,
    playtimeForever: 600,
    playtime2Weeks: 0,
    playtimeWindows: 600,
    playtimeMac: 0,
    playtimeLinux: 0,
    coverUrl: `https://example.com/${appId}/library_600x900_2x.jpg`,
    headerImage: `https://example.com/${appId}/header.jpg`,
    iconUrl: '',
    tags: ['动作'],
    ...overrides
  }
}

export function createLargeLibrary(count = 1000): OwnedGame[] {
  return Array.from({ length: count }, (_, index) => createGame({
    appId: index + 1,
    name: `性能测试游戏 ${String(index + 1).padStart(4, '0')}`,
    playtimeForever: (index + 1) * 17,
    playtime2Weeks: index % 9 === 0 ? 120 : 0,
    tags: index % 2 === 0 ? ['动作', '独立'] : ['策略', '模拟']
  }))
}

/** 同步性能测试使用的 150 款脱敏游戏夹具。 */
export function createSyncPerformanceLibrary(count = 150): OwnedGame[] {
  return Array.from({ length: count }, (_, index) => createGame({
    appId: index + 1,
    name: `同步测试游戏 ${String(index + 1).padStart(3, '0')}`,
    playtimeForever: index < 50 ? (50 - index) * 120 : 0,
    playtime2Weeks: index < 10 ? 60 : 0,
    rtimeLastPlayed: index < 20 ? 2_000_000_000 - index : 0,
    communityVisibleStats: index % 7 !== 0,
    tags: index % 5 === 0 ? [] : ['动作']
  }))
}
