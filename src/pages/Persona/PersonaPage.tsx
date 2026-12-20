import { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Tooltip, ResponsiveContainer
} from 'recharts'
import {
  UserCircle2, TrendingUp, Sparkles, Hash, Zap,
  Flame, Trophy, Clock3, Compass, Layers, Monitor
} from 'lucide-react'
import { useLibraryStore } from '@/stores'
import { analyzePersona } from '@/utils'
import { PLAYER_TYPE_LABELS, PLAYER_TYPE_DESCRIPTIONS } from '@/types'
import type { PlayerType } from '@/types'
import { CoverImage, PageHeader, PageState } from '@/components/ui'

const EMPHASIZED_LINE_PATTERN = /^\*\*(.+?)\*\*[:：]?\s*(.*)$/

export function PersonaPage(): JSX.Element {
  const games = useLibraryStore((s) => s.games)
  const playerSummary = useLibraryStore((s) => s.playerSummary)
  const persona = useMemo(() => {
    if (games.length === 0) return null
    return analyzePersona(games, playerSummary)
  }, [games, playerSummary])

  if (games.length === 0) {
    return (
      <PageState
        type="empty"
        title="还不能生成玩家画像"
        description="先加载游戏库，让游玩时间和类型偏好形成可解释的画像。"
        primaryAction={{ label: '前往游戏库', href: '#/library' }}
        icon={UserCircle2}
      />
    )
  }

  if (!persona) {
    return (
      <PageState
        type="error"
        title="画像生成失败"
        description="当前游戏数据不足以完成分析，请刷新游戏库后再试。"
        primaryAction={{ label: '返回游戏库', href: '#/library' }}
      />
    )
  }

  const { deep } = persona
  const radarData = [
    { name: '硬核', value: persona.dimensions.hardcore },
    { name: '社交', value: persona.dimensions.social },
    { name: '竞技', value: persona.dimensions.competitive },
    { name: '探索', value: persona.dimensions.exploration },
    { name: '休闲', value: persona.dimensions.casual },
    { name: '收藏', value: persona.dimensions.collection }
  ]

  const tooltipStyle = {
    backgroundColor: 'rgb(var(--color-card))',
    border: '1px solid rgb(var(--color-border))',
    borderRadius: '12px',
    color: 'rgb(var(--color-text))',
    fontSize: '13px',
    boxShadow: '0 2px 8px rgb(var(--color-bg) / 0.32)'
  }

  const totalHours = games.reduce((s, g) => s + g.playtimeForever / 60, 0)
  const topTypeEntries = Object.entries(persona.typeScores)
    .filter(([, score]) => score > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
  const maxTypeScore = Math.max(topTypeEntries[0]?.[1] || 1, 1)
  const maxTierCount = Math.max(...deep.depthTiers.map((t) => t.count), 1)

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mx-auto min-h-full max-w-[1600px] px-8 py-8"
    >
      <PageHeader
        eyebrow="PLAYER PROFILE · DEEP ANALYSIS"
        title="理解你的玩家画像"
        description="从注意力结构、游玩深度、近期口味迁移、成就风格与作息规律多维拆解你的游戏人格。"
        icon={UserCircle2}
      />

      {/* 顶部玩家身份卡 */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 grid gap-6 rounded-[20px] border border-steam-border bg-steam-card p-6 lg:grid-cols-[auto_minmax(0,1fr)_280px] lg:items-center"
      >
        <div>
          {playerSummary?.avatarFull ? (
            <img
              src={playerSummary.avatarFull}
              alt=""
              className="h-20 w-20 rounded-2xl border border-steam-accent/40 object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-steam-border bg-steam-bg">
              <UserCircle2 size={36} className="text-steam-textMuted" />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">PRIMARY IDENTITY</p>
            {deep.accountYears !== null && (
              <span className="rounded-md border border-steam-border bg-steam-bg px-2.5 py-0.5 text-xs text-steam-textDim">
                服役 {deep.accountYears} 年 · 年均 {deep.hoursPerYear?.toLocaleString('zh-CN')}h
              </span>
            )}
          </div>
          <h2 className="mt-2 truncate text-2xl font-bold text-steam-text">
            {playerSummary?.personaName || '匿名玩家'}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-steam-textDim">
            {PLAYER_TYPE_DESCRIPTIONS[persona.primaryType]}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-lg border border-steam-cyan/30 bg-steam-cyan/10 px-3 py-1 text-xs font-medium text-steam-cyan">
              {deep.focusStyleLabel}
            </span>
            {deep.mastery.trackedGames > 0 && (
              <span className="rounded-lg border border-steam-gold/30 bg-steam-gold/10 px-3 py-1 text-xs font-medium text-steam-gold">
                {deep.mastery.styleLabel}
              </span>
            )}
            {deep.mastery.scheduleLabel && (
              <span className="rounded-lg border border-steam-border bg-steam-bg px-3 py-1 text-xs text-steam-textDim">
                {deep.mastery.scheduleLabel}
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-steam-border pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <p className="text-xs font-semibold tracking-[0.14em] text-steam-textMuted">PROFILE SAMPLE</p>
          <p className="mt-2 text-4xl font-bold leading-none text-steam-text tabular-nums">
            {Math.round(totalHours).toLocaleString('zh-CN')}
          </p>
          <p className="mt-1.5 text-sm font-medium text-steam-cyan">小时样本 · {games.length} 款库藏</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-lg border border-steam-accent/30 bg-steam-accent/10 px-2.5 py-1 text-xs font-medium text-steam-accent">
              {PLAYER_TYPE_LABELS[persona.primaryType]}
            </span>
            <span className="rounded-lg border border-steam-border bg-steam-bg px-2.5 py-1 text-xs text-steam-textDim">
              {PLAYER_TYPE_LABELS[persona.secondaryType]}
            </span>
          </div>
        </div>
      </motion.div>

      {/* 核心行为指标条（四等分） */}
      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-steam-border bg-steam-card p-5">
          <p className="text-xs font-semibold tracking-[0.1em] text-steam-textMuted">消化与转化</p>
          <p className="mt-2 text-2xl font-bold text-steam-text tabular-nums">{deep.activationRate}%</p>
          <p className="mt-1 text-xs text-steam-textDim">有效投入（≥2h）占 {deep.engagedRate}%</p>
        </div>
        <div className="rounded-2xl border border-steam-border bg-steam-card p-5">
          <p className="text-xs font-semibold tracking-[0.1em] text-steam-textMuted">单作时长中位数</p>
          <p className="mt-2 text-2xl font-bold text-steam-text tabular-nums">{deep.medianHours}h</p>
          <p className="mt-1 text-xs text-steam-textDim">均值 {deep.averageHours}h / 款已游玩</p>
        </div>
        <div className="rounded-2xl border border-steam-border bg-steam-card p-5">
          <p className="text-xs font-semibold tracking-[0.1em] text-steam-textMuted">TOP 3 集中度</p>
          <p className="mt-2 text-2xl font-bold text-steam-accent tabular-nums">{deep.top3SharePercent}%</p>
          <p className="mt-1 text-xs text-steam-textDim">头号作占比 {deep.top1SharePercent}%</p>
        </div>
        <div className="rounded-2xl border border-steam-border bg-steam-card p-5">
          <p className="text-xs font-semibold tracking-[0.1em] text-steam-textMuted">成就解锁均率</p>
          <p className="mt-2 text-2xl font-bold text-steam-gold tabular-nums">
            {deep.mastery.trackedGames > 0 ? `${deep.mastery.overallRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-steam-textDim">
            {deep.mastery.trackedGames > 0
              ? `${deep.mastery.trackedGames} 款含成就 · ${deep.mastery.perfectGames} 款全成就`
              : '等待成就同步'}
          </p>
        </div>
      </section>

      {/* Bento 第一行（7:5 等高）：代表作与游玩深度结构 + 六维倾向与评分依据 */}
      <div className="mb-6 grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-card p-6 xl:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">DEPTH &amp; SIGNATURE</p>
                <h2 className="mt-2 flex items-center gap-2 text-lg font-semibold text-steam-text">
                  <Layers size={18} className="text-steam-accent" />
                  代表作与游玩深度结构
                </h2>
              </div>
              <span className="rounded-lg border border-steam-accent/30 bg-steam-accent/10 px-3 py-1 text-xs font-medium text-steam-accent">
                {deep.focusStyleLabel}
              </span>
            </div>
            <p className="mt-2 text-sm leading-6 text-steam-textDim">{deep.focusStyleDetail}</p>

            {deep.signatureGames.length > 0 && (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {deep.signatureGames.map((game, index) => (
                  <div
                    key={game.appId}
                    className="flex min-w-0 items-center gap-3 rounded-2xl border border-steam-border bg-steam-bgSoft p-3.5"
                  >
                    <div className="relative h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-steam-bg">
                      <CoverImage
                        coverUrl={game.coverUrl}
                        headerImage={game.headerImage}
                        alt={game.name}
                        compactPlaceholder
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-steam-accent">#{index + 1}</span>
                        <p className="truncate text-sm font-semibold text-steam-text">{game.name}</p>
                      </div>
                      <p className="mt-1 text-xs text-steam-textDim tabular-nums">
                        {game.hours}h · 占 {game.sharePercent}%
                      </p>
                      {game.achievementRate !== null && (
                        <p className="mt-0.5 text-xs text-steam-gold">成就 {game.achievementRate}%</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 space-y-3.5 border-t border-steam-border pt-5">
            <p className="text-sm font-medium text-steam-text">五档投入深度分布</p>
            {deep.depthTiers.map((tier) => (
              <div key={tier.key} className="flex items-center gap-3 text-xs">
                <span className="w-24 shrink-0 font-medium text-steam-text">{tier.label}</span>
                <span className="w-16 shrink-0 text-steam-textMuted">{tier.rangeHint}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-steam-bg">
                  <div
                    className={`h-full rounded-full ${
                      tier.key === 'hallOfFame'
                        ? 'bg-steam-gold'
                        : tier.key === 'deep'
                          ? 'bg-steam-accent'
                          : tier.key === 'moderate'
                            ? 'bg-steam-cyan'
                            : tier.key === 'brief'
                              ? 'bg-steam-textDim'
                              : 'bg-steam-border'
                    }`}
                    style={{ width: `${(tier.count / maxTierCount) * 100}%` }}
                  />
                </div>
                <span className="w-28 shrink-0 text-right text-steam-textDim tabular-nums">
                  {tier.count} 款 ({tier.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-bgSoft p-6 xl:col-span-5"
        >
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-steam-text">
              <TrendingUp size={17} className="text-steam-accent" />
              六维倾向与评分依据
            </h3>
            <p className="mt-1 text-xs leading-5 text-steam-textDim">维度用于解释画像构成，不代表能力高低。</p>
            <div className="mt-2">
              <ResponsiveContainer width="100%" height={240}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="rgb(var(--color-border))" />
                  <PolarAngleAxis dataKey="name" tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 13 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => [`${value} / 100`, '倾向指数']} />
                  <Radar
                    name="倾向"
                    dataKey="value"
                    stroke="rgb(var(--color-accent))"
                    fill="rgb(var(--color-accent))"
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-steam-border pt-4">
            {deep.dimensionInsights.map((item) => (
              <div key={item.key} className="rounded-xl border border-steam-border bg-steam-card px-3 py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-steam-text">{item.label}</span>
                  <span className="font-bold text-steam-accent tabular-nums">{item.score}</span>
                </div>
                <p className="mt-1 text-xs leading-4 text-steam-textDim">{item.reason}</p>
              </div>
            ))}
          </div>
        </motion.section>
      </div>

      {/* Bento 第二行（7:5 等高）：近期动态与品味迁移 + 成就风格与作息规律 */}
      <div className="mb-6 grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-card p-6 xl:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">RECENT MOMENTUM &amp; SHIFT</p>
                <h2 className="mt-2 flex items-center gap-2 text-lg font-semibold text-steam-text">
                  <Flame size={18} className="text-steam-warning" />
                  近期动态与品味迁移
                </h2>
              </div>
              <span className="rounded-lg border border-steam-border bg-steam-bg px-3 py-1 text-xs font-medium text-steam-textDim">
                {deep.recentMomentum.statusLabel}
              </span>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-steam-border bg-steam-bgSoft p-4">
                <p className="text-xs text-steam-textMuted">近两周投入</p>
                <p className="mt-2 text-2xl font-bold text-steam-text tabular-nums">
                  {deep.recentMomentum.recentHours}h
                </p>
                <p className="mt-1 text-xs text-steam-textDim">
                  日均 {deep.recentMomentum.dailyAverageHours}h · {deep.recentMomentum.recentGamesCount} 款
                </p>
              </div>
              <div className="rounded-xl border border-steam-border bg-steam-bgSoft p-4">
                <p className="text-xs text-steam-textMuted">近期活跃范围</p>
                <p className="mt-2 text-2xl font-bold text-steam-text tabular-nums">
                  {deep.recentMomentum.activeLast30Days} 款
                </p>
                <p className="mt-1 text-xs text-steam-textDim">
                  近 90 天内启动 {deep.recentMomentum.activeLast90Days} 款
                </p>
              </div>
              <div className="rounded-xl border border-steam-border bg-steam-bgSoft p-4">
                <p className="text-xs text-steam-textMuted">口味变化</p>
                <p className="mt-2 flex items-center gap-1.5 text-lg font-semibold text-steam-cyan">
                  <Compass size={16} />
                  {deep.recentMomentum.tasteShiftLabel}
                </p>
                <p className="mt-1 truncate text-xs text-steam-textDim">
                  {deep.recentMomentum.recentTopTag
                    ? `近期主力：${deep.recentMomentum.recentTopTag}`
                    : '暂无近期类型记录'}
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-steam-textDim">{deep.recentMomentum.tasteShiftDetail}</p>
          </div>

          {(deep.recentMomentum.newFocusGames.length > 0 || deep.recentMomentum.returningGames.length > 0) && (
            <div className="mt-5 flex flex-wrap gap-4 border-t border-steam-border pt-4 text-xs">
              {deep.recentMomentum.newFocusGames.length > 0 && (
                <div className="min-w-0 flex-1">
                  <p className="mb-2 text-xs font-medium text-steam-cyan">近期开荒新坑</p>
                  <div className="flex flex-wrap gap-2">
                    {deep.recentMomentum.newFocusGames.map((name) => (
                      <span key={name} className="rounded-lg border border-steam-cyan/25 bg-steam-cyan/10 px-3 py-1 text-xs text-steam-text">
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {deep.recentMomentum.returningGames.length > 0 && (
                <div className="min-w-0 flex-1">
                  <p className="mb-2 text-xs font-medium text-steam-gold">重温常驻老友</p>
                  <div className="flex flex-wrap gap-2">
                    {deep.recentMomentum.returningGames.map((name) => (
                      <span key={name} className="rounded-lg border border-steam-gold/25 bg-steam-gold/10 px-3 py-1 text-xs text-steam-text">
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-bgSoft p-6 xl:col-span-5"
        >
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-steam-text">
              <Trophy size={17} className="text-steam-gold" />
              成就风格与作息规律
            </h3>
            <div className="mt-4 rounded-xl border border-steam-border bg-steam-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-steam-gold">{deep.mastery.styleLabel}</span>
                {deep.mastery.trackedGames > 0 && (
                  <span className="text-xs text-steam-textMuted tabular-nums">
                    {deep.mastery.unlockedAchievements.toLocaleString()} / {deep.mastery.totalAchievements.toLocaleString()}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-steam-textDim">{deep.mastery.styleDescription}</p>
            </div>

            <div className="mt-5 border-t border-steam-border pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-medium text-steam-text">
                  <Clock3 size={14} className="text-steam-cyan" />
                  解锁时段分布
                </span>
                {deep.mastery.scheduleLabel ? (
                  <span className="rounded-md bg-steam-cyan/10 px-2.5 py-0.5 text-xs font-medium text-steam-cyan">
                    {deep.mastery.scheduleLabel}
                  </span>
                ) : null}
              </div>

              {deep.mastery.scheduleSampleCount >= 10 ? (
                <>
                  <div className="space-y-2.5">
                    {deep.mastery.timeSlots.map((slot) => (
                      <div key={slot.key} className="flex items-center gap-2.5 text-xs">
                        <span className="w-10 shrink-0 font-medium text-steam-text">{slot.label}</span>
                        <span className="w-14 shrink-0 text-steam-textMuted">{slot.range}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-steam-bg">
                          <div
                            className="h-full rounded-full bg-steam-cyan"
                            style={{ width: `${slot.percentage}%` }}
                          />
                        </div>
                        <span className="w-12 shrink-0 text-right text-steam-textDim tabular-nums">
                          {slot.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-steam-textMuted">
                    基于 {deep.mastery.scheduleSampleCount} 条成就解锁记录 · 周末解锁占比 {deep.mastery.weekendSharePercent}%
                  </p>
                </>
              ) : (
                <p className="text-xs leading-5 text-steam-textMuted">
                  需要至少 10 条带解锁时间的成就记录来推算作息规律（当前 {deep.mastery.scheduleSampleCount} 条）。
                </p>
              )}
            </div>
          </div>

          {deep.platforms.length > 0 && (
            <div className="mt-4 border-t border-steam-border pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-steam-text">
                <Monitor size={14} className="text-steam-accent" />
                平台时长构成
              </p>
              <div className="flex flex-wrap gap-2">
                {deep.platforms.map((platform) => (
                  <span
                    key={platform.name}
                    className="rounded-lg border border-steam-border bg-steam-card px-3 py-1 text-xs text-steam-textDim tabular-nums"
                  >
                    {platform.name} {platform.percentage}% ({platform.hours}h)
                  </span>
                ))}
              </div>
            </div>
          )}
        </motion.section>
      </div>

      {/* Bento 第三行（7:5 等高）：深度文字解读 + 核心类型档案 | 游玩习惯特征 + 类型倾向得分 */}
      <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-card p-6 xl:col-span-7"
        >
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">PROFILE EXPLANATION</p>
            <h2 className="mb-5 mt-2 flex items-center gap-2 text-lg font-semibold text-steam-text">
              <Sparkles size={18} className="text-steam-gold" />
              为什么是这样的玩家？
            </h2>
            <div className="space-y-3">
              {persona.description.split('\n').map((line, i) => {
                const emphasized = line.match(EMPHASIZED_LINE_PATTERN)
                if (emphasized) {
                  return (
                    <p key={i} className="text-sm leading-7 text-steam-textDim">
                      <span className="font-semibold text-steam-text">{emphasized[1]}：</span>
                      {emphasized[2]}
                    </p>
                  )
                }
                if (line.trim()) {
                  return (
                    <p key={i} className="text-sm leading-7 text-steam-textDim">
                      {line}
                    </p>
                  )
                }
                return null
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-steam-border pt-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-steam-text">
              <Hash size={16} className="text-steam-accent" />
              核心类型档案
            </h3>
            {persona.topTags.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {persona.topTags.map((tag, i) => (
                  <motion.div
                    key={tag.name}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 + i * 0.03, type: 'spring' }}
                    className="group relative"
                  >
                    <div
                      className="cursor-default rounded-xl border px-3.5 py-2 text-sm font-medium transition-all"
                      style={{
                        backgroundColor: `rgb(var(--color-accent) / ${0.1 + Math.max(0, 10 - i) * 0.025})`,
                        borderColor: `rgb(var(--color-accent) / ${0.22 + Math.max(0, 10 - i) * 0.04})`,
                        color: 'rgb(var(--color-text))'
                      }}
                    >
                      {tag.name}
                      <span className="ml-1.5 text-xs font-normal text-steam-textDim">{tag.percentage}%</span>
                    </div>
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-steam-border bg-steam-bg px-3 py-1.5 text-xs opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="font-medium text-steam-accent">{tag.hours.toLocaleString()} 小时</span>
                      <span className="text-steam-textDim"> · {tag.count} 款 · 占比 {tag.percentage}%</span>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <PageState
                compact
                type="tags"
                title="暂无核心类型"
                description="等待更多游戏详情和标签数据后再生成类型档案。"
              />
            )}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-bgSoft p-6 xl:col-span-5"
        >
          <div>
            <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-steam-text">
              <Zap size={17} className="text-steam-gold" />
              游玩习惯特征
            </h3>
            {persona.habits.length > 0 ? (
              <div className="space-y-2.5">
                {persona.habits.map((habit, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-xl border border-steam-border bg-steam-card p-3.5"
                  >
                    <span className="mt-0.5 text-steam-accent">▸</span>
                    <span className="text-sm leading-6 text-steam-textDim">{habit}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-steam-textMuted">游玩样本较少，继续积累时长后会提炼更具体的习惯特征。</p>
            )}
          </div>

          <div className="mt-6 space-y-2.5 border-t border-steam-border pt-5">
            <p className="mb-3 text-sm font-medium text-steam-text">类型倾向得分</p>
            {topTypeEntries.map(([type, score]) => (
              <div key={type} className="flex items-center gap-3">
                <span className="w-28 shrink-0 truncate text-xs text-steam-textDim">
                  {PLAYER_TYPE_LABELS[type as PlayerType]}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-steam-bg">
                  <div
                    className="h-full rounded-full bg-steam-accent"
                    style={{ width: `${Math.min(100, (score / maxTypeScore) * 100)}%` }}
                  />
                </div>
                <span className="w-12 shrink-0 text-right text-xs text-steam-textDim tabular-nums">
                  {Math.round(score)}
                </span>
              </div>
            ))}
          </div>
        </motion.section>
      </div>
    </motion.div>
  )
}
