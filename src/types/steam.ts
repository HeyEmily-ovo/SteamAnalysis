/** Steam 玩家基本信息 */
export interface PlayerSummary {
  steamId: string
  personaName: string
  profileUrl: string
  avatar: string
  avatarMedium: string
  avatarFull: string
  personaState: number
  timeCreated?: number
  countryCode?: string
}

/** 游戏库中的游戏 */
export interface OwnedGame {
  appId: number
  name: string
  /** 总游玩时长（分钟） */
  playtimeForever: number
  /** 最近两周游玩时长（分钟） */
  playtime2Weeks: number
  /** 各平台时长 */
  playtimeWindows: number
  playtimeMac: number
  playtimeLinux: number
  /** 封面图片 URL（library_600x900_2x.jpg，1200×1800 分辨率） */
  coverUrl: string
  /** 备用封面（Store API 返回的 header_image，coverUrl 加载失败时使用） */
  headerImage?: string
  /** 商店页图标（不应用于封面展示，仅 32×32） */
  iconUrl: string
  /** 游戏类型/标签（仅游戏类型，不含平台特性） */
  tags: string[]
  /** 平台特性（Steam 成就、家庭共享、多人等），不参与画像分析 */
  categories?: string[]
  /** 成就数据 */
  achievements?: GameAchievementInfo
  /** 内容丰富度评分 */
  contentDescriptorIds?: number[]
  /** 最后游玩时间（Unix 时间戳） */
  rtimeLastPlayed?: number
  /** Steam 返回的社区统计提示，用于跳过明确不支持成就的游戏 */
  communityVisibleStats?: boolean
}

/** 单个成就 */
export interface Achievement {
  name: string
  displayName: string
  description: string
  icon: string
  iconGray: string
  /** 是否已解锁 */
  achieved: boolean
  /** 解锁时间（Unix 时间戳） */
  unlockTime: number
  /** 全局达成百分比 */
  globalPercent?: number
}

/** 游戏成就统计 */
export interface GameAchievementInfo {
  total: number
  unlocked: number
  achievements: Achievement[]
}

/** 游戏计划项 */
export interface PlanItem {
  id: string
  appId: number
  gameName: string
  coverUrl: string
  /** 目标时长（分钟） */
  targetMinutes: number
  /** 加入计划时的当前时长 */
  startMinutes: number
  /** 排序序号 */
  order: number
  /** 是否完成 */
  completed: boolean
  /** 创建时间 */
  createdAt: number
  /** 完成时间 */
  completedAt?: number
}

/** 代表作摘要 */
export interface PersonaSignatureGame {
  appId: number
  name: string
  hours: number
  sharePercent: number
  achievementRate: number | null
  coverUrl: string
  headerImage?: string
}

/** 游玩深度分层 */
export interface PersonaDepthTier {
  key: 'unplayed' | 'brief' | 'moderate' | 'deep' | 'hallOfFame'
  label: string
  rangeHint: string
  count: number
  percentage: number
}

/** 近期动态与品味迁移 */
export interface PersonaRecentMomentum {
  recentHours: number
  dailyAverageHours: number
  recentGamesCount: number
  activeLast30Days: number
  activeLast90Days: number
  statusLabel: string
  recentTopTag: string | null
  allTimeTopTag: string | null
  tasteShiftLabel: string
  tasteShiftDetail: string
  newFocusGames: string[]
  returningGames: string[]
}

/** 成就与作息画像 */
export interface PersonaMasteryProfile {
  trackedGames: number
  totalAchievements: number
  unlockedAchievements: number
  overallRate: number
  perfectGames: number
  highCompletionGames: number
  styleLabel: string
  styleDescription: string
  scheduleSampleCount: number
  scheduleLabel: string | null
  weekendSharePercent: number | null
  timeSlots: Array<{
    key: 'dawn' | 'afternoon' | 'evening' | 'lateNight'
    label: string
    range: string
    count: number
    percentage: number
  }>
}

/** 六维雷达图的文字解释 */
export interface PersonaDimensionInsight {
  key: keyof PersonaDimensions
  label: string
  score: number
  reason: string
}

/** 深度画像分析数据 */
export interface PersonaDeepAnalysis {
  /** 已游玩占比（%） */
  activationRate: number
  /** 超过 2 小时的有效转化占比（%） */
  engagedRate: number
  /** 已游玩游戏中位数时长（小时） */
  medianHours: number
  /** 已游玩游戏平均时长（小时） */
  averageHours: number
  /** Top 1 游戏占总时长百分比 */
  top1SharePercent: number
  /** Top 3 游戏占总时长百分比 */
  top3SharePercent: number
  /** 注意力结构标签（如单核专精型/核心轮换型/广域探索型） */
  focusStyleLabel: string
  /** 注意力结构解读 */
  focusStyleDetail: string
  /** 账号服役年数（有 timeCreated 时可用） */
  accountYears: number | null
  /** 年均投入时长（小时） */
  hoursPerYear: number | null
  /** 平台占比（有平台时长数据时可用） */
  platforms: Array<{ name: 'Windows' | 'macOS' | 'Linux'; hours: number; percentage: number }>
  /** Top 3 代表作 */
  signatureGames: PersonaSignatureGame[]
  /** 五档深度分布 */
  depthTiers: PersonaDepthTier[]
  /** 近期动态与品味迁移 */
  recentMomentum: PersonaRecentMomentum
  /** 成就与作息画像 */
  mastery: PersonaMasteryProfile
  /** 六维逐项解释 */
  dimensionInsights: PersonaDimensionInsight[]
}

