/**
 * 玩家画像分析算法
 * 基于游戏标签和游玩时长判断玩家类型
 */
import type {
  PlayerType,
  PersonaDimensions,
  OwnedGame,
  PlayerPersona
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

/**
 * 分析玩家画像
 */
export function analyzePersona(games: OwnedGame[]): PlayerPersona {
  // 1. 按标签聚合游戏时长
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

  // 3. 基于总时长和数据多样性调整
  const totalHours = Math.max(Object.values(tagHours).reduce((a, b) => a + b, 0) / 2, 1)
  const uniqueGames = new Set(games.filter(g => g.playtimeForever > 0).map(g => g.appId)).size
  const uniqueTags = Object.keys(tagHours).length

  // 杂食度：标签多样性
  scores.varietyGamer += uniqueTags * 10

  // 休闲度调整：游玩的非零时长游戏数与总游戏数比
  if (uniqueGames < 20) scores.casual += 50

  // 硬核度：平均每款游戏时长
  const avgHoursPerGame = totalHours / Math.max(uniqueGames, 1)
  if (avgHoursPerGame > 50) scores.hardcore += avgHoursPerGame
  if (avgHoursPerGame > 100) scores.hardcore += avgHoursPerGame * 0.5

  // 4. 排序获取主要/次要类型
  const sorted = Object.entries(scores)
    .sort(([, a], [, b]) => b - a)
    .filter(([, score]) => score > 0)

  const primaryType = (sorted[0]?.[0] || 'casual') as PlayerType
  const secondaryType = (sorted[1]?.[0] || 'varietyGamer') as PlayerType

  // 5. 获取核心标签 Top 10
  const totalTagHours = Object.values(tagHours).reduce((a, b) => a + b, 0)
  const topTags = Object.entries(tagHours)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([name, hours]) => ({
      name,
      hours: Math.round(hours),
      percentage: totalTagHours > 0 ? Math.round((hours / totalTagHours) * 1000) / 10 : 0
    }))

  // 6. 计算画像维度
  const dimensions: PersonaDimensions = {
    hardcore: normalizeScore(scores.hardcore),
    social: normalizeScore(scores.socialGamer),
    competitive: normalizeScore(scores.competitiveGamer),
    exploration: normalizeScore(scores.rpgEnthusiast + scores.storyDriven + scores.indieLover),
    casual: normalizeScore(scores.casual),
    collection: normalizeScore(scores.completionist + uniqueGames * 0.5)
  }

  // 7. 生成游玩习惯特征
  const habits = generateHabits(games, avgHoursPerGame, uniqueGames)

  // 8. 生成形象解读
  const description = generateDescription(primaryType, secondaryType, topTags, habits, games)

  return {
    primaryType,
    secondaryType,
    typeScores: scores,
    topTags,
    dimensions,
    description,
    habits
  }
}

function normalizeScore(score: number): number {
  return Math.min(100, Math.round(score / 10))
}

function generateHabits(
  games: OwnedGame[],
  avgHoursPerGame: number,
  uniqueGames: number
): string[] {
  const habits: string[] = []
  const played = games.filter(g => g.playtimeForever > 0)

  if (played.length > 100) habits.push('游戏收藏家，库中游戏数量庞大')
  if (avgHoursPerGame > 200) habits.push('深度沉浸者，对钟爱的游戏投入大量时间')
  if (avgHoursPerGame < 10) habits.push('浅尝辄止，喜欢尝试新游戏但不深入')
  if (uniqueGames > 50) habits.push('涉猎广泛，游戏品味多元化')

  const recentGames = played.filter(g => g.playtime2Weeks > 0).length
  if (recentGames > 10) habits.push('精力旺盛，同时推进多款游戏')
  if (recentGames <= 2 && recentGames > 0) habits.push('专注当下，一次只深入一两款游戏')

  const noRecentPlay = played.filter(g => g.rtimeLastPlayed && g.rtimeLastPlayed < Date.now() / 1000 - 86400 * 30)
  if (noRecentPlay.length > played.length * 0.5) habits.push('喜欢囤积游戏，许多游戏买了但尚未深入体验')

  if (played.some(g => g.playtimeForever > 60000)) habits.push('拥有超过 1000 小时的"本命游戏"')

  return habits
}

function generateDescription(
  primary: PlayerType,
  secondary: PlayerType,
  topTags: { name: string; hours: number; percentage: number }[],
  habits: string[],
  games: OwnedGame[]
): string {
  const totalHours = games.reduce((sum, g) => sum + g.playtimeForever / 60, 0)
  const primaryDesc = PLAYER_TYPE_DESCRIPTIONS[primary]
  const secondaryDesc = PLAYER_TYPE_DESCRIPTIONS[secondary]

  const tagSummary = topTags.slice(0, 5).map(t => t.name).join('、')
  const habitSummary = habits.join('；')

  return `基于对你游戏库中 ${games.length} 款游戏、累计 ${Math.round(totalHours).toLocaleString('zh-CN')} 小时游玩数据的分析，我们发现：

**你的核心特质**：${primaryDesc}

**你的次要倾向**：${secondaryDesc}

**品味关键词**：${tagSummary}

**游玩习惯**：${habitSummary}

你的游戏档案展现了一个独特的玩家形象。这不仅仅是数据的堆砌，而是你游戏品味和偏好的真实映射。继续探索你的游戏世界吧！`
}
