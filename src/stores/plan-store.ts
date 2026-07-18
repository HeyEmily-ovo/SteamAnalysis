import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PlanItem } from '@/types'

interface PlanState {
  /** 游戏计划列表 */
  plans: PlanItem[]

  /** 添加计划 */
  addPlan: (item: Omit<PlanItem, 'id' | 'order' | 'completed' | 'createdAt' | 'startMinutes'> & { currentMinutes: number }) => void
  /** 移除计划 */
  removePlan: (id: string) => void
  /** 批量移除 */
  removePlans: (ids: string[]) => void
  /** 更新目标时长 */
  updateTarget: (id: string, targetMinutes: number) => void
  /** 切换完成状态 */
  toggleComplete: (id: string) => void
  /** 重新排序 */
  reorder: (ids: string[]) => void
  /** 检查并自动完成 */
  checkCompletion: (appId: number, currentMinutes: number) => void
  /** 清空所有计划 */
  clearAll: () => void
}

let idCounter = Date.now()

export const usePlanStore = create<PlanState>()(
  persist(
    (set, get) => ({
      plans: [],

      addPlan: (item) => {
        if (get().plans.some((plan) => plan.appId === item.appId)) return
        const plan: PlanItem = {
          id: `plan_${idCounter++}`,
          appId: item.appId,
          gameName: item.gameName,
          coverUrl: item.coverUrl,
          targetMinutes: item.targetMinutes,
          startMinutes: item.currentMinutes,
          order: get().plans.length,
          completed: false,
          createdAt: Date.now()
        }
        set({ plans: [...get().plans, plan] })
      },

      removePlan: (id) => {
        set({ plans: get().plans.filter(p => p.id !== id) })
      },

      removePlans: (ids) => {
        const idSet = new Set(ids)
        set({ plans: get().plans.filter(p => !idSet.has(p.id)) })
      },

      updateTarget: (id, targetMinutes) => {
        if (!Number.isFinite(targetMinutes) || targetMinutes <= 0 || targetMinutes > 99999 * 60) return
        set({
          plans: get().plans.map(p =>
            p.id === id ? { ...p, targetMinutes, completed: false } : p
          )
        })
      },

      toggleComplete: (id) => {
        set({
          plans: get().plans.map(p =>
            p.id === id
              ? { ...p, completed: !p.completed, completedAt: !p.completed ? Date.now() : undefined }
              : p
          )
        })
      },

      reorder: (ids) => {
        const planMap = new Map(get().plans.map(p => [p.id, p]))
        const reordered = ids
          .map((id, index) => {
            const plan = planMap.get(id)
            return plan ? { ...plan, order: index } : null
          })
          .filter(Boolean) as PlanItem[]
        set({ plans: reordered })
      },

      checkCompletion: (appId, currentMinutes) => {
        set({
          plans: get().plans.map(p => {
            if (p.appId === appId && !p.completed && currentMinutes - p.startMinutes >= p.targetMinutes) {
              return { ...p, completed: true, completedAt: Date.now() }
            }
            return p
          })
        })
      },

      clearAll: () => set({ plans: [] })
    }),
    {
      name: 'steam-analysis-plans'
    }
  )
)
