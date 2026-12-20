import { useDeferredValue, useEffect, useState, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import {
  Search, SlidersHorizontal, LayoutGrid, List,
  ArrowUpDown, ChevronDown, Plus,
  TrendingUp, Tag, Database, Check
} from 'lucide-react'
import { useLibraryStore, usePlanStore, useSettingsStore } from '@/stores'
import { GameCard } from '@/components/ui/GameCard'
import { PageState } from '@/components/ui'
import type { PageStateType } from '@/components/ui'
import { formatPlaytime, formatRelativeTimeMs } from '@/utils'
import type { LibraryErrorCode, OwnedGame } from '@/types'

type SortKey = 'playtime' | 'recent' | 'name' | 'achievements'
type ViewMode = 'grid' | 'list'

interface LibraryErrorPresentation {
  type: PageStateType
  title: string
  description: string
  primaryLabel: string
}

const LIBRARY_ERROR_PRESENTATIONS: Record<LibraryErrorCode, LibraryErrorPresentation> = {
  not_configured: {
    type: 'setup',
    title: '完成 Steam 身份配置',
    description: '填写 Steam API Key 和 SteamID 后，才能读取你的个人游戏档案。',
    primaryLabel: '前往设置'
  },
  game_details_private: {
    type: 'privacy',
    title: '无法读取游戏数据',
    description: '账号已找到，但 Steam 返回的游戏库为空。请确认游戏详情已公开。',
    primaryLabel: '重新加载'
  },
  network_error: {
    type: 'network',
    title: '网络连接失败',
    description: '无法连接到 Steam Web API，应用已经完成自动重试。',
    primaryLabel: '重试连接'
  },
  timeout_error: {
    type: 'timeout',
    title: '连接超时',
    description: '请求在规定时间内没有收到响应，请检查网络或代理节点。',
    primaryLabel: '重新尝试'
  },
  forbidden_error: {
    type: 'forbidden',
    title: 'API 访问被拒绝',
    description: 'Steam 返回 HTTP 403，通常与 API Key、资料隐私或账号状态有关。',
    primaryLabel: '检查 API 配置'
  },
  rate_limit_error: {
    type: 'rate-limit',
    title: '请求过于频繁',
    description: 'Steam API 已触发频率限制，请等待一到两分钟后再试。',
    primaryLabel: '再次尝试'
  },
  server_error: {
    type: 'server',
    title: 'Steam 服务异常',
    description: 'Steam 服务器暂时返回错误，这通常与你的本地设置无关。',
    primaryLabel: '重新尝试'
  },
  unknown_error: {
    type: 'error',
    title: '游戏库加载失败',
    description: '加载过程中发生未知错误，请检查配置、隐私设置和网络状态。',
    primaryLabel: '重试加载'
  }
}

function ContinueGameCard({
  game,
  index,
  totalRecentMinutes
}: {
  game: OwnedGame
  index: number
  totalRecentMinutes: number
}): JSX.Element {
  const hasAchievements = !!(game.achievements && game.achievements.total > 0)
  const achievementRate = hasAchievements
    ? Math.round((game.achievements!.unlocked / game.achievements!.total) * 100)
    : null
  const recentShare = totalRecentMinutes > 0
    ? Math.round((game.playtime2Weeks / totalRecentMinutes) * 100)
    : 0
  const progress = achievementRate !== null ? achievementRate : recentShare
  const progressCaption = achievementRate !== null ? `成就 ${achievementRate}%` : `近两周占比 ${recentShare}%`

  return (
    <article className="overflow-hidden rounded-2xl border border-steam-border bg-steam-card">
      <div className="relative h-32 overflow-hidden bg-gradient-to-br from-steam-accent/20 via-steam-cardHover to-steam-cyan/20">
        {(game.headerImage || game.coverUrl) ? (
          <img
            src={game.headerImage || game.coverUrl}
            alt=""
            className="h-full w-full object-cover opacity-80"
            onError={(event) => { event.currentTarget.style.display = 'none' }}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-steam-card/30 to-transparent" />
        <span className="absolute left-4 top-3 text-xs font-medium text-white">
          {String(index + 1).padStart(2, '0')}
        </span>
      </div>
      <div className="p-4">
        <h3 className="truncate text-base font-medium text-steam-text">{game.name}</h3>
        <div className="mt-2 flex items-center justify-between text-xs text-steam-textMuted">
          <span>{game.playtime2Weeks > 0 ? `近两周 ${formatPlaytime(game.playtime2Weeks)}` : `累计 ${formatPlaytime(game.playtimeForever)}`}</span>
          <span className="text-steam-cyan">{progressCaption}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-steam-cardHover">
          <div className="h-full rounded-full bg-steam-accent" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </article>
  )
}

export function LibraryPage(): JSX.Element {
  const {
    games, playerSummary, loading, syncing, syncStage, syncProgress, syncWarning,
    error, progress, progressText, lastUpdated, loadLibrary, refreshLibrary
  } = useLibraryStore()
  const isConfigured = useSettingsStore((s) => s.isConfigured)
  const proxyUrl = useSettingsStore((s) => s.proxyUrl)
  const addPlan = usePlanStore((s) => s.addPlan)

  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [sortKey, setSortKey] = useState<SortKey>('playtime')
  const [sortAsc, setSortAsc] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedGames, setSelectedGames] = useState<Set<number>>(new Set())
  const [selectionMode, setSelectionMode] = useState(false)
  const [showSortMenu, setShowSortMenu] = useState(false)
  const [showFilterMenu, setShowFilterMenu] = useState(false)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const filterMenuRef = useRef<HTMLDivElement>(null)
  const sortMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showFilterMenu && !showSortMenu) return
    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as Node
      if (filterMenuRef.current?.contains(target) || sortMenuRef.current?.contains(target)) return
      setShowFilterMenu(false)
      setShowSortMenu(false)
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setShowFilterMenu(false)
        setShowSortMenu(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [showFilterMenu, showSortMenu])

  useEffect(() => {
    if (isConfigured && games.length === 0 && !loading && !syncing && !error) {
      void loadLibrary()
    }
  }, [error, games.length, isConfigured, loadLibrary, loading, syncing])

  // 筛选和排序
  const filteredGames = useMemo(() => {
    let result = [...games]

    // 搜索过滤
    if (deferredSearch.trim()) {
      const q = deferredSearch.toLowerCase()
      result = result.filter(g =>
        g.name.toLowerCase().includes(q) ||
        g.tags.some(t => t.toLowerCase().includes(q))
      )
    }

    if (tagFilter) {
      result = result.filter((game) => game.tags.includes(tagFilter))
    }

    // 排序
    result.sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'playtime':
          cmp = a.playtimeForever - b.playtimeForever
          break
        case 'recent':
          cmp = a.playtime2Weeks - b.playtime2Weeks
          break
        case 'name':
          cmp = a.name.localeCompare(b.name)
          break
        case 'achievements': {
          const aRate = a.achievements ? a.achievements.unlocked / Math.max(a.achievements.total, 1) : 0
          const bRate = b.achievements ? b.achievements.unlocked / Math.max(b.achievements.total, 1) : 0
          cmp = aRate - bRate
          break
        }
      }
      return sortAsc ? cmp : -cmp
    })

    return result
  }, [games, deferredSearch, sortKey, sortAsc, tagFilter])

  const libraryInsights = useMemo(() => {
    let totalMinutes = 0
    let recentMinutes = 0
    let playedGames = 0
    let mostPlayed: OwnedGame | null = null
    const tagMinutes = new Map<string, number>()

    for (const game of games) {
      totalMinutes += game.playtimeForever
      recentMinutes += game.playtime2Weeks
      if (game.playtimeForever > 0) playedGames += 1
      if (!mostPlayed || game.playtimeForever > mostPlayed.playtimeForever) mostPlayed = game

      for (const tag of game.tags) {
        tagMinutes.set(tag, (tagMinutes.get(tag) || 0) + game.playtimeForever)
      }
    }

    const topRecent = games
      .filter((game) => game.playtime2Weeks > 0)
      .sort((a, b) => b.playtime2Weeks - a.playtime2Weeks)
      .slice(0, 3)

    const topTags = [...tagMinutes.entries()]
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6)

    return { totalMinutes, recentMinutes, playedGames, mostPlayed, topRecent, topTags }
  }, [games])

  const maxFilteredPlaytime = useMemo(() => {
    let max = 0
    for (const game of filteredGames) {
      if (game.playtimeForever > max) max = game.playtimeForever
    }
    return max
  }, [filteredGames])

  const continueGames = useMemo(() => {
    return [...games]
      .filter((game) => game.playtime2Weeks > 0)
      .sort((a, b) => b.playtime2Weeks - a.playtime2Weeks)
      .slice(0, 3)
  }, [games])

  const toggleSelect = (game: OwnedGame): void => {
    const next = new Set(selectedGames)
    if (next.has(game.appId)) {
      next.delete(game.appId)
    } else {
      next.add(game.appId)
    }
    setSelectedGames(next)
  }

  const addSelectedToPlan = (): void => {
    for (const appId of selectedGames) {
      const game = games.find(g => g.appId === appId)
      if (game) {
        addPlan({
          appId: game.appId,
          gameName: game.name,
          coverUrl: game.coverUrl,
          targetMinutes: 600, // 默认 10 小时
          currentMinutes: game.playtimeForever
        })
      }
    }
    setSelectedGames(new Set())
    setSelectionMode(false)
  }

  // 页面级状态统一由 PageState 呈现
  if (!isConfigured) {
    return (
      <PageState
        type="setup"
        title="欢迎使用 Steam Analysis"
        description="先配置 Steam API Key 和 SteamID，再开始建立你的个人游戏档案。"
        primaryAction={{ label: '前往设置', href: '#/settings' }}
      />
    )
  }

  if (loading && games.length === 0) {
    return (
      <PageState
        type="loading"
        title="正在同步游戏档案"
        description={progressText || '正在连接 Steam 并整理游戏数据。'}
        progress={progress}
        progressLabel={`${Math.round(progress)}%`}
      />
    )
  }

  if (error && games.length === 0) {
    const presentation = LIBRARY_ERROR_PRESENTATIONS[error.code]
    const privacyDetail = error.code === 'game_details_private' ? (
      <div>
        {playerSummary ? (
          <p className="mb-3 text-steam-text">
            已识别账号：<span className="font-medium text-steam-accent">{playerSummary.personaName}</span>
          </p>
        ) : null}
        <ol className="list-inside list-decimal space-y-1.5">
          <li>打开 Steam 个人资料并进入“编辑个人资料”</li>
          <li>在“隐私设置”中将“游戏详情”设为“公开”</li>
          <li>保存设置后回到应用重新加载</li>
        </ol>
      </div>
    ) : null
    const networkDetail = error.code === 'network_error' ? (
      <p>
        当前通道：<span className="font-medium text-steam-text">{proxyUrl ? '代理' : '直连'}</span>。
        {proxyUrl ? '可尝试检查或清除代理地址。' : '如果多次失败，可在设置中配置本地代理。'}
      </p>
    ) : null
    const timeoutDetail = error.code === 'timeout_error' && proxyUrl ? (
      <p>当前使用代理通道，请在设置页检查代理是否仍可用。</p>
    ) : null
    const unknownDetail = error.code === 'unknown_error' && error.message ? (
      <p className="break-words">错误详情：{error.message}</p>
    ) : null
    const opensSettings = error.code === 'not_configured' || error.code === 'forbidden_error'

    return (
      <PageState
        type={presentation.type}
        title={presentation.title}
        description={presentation.description}
        detail={privacyDetail || networkDetail || timeoutDetail || unknownDetail}
        primaryAction={
          opensSettings
            ? { label: presentation.primaryLabel, href: '#/settings' }
            : { label: presentation.primaryLabel, onClick: refreshLibrary }
        }
        secondaryAction={
          error.code === 'timeout_error'
            ? { label: '检查代理设置', href: '#/settings' }
            : error.code === 'server_error'
              ? { label: '查看 Steam 状态', href: 'https://steamstat.us', external: true }
              : undefined
        }
      />
    )
  }

  if (games.length === 0) {
    return (
      <PageState
        type="ready"
        title="准备探索你的游戏世界"
        description="加载 Steam 游戏库，开始整理游玩时长、类型偏好与成就档案。"
        primaryAction={{ label: '加载游戏库', onClick: loadLibrary }}
      />
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-full px-8 pb-10 pt-7"
    >
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-[-0.4px] text-steam-text">我的游戏档案</h2>
        <p className="mt-1.5 text-sm text-steam-textMuted">
          {games.length.toLocaleString()} 款游戏
          <span className="px-2">·</span>
          {Math.round(libraryInsights.totalMinutes / 60).toLocaleString()} 小时
          <span className="px-2">·</span>
          {lastUpdated ? `最近同步于 ${formatRelativeTimeMs(lastUpdated)}` : '等待首次同步'}
        </p>
        {(syncing || syncWarning) ? (
          <div className={`mt-3 flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-xs ${syncWarning ? 'border-steam-warning/30 bg-steam-warning/10 text-steam-warning' : 'border-steam-accent/20 bg-steam-accent/10 text-steam-textDim'}`}>
            <span role="status" aria-live="polite" className="font-medium">
              {syncWarning
                ? '部分资料更新失败，可稍后重试'
                : syncStage === 'core'
                  ? '正在校验核心游戏库'
                  : syncStage === 'metadata'
                    ? '正在后台更新游戏资料'
                    : '正在后台同步成就'}
            </span>
            {syncing && syncStage === 'metadata' ? (
              <span aria-hidden="true">{syncProgress.metadata.completed} / {syncProgress.metadata.total}</span>
            ) : null}
            {syncing && syncStage === 'achievements' ? (
              <span aria-hidden="true">{syncProgress.achievements.completed} / {syncProgress.achievements.total}</span>
            ) : null}
            {syncWarning ? (
              <button type="button" onClick={() => void refreshLibrary()} className="font-medium text-steam-text underline underline-offset-2">
                重新同步
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_clamp(240px,19vw,360px)]">
        <section className="min-w-0">
          {/* 以检索与浏览为主任务的工具栏 */}
          <div className="mb-7 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-steam-textMuted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索游戏名或标签"
                aria-label="搜索游戏名或标签"
                className="h-11 w-full rounded-xl border border-steam-border bg-steam-card pl-10 pr-4 text-sm text-steam-text placeholder:text-steam-textMuted focus:border-steam-accent focus:outline-none"
              />
            </div>

            <div ref={filterMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowFilterMenu((prev) => !prev)
                  setShowSortMenu(false)
                }}
                aria-haspopup="menu"
                aria-expanded={showFilterMenu}
                className="flex h-11 items-center gap-2 rounded-xl border border-steam-border bg-steam-card px-4 text-sm text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
              >
                <SlidersHorizontal size={14} />
                {tagFilter || '筛选'}
                <Plus size={12} />
              </button>
              {showFilterMenu ? (
                <div className="absolute left-0 top-full z-50 mt-2 min-w-40 rounded-xl border border-steam-border bg-steam-card py-1.5 shadow-2xl shadow-black/30">
                  <button
                    type="button"
                    onClick={() => { setTagFilter(null); setShowFilterMenu(false) }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-steam-textDim hover:bg-steam-cardHover"
                  >
                    全部类型
                    {!tagFilter ? <Check size={13} className="text-steam-accent" /> : null}
                  </button>
                  {libraryInsights.topTags.map((tag) => (
                    <button
                      key={tag.name}
                      type="button"
                      onClick={() => { setTagFilter(tag.name); setShowFilterMenu(false) }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-steam-textDim hover:bg-steam-cardHover"
                    >
                      {tag.name}
                      {tagFilter === tag.name ? <Check size={13} className="text-steam-accent" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div ref={sortMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSortMenu((prev) => !prev)
                  setShowFilterMenu(false)
                }}
                aria-haspopup="menu"
                aria-expanded={showSortMenu}
                className="flex h-11 items-center gap-2 rounded-xl border border-steam-border bg-steam-card px-3 text-sm text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
              >
                <ArrowUpDown size={14} />
                {sortKey === 'playtime' && '游玩时长'}
                {sortKey === 'recent' && '最近两周'}
                {sortKey === 'name' && '游戏名称'}
                {sortKey === 'achievements' && '成就完成度'}
                <ChevronDown size={12} />
              </button>
              {showSortMenu && (
                <div className="absolute right-0 top-full z-50 mt-2 min-w-[150px] rounded-xl border border-steam-border bg-steam-card py-1.5 shadow-2xl shadow-black/30">
                  {[
                    { key: 'playtime' as const, label: '游玩时长' },
                    { key: 'recent' as const, label: '最近两周' },
                    { key: 'name' as const, label: '游戏名称' },
                    { key: 'achievements' as const, label: '成就完成度' }
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => { setSortKey(key); setShowSortMenu(false) }}
                      className={`w-full px-3 py-2 text-left text-sm transition-colors hover:bg-steam-cardHover
                        ${sortKey === key ? 'text-steam-accent' : 'text-steam-textDim'}`}
                    >
                      {label}
                    </button>
                  ))}
                  <div className="mt-1 border-t border-steam-border pt-1">
                    <button
                      onClick={() => { setSortAsc(!sortAsc); setShowSortMenu(false) }}
                      className="w-full px-3 py-2 text-left text-sm text-steam-textDim transition-colors hover:bg-steam-cardHover"
                    >
                      {sortAsc ? '↑ 升序' : '↓ 降序'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex h-11 overflow-hidden rounded-xl border border-steam-border bg-steam-card">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="网格视图"
                aria-pressed={viewMode === 'grid'}
                className={`flex w-10 items-center justify-center transition-colors ${viewMode === 'grid' ? 'bg-steam-accent/15 text-steam-accent' : 'text-steam-textDim hover:bg-steam-cardHover'}`}
              >
                <LayoutGrid size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="列表视图"
                aria-pressed={viewMode === 'list'}
                className={`flex w-10 items-center justify-center border-l border-steam-border transition-colors ${viewMode === 'list' ? 'bg-steam-accent/15 text-steam-accent' : 'text-steam-textDim hover:bg-steam-cardHover'}`}
              >
                <List size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (selectionMode && selectedGames.size > 0) {
                  addSelectedToPlan()
                  return
                }
                setSelectionMode(!selectionMode)
                if (selectionMode) setSelectedGames(new Set())
              }}
              aria-pressed={selectionMode}
              className={`flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors
                ${selectionMode
                  ? 'border-steam-accent bg-steam-accent/15 text-steam-accent'
                  : 'border-steam-accent bg-steam-accent text-steam-bg hover:bg-steam-accentHover'
                }`}
            >
              <Plus size={14} />
              {selectionMode
                ? selectedGames.size > 0
                  ? `加入计划 (${selectedGames.size})`
                  : '取消批量'
                : '批量加入计划'}
            </button>
          </div>

          {viewMode === 'grid' && !deferredSearch && !tagFilter && continueGames.length > 0 ? (
            <section className="mb-9">
              <div className="mb-3 flex items-baseline gap-3">
                <h2 className="text-lg font-semibold text-steam-text">继续游玩</h2>
                <span className="text-xs text-steam-textMuted">根据最近两周记录</span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {continueGames.map((game, index) => (
                  <ContinueGameCard
                    key={game.appId}
                    game={game}
                    index={index}
                    totalRecentMinutes={libraryInsights.recentMinutes}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="text-lg font-semibold text-steam-text">全部收藏</h2>
            <span className="text-xs text-steam-textMuted">
              显示 {filteredGames.length} / {games.length}
            </span>
          </div>

          {filteredGames.length === 0 ? (
            <PageState
              compact
              type="search"
              title="没有找到匹配的游戏"
              description="尝试更短的游戏名或其他类型标签。"
              primaryAction={{
                label: tagFilter && !deferredSearch ? '清除筛选' : '清除搜索',
                onClick: () => {
                  setSearch('')
                  setTagFilter(null)
                }
              }}
            />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-5 xl:grid-cols-[repeat(auto-fill,minmax(204px,1fr))] xl:gap-6 2xl:grid-cols-[repeat(auto-fill,minmax(224px,1fr))]">
              {filteredGames.map((game, i) => (
                <GameCard
                  key={game.appId}
                  game={game}
                  index={i}
                  viewMode="grid"
                  selected={selectionMode ? selectedGames.has(game.appId) : undefined}
                  onSelect={selectionMode ? toggleSelect : undefined}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredGames.map((game, i) => (
                <GameCard
                  key={game.appId}
                  game={game}
                  index={i}
                  viewMode="list"
                  playtimeRatio={maxFilteredPlaytime > 0 && game.playtimeForever > 0 ? game.playtimeForever / maxFilteredPlaytime : 0}
                  selected={selectionMode ? selectedGames.has(game.appId) : undefined}
                  onSelect={selectionMode ? toggleSelect : undefined}
                />
              ))}
            </div>
          )}
        </section>

        {/* 宽屏洞察栏：随窗口宽度与高度平滑放大，不与顶部横幅重叠 */}
        <aside className="sticky top-6 hidden min-h-[calc(100vh-11rem)] flex-col rounded-[20px] border border-steam-border bg-steam-card p-5 xl:flex">
          <div>
            <h2 className="text-base font-semibold text-steam-text">档案洞察</h2>
            <p className="mt-1 text-xs text-steam-textMuted">本周为你整理</p>
          </div>

          <div className="mt-5 rounded-2xl bg-steam-bgSoft p-4">
            <p className="text-[11px] font-medium text-steam-textMuted">近两周投入</p>
            <div className="mt-3 flex items-end gap-2">
              <span className="text-[32px] font-bold leading-9 tracking-[-0.5px] text-steam-text tabular-nums">
                {(libraryInsights.recentMinutes / 60).toFixed(1)}
              </span>
              <span className="pb-0.5 text-xs font-medium text-steam-cyan">小时</span>
            </div>
            <p className={`mt-3 text-xs ${libraryInsights.recentMinutes > 0 ? 'text-steam-green' : 'text-steam-textMuted'}`}>
              {libraryInsights.recentMinutes > 0 ? '↑ 档案保持活跃' : '近期暂无新增时长'}
            </p>
          </div>

          <div className="mt-6 border-t border-steam-border pt-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">RECENT FOCUS</p>
                <h2 className="mt-1.5 text-sm font-medium text-steam-text">最近游玩</h2>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-steam-accent">{libraryInsights.topRecent.length} 款</p>
              </div>
            </div>

            {libraryInsights.topRecent.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {libraryInsights.topRecent.map((game, index) => (
                  <div key={game.appId} className="flex items-center gap-2.5 rounded-xl border border-steam-border bg-steam-bgSoft px-3 py-2.5">
                    <span className="text-xs font-semibold text-steam-accent">{String(index + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-steam-text">{game.name}</span>
                    <span className="shrink-0 text-[11px] text-steam-textDim tabular-nums">{formatPlaytime(game.playtime2Weeks)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-steam-border px-3 py-4 text-xs leading-5 text-steam-textMuted">
                最近两周还没有新的游玩记录。
              </p>
            )}
          </div>

          {libraryInsights.topTags.length > 0 && (
            <div className="mt-6 border-t border-steam-border pt-5">
              <div className="flex items-center gap-2 text-steam-text">
                <TrendingUp size={15} className="text-steam-gold" />
                <h2 className="text-sm font-medium">长期偏好</h2>
              </div>
              <div className="mt-4 space-y-3.5">
                {libraryInsights.topTags.slice(0, 5).map((tag) => (
                  <div key={tag.name}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-steam-textDim"><Tag size={11} />{tag.name}</span>
                      <span className="text-steam-textMuted tabular-nums">{Math.round(tag.minutes / 60).toLocaleString()}h</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-steam-cardHover">
                      <div
                        className="h-full rounded-full bg-steam-cyan"
                        style={{ width: `${(tag.minutes / libraryInsights.topTags[0].minutes) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={`mt-auto border-t border-steam-border pt-5 text-xs ${
            syncWarning ? 'text-steam-warning' : syncing ? 'text-steam-accent' : 'text-steam-green'
          }`}>
            <Database size={13} className="mr-1.5 inline" />
            {syncWarning ? '部分资料待重试' : syncing ? '正在后台同步资料' : '元数据缓存正常'}
          </div>
        </aside>
      </div>
    </motion.div>
  )
}
