import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Minus, Copy, X, Maximize2, RefreshCw } from 'lucide-react'
import { useLibraryStore } from '@/stores'
import { formatRelativeTimeMs } from '@/utils'

interface TitleBarProps {
  isMaximized: boolean
}

export function TitleBar({ isMaximized: externalMax }: TitleBarProps): JSX.Element {
  const location = useLocation()
  const [maximized, setMaximized] = useState(false)
  const games = useLibraryStore((s) => s.games)
  const playerSummary = useLibraryStore((s) => s.playerSummary)
  const lastUpdated = useLibraryStore((s) => s.lastUpdated)
  const loading = useLibraryStore((s) => s.loading)
  const syncing = useLibraryStore((s) => s.syncing)
  const syncStage = useLibraryStore((s) => s.syncStage)
  const syncProgress = useLibraryStore((s) => s.syncProgress)
  const refreshLibrary = useLibraryStore((s) => s.refreshLibrary)

  const routeLabel = {
    '/library': '游戏库',
    '/planner': '游戏计划',
    '/stats': '数据统计',
    '/persona': '玩家画像',
    '/settings': '设置'
  }[location.pathname] || '游戏库'

  useEffect(() => {
    setMaximized(externalMax)
  }, [externalMax])

  const handleMinimize = (): void => {
    window.electronAPI?.minimize()
  }

  const handleMaximize = async (): Promise<void> => {
    const result = await window.electronAPI?.maximize()
    if (typeof result === 'boolean') setMaximized(result)
  }

  const handleClose = (): void => {
    window.electronAPI?.close()
  }

  return (
    <header className="drag-region flex h-16 shrink-0 items-center border-b border-steam-border bg-steam-bg px-8">
      <div className="flex min-w-0 items-center gap-8">
        <h1 className="text-lg font-semibold text-steam-text">{routeLabel}</h1>
        <p className="hidden text-sm text-steam-textMuted sm:block">个人档案 / {routeLabel}</p>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => void refreshLibrary()}
          disabled={loading || (syncing && syncStage === 'core') || games.length === 0}
          aria-label="刷新游戏库数据"
          className="no-drag hidden h-9 items-center gap-2 rounded-xl border border-steam-border bg-steam-card px-4 text-xs text-steam-textDim transition-colors enabled:hover:border-steam-accent/40 enabled:hover:text-steam-text disabled:cursor-default lg:flex"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${lastUpdated ? 'bg-steam-green' : 'bg-steam-textMuted'}`} />
          {loading || syncStage === 'core'
            ? '正在更新核心'
            : syncing && syncStage === 'metadata'
              ? `资料 ${syncProgress.metadata.completed}/${syncProgress.metadata.total}`
              : syncing && syncStage === 'achievements'
                ? `成就 ${syncProgress.achievements.completed}/${syncProgress.achievements.total}`
                : lastUpdated
                  ? (() => {
                    const rel = formatRelativeTimeMs(lastUpdated)
                    return rel === '刚刚' ? '刚刚同步' : `同步于 ${rel}`
                  })()
                  : '等待同步'}
          <RefreshCw size={11} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
        </button>

        <div className="flex min-w-0 items-center gap-2 px-1">
          {playerSummary?.avatarMedium ? (
            <img src={playerSummary.avatarMedium} className="h-9 w-9 rounded-xl object-cover" alt="" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-steam-accent text-sm font-bold text-steam-bg">
              {playerSummary?.personaName?.slice(0, 1).toUpperCase() || 'S'}
            </div>
          )}
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-36 truncate text-sm font-medium text-steam-text">
              {playerSummary?.personaName || '尚未载入玩家'}
            </p>
          </div>
        </div>
      </div>

      {/* 窗口控制按钮 */}
      <div className="no-drag -mr-8 ml-3 flex h-full border-l border-steam-border">
        <button
          onClick={handleMinimize}
          aria-label="最小化窗口"
          className="flex h-full w-10 items-center justify-center text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
        >
          <Minus size={14} />
        </button>
        <button
          onClick={handleMaximize}
          aria-label={maximized ? '还原窗口' : '最大化窗口'}
          className="flex h-full w-10 items-center justify-center text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
        >
          {maximized ? <Copy size={12} /> : <Maximize2 size={12} />}
        </button>
        <button
          onClick={handleClose}
          aria-label="关闭窗口"
          className="flex h-full w-10 items-center justify-center text-steam-textDim transition-colors hover:bg-steam-danger hover:text-white"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  )
}
