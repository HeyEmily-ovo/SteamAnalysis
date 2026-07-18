import { beforeEach, describe, expect, it } from 'vitest'
import { usePlanStore } from './plan-store'

const firstPlan = {
  appId: 10,
  gameName: '第一款游戏',
  coverUrl: '',
  targetMinutes: 600,
  currentMinutes: 120
}

describe('计划状态', () => {
  beforeEach(() => {
    usePlanStore.setState({ plans: [] })
  })

  it('拒绝重复游戏和无效目标值', () => {
    const store = usePlanStore.getState()
    store.addPlan(firstPlan)
    store.addPlan(firstPlan)

    expect(usePlanStore.getState().plans).toHaveLength(1)
    const id = usePlanStore.getState().plans[0].id

    usePlanStore.getState().updateTarget(id, 0)
    expect(usePlanStore.getState().plans[0].targetMinutes).toBe(600)

    usePlanStore.getState().updateTarget(id, 750)
    expect(usePlanStore.getState().plans[0].targetMinutes).toBe(750)
  })

  it('排序、自动完成和重载持久化状态保持一致', async () => {
    usePlanStore.getState().addPlan(firstPlan)
    usePlanStore.getState().addPlan({ ...firstPlan, appId: 20, gameName: '第二款游戏' })

    const [first, second] = usePlanStore.getState().plans
    usePlanStore.getState().reorder([second.id, first.id])
    expect(usePlanStore.getState().plans.map((plan) => plan.appId)).toEqual([20, 10])
    expect(usePlanStore.getState().plans.map((plan) => plan.order)).toEqual([0, 1])

    usePlanStore.getState().checkCompletion(10, 720)
    expect(usePlanStore.getState().plans.find((plan) => plan.appId === 10)?.completed).toBe(true)

    const persisted = JSON.parse(localStorage.getItem('steam-analysis-plans') || '{}')
    expect(persisted.state.plans).toHaveLength(2)

    const persistedRaw = localStorage.getItem('steam-analysis-plans') || ''
    usePlanStore.setState({ plans: [] })
    localStorage.setItem('steam-analysis-plans', persistedRaw)
    await usePlanStore.persist.rehydrate()

    expect(usePlanStore.getState().plans.map((plan) => plan.appId)).toEqual([20, 10])
    expect(usePlanStore.getState().plans.find((plan) => plan.appId === 10)?.completed).toBe(true)
  })
})
