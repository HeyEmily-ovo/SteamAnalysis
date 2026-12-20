import { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3, TrendingUp, Gamepad2, Trophy,
  Target, Star, Calendar, Archive
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import { useLibraryStore } from '@/stores'
import { CoverImage, PageHeader, PageState } from '@/components/ui'
import { buildAchievementDistribution, buildGameplayTagStats, buildPlaytimeDistribution, formatPlaytime, formatNumber } from '@/utils'

export function StatsPage(): JSX.Element {
  const games = useLibraryStore((s) => s.games)

  // 主题感知的图表 tooltip 样式
  const tooltipStyle = {
    backgroundColor: 'rgb(var(--color-card))',
    border: '1px solid rgb(var(--color-border))',
    borderRadius: '12px',
    color: 'rgb(var(--color-text))',
    fontSize: '13px',
    boxShadow: '0 2px 8px rgb(var(--color-bg) / 0.32)'
  }

  const stats = useMemo(() => {
    const played = games.filter((g) => g.playtimeForever > 0)
    const totalMinutes = played.reduce((s, g) => s + g.playtimeForever, 0)

    // 成就统计
    const gamesWithAchievements = games.filter((g) => g.achievements && g.achievements.total > 0)
    const totalAch = gamesWithAchievements.reduce((s, g) => s + (g.achievements?.total || 0), 0)
    const unlockedAch = gamesWithAchievements.reduce((s, g) => s + (g.achievements?.unlocked || 0), 0)
    const perfectGames = gamesWithAchievements.filter(
      (g) => g.achievements && g.achievements.total > 0 && g.achievements.unlocked === g.achievements.total
    ).length

    // 最近两周
    const recentMinutes = played.reduce((s, g) => s + g.playtime2Weeks, 0)

    return {
      totalGames: games.length,
      playedGames: played.length,
      totalMinutes,
      avgMinutes: played.length > 0 ? totalMinutes / played.length : 0,
      trackedAchGames: gamesWithAchievements.length,
      totalAch,
      unlockedAch,
      achRate: totalAch > 0 ? Math.round((unlockedAch / totalAch) * 1000) / 10 : 0,
      perfectGames,
      recentMinutes
    }
  }, [games])

  // playtimeForever 与区间边界均使用分钟，避免单位转换回归。
  const playtimeDist = useMemo(() => buildPlaytimeDistribution(games), [games])

  // 标签统计（排除平台特性标签，仅展示游戏类型）
  const tagStats = useMemo(() => buildGameplayTagStats(games, 10), [games])

  // 成就分布（仅统计已拉取且含有效成就的游戏，互斥区间无重复计数）
  const achievementDist = useMemo(() => buildAchievementDistribution(games), [games])

  // 没有数据
  if (games.length === 0) {
    return (
      <PageState
        type="empty"
        title="还没有可分析的数据"
        description="先加载游戏库，再从游玩时间、类型和成就中发现趋势。"
        primaryAction={{ label: '前往游戏库', href: '#/library' }}
        icon={BarChart3}
      />
    )
  }

  const maxAchievementBucket = Math.max(...achievementDist.map((item) => item.value), 1)
  const topGames = games.slice(0, 8)
  const maxTopGamePlaytime = Math.max(topGames[0]?.playtimeForever || 1, 1)

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="mx-auto min-h-full max-w-[1600px] px-8 py-8"
    >
      <PageHeader
        eyebrow="DATA ARCHIVE · PLAYTIME SIGNALS"
        title="从时间里发现趋势"
        description="用一张主图回答时间分布，把成就、类型与高投入游戏收进结构均衡的档案视图。"
        icon={Archive}
      />

      {/* 顶部总览卡 */}
      <section className="mb-6 grid overflow-hidden rounded-[20px] border border-steam-border bg-steam-card lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col justify-between border-b border-steam-border p-6 lg:border-b-0 lg:border-r">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-steam-textMuted">SIGNATURE · TOTAL PLAYTIME</p>
            <div className="mt-4 flex items-end gap-2">
              <span className="text-4xl font-bold leading-none tracking-[-0.5px] text-steam-text tabular-nums">
                {Math.round(stats.totalMinutes / 60).toLocaleString()}
              </span>
              <span className="pb-1 text-base font-medium text-steam-cyan">小时</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-steam-textDim">
              {stats.playedGames} 款游戏留下了有效时长，平均每款投入 {formatPlaytime(stats.avgMinutes)}。
            </p>
          </div>
          <div className="mt-6">
            <div className="h-2.5 overflow-hidden rounded-full bg-steam-cardHover">
              <div
                className="h-full rounded-full bg-steam-accent"
                style={{ width: `${stats.totalGames > 0 ? (stats.playedGames / stats.totalGames) * 100 : 0}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-steam-textMuted">
              游戏库探索率 {stats.totalGames > 0 ? Math.round((stats.playedGames / stats.totalGames) * 100) : 0}%
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2">
          {[
            { label: 'LIBRARY', value: `${stats.totalGames} 款`, detail: `${stats.playedGames} 款已游玩`, icon: Gamepad2, color: 'text-steam-accent' },
            { label: 'RECENT 2 WEEKS', value: formatPlaytime(stats.recentMinutes), detail: '近期投入', icon: Calendar, color: 'text-steam-cyan' },
            { label: 'ACHIEVEMENTS', value: `${formatNumber(stats.unlockedAch)}/${formatNumber(stats.totalAch)}`, detail: `${stats.perfectGames} 款完美`, icon: Trophy, color: 'text-steam-gold' },
            { label: 'AVERAGE', value: formatPlaytime(stats.avgMinutes), detail: '每款已游玩游戏', icon: TrendingUp, color: 'text-steam-accent' }
          ].map(({ label, value, detail, icon: Icon, color }, index) => (
            <div key={label} className={`flex flex-col justify-center p-5 ${index % 2 === 0 ? 'border-r border-steam-border' : ''} ${index < 2 ? 'border-b border-steam-border' : ''}`}>
              <div className="flex items-center gap-2">
                <Icon size={15} className={color} />
                <span className="text-[11px] font-semibold tracking-[0.1em] text-steam-textMuted">{label}</span>
              </div>
              <p className="mt-3 text-xl font-semibold text-steam-text tabular-nums">{value}</p>
              <p className="mt-1 text-xs text-steam-textDim">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 第一行：8:4 等高 Bento（时长分布柱状图 + 成就完成率） */}
      <div className="mb-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex h-full flex-col rounded-[20px] border border-steam-border bg-steam-card p-6 lg:col-span-8"
        >
          <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">PRIMARY QUESTION</p>
          <div className="mb-5 mt-2 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-steam-text">游戏时间集中在哪些区间？</h2>
              <p className="mt-1 text-sm text-steam-textDim">按游戏累计时长划分，直观观察游戏库的投入深度。</p>
            </div>
            <BarChart3 size={20} className="shrink-0 text-steam-accent" />
          </div>
          <div className="mt-auto min-h-[300px] flex-1">
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={playtimeDist} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
                <XAxis dataKey="label" tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 13 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 13 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [`${value} 款`, '游戏数量']}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} fill="rgb(var(--color-accent))" maxBarSize={68} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex h-full flex-col justify-between rounded-[20px] border border-steam-border bg-steam-bgSoft p-6 lg:col-span-4"
        >
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-steam-gold">ACHIEVEMENT TIERS</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-steam-text">成就完成率分布</h2>
              <Trophy size={18} className="text-steam-gold" />
            </div>
            <p className="mt-1 text-xs text-steam-textDim">仅统计已同步且包含有效成就的游戏</p>

            {achievementDist.length > 0 ? (
              <div className="mt-6 space-y-4">
                {achievementDist.map((range) => (
                  <div key={range.name}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-steam-textDim">{range.name}</span>
                      <span className="text-steam-textMuted tabular-nums">{range.value} 款</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-steam-cardHover">
                      <div
                        className="h-full rounded-full bg-steam-gold"
                        style={{ width: `${(range.value / maxAchievementBucket) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-6">
                <PageState
                  compact
                  type="achievements"
                  title="暂无成就数据"
                  description="完成首次成就同步后，这里会显示完成率分布。"
                />
              </div>
            )}
          </div>

          {stats.trackedAchGames > 0 && (
            <div className="mt-6 grid grid-cols-3 gap-2 border-t border-steam-border pt-4 text-center">
              <div className="rounded-xl bg-steam-card px-2 py-2.5">
                <p className="text-[11px] text-steam-textMuted">样本游戏</p>
                <p className="mt-1 text-sm font-semibold text-steam-text tabular-nums">{stats.trackedAchGames} 款</p>
              </div>
              <div className="rounded-xl bg-steam-card px-2 py-2.5">
                <p className="text-[11px] text-steam-textMuted">整体达成</p>
                <p className="mt-1 text-sm font-semibold text-steam-gold tabular-nums">{stats.achRate}%</p>
              </div>
              <div className="rounded-xl bg-steam-card px-2 py-2.5">
                <p className="text-[11px] text-steam-textMuted">全成就</p>
                <p className="mt-1 text-sm font-semibold text-steam-accent tabular-nums">{stats.perfectGames} 款</p>
              </div>
            </div>
          )}
        </motion.section>
      </div>

      {/* 第二行：7:5 等高 Bento（长期偏好类型档案 + 高投入游戏 Top 8） */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex h-full flex-col rounded-[20px] border border-steam-border bg-steam-card p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-steam-cyan">TYPE ARCHIVE</p>
              <h2 className="mt-2 text-lg font-semibold text-steam-text">长期偏好由哪些类型构成？</h2>
              <p className="mt-1 text-xs text-steam-textDim">基于纯游戏玩法类型按累计游玩小时聚合排序</p>
            </div>
            <Star size={19} className="shrink-0 text-steam-gold" />
          </div>
          {tagStats.length > 0 ? (
            <div className="mt-6 grid flex-1 content-between gap-x-8 gap-y-5 sm:grid-cols-2">
              {tagStats.map((tag, index) => (
                <div key={tag.name} className="flex flex-col justify-center">
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-medium text-steam-text">
                      <span className="mr-2 text-xs font-semibold text-steam-accent">{String(index + 1).padStart(2, '0')}</span>
                      {tag.name}
                    </span>
                    <span className="text-xs text-steam-textDim tabular-nums">{formatNumber(tag.hours)}h</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-steam-cardHover">
                    <div
                      className="h-full rounded-full bg-steam-cyan"
                      style={{ width: `${(tag.hours / Math.max(tagStats[0].hours, 1)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6">
              <PageState
                compact
                type="tags"
                title="暂无类型标签"
                description="加载游戏详情后，这里会整理长期类型偏好。"
              />
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="flex h-full flex-col rounded-[20px] border border-steam-border bg-steam-bgSoft p-6 lg:col-span-5"
        >
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-steam-accent">TOP PLAYED</p>
              <h2 className="mt-2 text-lg font-semibold text-steam-text">高投入游戏 Top 8</h2>
            </div>
            <Target size={18} className="text-steam-accent" />
          </div>
          <div className="flex flex-1 flex-col justify-between gap-3">
            {topGames.map((game, i) => (
              <div key={game.appId} className="flex items-center gap-3">
                <span className="w-6 text-right text-xs font-semibold text-steam-accent tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <div className="relative h-11 w-8 shrink-0 overflow-hidden rounded-md bg-steam-bg">
                  <CoverImage
                    coverUrl={game.coverUrl}
                    headerImage={game.headerImage}
                    alt={game.name}
                    compactPlaceholder
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-steam-text">{game.name}</p>
                  <div className="mt-1 flex items-center gap-2.5 text-xs text-steam-textDim">
                    <span className="shrink-0 tabular-nums">{formatPlaytime(game.playtimeForever)}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-steam-cardHover">
                      <div
                        className="h-full rounded-full bg-steam-accent"
                        style={{ width: `${(game.playtimeForever / maxTopGamePlaytime) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.section>
      </div>
    </motion.div>
  )
}
