import { useState, useCallback, useMemo } from 'react'
import type { KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import { Clock, Calendar, Trophy, Play, Check } from 'lucide-react'
import type { OwnedGame } from '@/types'

interface GameCardProps {
  game: OwnedGame
  index: number
  viewMode: 'grid' | 'list'
  onSelect?: (game: OwnedGame) => void
  selected?: boolean
  compact?: boolean
}

function formatHoursValue(minutes: number): string {
  if (minutes <= 0) return '0'
  const hours = minutes / 60
  return hours >= 1000 ? `${(hours / 1000).toFixed(1)}k` : hours.toFixed(1)
}

function PlaytimeValue({ minutes, label = '累计游玩' }: { minutes: number; label?: string }): JSX.Element {
  return (
    <span
      aria-label={`${label} ${formatHoursValue(minutes)} 小时`}
      className="inline-flex shrink-0 items-baseline gap-0.5 whitespace-nowrap font-bold tabular-nums text-steam-text"
    >
      <span>{formatHoursValue(minutes)}</span>
      <span className="text-[0.78em] font-semibold text-steam-textDim">h</span>
    </span>
  )
}

/**
 * 封面图组件 — 支持多级回退
 * Steam 封面格式：library_600x900_2x.jpg (1200×1800, 2:3 比例)
 * 回退链：2x 封面 → 标准封面 → header_image → 占位符
 */
function CoverImage({ game, className }: { game: OwnedGame; className?: string }): JSX.Element {
  // 构建回退 URL 列表
  const urlChain = useMemo(() => {
    const urls: string[] = []
    if (game.coverUrl) {
      urls.push(game.coverUrl)
      // 如果 coverUrl 是 _2x 版本，添加非 2x 版本作为回退
      if (game.coverUrl.includes('_2x')) {
        urls.push(game.coverUrl.replace('_2x', ''))
      }
    }
    // header_image 作为最终回退（Store API 保证存在）
    if (game.headerImage) {
      urls.push(game.headerImage)
    }
    return urls
  }, [game.coverUrl, game.headerImage])

  const [urlIndex, setUrlIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)

  const handleError = useCallback(() => {
    if (urlIndex + 1 < urlChain.length) {
      setUrlIndex(prev => prev + 1)
    } else {
      setError(true)
    }
  }, [urlIndex, urlChain.length])

  // coverUrl 变化时重置状态
  const currentUrl = urlChain[urlIndex] || ''

  if (error || urlChain.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center gap-2 text-steam-textDim ${className || ''}`}>
        <Play size={32} />
        <span className="text-xs">暂无封面</span>
      </div>
    )
  }

  return (
    <>
      <img
        key={currentUrl}
        src={currentUrl}
        alt={game.name}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'} ${className || ''}`}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        loading="lazy"
      />
      {!loaded && !error && (
        <div className="absolute inset-0 skeleton" />
      )}
    </>
  )
}

