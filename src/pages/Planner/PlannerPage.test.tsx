import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlannerPage } from './PlannerPage'
import { useLibraryStore, usePlanStore } from '@/stores'
import { createGame } from '@/test/fixtures'

describe('PlannerPage 计划管理交互', () => {
  beforeEach(() => {
    useLibraryStore.getState().clearLibrary()
    usePlanStore.getState().clearAll()
  })

  it('允许添加 0 小时未游玩积灰游戏，并保留小数小时目标编辑', async () => {
    const user = userEvent.setup()
    useLibraryStore.setState({
      games: [
        createGame({ appId: 101, name: '未玩积灰游戏', playtimeForever: 0 }),
        createGame({ appId: 102, name: '已玩游戏', playtimeForever: 120 })
      ]
    })

    render(<PlannerPage />)
    await user.click(screen.getByRole('button', { name: '添加游戏计划' }))

    const addUnplayedBtn = screen.getByRole('button', { name: '添加 未玩积灰游戏 到计划' })
    expect(addUnplayedBtn).toBeInTheDocument()
    await user.click(addUnplayedBtn)

    // 编辑目标为 1.5 小时，再次点击编辑时应回显 1.5 而非截断为 1
    await user.click(screen.getByRole('button', { name: /目标:/ }))
    const input = screen.getByLabelText('未玩积灰游戏 的目标小时数') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '1.5')
    await user.click(screen.getByRole('button', { name: '确定' }))

    expect(usePlanStore.getState().plans[0].targetMinutes).toBe(90)

    await user.click(screen.getByRole('button', { name: /目标:/ }))
    const reopenedInput = screen.getByLabelText('未玩积灰游戏 的目标小时数') as HTMLInputElement
    expect(reopenedInput.value).toBe('1.5')
  })
})
