import { describe, expect, it } from 'vitest'
import { analyzePersona } from './persona'
import { buildAchievementDistribution, buildGameplayTagStats, buildPlaytimeDistribution } from './statistics'
import { createGame } from '@/test/fixtures'

describe('统计规则', () => {
  it('直接使用分钟划分时长边界', () => {
    const games = [0, 1, 599, 600, 2999, 3000, 5999, 6000, 29999, 30000]
      .map((playtimeForever, index) => createGame({ appId: index + 1, playtimeForever }))

    expect(buildPlaytimeDistribution(games).map((item) => item.count))
      .toEqual([1, 2, 2, 2, 2, 1])
  })

  it('玩法统计排除平台、商业模式和内容分级标签，保留大型多人在线', () => {
    const games = [
      createGame({
        playtimeForever: 600,
        tags: ['策略', '大型多人在线', 'Steam 成就', '免费游玩', '暴力', '工具']
      })
    ]

    expect(buildGameplayTagStats(games)).toEqual([
      { name: '策略', hours: 10 },
      { name: '大型多人在线', hours: 10 }
    ])
  })

  it('成就分布仅统计含成就游戏且边界 25%/50%/75% 不重复计数', () => {
    const games = [
      createGame({ appId: 1, achievements: undefined }),
      createGame({ appId: 2, achievements: { total: 0, unlocked: 0, achievements: [] } }),
      createGame({ appId: 3, achievements: { total: 100, unlocked: 0, achievements: [] } }),
      createGame({ appId: 4, achievements: { total: 100, unlocked: 25, achievements: [] } }),
      createGame({ appId: 5, achievements: { total: 100, unlocked: 50, achievements: [] } }),
      createGame({ appId: 6, achievements: { total: 100, unlocked: 75, achievements: [] } }),
      createGame({ appId: 7, achievements: { total: 100, unlocked: 100, achievements: [] } })
    ]

    const dist = buildAchievementDistribution(games)
    expect(dist).toEqual([
      { name: '0%', value: 1 },
      { name: '1-25%', value: 1 },
      { name: '26-50%', value: 1 },
      { name: '51-75%', value: 1 },
      { name: '100%', value: 1 }
    ])
    expect(dist.reduce((sum, item) => sum + item.value, 0)).toBe(5)
  })

  it('玩家画像只使用玩法标签', () => {
    const persona = analyzePersona([
      createGame({
        playtimeForever: 6000,
        tags: ['策略', 'Steam 成就', '抢先体验']
      })
    ])

    expect(persona.topTags.map((tag) => tag.name)).toEqual(['策略'])
    expect(persona.primaryType).toBe('strategyMaster')
  })
})