/** 玩家画像 */
export interface PlayerPersona {
  /** 主要类型 */
  primaryType: PlayerType
  /** 次要类型 */
  secondaryType: PlayerType
  /** 各类型得分 */
  typeScores: Record<PlayerType, number>
  /** 核心标签 Top 10 */
  topTags: { name: string; hours: number; count: number; percentage: number }[]
  /** 属性维度 */
  dimensions: PersonaDimensions
  /** 结构化深度分析 */
  deep: PersonaDeepAnalysis
  /** 生成的形象解读 */
  description: string
  /** 游玩习惯特征 */
  habits: string[]
}

/** 玩家类型 */
export type PlayerType =
  | 'hardcore'       // 硬核玩家
  | 'casual'         // 休闲玩家
  | 'completionist'  // 成就猎人
  | 'indieLover'     // 独立游戏鉴赏家
  | 'socialGamer'    // 社交玩家
  | 'competitiveGamer' // 竞技玩家
  | 'rpgEnthusiast'  // RPG 爱好者
  | 'strategyMaster' // 策略大师
  | 'fpsSpecialist'  // FPS 专家
  | 'varietyGamer'   // 杂食玩家
  | 'storyDriven'    // 剧情驱动型
  | 'sandboxCreator' // 沙盒创造者

export const PLAYER_TYPE_LABELS: Record<PlayerType, string> = {
  hardcore: '🎮 硬核玩家',
  casual: '🌿 休闲玩家',
  completionist: '🏆 成就猎人',
  indieLover: '💎 独立游戏鉴赏家',
  socialGamer: '👥 社交玩家',
  competitiveGamer: '⚔️ 竞技玩家',
  rpgEnthusiast: '🗡️ RPG 爱好者',
  strategyMaster: '♟️ 策略大师',
  fpsSpecialist: '🎯 FPS 专家',
  varietyGamer: '🎨 杂食玩家',
  storyDriven: '📖 剧情驱动型',
  sandboxCreator: '🏗️ 沙盒创造者'
}

export const PLAYER_TYPE_DESCRIPTIONS: Record<PlayerType, string> = {
  hardcore: '你追求极致的游戏体验，深入钻研游戏机制，在虚拟世界中投入大量时间与精力',
  casual: '你把游戏当作放松的方式，享受轻松愉快的短暂时光，不追求极限挑战',
  completionist: '你对成就和收集有着执着的追求，不把游戏100%完成决不罢休',
  indieLover: '你善于在独立游戏中发现宝藏，欣赏独特的艺术风格和创新的玩法设计',
  socialGamer: '游戏是你的社交纽带，你享受与朋友一起组队、聊天、分享游戏乐趣',
  competitiveGamer: '你热爱竞技的快感，在排行榜和天梯中不断挑战自我，追求更高更强',
  rpgEnthusiast: '你沉浸于宏大的世界观和深刻的故事线，享受角色成长与探索的过程',
  strategyMaster: '你运筹帷幄，钟情于策略规划与资源管理，在脑力博弈中获取成就感',
  fpsSpecialist: '你反应敏捷、枪法精准，在第一人称射击的世界中驰骋沙场',
  varietyGamer: '你是游戏世界的探险家，涉猎广泛，不局限于单一类型，品味多元',
  storyDriven: '游戏对你而言是第九艺术，你被优秀的叙事和情感表达深深吸引',
  sandboxCreator: '你不满足于既定规则，喜欢在开放世界中自由创造、搭建属于自己的天地'
}

/** 画像维度 */
export interface PersonaDimensions {
  /** 硬核度 (0-100) */
  hardcore: number
  /** 社交度 (0-100) */
  social: number
  /** 竞技度 (0-100) */
  competitive: number
  /** 探索度 (0-100) */
  exploration: number
  /** 休闲度 (0-100) */
  casual: number
  /** 收藏度 (0-100) */
  collection: number
}

/** 统计概览 */
export interface StatsOverview {
  totalGames: number
  totalPlaytime: number
  avgPlaytime: number
  totalAchievements: number
  unlockedAchievements: number
  perfectGames: number
  avgCompletionRate: number
  mostPlayedGame: { name: string; hours: number; coverUrl: string } | null
  recentPlaytime2Weeks: number
}

/** 时长区间分布 */
export interface PlaytimeDistribution {
  range: string
  count: number
  label: string
}

/** 标签统计 */
export interface TagStat {
  name: string
  hours: number
  count: number
}
