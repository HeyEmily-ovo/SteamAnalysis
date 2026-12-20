import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const apiMocks = vi.hoisted(() => ({
  checkNetworkConnectivity: vi.fn(),
  resetNetworkCheck: vi.fn()
}))

const cacheMocks = vi.hoisted(() => ({
  getCacheInfo: vi.fn(),
  clearAllCache: vi.fn(),
  clearAllData: vi.fn()
}))

vi.mock('@/services/steam-api', () => apiMocks)
vi.mock('@/services/cache', () => cacheMocks)

import { SettingsPage } from './SettingsPage'
import { useLibraryStore, useSettingsStore } from '@/stores'
import { createGame } from '@/test/fixtures'

describe('SettingsPage 网络诊断与账号切换', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings()
    useLibraryStore.getState().clearLibrary()
    apiMocks.checkNetworkConnectivity.mockReset().mockResolvedValue({ reachable: true, error: '' })
    apiMocks.resetNetworkCheck.mockReset()
    cacheMocks.getCacheInfo.mockReset().mockResolvedValue({ gameMetaCount: 0, achievementCount: 0, snapshotCount: 0 })
    cacheMocks.clearAllCache.mockReset().mockResolvedValue(undefined)
    cacheMocks.clearAllData.mockReset().mockResolvedValue(undefined)
  })

  it('点击检测连通性前会先重置缓存检查状态，支持重复检测', async () => {
    const user = userEvent.setup()
    apiMocks.checkNetworkConnectivity
      .mockResolvedValueOnce({ reachable: false, error: 'offline' })
      .mockResolvedValueOnce({ reachable: true, error: '' })

    render(<SettingsPage />)
    const testButton = screen.getByRole('button', { name: '检测连通性' })

    await user.click(testButton)
    expect(await screen.findByText('无法连接')).toBeInTheDocument()

    await user.click(testButton)
    expect(await screen.findByText('网络正常')).toBeInTheDocument()
    expect(apiMocks.resetNetworkCheck).toHaveBeenCalledTimes(2)
  })

  it('API Key 默认掩码并支持显隐切换，切换 SteamID 时清空旧游戏库', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({ apiKey: 'secret-key', steamId: '76561198000000001', isConfigured: true })
    useLibraryStore.setState({ games: [createGame()] })

    render(<SettingsPage />)
    const keyInput = screen.getByLabelText(/Steam Web API Key/) as HTMLInputElement
    expect(keyInput.type).toBe('password')

    await user.click(screen.getByRole('button', { name: '显示 API Key' }))
    expect(keyInput.type).toBe('text')

    const steamIdInput = screen.getByLabelText(/SteamID64 或自定义 URL/)
    await user.clear(steamIdInput)
    await user.type(steamIdInput, ' 76561198000000002 ')
    await user.tab()

    expect(useSettingsStore.getState().steamId).toBe('76561198000000002')
    expect(useLibraryStore.getState().games).toHaveLength(0)
  })

  it('输入非法代理地址时阻止提交并展示错误提示', async () => {
    const user = userEvent.setup()
    render(<SettingsPage />)
    const proxyInput = screen.getByLabelText(/代理地址/)

    await user.type(proxyInput, 'ftp://127.0.0.1:21')
    await user.tab()

    expect(await screen.findByRole('alert')).toHaveTextContent('仅支持')
    expect(useSettingsStore.getState().proxyUrl).toBe('')
  })
})
