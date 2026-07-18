import { describe, expect, it } from 'vitest'
import { analyzePersona } from './persona'
import { buildGameplayTagStats, buildPlaytimeDistribution } from './statistics'
import { createGame } from '@/test/fixtures'

describe('统计规则', () => {
  it('直接使用分钟划分时长边界', () => {
    const games = [0, 1, 599, 600, 2999, 3000, 5999, 6000, 29999, 30000]
      .map((playtimeForever, index) => createGame({ appId: index + 1, playtimeForever }))

    expect(buildPlaytimeDistribution(games).map((item) => item.count))
      .toEqual([1, 2, 2, 2, 2, 1])
  })

  it('玩法统计排除平台、商业模式和内容分级标签', () => {
    const games = [
      createGame({
        playtimeForever: 600,
        tags: ['策略', 'Steam 成就', '免费游玩', '暴力', '工具']
      })
    ]

    expect(buildGameplayTagStats(games)).toEqual([{ name: '策略', hours: 10 }])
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
