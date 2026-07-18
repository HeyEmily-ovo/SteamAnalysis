import { clsx } from 'clsx'

interface ProgressBarProps {
  value: number
  max: number
  /** 显示百分比文字 */
  showLabel?: boolean
  /** 自定义颜色 */
  color?: string
  /** 高度大小 */
  size?: 'sm' | 'md' | 'lg'
  /** 是否显示动画 */
  animated?: boolean
}

export function ProgressBar({
  value,
  max,
  showLabel = true,
  color = 'bg-steam-accent',
  size = 'md',
  animated = true
}: ProgressBarProps): JSX.Element {
  const percent = max > 0 ? Math.min((value / max) * 100, 100) : 0

  const sizes = {
    sm: 'h-1',
    md: 'h-2',
    lg: 'h-3'
  }

  return (
    <div className="w-full">
      <div className={clsx('overflow-hidden rounded-full bg-steam-cardHover', sizes[size])}>
        <div
          className={clsx(
            'h-full rounded-full',
            color,
            animated && 'progress-bar'
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {showLabel && (
        <div className="mt-2 flex justify-between">
          <span className="text-[10px] text-steam-textMuted">
            {value} / {max}
          </span>
          <span className="text-[10px] font-medium text-steam-accent">
            {percent.toFixed(1)}%
          </span>
        </div>
      )}
    </div>
  )
}
