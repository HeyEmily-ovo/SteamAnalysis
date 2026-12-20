import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LibraryPage } from './LibraryPage'
import { useLibraryStore, useSettingsStore } from '@/stores'
import { createGame } from '@/test/fixtures'

describe('LibraryPage 状态展示与下拉交互', () => {
  beforeEach(() => {
    useSettingsStore.setState({ apiKey: 'k', steamId: '76561198000000000', isConfigured: true })
    useLibraryStore.getState().clearLibrary()
  })

  it('不编造继续游玩假进度、动态显示同步时间，且筛选与排序菜单互斥并支持 Esc 关闭', async () => {
    const user = userEvent.setup()
    useLibraryStore.setState({
      games: [
        createGame({ appId: 1, name: '动作游戏', playtimeForever: 300, playtime2Weeks: 120, tags: ['动作'], achievements: undefined }),
        createGame({ appId: 2, name: '策略游戏', playtimeForever: 200, playtime2Weeks: 60, tags: ['策略'], achievements: undefined })
      ],
      lastUpdated: Date.now() - 10 * 60_000,
      loading: false,
      syncing: false
    })

    render(<LibraryPage />)

    // 真实相对时间而非硬编码“刚刚”
    expect(screen.getByText(/最近同步于 10 分钟前/)).toBeInTheDocument()
    // 近两周占比为真实比例（120/180 = 67%, 60/180 = 33%），不出现编造的 35%/53%
    expect(screen.getByText('近两周占比 67%')).toBeInTheDocument()
    expect(screen.getByText('近两周占比 33%')).toBeInTheDocument()

    // 打开筛选菜单后再打开排序菜单，筛选菜单应自动关闭；按 Esc 全部关闭
    const filterBtn = screen.getByRole('button', { name: '筛选' })
    const sortBtn = screen.getByRole('button', { name: '游玩时长' })
    await user.click(filterBtn)
    expect(filterBtn).toHaveAttribute('aria-expanded', 'true')

    await user.click(sortBtn)
    expect(filterBtn).toHaveAttribute('aria-expanded', 'false')
    expect(sortBtn).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')
    expect(sortBtn).toHaveAttribute('aria-expanded', 'false')
  })

  it('近两周无游玩时长时，档案洞察不硬编码活跃提示', () => {
    useLibraryStore.setState({
      games: [createGame({ appId: 1, name: '老游戏', playtimeForever: 300, playtime2Weeks: 0 })],
      lastUpdated: Date.now(),
      loading: false,
      syncing: false
    })

    render(<LibraryPage />)
    expect(screen.getByText('近期暂无新增时长')).toBeInTheDocument()
    expect(screen.queryByText('↑ 档案保持活跃')).not.toBeInTheDocument()
  })
})
