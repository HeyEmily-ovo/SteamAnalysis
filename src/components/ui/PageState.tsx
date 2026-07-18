import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  BarChart3,
  Clock3,
  FileQuestion,
  Gamepad2,
  KeyRound,
  LoaderCircle,
  Search,
  ServerCrash,
  ShieldAlert,
  Tags,
  WifiOff
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { clsx } from 'clsx'

export type PageStateType =
  | 'setup'
  | 'ready'
  | 'loading'
  | 'empty'
  | 'privacy'
  | 'network'
  | 'timeout'
  | 'forbidden'
  | 'rate-limit'
  | 'server'
  | 'error'
  | 'search'
  | 'achievements'
  | 'tags'

export interface PageStateAction {
  label: string
  onClick?: () => void
  href?: string
  external?: boolean
  disabled?: boolean
}

export interface PageStateProps {
  type: PageStateType
  title: string
  description: ReactNode
  detail?: ReactNode
  primaryAction?: PageStateAction
  secondaryAction?: PageStateAction
  progress?: number
  progressLabel?: string
  compact?: boolean
  icon?: LucideIcon
  className?: string
}

const ICONS: Record<PageStateType, LucideIcon> = {
  setup: KeyRound,
  ready: Gamepad2,
  loading: LoaderCircle,
  empty: FileQuestion,
  privacy: ShieldAlert,
  network: WifiOff,
  timeout: Clock3,
  forbidden: KeyRound,
  'rate-limit': Clock3,
  server: ServerCrash,
  error: AlertTriangle,
  search: Search,
  achievements: BarChart3,
  tags: Tags
}

const TONES: Record<PageStateType, { icon: string; iconBox: string }> = {
  setup: { icon: 'text-steam-accent', iconBox: 'border-steam-accent/30 bg-steam-accent/10' },
  ready: { icon: 'text-steam-cyan', iconBox: 'border-steam-cyan/30 bg-steam-cyan/10' },
  loading: { icon: 'text-steam-accent', iconBox: 'border-steam-accent/30 bg-steam-accent/10' },
  empty: { icon: 'text-steam-textMuted', iconBox: 'border-steam-border bg-steam-card' },
  privacy: { icon: 'text-steam-warning', iconBox: 'border-steam-warning/30 bg-steam-warning/10' },
  network: { icon: 'text-steam-danger', iconBox: 'border-steam-danger/30 bg-steam-danger/10' },
  timeout: { icon: 'text-steam-warning', iconBox: 'border-steam-warning/30 bg-steam-warning/10' },
  forbidden: { icon: 'text-steam-danger', iconBox: 'border-steam-danger/30 bg-steam-danger/10' },
  'rate-limit': { icon: 'text-steam-warning', iconBox: 'border-steam-warning/30 bg-steam-warning/10' },
  server: { icon: 'text-steam-warning', iconBox: 'border-steam-warning/30 bg-steam-warning/10' },
  error: { icon: 'text-steam-danger', iconBox: 'border-steam-danger/30 bg-steam-danger/10' },
  search: { icon: 'text-steam-textMuted', iconBox: 'border-steam-border bg-steam-card' },
  achievements: { icon: 'text-steam-gold', iconBox: 'border-steam-gold/30 bg-steam-gold/10' },
  tags: { icon: 'text-steam-cyan', iconBox: 'border-steam-cyan/30 bg-steam-cyan/10' }
}

function StateAction({ action, primary }: { action: PageStateAction; primary: boolean }): JSX.Element {
  const className = clsx(
    'inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    primary
      ? 'bg-steam-accent text-steam-bg hover:bg-steam-accentHover'
      : 'border border-steam-border bg-steam-card text-steam-textDim hover:bg-steam-cardHover hover:text-steam-text'
  )

  if (action.href) {
    return (
      <a
        href={action.href}
        className={className}
        target={action.external ? '_blank' : undefined}
        rel={action.external ? 'noreferrer' : undefined}
      >
        {action.label}
      </a>
    )
  }

  return (
    <button type="button" onClick={action.onClick} disabled={action.disabled} className={className}>
      {action.label}
    </button>
  )
}

/** 统一页面及局部加载、空白和错误状态。 */
export function PageState({
  type,
  title,
  description,
  detail,
  primaryAction,
  secondaryAction,
  progress,
  progressLabel,
  compact = false,
  icon,
  className
}: PageStateProps): JSX.Element {
  const Icon = icon || ICONS[type]
  const tone = TONES[type]
  const normalizedProgress = progress == null ? null : Math.min(Math.max(progress, 0), 100)

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role={type === 'loading' ? 'status' : undefined}
      aria-live={type === 'loading' ? 'polite' : undefined}
      className={clsx(
        'flex flex-col items-center justify-center text-center',
        compact ? 'min-h-40 rounded-[20px] border border-dashed border-steam-border bg-steam-bgSoft px-6 py-8' : 'min-h-full px-8 py-12',
        className
      )}
    >
      <div
        className={clsx(
          'flex items-center justify-center border',
          compact ? 'h-12 w-12 rounded-2xl' : 'h-20 w-20 rounded-[20px]',
          tone.iconBox
        )}
      >
        <Icon
          size={compact ? 22 : 34}
          className={clsx(tone.icon, type === 'loading' && 'animate-spin')}
          aria-hidden="true"
        />
      </div>

      <h2 className={clsx('font-bold tracking-[-0.2px] text-steam-text', compact ? 'mt-4 text-base' : 'mt-6 text-xl')}>
        {title}
      </h2>
      <div className={clsx('max-w-lg text-steam-textDim', compact ? 'mt-1 text-xs leading-5' : 'mt-2 text-sm leading-6')}>
        {description}
      </div>

      {detail ? (
        <div className="mt-5 w-full max-w-lg rounded-2xl border border-steam-border bg-steam-card p-4 text-left text-xs leading-5 text-steam-textDim">
          {detail}
        </div>
      ) : null}

      {normalizedProgress != null ? (
        <div className="mt-6 w-full max-w-80">
          <div
            className="h-2 overflow-hidden rounded-full bg-steam-cardHover"
            role="progressbar"
            aria-label={progressLabel || '加载进度'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(normalizedProgress)}
          >
            <div className="progress-bar h-full rounded-full bg-steam-accent" style={{ width: `${normalizedProgress}%` }} />
          </div>
          {progressLabel ? <p className="mt-2 text-xs text-steam-textMuted">{progressLabel}</p> : null}
        </div>
      ) : null}

      {primaryAction || secondaryAction ? (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {primaryAction ? <StateAction action={primaryAction} primary /> : null}
          {secondaryAction ? <StateAction action={secondaryAction} primary={false} /> : null}
        </div>
      ) : null}
    </motion.section>
  )
}