export function GameCard({ game, index, viewMode, onSelect, selected, compact = false }: GameCardProps): JSX.Element {
  const recentHours = game.playtime2Weeks / 60
  const achievementRate = game.achievements
    ? game.achievements.total > 0
      ? game.achievements.unlocked / game.achievements.total
      : 0
    : 0

  const handleSelectionKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!onSelect || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    onSelect(game)
  }

  if (viewMode === 'list') {
    return (
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: Math.min(index, 12) * 0.02 }}
        onClick={() => onSelect?.(game)}
        onKeyDown={handleSelectionKeyDown}
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-pressed={onSelect ? !!selected : undefined}
        aria-label={onSelect ? `${selected ? '取消选择' : '选择'} ${game.name}` : undefined}
        className={`
          game-card-auto flex items-center gap-4 rounded-2xl border p-3
          ${onSelect ? 'cursor-pointer card-hover' : ''}
          ${selected ? 'border-steam-accent bg-steam-accent/10 ring-2 ring-steam-accent/30' : 'border-steam-border bg-steam-card'}
        `}
      >
        {/* 封面 */}
        <div className="relative h-[72px] w-12 shrink-0 overflow-hidden rounded-lg bg-steam-bg">
          <CoverImage game={game} />
        </div>

        {/* 信息 */}
        <div className="flex-1 min-w-0">
          <h3 className="truncate text-sm font-semibold text-steam-text">{game.name}</h3>
          <div className="mt-2 flex items-center gap-4 text-xs text-steam-textDim">
            <span className="flex items-center gap-1">
              <Clock size={11} className="text-steam-cyan" />
              <PlaytimeValue minutes={game.playtimeForever} />
            </span>
            {game.playtime2Weeks > 0 && (
              <span className="flex items-center gap-1 text-steam-accent">
                <Calendar size={11} />
                <span>近两周</span>
                <PlaytimeValue minutes={game.playtime2Weeks} label="近两周游玩" />
              </span>
            )}
          </div>
        </div>

        {onSelect && (
          <div
            aria-hidden="true"
            className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[10px] font-semibold transition-colors ${selected
              ? 'border-steam-accent bg-steam-accent text-steam-bg'
              : 'border-steam-textMuted/50 bg-steam-bgSoft text-steam-textMuted'
            }`}
          >
            <Check size={12} strokeWidth={3} className={selected ? 'opacity-100' : 'opacity-0'} />
            {selected ? '已选择' : '选择'}
          </div>
        )}

        {/* 成就 */}
        {game.achievements && game.achievements.total > 0 && (
          <div className="hidden shrink-0 items-center gap-1.5 text-xs sm:flex">
            <Trophy size={12} className={achievementRate === 1 ? 'text-steam-gold' : 'text-steam-textDim'} />
            <span className="text-steam-textDim">
              {game.achievements.unlocked}/{game.achievements.total}
            </span>
            <span className="text-steam-accent">
              ({Math.round(achievementRate * 100)}%)
            </span>
          </div>
        )}
      </motion.div>
    )
  }

  // Grid 视图
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.025, type: 'spring', stiffness: 300, damping: 25 }}
      onClick={() => onSelect?.(game)}
      onKeyDown={handleSelectionKeyDown}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? !!selected : undefined}
      aria-label={onSelect ? `${selected ? '取消选择' : '选择'} ${game.name}` : undefined}
      className={`
        game-card-auto overflow-hidden border bg-steam-card transition-colors ${compact ? 'rounded-xl' : 'rounded-2xl'}
        ${onSelect ? 'cursor-pointer card-hover' : ''}
        ${selected
          ? 'border-steam-accent bg-steam-accent/10 ring-2 ring-steam-accent ring-offset-2 ring-offset-steam-bg shadow-xl shadow-steam-accent/15'
          : 'border-steam-border'
        }
      `}
    >
      {/* 封面图 — Steam library capsule 标准比例为 2:3 (600×900) */}
      <div className="aspect-[2/3] bg-steam-bg relative overflow-hidden">
        <CoverImage game={game} />

        {onSelect && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-colors ${selected ? 'bg-steam-accent/20' : 'bg-transparent'}`}
          >
            <span className={`absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-sm transition-all ${selected
              ? 'scale-100 border-steam-accent bg-steam-accent text-steam-bg'
              : 'border-white/70 bg-steam-bg/65 text-transparent'
            }`}>
              <Check size={16} strokeWidth={3} />
            </span>
            {selected && (
              <span className="absolute bottom-3 right-3 rounded-full bg-steam-accent px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] text-steam-bg shadow-lg">
                已选择
              </span>
            )}
          </div>
        )}

        {recentHours > 0 && (
          <div className="absolute bottom-3 left-3 rounded-md border border-steam-cyan/30 bg-steam-bg/90 px-2 py-1 text-[10px] font-semibold text-steam-cyan backdrop-blur-sm">
            近两周 {formatHoursValue(game.playtime2Weeks)}h
          </div>
        )}
      </div>

      {/* 信息区 */}
      <div className={`flex flex-col ${compact ? 'min-h-[108px] p-3' : 'min-h-[142px] p-4'}`}>
        <h3 className={`${compact ? 'truncate' : 'line-clamp-2 min-h-10'} text-sm font-semibold leading-5 text-steam-text`}>
          {game.name}
        </h3>

        {game.tags.length > 0 && (
          <div className={`${compact ? 'mt-1.5' : 'mt-2'} flex min-h-5 items-center gap-1.5 overflow-hidden`}>
            {game.tags.slice(0, compact ? 1 : 2).map((tag) => (
              <span key={tag} className="shrink-0 rounded-md bg-steam-bg px-2 py-0.5 text-[10px] text-steam-textMuted">
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* 总时长 */}
        <div className="mt-auto flex items-end justify-between pt-3">
          <span className="flex items-center gap-1 text-[10px] font-medium tracking-[0.08em] text-steam-textMuted">
            <Clock size={11} />
            PLAYTIME
          </span>
          <PlaytimeValue minutes={game.playtimeForever} />
        </div>

        {/* 成就进度 */}
        {game.achievements && game.achievements.total > 0 && (compact ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-steam-bg">
            <div
              className={`h-full rounded-full ${achievementRate === 1 ? 'bg-steam-gold' : 'bg-steam-cyan'}`}
              style={{ width: `${achievementRate * 100}%` }}
            />
          </div>
        ) : (
          <div className="mt-3 border-t border-steam-border pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] text-steam-textMuted">
                <Trophy size={11} className={achievementRate === 1 ? 'text-steam-gold' : ''} />
                成就
              </span>
              <span className="text-[10px] font-medium text-steam-textDim">
                {Math.round(achievementRate * 100)}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-steam-bg">
              <div
                className={`progress-bar h-full rounded-full ${achievementRate === 1 ? 'bg-steam-gold' : 'bg-steam-accent'}`}
                style={{ width: `${achievementRate * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  )
}
