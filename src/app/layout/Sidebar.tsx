import { useMemo } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutGrid,
  ClipboardList,
  BarChart3,
  UserCircle2,
  Settings,
  Gamepad2
} from 'lucide-react'
import { clsx } from 'clsx'
import { useLibraryStore } from '@/stores'
import appIcon from '@/assets/app-icon.png'

const NAV_ITEMS = [
  { to: '/library', icon: LayoutGrid, label: '游戏库' },
  { to: '/planner', icon: ClipboardList, label: '游戏计划' },
  { to: '/stats', icon: BarChart3, label: '数据统计' },
  { to: '/persona', icon: UserCircle2, label: '玩家画像' }
] as const

export function Sidebar(): JSX.Element {
  const location = useLocation()
  const playerSummary = useLibraryStore((state) => state.playerSummary)
  const lastUpdated = useLibraryStore((state) => state.lastUpdated)
  const games = useLibraryStore((state) => state.games)
  const totalHours = useMemo(() => {
    let totalMinutes = 0
    for (const game of games) totalMinutes += game.playtimeForever
    return Math.round(totalMinutes / 60).toLocaleString('zh-CN')
  }, [games])

  return (
    <aside className="flex h-full w-[216px] shrink-0 flex-col border-r border-steam-border bg-steam-bgSoft px-3 pb-5 pt-3">
      <div className="mb-4 flex h-12 items-center gap-3 px-1">
        <img src={appIcon} alt="Steam Analysis" className="h-10 w-10 rounded-xl object-cover shadow-lg shadow-black/20" />
        <div>
          <p className="text-[13px] font-medium leading-4 tracking-[0.04em] text-steam-text">STEAM</p>
          <p className="mt-1 text-[11px] tracking-[0.08em] text-steam-textMuted">ANALYSIS</p>
        </div>
      </div>

      <p className="px-2 pb-3 text-[10px] font-medium tracking-[0.06em] text-steam-textMuted">PERSONAL ARCHIVE</p>
      <nav className="flex min-h-0 flex-1 flex-col justify-center gap-[clamp(0.35rem,1.8vh,1rem)] py-3">
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => {
          const isActive = location.pathname === to
          return (
            <NavLink
              key={to}
              to={to}
              className={clsx(
                'relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 transition-colors duration-200',
                'hover:bg-steam-cardHover hover:text-steam-text',
                isActive ? 'bg-steam-card text-steam-accent' : 'text-steam-textDim'
              )}
            >
              <Icon size={17} className="shrink-0" strokeWidth={1.8} />
              <span className="text-sm font-medium truncate">{label}</span>
              {isActive && (
                <motion.div
                  layoutId="sidebar-active"
                  className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-steam-accent"
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              )}
            </NavLink>
          )
        })}
        <NavLink
          to="/settings"
          className={clsx(
            'relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
            'hover:bg-steam-cardHover hover:text-steam-text',
            location.pathname === '/settings' ? 'bg-steam-card text-steam-accent' : 'text-steam-textDim'
          )}
        >
          <Settings size={17} strokeWidth={1.8} />
          设置
          {location.pathname === '/settings' && (
            <motion.div
              layoutId="sidebar-active"
              className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-steam-accent"
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            />
          )}
        </NavLink>
      </nav>

      <div className="rounded-2xl border border-steam-border bg-steam-card p-3">
        <div className="flex items-center gap-3">
          {playerSummary?.avatarMedium ? (
            <img
              src={playerSummary.avatarMedium}
              alt=""
              className="h-10 w-10 rounded-xl object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-steam-accent text-steam-bg">
              <Gamepad2 size={18} />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-steam-text">
              {playerSummary?.personaName || '尚未载入玩家'}
            </p>
            <p className="mt-1 truncate text-[10px] text-steam-textMuted">
              {totalHours}h · {lastUpdated ? '档案已同步' : '等待首次同步'}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-steam-border pt-2 text-[10px] text-steam-textMuted">
          <span className="h-1.5 w-1.5 rounded-full bg-steam-green" />
          本地快照 · 后台校验
        </div>
      </div>
    </aside>
  )
}
