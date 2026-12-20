import { describe, expect, it } from 'vitest'
import { analyzePersona } from './persona'
import { createGame } from '@/test/fixtures'

describe('玩家画像分析', () => {
  it('使用真实游玩时长而非标签估算值计算习惯，未加载标签时不误判浅尝辄止', () => {
    const persona = analyzePersona([
      createGame({ appId: 1, playtimeForever: 18000, tags: [] }), // 300 小时
      createGame({ appId: 2, playtimeForever: 12000, tags: [] })  // 200 小时
    ])

    expect(persona.habits).toContain('深度沉浸者，对钟爱的游戏投入大量时间')
    expect(persona.habits).not.toContain('浅尝辄止，喜欢尝试新游戏但不深入')
    expect(persona.description).not.toContain('**品味关键词**：\n')
  })

  it('大型多人在线标签可正常计入社交维度，主次类型不重复', () => {
    const persona = analyzePersona([
      createGame({ appId: 1, playtimeForever: 12000, tags: ['大型多人在线'] })
    ])

    expect(persona.dimensions.social).toBeGreaterThan(0)
    expect(persona.primaryType).not.toBe(persona.secondaryType)
  })

  it('成就完成度计入成就猎人评分与收藏维度', () => {
    const persona = analyzePersona([
      createGame({
        appId: 1,
        playtimeForever: 3000,
        tags: ['动作'],
        achievements: { total: 50, unlocked: 50, achievements: [] }
      }),
      createGame({
        appId: 2,
        playtimeForever: 3000,
        tags: ['冒险'],
        achievements: { total: 40, unlocked: 40, achievements: [] }
      })
    ])

    expect(persona.typeScores.completionist).toBeGreaterThan(0)
    expect(persona.dimensions.collection).toBeGreaterThan(0)
  })

  it('高时长老玩家雷达维度保持区分度，不会全部饱和为 100', () => {
    const persona = analyzePersona([
      createGame({ appId: 1, playtimeForever: 120000, tags: ['角色扮演', '动作'] }), // 2000h
      createGame({ appId: 2, playtimeForever: 6000, tags: ['休闲'] })               // 100h
    ])

    expect(persona.dimensions.exploration).toBeGreaterThan(persona.dimensions.casual)
    expect(persona.dimensions.casual).toBeLessThan(100)
  })

  it('深度分析正确计算代表作集中度、中位数、五档深度分布与账号资历', () => {
    const nowMs = new Date(2026, 6, 1, 12, 0, 0).getTime()
    const fiveYearsAgoSec = Math.floor((nowMs - 5 * 365.25 * 86400 * 1000) / 1000)
    const games = [
      createGame({ appId: 1, name: '本命神作', playtimeForever: 12000, playtimeWindows: 10000, playtimeLinux: 2000, tags: ['角色扮演'] }), // 200h
      createGame({ appId: 2, name: '主力作品', playtimeForever: 2400, playtimeWindows: 2400, tags: ['策略'] }), // 40h
      createGame({ appId: 3, name: '中度体验', playtimeForever: 360, playtimeWindows: 360, tags: ['独立'] }),  // 6h
      createGame({ appId: 4, name: '浅尝作品', playtimeForever: 60, playtimeWindows: 60, tags: ['动作'] }),    // 1h
      createGame({ appId: 5, name: '积灰作品', playtimeForever: 0, playtimeWindows: 0, tags: ['冒险'] })       // 0h
    ]

    const persona = analyzePersona(
      games,
      {
        steamId: '76561198000000000',
        personaName: '老兵',
        profileUrl: '',
        avatar: '',
        avatarMedium: '',
        avatarFull: '',
        personaState: 1,
        timeCreated: fiveYearsAgoSec
      },
      nowMs
    )

    expect(persona.deep.activationRate).toBe(80)
    expect(persona.deep.engagedRate).toBe(60)
    expect(persona.deep.medianHours).toBe(23) // (6 + 40) / 2
    expect(persona.deep.focusStyleLabel).toBe('单核专精型')
    expect(persona.deep.signatureGames[0]).toMatchObject({ name: '本命神作', hours: 200 })
    expect(persona.deep.top1SharePercent).toBeGreaterThan(80)
    expect(persona.deep.depthTiers.reduce((s, t) => s + t.count, 0)).toBe(5)
    expect(persona.deep.accountYears).toBe(5)
    expect(persona.deep.platforms.map((p) => p.name)).toEqual(['Windows', 'Linux'])
    expect(persona.deep.dimensionInsights).toHaveLength(6)
  })

  it('近期动态可识别口味迁移、开荒新坑与重温老友', () => {
    const nowMs = new Date(2026, 6, 1, 12, 0, 0).getTime()
    const nowSec = Math.floor(nowMs / 1000)
    const games = [
      createGame({
        appId: 1,
        name: '老牌策略',
        playtimeForever: 18000,
        playtime2Weeks: 180, // 3h / 300h -> 重温老友
        rtimeLastPlayed: nowSec - 86400,
        tags: ['策略']
      }),
      createGame({
        appId: 2,
        name: '新坑动作',
        playtimeForever: 900,
        playtime2Weeks: 840, // 14h / 15h -> 开荒新坑，且主导近两周类型
        rtimeLastPlayed: nowSec - 3600,
        tags: ['动作']
      })
    ]

    const persona = analyzePersona(games, null, nowMs)
    expect(persona.deep.recentMomentum.tasteShiftLabel).toBe('口味迁移')
    expect(persona.deep.recentMomentum.allTimeTopTag).toBe('策略')
    expect(persona.deep.recentMomentum.recentTopTag).toBe('动作')
    expect(persona.deep.recentMomentum.newFocusGames).toContain('新坑动作')
    expect(persona.deep.recentMomentum.returningGames).toContain('老牌策略')
    expect(persona.deep.recentMomentum.activeLast30Days).toBe(2)
  })

  it('基于成就解锁时间戳识别深夜作息规律与周末占比', () => {
    // 构造 12 条本地时间凌晨 2 点（周六）解锁的成就记录
    const lateNightSat = Math.floor(new Date(2026, 5, 20, 2, 15, 0).getTime() / 1000) // 2026-06-20 周六 02:15
    const achievements = Array.from({ length: 12 }, (_, idx) => ({
      name: `ach_${idx}`,
      displayName: `成就 ${idx}`,
      description: '',
      icon: '',
      iconGray: '',
      achieved: true,
      unlockTime: lateNightSat + idx * 60
    }))

    const persona = analyzePersona([
      createGame({
        appId: 1,
        playtimeForever: 6000,
        tags: ['角色扮演'],
        achievements: { total: 12, unlocked: 12, achievements }
      })
    ])

    expect(persona.deep.mastery.styleLabel).toBe('完美主义成就猎人')
    expect(persona.deep.mastery.scheduleSampleCount).toBe(12)
    expect(persona.deep.mastery.scheduleLabel).toBe('深夜肝帝')
    expect(persona.deep.mastery.weekendSharePercent).toBe(100)
    expect(persona.deep.mastery.timeSlots.find((s) => s.key === 'lateNight')?.percentage).toBe(100)
  })
})
