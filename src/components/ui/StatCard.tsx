import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  color?: string
  delay?: number
}

export function StatCard({ title, value, subtitle, icon: Icon, color = 'text-steam-accent', delay = 0 }: StatCardProps): JSX.Element {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay, type: 'spring', stiffness: 300, damping: 20 }}
      className="card-hover rounded-2xl border border-steam-border bg-steam-card p-5"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.12em] text-steam-textMuted">{title}</p>
          <p className="text-2xl font-bold tracking-[-0.2px] text-steam-text">{value}</p>
          {subtitle && (
            <p className="mt-2 text-xs text-steam-textDim">{subtitle}</p>
          )}
        </div>
        <div className={clsx('rounded-xl border border-steam-border bg-steam-bg p-2.5', color)}>
          <Icon size={18} />
        </div>
      </div>
    </motion.div>
  )
}
