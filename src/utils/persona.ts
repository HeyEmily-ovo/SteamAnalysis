/**
 * 玩家画像分析算法
 * 基于游戏标签和游玩时长判断玩家类型
 */
import type {
  PlayerType,
  PersonaDeepAnalysis,
  PersonaDepthTier,
  PersonaDimensionInsight,
  PersonaDimensions,
  PersonaMasteryProfile,
  PersonaRecentMomentum,
  PersonaSignatureGame,
  OwnedGame,
  PlayerPersona,
  PlayerSummary
} from '@/types'
import { PLAYER_TYPE_DESCRIPTIONS } from '@/types'
import { isGameplayTag } from './gameplay-tags'

/** 标签到玩家类型的映射权重（中文标签） */
const TAG_TYPE_MAP: Record<string, Partial<Record<PlayerType, number>>> = {
  // FPS / 射击类
  'FPS': { fpsSpecialist: 3, competitiveGamer: 2, hardcore: 1 },
  '射击': { fpsSpecialist: 3, competitiveGamer: 2, hardcore: 1 },
  '第一人称射击': { fpsSpecialist: 3, competitiveGamer: 2 },
  '第三人称射击': { fpsSpecialist: 2, competitiveGamer: 2 },
  '第三人称': { fpsSpecialist: 1 },
  '第一人称': { fpsSpecialist: 1 },
  '英雄射击': { fpsSpecialist: 2, competitiveGamer: 2 },
  '刷宝射击': { fpsSpecialist: 1, rpgEnthusiast: 2 },
  '竞技场射击': { fpsSpecialist: 2, competitiveGamer: 2 },
  '双摇杆射击': { fpsSpecialist: 1 },
  '战术': { strategyMaster: 3, hardcore: 2 },
  '军事': { fpsSpecialist: 2, strategyMaster: 1 },

  // 竞技 / 多人
  '竞技': { competitiveGamer: 3, hardcore: 2 },
  '多人': { socialGamer: 3, competitiveGamer: 1 },
  'PvP': { competitiveGamer: 3, socialGamer: 1 },
  'PvE': { socialGamer: 1 },
  '合作': { socialGamer: 2 },
  '在线合作': { socialGamer: 2 },
  '本地合作': { socialGamer: 2 },
  '在线对战': { competitiveGamer: 3, socialGamer: 1 },
  '大型多人在线': { socialGamer: 3, hardcore: 3 },
  'MOBA': { competitiveGamer: 3, socialGamer: 2 },
  '大逃杀': { competitiveGamer: 2, fpsSpecialist: 2 },
  '撤离射击': { competitiveGamer: 2, fpsSpecialist: 1 },
  '跨平台多人': { socialGamer: 1 },

  // RPG
  'RPG': { rpgEnthusiast: 3, storyDriven: 1 },
  '角色扮演': { rpgEnthusiast: 3, storyDriven: 1 },
  '日系角色扮演': { rpgEnthusiast: 3, storyDriven: 2 },
  'JRPG': { rpgEnthusiast: 3, storyDriven: 2 },
  '动作角色扮演': { rpgEnthusiast: 2, hardcore: 1 },
  'ARPG': { rpgEnthusiast: 2, hardcore: 1 },
  'CRPG': { rpgEnthusiast: 3, storyDriven: 2 },
  '回合制': { rpgEnthusiast: 2, strategyMaster: 2 },
  '回合制战斗': { rpgEnthusiast: 2, strategyMaster: 1 },
  '地牢探险': { rpgEnthusiast: 2, hardcore: 1 },
  '类Rogue': { rpgEnthusiast: 2, hardcore: 2 },
  '轻度Rogue': { rpgEnthusiast: 1, hardcore: 1 },
  '类魂': { hardcore: 3, rpgEnthusiast: 1 },
  '战利品': { rpgEnthusiast: 2 },
  '队伍角色扮演': { rpgEnthusiast: 2, strategyMaster: 1 },
  '职业系统': { rpgEnthusiast: 1 },

  // 策略
  '策略': { strategyMaster: 3, hardcore: 1 },
  '即时战略': { strategyMaster: 3, hardcore: 2 },
  'RTS': { strategyMaster: 3, hardcore: 2 },
  '回合制策略': { strategyMaster: 3 },
  '回合制战术': { strategyMaster: 3 },
  '4X': { strategyMaster: 3, hardcore: 2 },
  '城市建造': { strategyMaster: 2, sandboxCreator: 2 },
  '大战略': { strategyMaster: 3, hardcore: 2 },
  '塔防': { strategyMaster: 2, casual: 1 },
  '兵棋': { strategyMaster: 3, hardcore: 1 },
  '殖民地模拟': { strategyMaster: 2, sandboxCreator: 2 },
  '资源管理': { strategyMaster: 2, sandboxCreator: 1 },

  // 剧情 / 冒险
  '冒险': { storyDriven: 2, varietyGamer: 1 },
  '动作冒险': { storyDriven: 1, varietyGamer: 1 },
  '动作': { hardcore: 1, varietyGamer: 1 },
  '剧情丰富': { storyDriven: 3 },
  '互动小说': { storyDriven: 3, casual: 1 },
  '视觉小说': { storyDriven: 3, casual: 2 },
  '选择取向': { storyDriven: 3 },
  '多结局': { storyDriven: 2 },
  '悬疑': { storyDriven: 2 },
  '恐怖': { storyDriven: 2, hardcore: 1 },
  '生存恐怖': { storyDriven: 1, hardcore: 2 },
  '心理恐怖': { storyDriven: 2, hardcore: 1 },
  '感人': { storyDriven: 2 },
  '世界观丰富': { storyDriven: 2 },
  '电影化': { storyDriven: 1 },
  '侦探': { storyDriven: 2, strategyMaster: 1 },
  '步行模拟': { storyDriven: 2, casual: 2 },
  '旁白': { storyDriven: 2 },
  '文字': { storyDriven: 1, casual: 1 },

  // 独立游戏
  '独立': { indieLover: 3 },
  '像素': { indieLover: 2, varietyGamer: 1 },
  '手绘': { indieLover: 2 },
  '风格化': { indieLover: 1 },
  '氛围': { indieLover: 2, storyDriven: 1 },
  '卡通': { indieLover: 1, casual: 1 },
  '动漫': { indieLover: 1, storyDriven: 1 },
  '多彩': { indieLover: 1, casual: 1 },

  // 模拟 / 沙盒
  '模拟': { sandboxCreator: 2, casual: 2 },
  '沙盒': { sandboxCreator: 3 },
  '开放世界': { sandboxCreator: 2, rpgEnthusiast: 2, hardcore: 1 },
  '生存': { sandboxCreator: 2, hardcore: 2 },
  '建造': { sandboxCreator: 3, strategyMaster: 1 },
  '基地建设': { sandboxCreator: 3, strategyMaster: 1 },
  '农场模拟': { sandboxCreator: 1, casual: 3 },
  '生活模拟': { casual: 3, sandboxCreator: 1 },
  '自动化': { sandboxCreator: 2, strategyMaster: 2 },
  '沉浸式模拟': { sandboxCreator: 2, storyDriven: 1 },
  '制作': { sandboxCreator: 1, casual: 1 },

  // 休闲
  '休闲': { casual: 3 },
  '放松': { casual: 3 },
  '温馨': { casual: 3 },
  '可爱': { casual: 2, indieLover: 1 },
  '解谜': { casual: 2, strategyMaster: 1 },
  '平台': { casual: 2, varietyGamer: 1 },
  '横版': { casual: 2, varietyGamer: 1 },
  '音乐': { casual: 2, varietyGamer: 1 },
  '节奏': { casual: 2, varietyGamer: 1 },
  '点击': { casual: 2 },
  '放置': { casual: 3 },
  '钓鱼': { casual: 2 },
  '烹饪': { casual: 2 },
  '恋爱模拟': { casual: 2, storyDriven: 2 },
  '小游戏': { casual: 2 },

  // 动作 / 硬核
  '困难': { hardcore: 3 },
  '快节奏': { hardcore: 1, competitiveGamer: 1 },
  '格斗': { competitiveGamer: 3, hardcore: 2 },
  '砍杀': { hardcore: 2, rpgEnthusiast: 1 },
  '清版动作': { hardcore: 1 },
  '弹幕地狱': { hardcore: 2 },
  '永久死亡': { hardcore: 2 },
  '潜行': { hardcore: 1, strategyMaster: 1 },

  // 体育 / 竞速
  '体育': { competitiveGamer: 2, casual: 2 },
  '竞速': { competitiveGamer: 2, casual: 2 },
  '足球': { competitiveGamer: 2, socialGamer: 2 },
  '篮球': { competitiveGamer: 2, socialGamer: 2 },
  '驾驶': { casual: 1, competitiveGamer: 1 },
  '飞行': { casual: 1 },

  // 科幻 / 奇幻
  '科幻': { storyDriven: 1, varietyGamer: 1 },
  '太空': { rpgEnthusiast: 1, sandboxCreator: 1 },
  '奇幻': { rpgEnthusiast: 2, storyDriven: 1 },
  '赛博朋克': { rpgEnthusiast: 1, storyDriven: 1 },
  '黑暗奇幻': { rpgEnthusiast: 1, hardcore: 1 },
  '中世纪': { rpgEnthusiast: 1, strategyMaster: 1 },
  '后末日': { sandboxCreator: 1, hardcore: 1 },
  '克苏鲁': { storyDriven: 1, hardcore: 1 },

  // 卡牌 / 桌游
  '卡牌': { strategyMaster: 2, casual: 1 },
  '卡牌构筑': { strategyMaster: 3, hardcore: 1 },
  '桌游': { strategyMaster: 1, socialGamer: 1 },
  '集换式卡牌': { strategyMaster: 2, competitiveGamer: 1 },

  // 其他
  '探索': { varietyGamer: 1, rpgEnthusiast: 1 },
  '收集': { completionist: 3, casual: 1 },
  '类银河战士恶魔城': { hardcore: 1, rpgEnthusiast: 1 },
  '非线性': { varietyGamer: 1 },
  '角色自定义': { rpgEnthusiast: 1, sandboxCreator: 1 },
  '物品管理': { rpgEnthusiast: 1, hardcore: 1 },
  '支持MOD': { sandboxCreator: 2, hardcore: 1 },
  '女主角': { storyDriven: 1 },
  '跑酷': { hardcore: 1, casual: 1 },
  'VR 支持': { hardcore: 1, sandboxCreator: 1 },
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function calcMedian(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return round1(raw)
}

/**
 * 分析玩家画像（基础类型 + 深度行为结构分析）
 */
export function analyzePersona(
  games: OwnedGame[],
  playerSummary?: PlayerSummary | null,
  nowMs = Date.now()
): PlayerPersona {
  // 1. 按纯游戏玩法标签聚合时长与款数
  const tagHours: Record<string, number> = {}
  const tagCount: Record<string, number> = {}

  for (const game of games) {
    const hours = game.playtimeForever / 60
    if (hours <= 0) continue

    for (const tag of game.tags) {
      // 跳过非游戏玩法标签
      if (!isGameplayTag(tag)) continue
      tagHours[tag] = (tagHours[tag] || 0) + hours
      tagCount[tag] = (tagCount[tag] || 0) + 1
    }
  }

  // 2. 计算各类型得分
  const scores: Record<PlayerType, number> = {
    hardcore: 0,
    casual: 0,
    completionist: 0,
    indieLover: 0,
    socialGamer: 0,
    competitiveGamer: 0,
    rpgEnthusiast: 0,
    strategyMaster: 0,
    fpsSpecialist: 0,
    varietyGamer: 0,
    storyDriven: 0,
    sandboxCreator: 0
  }

  for (const [tag, hours] of Object.entries(tagHours)) {
    const weights = TAG_TYPE_MAP[tag]
    if (!weights) continue

    for (const [type, weight] of Object.entries(weights)) {
      scores[type as PlayerType] += hours * weight
    }
  }

  // 3. 基于真实游玩总时长、成就完成度与标签多样性调整
  const playedGames = games.filter(g => g.playtimeForever > 0)
  const actualTotalHours = playedGames.reduce((sum, g) => sum + g.playtimeForever / 60, 0)
  const uniqueGames = new Set(playedGames.map(g => g.appId)).size
  const uniqueTags = Object.keys(tagHours).length

  // 成就完成度纳入成就猎人（completionist）评分
  const gamesWithAch = games.filter(g => g.achievements && g.achievements.total > 0)
  let perfectGameCount = 0
  let totalAchRate = 0
  for (const game of gamesWithAch) {
    const rate = game.achievements!.unlocked / game.achievements!.total
    totalAchRate += rate
    if (game.achievements!.unlocked === game.achievements!.total) perfectGameCount += 1
  }
  const avgAchRate = gamesWithAch.length > 0 ? totalAchRate / gamesWithAch.length : 0
  scores.completionist += perfectGameCount * 120 + avgAchRate * gamesWithAch.length * 25

  // 杂食度：标签多样性
  scores.varietyGamer += uniqueTags * 10

  // 休闲度调整：游玩的非零时长游戏数较少
  if (uniqueGames > 0 && uniqueGames < 20) scores.casual += 50

  // 硬核度：基于真实游玩时长的平均每款游戏时长
  const avgHoursPerGame = uniqueGames > 0 ? actualTotalHours / uniqueGames : 0
  if (avgHoursPerGame > 50) scores.hardcore += avgHoursPerGame
  if (avgHoursPerGame > 100) scores.hardcore += avgHoursPerGame * 0.5

  // 4. 排序获取主要/次要类型（保证二者不重复）
  const sorted = Object.entries(scores)
    .sort(([, a], [, b]) => b - a)
    .filter(([, score]) => score > 0)

  const primaryType = (sorted[0]?.[0] || 'casual') as PlayerType
  const secondaryFallback: PlayerType = primaryType === 'varietyGamer' ? 'casual' : 'varietyGamer'
  const secondaryType = (sorted[1]?.[0] || secondaryFallback) as PlayerType

  // 5. 获取核心标签 Top 10
  const totalTagHours = Object.values(tagHours).reduce((a, b) => a + b, 0)
  const topTags = Object.entries(tagHours)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([name, hours]) => ({
      name,
      hours: Math.round(hours),
      count: tagCount[name] || 0,
      percentage: totalTagHours > 0 ? Math.round((hours / totalTagHours) * 1000) / 10 : 0
    }))

  // 6. 计算画像维度（对数归一化，避免老玩家全部拉满 100）
  const rawDimensions = {
    hardcore: scores.hardcore,
    social: scores.socialGamer,
    competitive: scores.competitiveGamer,
    exploration: scores.rpgEnthusiast + scores.storyDriven + scores.indieLover,
    casual: scores.casual,
    collection: scores.completionist + uniqueGames * 3
  }
  const scaleRef = Math.max(250, ...Object.values(rawDimensions))
  const dimensions: PersonaDimensions = {
    hardcore: normalizeScore(rawDimensions.hardcore, scaleRef),
    social: normalizeScore(rawDimensions.social, scaleRef),
    competitive: normalizeScore(rawDimensions.competitive, scaleRef),
    exploration: normalizeScore(rawDimensions.exploration, scaleRef),
    casual: normalizeScore(rawDimensions.casual, scaleRef),
    collection: normalizeScore(rawDimensions.collection, scaleRef)
  }

  // 7. 构建深度行为结构分析
  const deep = buildDeepAnalysis({
    games,
    playedGames,
    actualTotalHours,
    avgHoursPerGame,
    topTags,
    dimensions,
    playerSummary,
    nowMs
  })

  // 8. 生成游玩习惯特征
  const habits = generateHabits(games, avgHoursPerGame, uniqueGames, deep, nowMs)

  // 9. 生成数据驱动的深度形象解读
  const description = generateDescription(primaryType, secondaryType, topTags, habits, games, deep)

  return {
    primaryType,
    secondaryType,
    typeScores: scores,
    topTags,
    dimensions,
    deep,
    description,
    habits
  }
}

