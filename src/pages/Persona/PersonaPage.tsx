import { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer
} from 'recharts'
import { UserCircle2, TrendingUp, Sparkles, Hash, Zap } from 'lucide-react'
import { useLibraryStore } from '@/stores'
import { analyzePersona } from '@/utils'
import { PLAYER_TYPE_LABELS, PLAYER_TYPE_DESCRIPTIONS } from '@/types'
import type { PlayerType } from '@/types'
import { PageHeader, PageState } from '@/components/ui'

const EMPHASIZED_LINE_PATTERN = /^\*\*(.+?)\*\*[:：]?\s*(.*)$/

export function PersonaPage(): JSX.Element {
  const games = useLibraryStore((s) => s.games)
  const playerSummary = useLibraryStore((s) => s.playerSummary)
  const persona = useMemo(() => {
    if (games.length === 0) return null
    return analyzePersona(games)
  }, [games])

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

  const radarData = [
    { name: '硬核', value: persona.dimensions.hardcore },
    { name: '社交', value: persona.dimensions.social },
    { name: '竞技', value: persona.dimensions.competitive },
    { name: '探索', value: persona.dimensions.exploration },
    { name: '休闲', value: persona.dimensions.casual },
    { name: '收藏', value: persona.dimensions.collection }
  ]

  const totalHours = games.reduce((s, g) => s + g.playtimeForever / 60, 0)

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-full px-8 py-8"
    >
      <PageHeader
        eyebrow="PLAYER PROFILE · EXPLAINED"
        title="理解你的玩家画像"
        description="画像不是一个标签，而是对时间投入、类型偏好与游玩习惯的可解释总结。"
        icon={UserCircle2}
      />

      {/* 顶部玩家身份 */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 grid gap-6 rounded-[20px] border border-steam-border bg-steam-card p-6 lg:grid-cols-[auto_minmax(0,1fr)_240px] lg:items-center"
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
                <UserCircle2 size={34} className="text-steam-textMuted" />
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">PRIMARY IDENTITY</p>
            <h2 className="mt-2 text-2xl font-bold text-steam-text">
              {playerSummary?.personaName || '匿名玩家'}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[22px] text-steam-textDim">
              {PLAYER_TYPE_DESCRIPTIONS[persona.primaryType]}
            </p>
          </div>

          <div className="border-t border-steam-border pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-steam-textMuted">PROFILE SAMPLE</p>
            <p className="mt-2 text-[30px] font-bold leading-9 text-steam-text">{Math.round(totalHours).toLocaleString()}</p>
            <p className="text-sm font-medium text-steam-cyan">小时样本</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-lg border border-steam-accent/30 bg-steam-accent/10 px-2.5 py-1 text-xs text-steam-accent">
                {PLAYER_TYPE_LABELS[persona.primaryType]}
              </span>
              <span className="rounded-lg border border-steam-border bg-steam-bg px-2.5 py-1 text-xs text-steam-textDim">
                {PLAYER_TYPE_LABELS[persona.secondaryType]}
              </span>
            </div>
          </div>
      </motion.div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* 属性维度雷达图 */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
          className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5 xl:sticky xl:top-8 xl:col-start-2 xl:row-start-1"
        >
          <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-steam-text">
            <TrendingUp size={16} className="text-steam-accent" />
            六维倾向
          </h3>
          <p className="text-xs leading-5 text-steam-textDim">维度用于解释画像，不代表能力高低。</p>
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgb(var(--color-border))" />
              <PolarAngleAxis dataKey="name" tick={{ fill: 'rgb(var(--color-text-dim))', fontSize: 11 }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
              <Radar
                name="属性"
                dataKey="value"
                stroke="rgb(var(--color-accent))"
                fill="rgb(var(--color-accent))"
                fillOpacity={0.2}
                strokeWidth={2}
              />
            </RadarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* 形象解读 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="rounded-[20px] border border-steam-border bg-steam-card p-6 xl:col-start-1 xl:row-start-1"
        >
          <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">PROFILE EXPLANATION</p>
          <h2 className="mb-5 mt-2 flex items-center gap-2 text-lg font-medium text-steam-text">
            <Sparkles size={16} className="text-steam-gold" />
            为什么是这样的玩家？
          </h2>
          <div className="prose prose-sm max-w-none">
            {persona.description.split('\n').map((line, i) => {
              const emphasized = line.match(EMPHASIZED_LINE_PATTERN)
              if (emphasized) {
                return (
                  <p key={i} className="mb-3 text-sm leading-6 text-steam-textDim">
                    <span className="font-semibold text-steam-text">{emphasized[1]}：</span>
                    {emphasized[2]}
                  </p>
                )
              }
              if (line.trim()) {
                return (
                  <p key={i} className="mb-3 text-sm leading-6 text-steam-textDim">
                    {line}
                  </p>
                )
              }
              return null
            })}
          </div>
        </motion.div>

        {/* 核心标签 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="rounded-[20px] border border-steam-border bg-steam-card p-6 xl:col-start-1"
        >
          <h3 className="mb-5 flex items-center gap-2 text-sm font-medium text-steam-text">
            <Hash size={16} className="text-steam-accent" />
            核心类型档案
          </h3>
          {persona.topTags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {persona.topTags.map((tag, i) => (
              <motion.div
                key={tag.name}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6 + i * 0.05, type: 'spring' }}
                className="group relative"
              >
                <div
                  className="cursor-default rounded-xl border px-3 py-2 text-sm font-medium transition-all"
                  style={{
                    backgroundColor: `rgb(var(--color-accent) / ${0.1 + (10 - i) * 0.03})`,
                    borderColor: `rgb(var(--color-accent) / ${0.2 + (10 - i) * 0.05})`,
                    color: 'rgb(var(--color-text))',
                    fontSize: `${Math.max(0.75, 1 - i * 0.02)}rem`
                  }}
                >
                  {tag.name}
                </div>
                {/* Tooltip */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5
                  bg-steam-bg border border-steam-border rounded-lg text-xs
                  opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  <span className="text-steam-accent font-medium">{tag.hours.toLocaleString()} 小时</span>
                  <span className="text-steam-textDim"> · 占比 {tag.percentage}%</span>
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
        </motion.div>

        {/* 游玩习惯 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5 xl:col-start-2"
        >
          <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-steam-text">
            <Zap size={16} className="text-steam-gold" />
            游玩习惯
          </h3>
          <div className="space-y-2">
            {persona.habits.map((habit, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.7 + i * 0.1 }}
                className="flex items-start gap-2 rounded-xl border border-steam-border bg-steam-card p-3"
              >
                <span className="text-steam-accent mt-0.5">▸</span>
                <span className="text-sm text-steam-textDim">{habit}</span>
              </motion.div>
            ))}
          </div>

          {/* 类型得分排行 */}
          <div className="mt-6 space-y-1.5">
            <p className="text-xs text-steam-textDim mb-2">类型倾向得分</p>
            {Object.entries(persona.typeScores)
              .filter(([, score]) => score > 0)
              .sort(([, a], [, b]) => b - a)
              .slice(0, 5)
              .map(([type, score]) => (
                <div key={type} className="flex items-center gap-2">
                  <span className="text-xs text-steam-textDim w-20 truncate">
                    {PLAYER_TYPE_LABELS[type as PlayerType]}
                  </span>
                  <div className="flex-1 h-1.5 bg-steam-bg rounded-full overflow-hidden">
                    <div
                      className="h-full bg-steam-accent rounded-full"
                      style={{ width: `${Math.min(100, score / 10)}%` }}
                    />
                  </div>
                  <span className="text-xs text-steam-textDim w-8 text-right">
                    {Math.round(score)}
                  </span>
                </div>
              ))}
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
