import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface PageHeaderProps {
  eyebrow: string
  title: string
  description: string
  icon: LucideIcon
  actions?: ReactNode
}

/**
 * 页面统一标题区，对齐 Figma 的数据标签、32px 标题与辅助说明层级。
 */
export function PageHeader({ eyebrow, title, description, icon: Icon, actions }: PageHeaderProps): JSX.Element {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
      <div>
        <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-steam-accent">
          <Icon size={13} />
          {eyebrow}
        </p>
        <h1 className="text-[32px] font-bold leading-[42px] tracking-[-0.4px] text-steam-text">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-[22px] text-steam-textDim">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