function normalizeScore(score: number, scaleRef: number): number {
  if (score <= 0) return 0
  return Math.min(100, Math.round((Math.log1p(score) / Math.log1p(scaleRef)) * 100))
}

function buildDeepAnalysis(params: {
  games: OwnedGame[]
  playedGames: OwnedGame[]
  actualTotalHours: number
  avgHoursPerGame: number
  topTags: Array<{ name: string; hours: number; count: number; percentage: number }>
  dimensions: PersonaDimensions
  playerSummary?: PlayerSummary | null
  nowMs: number
}): PersonaDeepAnalysis {
  const { games, playedGames, actualTotalHours, avgHoursPerGame, topTags, dimensions, playerSummary, nowMs } = params
  const totalCount = games.length
  const activationRate = totalCount > 0 ? round1((playedGames.length / totalCount) * 100) : 0
  const engagedGames = playedGames.filter(g => g.playtimeForever >= 120)
  const engagedRate = totalCount > 0 ? round1((engagedGames.length / totalCount) * 100) : 0
  const medianHours = calcMedian(playedGames.map(g => g.playtimeForever / 60))
  const averageHours = round1(avgHoursPerGame)

  // Top 3 代表作与注意力集中度
  const sortedByPlaytime = [...playedGames].sort((a, b) => b.playtimeForever - a.playtimeForever)
  const top3 = sortedByPlaytime.slice(0, 3)
  const signatureGames: PersonaSignatureGame[] = top3.map(game => {
    const hours = round1(game.playtimeForever / 60)
    const sharePercent = actualTotalHours > 0 ? round1((hours / actualTotalHours) * 100) : 0
    const achievementRate = game.achievements && game.achievements.total > 0
      ? Math.round((game.achievements.unlocked / game.achievements.total) * 100)
      : null
    return {
      appId: game.appId,
      name: game.name,
      hours,
      sharePercent,
      achievementRate,
      coverUrl: game.coverUrl,
      headerImage: game.headerImage
    }
  })

  const top1SharePercent = signatureGames[0]?.sharePercent ?? 0
  const top3Minutes = top3.reduce((sum, g) => sum + g.playtimeForever, 0)
  const top3SharePercent = actualTotalHours > 0 ? round1((top3Minutes / 60 / actualTotalHours) * 100) : 0

  let focusStyleLabel = '尚待开荒'
  let focusStyleDetail = '还没有累计游玩时长，开始第一款游戏后会生成注意力结构。'
  if (playedGames.length > 0) {
    if (top1SharePercent >= 35 || top3SharePercent >= 65) {
      focusStyleLabel = '单核专精型'
      focusStyleDetail = `前 3 款游戏占据 ${top3SharePercent}% 的总时长，习惯把大量精力倾注在少数本命作品上。`
    } else if (top3SharePercent >= 35) {
      focusStyleLabel = '核心轮换型'
      focusStyleDetail = `前 3 款游戏占总时长的 ${top3SharePercent}%，既有长期常驻主力，也会持续体验新作品。`
    } else {
      focusStyleLabel = '广域探索型'
      focusStyleDetail = `前 3 款游戏仅占总时长的 ${top3SharePercent}%，时间均匀分布在大量不同作品中。`
    }
  }

  // 五档游玩深度分布
  const tierCounts = {
    unplayed: 0,
    brief: 0,
    moderate: 0,
    deep: 0,
    hallOfFame: 0
  }
  for (const game of games) {
    const m = game.playtimeForever
    if (m <= 0) tierCounts.unplayed += 1
    else if (m < 120) tierCounts.brief += 1
    else if (m < 1200) tierCounts.moderate += 1
    else if (m < 6000) tierCounts.deep += 1
    else tierCounts.hallOfFame += 1
  }
  const pct = (count: number): number => (totalCount > 0 ? round1((count / totalCount) * 100) : 0)
  const depthTiers: PersonaDepthTier[] = [
    { key: 'hallOfFame', label: '百小时殿堂', rangeHint: '100h+', count: tierCounts.hallOfFame, percentage: pct(tierCounts.hallOfFame) },
    { key: 'deep', label: '主力畅玩', rangeHint: '20-100h', count: tierCounts.deep, percentage: pct(tierCounts.deep) },
    { key: 'moderate', label: '中度投入', rangeHint: '2-20h', count: tierCounts.moderate, percentage: pct(tierCounts.moderate) },
    { key: 'brief', label: '浅尝体验', rangeHint: '< 2h', count: tierCounts.brief, percentage: pct(tierCounts.brief) },
    { key: 'unplayed', label: '积灰未启', rangeHint: '0h', count: tierCounts.unplayed, percentage: pct(tierCounts.unplayed) }
  ]

  // 账号服役年限
  let accountYears: number | null = null
  let hoursPerYear: number | null = null
  if (playerSummary?.timeCreated && playerSummary.timeCreated > 0) {
    const years = (nowMs / 1000 - playerSummary.timeCreated) / (365.25 * 86400)
    if (years >= 0.1) {
      accountYears = round1(years)
      hoursPerYear = Math.round(actualTotalHours / years)
    }
  }

  // 平台分布
  const winMinutes = playedGames.reduce((sum, g) => sum + Math.max(0, g.playtimeWindows || 0), 0)
  const macMinutes = playedGames.reduce((sum, g) => sum + Math.max(0, g.playtimeMac || 0), 0)
  const linuxMinutes = playedGames.reduce((sum, g) => sum + Math.max(0, g.playtimeLinux || 0), 0)
  const platformTotal = winMinutes + macMinutes + linuxMinutes
  const platforms: PersonaDeepAnalysis['platforms'] = platformTotal > 0
    ? ([
      { name: 'Windows' as const, minutes: winMinutes },
      { name: 'macOS' as const, minutes: macMinutes },
      { name: 'Linux' as const, minutes: linuxMinutes }
    ])
      .filter(p => p.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .map(p => ({
        name: p.name,
        hours: round1(p.minutes / 60),
        percentage: round1((p.minutes / platformTotal) * 100)
      }))
      .filter(p => p.hours >= 0.1 || p.percentage >= 0.1)
    : []

  // 近期动态与品味迁移
  const recentMomentum = buildRecentMomentum(games, playedGames, topTags[0]?.name || null, nowMs)

  // 成就与作息画像
  const mastery = buildMasteryProfile(games)

  // 六维可解释说明
  const dimensionInsights = buildDimensionInsights({
    dimensions,
    averageHours,
    hallOfFameCount: tierCounts.hallOfFame,
    topTags,
    playedCount: playedGames.length,
    totalCount,
    mastery
  })

  return {
    activationRate,
    engagedRate,
    medianHours,
    averageHours,
    top1SharePercent,
    top3SharePercent,
    focusStyleLabel,
    focusStyleDetail,
    accountYears,
    hoursPerYear,
    platforms,
    signatureGames,
    depthTiers,
    recentMomentum,
    mastery,
    dimensionInsights
  }
}

function buildRecentMomentum(
  games: OwnedGame[],
  playedGames: OwnedGame[],
  allTimeTopTag: string | null,
  nowMs: number
): PersonaRecentMomentum {
  const recentGames = playedGames
    .filter(g => g.playtime2Weeks > 0)
    .sort((a, b) => b.playtime2Weeks - a.playtime2Weeks)
  const recentMinutes = recentGames.reduce((sum, g) => sum + g.playtime2Weeks, 0)
  const recentHours = round1(recentMinutes / 60)
  const dailyAverageHours = round1(recentHours / 14)

  const nowSec = nowMs / 1000
  const activeLast30Days = games.filter(g => g.rtimeLastPlayed && g.rtimeLastPlayed >= nowSec - 30 * 86400).length
  const activeLast90Days = games.filter(g => g.rtimeLastPlayed && g.rtimeLastPlayed >= nowSec - 90 * 86400).length

  let statusLabel = '近期休眠'
  if (recentHours > 0) {
    if (dailyAverageHours >= 3) statusLabel = '高强度冲刺'
    else if (dailyAverageHours >= 1) statusLabel = '稳定推进'
    else statusLabel = '轻量休闲'
  }

  const recentTagMinutes = new Map<string, number>()
  for (const game of recentGames) {
    for (const tag of game.tags) {
      if (!isGameplayTag(tag)) continue
      recentTagMinutes.set(tag, (recentTagMinutes.get(tag) || 0) + game.playtime2Weeks)
    }
  }
  const recentTopTag = [...recentTagMinutes.entries()].sort(([, a], [, b]) => b - a)[0]?.[0] || null

  let tasteShiftLabel = '近期静默'
  let tasteShiftDetail = '最近两周没有新的游玩记录，待重新开启游戏后追踪口味变化。'
  if (recentHours > 0) {
    if (!recentTopTag || !allTimeTopTag) {
      tasteShiftLabel = '等待标签补全'
      tasteShiftDetail = `近两周投入 ${recentHours} 小时，补全游戏类型资料后可对比口味迁移趋势。`
    } else if (recentTopTag === allTimeTopTag) {
      tasteShiftLabel = '坚守主场'
      tasteShiftDetail = `近期最常游玩仍是「${recentTopTag}」，与你的长期核心偏好高度一致。`
    } else {
      tasteShiftLabel = '口味迁移'
      tasteShiftDetail = `长期偏爱「${allTimeTopTag}」，近两周重心转向了「${recentTopTag}」。`
    }
  }

  const newFocusGames = recentGames
    .filter(g => g.playtimeForever <= 600 || g.playtime2Weeks / Math.max(g.playtimeForever, 1) >= 0.5)
    .slice(0, 3)
    .map(g => g.name)

  const returningGames = recentGames
    .filter(g => g.playtimeForever >= 1800 && g.playtime2Weeks / Math.max(g.playtimeForever, 1) < 0.35)
    .slice(0, 3)
    .map(g => g.name)

  return {
    recentHours,
    dailyAverageHours,
    recentGamesCount: recentGames.length,
    activeLast30Days,
    activeLast90Days,
    statusLabel,
    recentTopTag,
    allTimeTopTag,
    tasteShiftLabel,
    tasteShiftDetail,
    newFocusGames,
    returningGames
  }
}

function buildMasteryProfile(games: OwnedGame[]): PersonaMasteryProfile {
  const tracked = games.filter(g => g.achievements && g.achievements.total > 0)
  let totalAchievements = 0
  let unlockedAchievements = 0
  let perfectGames = 0
  let highCompletionGames = 0

  const slotCounts = { dawn: 0, afternoon: 0, evening: 0, lateNight: 0 }
  let scheduleSampleCount = 0
  let weekendCount = 0

  for (const game of tracked) {
    const info = game.achievements!
    totalAchievements += info.total
    unlockedAchievements += info.unlocked
    const rate = info.unlocked / info.total
    if (info.unlocked === info.total) perfectGames += 1
    if (rate >= 0.7) highCompletionGames += 1

    for (const ach of info.achievements) {
      if (!ach.achieved || !ach.unlockTime || ach.unlockTime <= 0) continue
      const dt = new Date(ach.unlockTime * 1000)
      const hour = dt.getHours()
      const day = dt.getDay()
      if (hour < 6) slotCounts.lateNight += 1
      else if (hour < 12) slotCounts.dawn += 1
      else if (hour < 18) slotCounts.afternoon += 1
      else slotCounts.evening += 1
      if (day === 0 || day === 6) weekendCount += 1
      scheduleSampleCount += 1
    }
  }

  const overallRate = totalAchievements > 0 ? round1((unlockedAchievements / totalAchievements) * 100) : 0

  let styleLabel = '暂无成就样本'
  let styleDescription = '同步 Top 游戏成就后，这里会分析你的通关深度与解锁风格。'
  if (tracked.length > 0) {
    if (perfectGames >= 3 || overallRate >= 65) {
      styleLabel = '完美主义成就猎人'
      styleDescription = `在 ${tracked.length} 款含成就作品中整体解锁率达 ${overallRate}%，已拿满 ${perfectGames} 款全成就。`
    } else if (overallRate >= 40 || highCompletionGames >= 5) {
      styleLabel = '目标导向推进者'
      styleDescription = `整体解锁率 ${overallRate}%，共有 ${highCompletionGames} 款作品达到 70% 以上完成度。`
    } else if (overallRate >= 20) {
      styleLabel = '主线通关派'
      styleDescription = `整体解锁率 ${overallRate}%，倾向体验核心主线流程，不太刻意刷取收集类成就。`
    } else {
      styleLabel = '随缘体验派'
      styleDescription = `整体解锁率 ${overallRate}%，游玩节奏自由随性，不受成就清单束缚。`
    }
  }

  const slotPct = (count: number): number => (scheduleSampleCount > 0 ? round1((count / scheduleSampleCount) * 100) : 0)
  const timeSlots: PersonaMasteryProfile['timeSlots'] = [
    { key: 'dawn', label: '清晨', range: '06-12点', count: slotCounts.dawn, percentage: slotPct(slotCounts.dawn) },
    { key: 'afternoon', label: '午后', range: '12-18点', count: slotCounts.afternoon, percentage: slotPct(slotCounts.afternoon) },
    { key: 'evening', label: '晚间', range: '18-24点', count: slotCounts.evening, percentage: slotPct(slotCounts.evening) },
    { key: 'lateNight', label: '深夜', range: '00-06点', count: slotCounts.lateNight, percentage: slotPct(slotCounts.lateNight) }
  ]

  let scheduleLabel: string | null = null
  let weekendSharePercent: number | null = null
  if (scheduleSampleCount >= 10) {
    weekendSharePercent = round1((weekendCount / scheduleSampleCount) * 100)
    const lateNightPct = slotPct(slotCounts.lateNight)
    const eveningPct = slotPct(slotCounts.evening)
    const afternoonPct = slotPct(slotCounts.afternoon)
    const dawnPct = slotPct(slotCounts.dawn)
    if (lateNightPct >= 35) scheduleLabel = '深夜肝帝'
    else if (eveningPct >= 45) scheduleLabel = '晚间黄金档'
    else if (weekendSharePercent >= 48) scheduleLabel = '周末集中补票党'
    else if (afternoonPct >= 40) scheduleLabel = '午后专注型'
    else if (dawnPct >= 35) scheduleLabel = '清晨早鸟型'
    else scheduleLabel = '全天候均衡型'
  }

  return {
    trackedGames: tracked.length,
    totalAchievements,
    unlockedAchievements,
    overallRate,
    perfectGames,
    highCompletionGames,
    styleLabel,
    styleDescription,
    scheduleSampleCount,
    scheduleLabel,
    weekendSharePercent,
    timeSlots
  }
}

function buildDimensionInsights(params: {
  dimensions: PersonaDimensions
  averageHours: number
  hallOfFameCount: number
  topTags: Array<{ name: string; hours: number; count: number; percentage: number }>
  playedCount: number
  totalCount: number
  mastery: PersonaMasteryProfile
}): PersonaDimensionInsight[] {
  const { dimensions, averageHours, hallOfFameCount, topTags, playedCount, totalCount, mastery } = params
  const findTagPct = (names: string[]): number =>
    round1(topTags.filter(t => names.includes(t.name)).reduce((s, t) => s + t.percentage, 0))

  const explorationPct = findTagPct(['角色扮演', '冒险', '独立'])
  const socialPct = findTagPct(['大型多人在线'])
  const competitivePct = findTagPct(['体育', '竞速'])
  const casualPct = findTagPct(['休闲', '模拟'])

  return [
    {
      key: 'hardcore',
      label: '硬核',
      score: dimensions.hardcore,
      reason: hallOfFameCount > 0
        ? `已游玩均值 ${averageHours}h/款，拥有 ${hallOfFameCount} 款百小时作品`
        : `已游玩均值 ${averageHours}h/款`
    },
    {
      key: 'exploration',
      label: '探索',
      score: dimensions.exploration,
      reason: explorationPct > 0
        ? `RPG / 冒险 / 独立等探索向类型占 ${explorationPct}%`
        : '探索向类型占比较低或待同步标签'
    },
    {
      key: 'collection',
      label: '收藏',
      score: dimensions.collection,
      reason: mastery.perfectGames > 0
        ? `库藏 ${totalCount} 款（已启 ${playedCount} 款），全成就 ${mastery.perfectGames} 款`
        : `库藏 ${totalCount} 款，已游玩 ${playedCount} 款`
    },
    {
      key: 'casual',
      label: '休闲',
      score: dimensions.casual,
      reason: casualPct > 0
        ? `休闲 / 模拟类占 ${casualPct}%`
        : '以非休闲向中重度作品为主'
    },
    {
      key: 'competitive',
      label: '竞技',
      score: dimensions.competitive,
      reason: competitivePct > 0
        ? `体育 / 竞速等竞技向类型占 ${competitivePct}%`
        : '竞技对抗类占比相对较少'
    },
    {
      key: 'social',
      label: '社交',
      score: dimensions.social,
      reason: socialPct > 0
        ? `大型多人在线类型占 ${socialPct}%`
        : '以单人沉浸或非 MMO 体验为主'
    }
  ]
}

function generateHabits(
  games: OwnedGame[],
  avgHoursPerGame: number,
  uniqueGames: number,
  deep: PersonaDeepAnalysis,
  nowMs: number
): string[] {
  const habits: string[] = []
  const played = games.filter(g => g.playtimeForever > 0)

  if (played.length > 100) habits.push('游戏收藏家，库中游戏数量庞大')
  if (avgHoursPerGame > 200) habits.push('深度沉浸者，对钟爱的游戏投入大量时间')
  if (played.length > 0 && avgHoursPerGame < 10) habits.push('浅尝辄止，喜欢尝试新游戏但不深入')
  if (uniqueGames > 50) habits.push('涉猎广泛，游戏品味多元化')

  if (deep.top3SharePercent >= 65 && played.length >= 5) {
    habits.push(`时间高度聚焦，前 3 款游戏占据 ${deep.top3SharePercent}% 总时长`)
  } else if (deep.top3SharePercent > 0 && deep.top3SharePercent < 35 && played.length >= 10) {
    habits.push('雨露均沾，时间分散在大量不同作品中')
  }

  if (deep.averageHours >= 20 && deep.medianHours > 0 && deep.averageHours / deep.medianHours >= 3) {
    habits.push(`典型长尾结构：均值 ${deep.averageHours}h 远高于中位数 ${deep.medianHours}h，由少数本命作拉高`)
  }

  const recentGames = played.filter(g => g.playtime2Weeks > 0).length
  if (recentGames > 10) habits.push('精力旺盛，同时推进多款游戏')
  if (recentGames <= 2 && recentGames > 0) habits.push('专注当下，一次只深入一两款游戏')

  if (deep.mastery.scheduleLabel) {
    habits.push(`作息特征偏向「${deep.mastery.scheduleLabel}」（基于 ${deep.mastery.scheduleSampleCount} 条成就解锁记录）`)
  }

  const noRecentPlay = played.filter(g => g.rtimeLastPlayed && g.rtimeLastPlayed < nowMs / 1000 - 86400 * 30)
  if (played.length > 0 && noRecentPlay.length > played.length * 0.5) {
    habits.push('喜欢囤积游戏，许多游戏买了但尚未深入体验')
  }

  if (played.some(g => g.playtimeForever > 60000)) habits.push('拥有超过 1000 小时的"本命游戏"')

  return habits
}

function generateDescription(
  primary: PlayerType,
  secondary: PlayerType,
  topTags: { name: string; hours: number; count: number; percentage: number }[],
  habits: string[],
  games: OwnedGame[],
  deep: PersonaDeepAnalysis
): string {
  const totalHours = games.reduce((sum, g) => sum + g.playtimeForever / 60, 0)
  const primaryDesc = PLAYER_TYPE_DESCRIPTIONS[primary]
  const secondaryDesc = PLAYER_TYPE_DESCRIPTIONS[secondary]

  const tenureText = deep.accountYears ? `（服役 ${deep.accountYears} 年，年均约 ${deep.hoursPerYear?.toLocaleString('zh-CN')} 小时）` : ''
  const sections = [
    `基于对你游戏库中 ${games.length} 款游戏、累计 ${Math.round(totalHours).toLocaleString('zh-CN')} 小时游玩数据的分析${tenureText}，我们发现：`,
    `**核心特质**：${primaryDesc}`,
    `**次要倾向**：${secondaryDesc}`
  ]

  if (deep.signatureGames.length > 0) {
    const lead = deep.signatureGames[0]
    sections.push(
      `**注意力结构（${deep.focusStyleLabel}）**：${deep.focusStyleDetail}头号代表作《${lead.name}》投入 ${lead.hours} 小时（占总时长 ${lead.sharePercent}%）；游戏库消化率 ${deep.activationRate}%，已游玩中位数 ${deep.medianHours} 小时（均值 ${deep.averageHours} 小时）。`
    )
  }

  if (deep.recentMomentum.recentHours > 0) {
    sections.push(
      `**近期节奏（${deep.recentMomentum.statusLabel}）**：近两周游玩 ${deep.recentMomentum.recentGamesCount} 款作品共 ${deep.recentMomentum.recentHours} 小时（日均 ${deep.recentMomentum.dailyAverageHours} 小时）。${deep.recentMomentum.tasteShiftDetail}`
    )
  }

  if (deep.mastery.trackedGames > 0) {
    const schedulePart = deep.mastery.scheduleLabel
      ? `从 ${deep.mastery.scheduleSampleCount} 条成就解锁时间戳看，你属于「${deep.mastery.scheduleLabel}」（周末占比 ${deep.mastery.weekendSharePercent}%）。`
      : ''
    sections.push(`**成就与作息（${deep.mastery.styleLabel}）**：${deep.mastery.styleDescription}${schedulePart}`)
  }

  const tagSummary = topTags.slice(0, 5).map(t => `${t.name}（${t.percentage}%）`).join('、')
  if (tagSummary) sections.push(`**品味关键词**：${tagSummary}`)

  const habitSummary = habits.slice(0, 5).join('；')
  if (habitSummary) sections.push(`**游玩习惯**：${habitSummary}`)

  return sections.join('\n\n')
}
