import { describe, expect, it } from 'vitest'
import { createSyncPerformanceLibrary } from './fixtures'

describe('同步性能夹具', () => {
  it('提供 150 款脱敏游戏及活跃、缺失和无社区统计场景', () => {
    const games = createSyncPerformanceLibrary()
    expect(games).toHaveLength(150)
    expect(games.filter(game => game.playtime2Weeks > 0)).toHaveLength(10)
    expect(games.some(game => game.tags.length === 0)).toBe(true)
    expect(games.some(game => game.communityVisibleStats === false)).toBe(true)
    expect(JSON.stringify(games)).not.toMatch(/\b\d{17}\b/)
  })
})
