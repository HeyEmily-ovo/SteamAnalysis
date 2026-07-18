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
import { PageHeader, PageState } from '@/components/ui'
import { buildGameplayTagStats, buildPlaytimeDistribution, formatPlaytime, formatNumber } from '@/utils'

export function StatsPage(): JSX.Element {
  const games = useLibraryStore((s) => s.games)

  // 主题感知的图表 tooltip 样式
  const tooltipStyle = {
    backgroundColor: 'rgb(var(--color-card))',
    border: '1px solid rgb(var(--color-border))',
    borderRadius: '12px',
    color: 'rgb(var(--color-text))',
    fontSize: '12px',
    boxShadow: '0 2px 8px rgb(var(--color-bg) / 0.32)'
  }

  const stats = useMemo(() => {
    const played = games.filter((g) => g.playtimeForever > 0)
    const totalMinutes = played.reduce((s, g) => s + g.playtimeForever, 0)

    // 成就统计
    const gamesWithAchievements = played.filter((g) => g.achievements && g.achievements.total > 0)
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
      totalAch,
      unlockedAch,
      perfectGames,
      recentMinutes
    }
  }, [games])

  // playtimeForever 与区间边界均使用分钟，避免单位转换回归。
  const playtimeDist = useMemo(() => buildPlaytimeDistribution(games), [games])

  // 标签统计（排除平台特性标签，仅展示游戏类型）
  const tagStats = useMemo(() => buildGameplayTagStats(games), [games])

  // 成就分布（饼图）
  const achievementDist = useMemo(() => {
    const ranges = [
      { name: '0%', min: 0, max: 0 },
      { name: '1-25%', min: 1, max: 25 },
      { name: '25-50%', min: 25, max: 50 },
      { name: '50-75%', min: 50, max: 75 },
      { name: '75-99%', min: 75, max: 99 },
      { name: '100%', min: 100, max: 100 }
    ]
    return ranges.map((r) => {
      const count = games.filter((g) => {
        if (!g.achievements || g.achievements.total === 0) return r.min === 0
        const rate = Math.round((g.achievements.unlocked / g.achievements.total) * 100)
        return rate >= r.min && rate <= r.max
      }).length
      return { name: r.name, value: count }
    }).filter((r) => r.value > 0)
  }, [games])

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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-full px-8 py-8"
    >
      <PageHeader
        eyebrow="DATA ARCHIVE · PLAYTIME SIGNALS"
        title="从时间里发现趋势"
        description="用一张主图回答时间分布，把成就、类型与高投入游戏收进辅助档案。"
        icon={Archive}
      />

      <section className="mb-6 grid overflow-hidden rounded-[20px] border border-steam-border bg-steam-card lg:grid-cols-[1.2fr_1fr]">
        <div className="border-b border-steam-border p-6 lg:border-b-0 lg:border-r">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-textMuted">SIGNATURE · TOTAL PLAYTIME</p>
          <div className="mt-4 flex items-end gap-2">
            <span className="text-[30px] font-bold leading-9 tracking-[-0.5px] text-steam-text">
              {Math.round(stats.totalMinutes / 60).toLocaleString()}
            </span>
            <span className="pb-1 text-base font-medium text-steam-cyan">小时</span>
          </div>
          <p className="mt-4 text-sm leading-[22px] text-steam-textDim">
            {stats.playedGames} 款游戏留下了有效时长，平均每款投入 {formatPlaytime(stats.avgMinutes)}。
          </p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-steam-cardHover">
            <div
              className="h-full rounded-full bg-steam-accent"
              style={{ width: `${stats.totalGames > 0 ? (stats.playedGames / stats.totalGames) * 100 : 0}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-steam-textMuted">游戏库探索率 {stats.totalGames > 0 ? Math.round((stats.playedGames / stats.totalGames) * 100) : 0}%</p>
        </div>
        <div className="grid grid-cols-2">
          {[
            { label: 'LIBRARY', value: `${stats.totalGames} 款`, detail: `${stats.playedGames} 款已游玩`, icon: Gamepad2, color: 'text-steam-accent' },
            { label: 'RECENT 2 WEEKS', value: formatPlaytime(stats.recentMinutes), detail: '近期投入', icon: Calendar, color: 'text-steam-cyan' },
            { label: 'ACHIEVEMENTS', value: `${formatNumber(stats.unlockedAch)}/${formatNumber(stats.totalAch)}`, detail: `${stats.perfectGames} 款完美`, icon: Trophy, color: 'text-steam-gold' },
            { label: 'AVERAGE', value: formatPlaytime(stats.avgMinutes), detail: '每款已游玩游戏', icon: TrendingUp, color: 'text-steam-accent' }
          ].map(({ label, value, detail, icon: Icon, color }, index) => (
            <div key={label} className={`p-5 ${index % 2 === 0 ? 'border-r border-steam-border' : ''} ${index < 2 ? 'border-b border-steam-border' : ''}`}>
              <div className="flex items-center gap-2">
                <Icon size={13} className={color} />
                <span className="text-[9px] font-semibold tracking-[0.12em] text-steam-textMuted">{label}</span>
              </div>
              <p className="mt-3 text-lg font-semibold text-steam-text">{value}</p>
              <p className="mt-1 text-[10px] text-steam-textDim">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* 时长分布柱状图 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="rounded-[20px] border border-steam-border bg-steam-card p-6"
        >
          <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">PRIMARY QUESTION</p>
          <div className="mb-5 mt-2 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-medium text-steam-text">游戏时间集中在哪些区间？</h2>
              <p className="mt-1 text-xs text-steam-textDim">按游戏累计时长划分，直接观察游戏库的投入深度。</p>
            </div>
            <BarChart3 size={18} className="shrink-0 text-steam-accent" />
          </div>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={playtimeDist} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
              <XAxis dataKey="label" tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: number) => [`${value} 款`, '游戏数量']}
              />
              <Bar dataKey="count" radius={[8, 8, 0, 0]} fill="rgb(var(--color-accent))" maxBarSize={54} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* 成就分布档案 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5"
        >
          <div className="flex items-center gap-2">
            <Trophy size={15} className="text-steam-gold" />
            <h2 className="text-sm font-medium text-steam-text">成就完成率</h2>
          </div>
          {achievementDist.length > 0 ? (
            <div className="mt-5 space-y-4">
              {achievementDist.map((range) => (
                <div key={range.name}>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-steam-textDim">{range.name}</span>
                    <span className="text-steam-textMuted">{range.value} 款</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-steam-cardHover">
                    <div
                      className="h-full rounded-full bg-steam-gold"
                      style={{ width: `${(range.value / Math.max(...achievementDist.map((item) => item.value), 1)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <PageState
              compact
              type="achievements"
              title="暂无成就数据"
              description="完成首次成就同步后，这里会显示完成率分布。"
            />
          )}
        </motion.div>

        {/* 类型偏好档案 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="rounded-[20px] border border-steam-border bg-steam-card p-6"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">TYPE ARCHIVE</p>
              <h2 className="mt-2 text-lg font-medium text-steam-text">长期偏好由哪些类型构成？</h2>
            </div>
            <Star size={17} className="shrink-0 text-steam-gold" />
          </div>
          {tagStats.length > 0 ? (
            <div className="mt-6 grid gap-x-8 gap-y-4 md:grid-cols-2">
              {tagStats.map((tag, index) => (
                <div key={tag.name}>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-steam-textDim"><span className="mr-2 text-steam-accent">{String(index + 1).padStart(2, '0')}</span>{tag.name}</span>
                    <span className="text-steam-textMuted">{formatNumber(tag.hours)}h</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-steam-cardHover">
                    <div className="h-full rounded-full bg-steam-cyan" style={{ width: `${(tag.hours / Math.max(tagStats[0].hours, 1)) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <PageState
              compact
              type="tags"
              title="暂无类型标签"
              description="加载游戏详情后，这里会整理长期类型偏好。"
            />
          )}
        </motion.div>

        {/* 玩得最多的游戏 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5"
        >
          <div className="mb-4 flex items-center gap-2">
            <Target size={15} className="text-steam-accent" />
            <h2 className="text-sm font-medium text-steam-text">高投入游戏</h2>
          </div>
          <div className="space-y-3">
            {games.slice(0, 8).map((game, i) => (
              <div key={game.appId} className="flex items-center gap-3">
                <span className="w-5 text-right text-[10px] font-semibold text-steam-accent">{String(i + 1).padStart(2, '0')}</span>
                <div className="h-10 w-7 shrink-0 overflow-hidden rounded-md bg-steam-bg">
                  {game.coverUrl && (
                    <img src={game.coverUrl} alt="" className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-xs text-steam-text">{game.name}</p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-steam-textDim">
                    <span className="shrink-0">{formatPlaytime(game.playtimeForever)}</span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-steam-cardHover">
                      <div
                        className="h-full bg-steam-accent rounded-full"
                        style={{ width: `${(game.playtimeForever / Math.max(games[0]?.playtimeForever || 1, 1)) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
