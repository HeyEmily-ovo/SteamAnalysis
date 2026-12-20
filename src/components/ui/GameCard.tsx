import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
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
  /** 列表视图下相对于最高游玩时长的比例 (0-1)，用于背景进度条填充 */
  playtimeRatio?: number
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

export interface CoverImageProps {
  coverUrl?: string
  headerImage?: string
  alt?: string
  className?: string
  compactPlaceholder?: boolean
}

/**
 * 封面图组件 — 支持多级回退
 * Steam 封面格式：library_600x900_2x.jpg (1200×1800, 2:3 比例)
 * 回退链：2x 封面 → 标准封面 → header_image → 占位符
 */
export function CoverImage({
  coverUrl,
  headerImage,
  alt = '',
  className,
  compactPlaceholder = false
}: CoverImageProps): JSX.Element {
  // 构建回退 URL 列表
  const urlChain = useMemo(() => {
    const urls: string[] = []
    if (coverUrl) {
      urls.push(coverUrl)
      // 如果 coverUrl 是 _2x 版本，添加非 2x 版本作为回退
      if (coverUrl.includes('_2x')) {
        urls.push(coverUrl.replace('_2x', ''))
      }
    }
    // header_image 作为最终回退（Store API 保证存在）
    if (headerImage && !urls.includes(headerImage)) {
      urls.push(headerImage)
    }
    return urls
  }, [coverUrl, headerImage])

  const [urlIndex, setUrlIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const prevCoverUrlRef = useRef(coverUrl)

  useEffect(() => {
    if (prevCoverUrlRef.current !== coverUrl) {
      prevCoverUrlRef.current = coverUrl
      setUrlIndex(0)
      setLoaded(false)
      setError(false)
      return
    }
    // coverUrl 未变但后台同步补全了 headerImage：若此前已耗尽回退链，自动继续尝试新候选项
    if (error && urlIndex + 1 < urlChain.length) {
      setUrlIndex(urlIndex + 1)
      setLoaded(false)
      setError(false)
    }
  }, [coverUrl, error, urlChain.length, urlIndex])

  const handleError = useCallback(() => {
    if (urlIndex + 1 < urlChain.length) {
      setUrlIndex(prev => prev + 1)
      setLoaded(false)
    } else {
      setError(true)
    }
  }, [urlIndex, urlChain.length])

  const currentUrl = urlChain[urlIndex] || ''

  if (error || urlChain.length === 0) {
    return (
      <div className={`flex h-full w-full flex-col items-center justify-center gap-2 text-steam-textDim ${className || ''}`}>
        <Play size={compactPlaceholder ? 16 : 32} />
        {!compactPlaceholder && <span className="text-xs">暂无封面</span>}
      </div>
    )
  }

  return (
    <>
      <img
        key={currentUrl}
        src={currentUrl}
        alt={alt}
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

export function GameCard({
  game,
  index,
  viewMode,
  onSelect,
  selected,
  compact = false,
  playtimeRatio = 0
}: GameCardProps): JSX.Element {
  const recentHours = game.playtime2Weeks / 60
  const achievementRate = game.achievements
    ? game.achievements.total > 0
      ? game.achievements.unlocked / game.achievements.total
      : 0
    : 0
  const isPerfectAchievement = !!(
    game.achievements &&
    game.achievements.total > 0 &&
    game.achievements.unlocked === game.achievements.total
  )

  const handleSelectionKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!onSelect || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    onSelect(game)
  }

  if (viewMode === 'list') {
    const fillPercent = playtimeRatio > 0 ? Math.max(2, Math.min(100, playtimeRatio * 100)) : 0
    const fillToken = isPerfectAchievement ? '--color-gold' : '--color-accent'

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
          game-card-auto relative flex items-center gap-5 overflow-hidden rounded-2xl border px-5 py-4 transition-colors
          ${onSelect ? 'cursor-pointer card-hover' : ''}
          ${selected ? 'border-steam-accent bg-steam-accent/10 ring-2 ring-steam-accent/30' : 'border-steam-border bg-steam-card'}
        `}
      >
        {/* 方案 D：相对时长背景填充（全成就琥珀金 / 普通经典冰蓝） */}
        {fillPercent > 0 && (
          <>
            <div
              aria-hidden="true"
              data-testid="list-playtime-fill"
              data-tone={isPerfectAchievement ? 'gold' : 'accent'}
              className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-500 ease-out"
              style={{
                width: `${fillPercent}%`,
                background: `linear-gradient(90deg, rgb(var(${fillToken}) / 0.2) 0%, rgb(var(${fillToken}) / 0.06) 100%)`,
                borderRight: `2px solid rgb(var(${fillToken}) / ${isPerfectAchievement ? 0.55 : 0.5})`
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-500 ease-out"
              style={{
                width: `${fillPercent}%`,
                backgroundColor: `rgb(var(${fillToken}) / ${isPerfectAchievement ? 0.6 : 0.45})`
              }}
            />
          </>
        )}

        {/* 封面（2:3 标准比例） */}
        <div className="relative z-10 h-[84px] w-14 shrink-0 overflow-hidden rounded-xl bg-steam-bg shadow-md shadow-black/20">
          <CoverImage coverUrl={game.coverUrl} headerImage={game.headerImage} alt={game.name} compactPlaceholder />
        </div>

        {/* 信息 */}
        <div className="relative z-10 min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-steam-text">{game.name}</h3>
          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-sm text-steam-textDim">
            <span className="flex items-center gap-1.5">
              <Clock size={14} className="text-steam-cyan" />
              <PlaytimeValue minutes={game.playtimeForever} />
            </span>
            {game.playtime2Weeks > 0 && (
              <span className="flex items-center gap-1.5 text-steam-cyan">
                <Calendar size={14} />
                <span>近两周</span>
                {game.playtime2Weeks < 60 ? (
                  <span className="font-bold tabular-nums">{game.playtime2Weeks}m</span>
                ) : (
                  <PlaytimeValue minutes={game.playtime2Weeks} label="近两周游玩" />
                )}
              </span>
            )}
          </div>
        </div>

        {onSelect && (
          <div
            aria-hidden="true"
            className={`relative z-10 flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors ${selected
              ? 'border-steam-accent bg-steam-accent text-steam-bg'
              : 'border-steam-textMuted/50 bg-steam-bgSoft text-steam-textMuted'
            }`}
          >
            <Check size={13} strokeWidth={3} className={selected ? 'opacity-100' : 'opacity-0'} />
            {selected ? '已选择' : '选择'}
          </div>
        )}

        {/* 成就（增大字号与图标，全成就高亮琥珀金） */}
        {game.achievements && game.achievements.total > 0 && (
          <div className="relative z-10 hidden shrink-0 items-center gap-2 text-base tabular-nums sm:flex">
            <Trophy size={16} className={isPerfectAchievement ? 'text-steam-gold' : 'text-steam-textDim'} />
            <span className="font-medium text-steam-textDim">
              {game.achievements.unlocked}/{game.achievements.total}
            </span>
            <span className={`font-bold ${isPerfectAchievement ? 'text-steam-gold' : 'text-steam-accent'}`}>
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
        <CoverImage coverUrl={game.coverUrl} headerImage={game.headerImage} alt={game.name} />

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
          <div className="absolute bottom-3 left-3 rounded-md border border-steam-cyan/30 bg-steam-bg/90 px-2.5 py-1 text-xs font-semibold text-steam-cyan backdrop-blur-sm">
            近两周 {game.playtime2Weeks < 60 ? `${game.playtime2Weeks}m` : `${formatHoursValue(game.playtime2Weeks)}h`}
          </div>
        )}
      </div>

      {/* 信息区 */}
      <div className={`flex flex-col ${compact ? 'min-h-[112px] p-3.5' : 'min-h-[152px] p-4'}`}>
        <h3 className={`${compact ? 'truncate' : 'line-clamp-2 min-h-11'} text-[15px] font-semibold leading-snug text-steam-text`}>
          {game.name}
        </h3>

        {game.tags.length > 0 && (
          <div className={`${compact ? 'mt-1.5' : 'mt-2'} flex min-h-6 items-center gap-1.5 overflow-hidden`}>
            {game.tags.slice(0, compact ? 1 : 2).map((tag) => (
              <span key={tag} className="shrink-0 rounded-md bg-steam-bg px-2 py-0.5 text-xs text-steam-textMuted">
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* 总时长 */}
        <div className="mt-auto flex items-end justify-between pt-3">
          <span className="flex items-center gap-1 text-xs font-medium tracking-[0.06em] text-steam-textMuted">
            <Clock size={12} />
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
              <span className="flex items-center gap-1 text-xs text-steam-textMuted">
                <Trophy size={12} className={achievementRate === 1 ? 'text-steam-gold' : ''} />
                成就
              </span>
              <span className="text-xs font-medium text-steam-textDim tabular-nums">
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
