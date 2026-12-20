import { useState, useMemo } from 'react'
import { motion, Reorder, AnimatePresence } from 'framer-motion'
import {
  Plus, Trash2, Target, Clock, CheckCircle2, Circle,
  Search, X, Square, ListChecks, ArrowRight
} from 'lucide-react'
import { useLibraryStore, usePlanStore } from '@/stores'
import { formatPlaytime } from '@/utils'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { ConfirmDialog, CoverImage, PageHeader, PageState } from '@/components/ui'

export function PlannerPage(): JSX.Element {
  const { plans, addPlan, removePlans, updateTarget, toggleComplete, reorder } = usePlanStore()
  const games = useLibraryStore((s) => s.games)

  const [showAddPanel, setShowAddPanel] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [editingTarget, setEditingTarget] = useState<string | null>(null)
  const [targetInput, setTargetInput] = useState('')
  const [targetError, setTargetError] = useState<string | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  // 可添加的游戏（不在计划中的，支持添加尚未游玩的积灰游戏）
  const addableGames = useMemo(() => {
    const planAppIds = new Set(plans.map((p) => p.appId))
    return games
      .filter((g) => !planAppIds.has(g.appId))
      .filter((g) => !searchQuery || g.name.toLowerCase().includes(searchQuery.toLowerCase()))
  }, [games, plans, searchQuery])

  // 进行中与已完成分开，避免拖拽排序与强制置底冲突
  const activePlans = useMemo(() => plans.filter((p) => !p.completed), [plans])
  const completedPlans = useMemo(() => plans.filter((p) => p.completed), [plans])
  const sortedPlans = useMemo(() => [...activePlans, ...completedPlans], [activePlans, completedPlans])

  const planSummary = useMemo(() => {
    const currentMinutesByAppId = new Map(games.map((game) => [game.appId, game.playtimeForever]))
    let completed = 0
    let totalTarget = 0
    let totalProgress = 0

    for (const plan of plans) {
      const currentMinutes = currentMinutesByAppId.get(plan.appId) ?? plan.startMinutes
      const gainedMinutes = Math.max(0, currentMinutes - plan.startMinutes)
      totalTarget += plan.targetMinutes
      totalProgress += plan.completed ? plan.targetMinutes : Math.min(gainedMinutes, plan.targetMinutes)
      if (plan.completed) completed += 1
    }

    return {
      completed,
      active: plans.length - completed,
      totalTarget,
      totalProgress,
      nextPlan: sortedPlans.find((plan) => !plan.completed) || null
    }
  }, [games, plans, sortedPlans])

  const handleAddToPlan = (appId: number, gameName: string, coverUrl: string, currentMinutes: number): void => {
    addPlan({ appId, gameName, coverUrl, targetMinutes: 600, currentMinutes })
  }

  const handleStartEditTarget = (id: string, current: number): void => {
    setEditingTarget(id)
    const hours = Math.round((current / 60) * 10) / 10
    setTargetInput(String(hours))
    setTargetError(null)
  }

  const handleSaveTarget = (id: string): void => {
    const hours = parseFloat(targetInput)
    if (!Number.isFinite(hours) || hours <= 0 || hours > 99999) {
      setTargetError('请输入 0 到 99999 之间的有效小时数。')
      return
    }
    const minutes = Math.max(1, Math.round(hours * 60))
    updateTarget(id, minutes)
    setTargetError(null)
    setEditingTarget(null)
  }

  const toggleSelect = (id: string): void => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  const handleBatchDelete = (): void => {
    removePlans([...selectedIds])
    setSelectedIds(new Set())
    setShowDeleteConfirm(false)
  }

  const handleReorderActive = (reorderedActive: typeof plans): void => {
    reorder([...reorderedActive.map((p) => p.id), ...completedPlans.map((p) => p.id)])
  }

  // 空状态
  if (games.length === 0) {
    return (
      <PageState
        type="empty"
        title="还没有可规划的游戏"
        description="先在游戏库加载 Steam 数据，再选择游戏加入计划。"
        primaryAction={{ label: '前往游戏库', href: '#/library' }}
        icon={Target}
      />
    )
  }

  if (plans.length === 0 && !showAddPanel) {
    return (
      <PageState
        type="ready"
        title="制定你的游戏计划"
        description="选择游戏、设定新增游玩时长目标，并持续追踪推进进度。"
        primaryAction={{ label: '添加游戏计划', onClick: () => setShowAddPanel(true) }}
        icon={Target}
      />
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-full px-8 py-8"
    >
      <PageHeader
        eyebrow="PLAY QUEUE · ACTIVE TARGETS"
        title="推进你的游戏计划"
        description={`当前有 ${planSummary.active} 项进行中，${planSummary.completed} 项已经完成。把注意力留给下一段明确的游玩时间。`}
        icon={ListChecks}
        actions={
          <>
          {selectedIds.size > 0 && (
            <motion.button
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              onClick={() => setShowDeleteConfirm(true)}
              className="flex h-11 items-center gap-2 rounded-xl border border-steam-danger/30 bg-steam-danger/10 px-4 text-sm text-steam-danger transition-colors hover:bg-steam-danger/20"
            >
              <Trash2 size={14} />
              删除 ({selectedIds.size})
            </motion.button>
          )}
          <button
            onClick={() => setShowAddPanel(!showAddPanel)}
            className="flex h-11 items-center gap-2 rounded-xl bg-steam-accent px-4 text-sm font-semibold text-steam-bg transition-colors hover:bg-steam-accentHover"
          >
            <Plus size={16} />
            添加游戏
          </button>
          </>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0">

      {/* 添加面板 */}
      <AnimatePresence>
        {showAddPanel && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="mb-6 overflow-hidden"
          >
            <div className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">ADD TO QUEUE</p>
                  <h3 className="mt-1 text-base font-medium text-steam-text">从游戏库选择</h3>
                </div>
                <button
                  onClick={() => setShowAddPanel(false)}
                  aria-label="关闭添加面板"
                  className="rounded-lg p-2 text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="relative mb-4">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-steam-textMuted" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索游戏名"
                  aria-label="搜索可添加的游戏"
                  className="h-11 w-full rounded-xl border border-steam-border bg-steam-card pl-9 pr-3 text-sm text-steam-text placeholder:text-steam-textMuted focus:border-steam-accent focus:outline-none"
                />
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {addableGames.length === 0 ? (
                  <PageState
                    compact
                    type={searchQuery ? 'search' : 'empty'}
                    title={searchQuery ? '没有匹配的游戏' : '所有游戏已加入计划'}
                    description={searchQuery ? '尝试输入更短的游戏名称。' : '可以关闭面板并调整现有计划。'}
                    primaryAction={searchQuery ? { label: '清除搜索', onClick: () => setSearchQuery('') } : undefined}
                  />
                ) : (
                  addableGames.slice(0, 30).map((game) => (
                    <button
                      key={game.appId}
                      type="button"
                      onClick={() => handleAddToPlan(game.appId, game.name, game.coverUrl, game.playtimeForever)}
                      aria-label={`添加 ${game.name} 到计划`}
                      className="flex w-full items-center gap-3 rounded-xl border border-transparent p-2 text-left transition-colors hover:border-steam-border hover:bg-steam-card"
                    >
                      <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-md bg-steam-bg">
                        <CoverImage
                          coverUrl={game.coverUrl}
                          headerImage={game.headerImage}
                          alt={game.name}
                          compactPlaceholder
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-steam-text truncate">{game.name}</p>
                        <p className="text-xs text-steam-textDim">{formatPlaytime(game.playtimeForever)}</p>
                      </div>
                      <Plus size={14} className="shrink-0 text-steam-accent" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 进行中计划 — 拖拽排序 */}
      {activePlans.length > 0 && (
        <Reorder.Group
          axis="y"
          values={activePlans}
          onReorder={handleReorderActive}
          className="space-y-3"
        >
          {activePlans.map((plan) => {
            const game = games.find((g) => g.appId === plan.appId)
            const currentMinutes = game?.playtimeForever ?? plan.startMinutes
            const progress = Math.max(0, currentMinutes - plan.startMinutes)
            const targetMet = progress >= plan.targetMinutes

            return (
              <Reorder.Item
                key={plan.id}
                value={plan}
                whileDrag={{
                  scale: 1.02,
                  boxShadow: '0 8px 30px rgb(var(--color-bg) / 0.4)',
                  zIndex: 50
                }}
              >
                <motion.div
                  layout
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`
                    rounded-[20px] border border-steam-border bg-steam-card p-5 transition-all
                    ${selectedIds.has(plan.id) ? 'ring-2 ring-steam-accent' : ''}
                    ${targetMet ? 'ring-1 ring-steam-warning/30' : ''}
                  `}
                >
                  <div className="flex items-center gap-4">
                    {/* 勾选 */}
                    <button
                      onClick={() => toggleComplete(plan.id)}
                      aria-label={`将 ${plan.gameName} 标记为完成`}
                      className="shrink-0 text-steam-textDim transition-all hover:text-steam-green"
                    >
                      <Circle size={22} />
                    </button>

                    {/* 游戏封面 */}
                    <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-steam-bg">
                      <CoverImage
                        coverUrl={game?.coverUrl || plan.coverUrl}
                        headerImage={game?.headerImage}
                        alt={plan.gameName}
                        compactPlaceholder
                      />
                    </div>

                    {/* 游戏信息 */}
                    <div className="flex-1 min-w-0">
                      <h3 className="truncate text-base font-medium text-steam-text">
                        {plan.gameName}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-steam-textDim">
                        <span className="flex items-center gap-1">
                          <Clock size={11} className="text-steam-cyan" />
                          当前: {formatPlaytime(currentMinutes)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Target size={11} className="text-steam-accent" />
                          目标: {formatPlaytime(plan.targetMinutes)}
                        </span>
                      </div>

                      {/* 进度条 */}
                      <div className="mt-3">
                        <ProgressBar
                          value={Math.min(progress, plan.targetMinutes)}
                          max={plan.targetMinutes}
                          size="sm"
                          color={targetMet ? 'bg-steam-warning' : 'bg-steam-accent'}
                          showLabel={false}
                        />
                      </div>
                    </div>

                    {/* 目标编辑 */}
                    <div className="flex shrink-0 items-center gap-1">
                      {editingTarget === plan.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            value={targetInput}
                            onChange={(e) => {
                              setTargetInput(e.target.value)
                              if (targetError) setTargetError(null)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveTarget(plan.id)
                              if (e.key === 'Escape') {
                                setEditingTarget(null)
                                setTargetError(null)
                              }
                            }}
                            aria-label={`${plan.gameName} 的目标小时数`}
                            aria-invalid={!!targetError}
                            aria-describedby={targetError ? `target-error-${plan.id}` : undefined}
                            className="w-16 rounded-lg border border-steam-accent bg-steam-bg px-2 py-1 text-xs text-steam-text focus:outline-none"
                            min="0.1"
                            step="0.5"
                            max="99999"
                            autoFocus
                          />
                          <span className="text-xs text-steam-textDim">小时</span>
                          <button
                            type="button"
                            onClick={() => handleSaveTarget(plan.id)}
                            className="text-xs text-steam-accent hover:underline px-1"
                          >
                            确定
                          </button>
                          {targetError ? (
                            <p id={`target-error-${plan.id}`} role="alert" className="max-w-36 text-[10px] leading-4 text-steam-danger">
                              {targetError}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartEditTarget(plan.id, plan.targetMinutes)}
                          className="rounded-lg px-2 py-1 text-xs text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-accent"
                          title="编辑目标"
                        >
                          目标: {formatPlaytime(plan.targetMinutes)}
                        </button>
                      )}

                      {/* 选择勾选框 */}
                      <button
                        type="button"
                        onClick={() => toggleSelect(plan.id)}
                        aria-label={selectedIds.has(plan.id) ? `取消选择 ${plan.gameName}` : `选择 ${plan.gameName}`}
                        className={`p-1.5 rounded-lg transition-colors ${
                          selectedIds.has(plan.id)
                            ? 'bg-steam-accent/20 text-steam-accent'
                            : 'text-steam-textDim hover:bg-steam-bg'
                        }`}
                      >
                        {selectedIds.has(plan.id) ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </Reorder.Item>
            )
          })}
        </Reorder.Group>
      )}

      {/* 已完成计划 */}
      {completedPlans.length > 0 && (
        <div className={activePlans.length > 0 ? 'mt-5 space-y-3' : 'space-y-3'}>
          {completedPlans.map((plan) => {
            const game = games.find((g) => g.appId === plan.appId)
            const currentMinutes = game?.playtimeForever ?? plan.startMinutes
            const progress = Math.max(0, currentMinutes - plan.startMinutes)

            return (
              <motion.div
                key={plan.id}
                layout
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className={`
                  rounded-[20px] border border-steam-green/30 bg-steam-card p-5 opacity-70 transition-all
                  ${selectedIds.has(plan.id) ? 'ring-2 ring-steam-accent' : ''}
                `}
              >
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => toggleComplete(plan.id)}
                    aria-label={`将 ${plan.gameName} 标记为未完成`}
                    className="shrink-0 text-steam-green transition-all"
                  >
                    <CheckCircle2 size={22} className="check-pop" />
                  </button>

                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-steam-bg">
                    <CoverImage
                      coverUrl={game?.coverUrl || plan.coverUrl}
                      headerImage={game?.headerImage}
                      alt={plan.gameName}
                      compactPlaceholder
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="truncate text-base font-medium text-steam-textDim line-through">
                      {plan.gameName}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-steam-textDim">
                      <span className="flex items-center gap-1">
                        <Clock size={11} className="text-steam-cyan" />
                        当前: {formatPlaytime(currentMinutes)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Target size={11} className="text-steam-accent" />
                        目标: {formatPlaytime(plan.targetMinutes)}
                      </span>
                    </div>
                    <div className="mt-3">
                      <ProgressBar
                        value={Math.min(progress, plan.targetMinutes)}
                        max={plan.targetMinutes}
                        size="sm"
                        color="bg-steam-green"
                        showLabel={false}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {editingTarget === plan.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={targetInput}
                          onChange={(e) => {
                            setTargetInput(e.target.value)
                            if (targetError) setTargetError(null)
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveTarget(plan.id)
                            if (e.key === 'Escape') {
                              setEditingTarget(null)
                              setTargetError(null)
                            }
                          }}
                          aria-label={`${plan.gameName} 的目标小时数`}
                          aria-invalid={!!targetError}
                          aria-describedby={targetError ? `target-error-${plan.id}` : undefined}
                          className="w-16 rounded-lg border border-steam-accent bg-steam-bg px-2 py-1 text-xs text-steam-text focus:outline-none"
                          min="0.1"
                          step="0.5"
                          max="99999"
                          autoFocus
                        />
                        <span className="text-xs text-steam-textDim">小时</span>
                        <button
                          type="button"
                          onClick={() => handleSaveTarget(plan.id)}
                          className="text-xs text-steam-accent hover:underline px-1"
                        >
                          确定
                        </button>
                        {targetError ? (
                          <p id={`target-error-${plan.id}`} role="alert" className="max-w-36 text-[10px] leading-4 text-steam-danger">
                            {targetError}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStartEditTarget(plan.id, plan.targetMinutes)}
                        className="rounded-lg px-2 py-1 text-xs text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-accent"
                        title="编辑目标"
                      >
                        目标: {formatPlaytime(plan.targetMinutes)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSelect(plan.id)}
                      aria-label={selectedIds.has(plan.id) ? `取消选择 ${plan.gameName}` : `选择 ${plan.gameName}`}
                      className={`p-1.5 rounded-lg transition-colors ${
                        selectedIds.has(plan.id)
                          ? 'bg-steam-accent/20 text-steam-accent'
                          : 'text-steam-textDim hover:bg-steam-bg'
                      }`}
                    >
                      {selectedIds.has(plan.id) ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
        </section>

        <aside className="sticky top-8 hidden space-y-4 xl:block">
          <div className="rounded-[20px] border border-steam-border bg-steam-card p-6">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-textMuted">SIGNATURE · PLAN PROGRESS</p>
            <div className="mt-4 flex items-end gap-2">
              <span className="text-[30px] font-bold leading-9 tracking-[-0.5px] text-steam-text">
                {planSummary.totalTarget > 0 ? Math.round((planSummary.totalProgress / planSummary.totalTarget) * 100) : 0}
              </span>
              <span className="pb-1 text-base font-medium text-steam-cyan">%</span>
            </div>
            <p className="mt-4 text-xs leading-5 text-steam-textDim">
              已投入 {formatPlaytime(planSummary.totalProgress)}，总目标为 {formatPlaytime(planSummary.totalTarget)}。
            </p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-steam-cardHover">
              <div
                className="progress-bar h-full rounded-full bg-steam-accent"
                style={{ width: `${planSummary.totalTarget > 0 ? (planSummary.totalProgress / planSummary.totalTarget) * 100 : 0}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-steam-textMuted">
              <span>{planSummary.active} 项进行中</span>
              <span>{planSummary.completed} 项已完成</span>
            </div>
          </div>

          <div className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">NEXT TARGET</p>
            {planSummary.nextPlan ? (
              <>
                <h2 className="mt-3 text-lg font-medium leading-7 text-steam-text">{planSummary.nextPlan.gameName}</h2>
                <p className="mt-2 text-xs leading-5 text-steam-textDim">
                  当前目标 {formatPlaytime(planSummary.nextPlan.targetMinutes)}。完成后再把注意力交给下一项。
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs font-medium text-steam-accent">
                  继续推进 <ArrowRight size={13} />
                </div>
              </>
            ) : (
              <p className="mt-3 text-xs leading-5 text-steam-textDim">所有计划都已完成，可以从游戏库添加新的目标。</p>
            )}
          </div>

          <div className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
            <p className="text-sm font-medium text-steam-text">计划原则</p>
            <div className="mt-3 space-y-3 text-xs leading-5 text-steam-textDim">
              <p><span className="mr-2 text-steam-accent">01</span>一次只推进一个明确目标。</p>
              <p><span className="mr-2 text-steam-accent">02</span>目标记录新增投入，而不是总游玩时长。</p>
              <p><span className="mr-2 text-steam-accent">03</span>拖动条目即可调整优先顺序。</p>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm}
        title={`删除 ${selectedIds.size} 项游戏计划？`}
        description="删除后这些目标和进度记录将无法恢复，游戏库数据不会受到影响。"
        confirmLabel="确认删除"
        onConfirm={handleBatchDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </motion.div>
  )
}
