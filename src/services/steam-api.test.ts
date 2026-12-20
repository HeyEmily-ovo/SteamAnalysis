import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const schedulerMocks = vi.hoisted(() => ({
  schedule: vi.fn(async ({ task }: { key?: string; task: () => Promise<unknown> }) => task()),
  pause: vi.fn(),
  reset: vi.fn()
}))

vi.mock('./steam-request-scheduler', () => ({
  steamRequestScheduler: schedulerMocks
}))

import {
  getOwnedGames,
  getPlayerAchievements,
  getPlayerSummaries,
  getStoreAppDetails,
  getSteamRequestMetrics,
  resetSteamRequestMetrics,
  resolveSteamId
} from './steam-api'

const steamFetch = vi.fn()
const logCalls: string[] = []

function response(data: unknown, status = 200, extras: Record<string, unknown> = {}): unknown {
  return { ok: status >= 200 && status < 300, status, statusText: String(status), data, ...extras }
}

beforeEach(() => {
  steamFetch.mockReset()
  logCalls.length = 0
  schedulerMocks.schedule.mockClear()
  schedulerMocks.pause.mockClear()
  resetSteamRequestMetrics()
  Object.defineProperty(window, 'electronAPI', {
    configurable: true,
    value: {
      steamFetch,
      cancelSteamFetch: vi.fn().mockResolvedValue(false),
      invoke: vi.fn(async (channel: string, message?: string) => {
        if (channel === 'log' && message) logCalls.push(message)
      })
    } as unknown as NonNullable<Window['electronAPI']>
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Steam API 请求契约', () => {
  it('Store 请求使用单 AppID、过滤字段和英文响应头', async () => {
    steamFetch.mockResolvedValue(response({
      '42': {
        success: true,
        data: {
          header_image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/42/header.jpg',
          genres: [{ description: 'Action' }],
          categories: [{ description: 'Steam Achievements' }]
        }
      }
    }))

    const details = await getStoreAppDetails(42)
    const [rawUrl, options] = steamFetch.mock.calls[0]
    const url = new URL(rawUrl)
    expect(url.searchParams.get('appids')).toBe('42')
    expect(url.searchParams.get('cc')).toBe('US')
    expect(url.searchParams.get('filters')).toBe('basic,genres,categories')
    expect(options.headers).toEqual({ 'Accept-Language': 'en-US' })
    expect(details).toMatchObject({ tags: ['动作'], genres: ['动作'] })
  })

  it('核心游戏一返回即带确定性封面和社区统计提示', async () => {
    steamFetch.mockResolvedValue(response({
      response: {
        games: [{
          appid: 7,
          name: '脱敏游戏',
          playtime_forever: 60,
          playtime_2weeks: 0,
          playtime_windows_forever: 60,
          playtime_mac_forever: 0,
          playtime_linux_forever: 0,
          rtime_last_played: 0,
          content_descriptorids: [],
          img_icon_url: '',
          has_community_visible_stats: true
        }]
      }
    }))

    const [game] = await getOwnedGames('sensitive-key', 'mock-steam-id')
    expect(game.coverUrl).toBe('https://cdn.cloudflare.steamstatic.com/steam/apps/7/library_600x900_2x.jpg')
    expect(game.communityVisibleStats).toBe(true)
    expect(logCalls.join('\n')).not.toContain('sensitive-key')
    expect(logCalls.join('\n')).not.toContain('mock-steam-id')
  })

  it('500 按 1/2/4 秒退避并将每次重试计入指标', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    steamFetch
      .mockResolvedValueOnce(response(null, 500))
      .mockResolvedValueOnce(response(null, 500))
      .mockResolvedValueOnce(response(null, 500))
      .mockResolvedValueOnce(response({ response: { players: [] } }))

    const pending = getPlayerSummaries('mock-key', ['mock-id'])
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(2000)
    await vi.advanceTimersByTimeAsync(4000)
    await expect(pending).resolves.toEqual([])
    expect(steamFetch).toHaveBeenCalledTimes(4)
    expect(getSteamRequestMetrics().webApi).toMatchObject({ attempts: 4, retries: 3 })
  })

  it('429 只暂停对应通道，400/403 不形成重试风暴', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    steamFetch
      .mockResolvedValueOnce(response(null, 429, { retryAfter: '0' }))
      .mockResolvedValueOnce(response({ response: { players: [] } }))
    const rateLimited = getPlayerSummaries('mock-key', ['mock-id'])
    await vi.advanceTimersByTimeAsync(1000)
    await expect(rateLimited).resolves.toEqual([])
    expect(schedulerMocks.pause).toHaveBeenCalledWith('webApi', 0, true)

    steamFetch.mockReset().mockResolvedValue(response(null, 400))
    await expect(getStoreAppDetails(9)).resolves.toBeNull()
    expect(steamFetch).toHaveBeenCalledTimes(1)

    steamFetch.mockReset().mockResolvedValue(response(null, 403))
    await expect(getPlayerSummaries('bad-key', ['mock-id'])).rejects.toThrow('403')
    expect(steamFetch).toHaveBeenCalledTimes(1)
  })

  it('Store 封面推导支持带查询参数与哈希路径的 header_image', async () => {
    steamFetch.mockResolvedValue(response({
      '730': {
        success: true,
        data: {
          header_image: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/abc123/header.jpg?t=1719426374',
          genres: [{ description: 'Action' }],
          categories: []
        }
      }
    }))

    const details = await getStoreAppDetails(730)
    expect(details?.coverUrl).toBe('https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/library_600x900_2x.jpg')
  })

  it('resolveSteamId 支持 17 位 ID、个人主页链接、STEAM_0 与自定义 URL，并拒绝非法格式', async () => {
    await expect(resolveSteamId('k', ' 76561198000000000 ')).resolves.toBe('76561198000000000')
    await expect(resolveSteamId('k', 'https://steamcommunity.com/profiles/76561198000000000/')).resolves.toBe('76561198000000000')
    await expect(resolveSteamId('k', 'STEAM_0:1:12345')).resolves.toBe('76561197960290419')
    await expect(resolveSteamId('k', 'STEAM_0:foo:bar')).rejects.toThrow('无效的 SteamID 格式')

    steamFetch.mockResolvedValueOnce(response({ response: { success: 1, steamid: '76561198012345678' } }))
    await expect(resolveSteamId('k', 'https://steamcommunity.com/id/myvanity/')).resolves.toBe('76561198012345678')
  })

  it('成就请求去重键包含 steamId，避免不同账号串用请求', async () => {
    steamFetch.mockResolvedValue(response({ playerstats: { gameName: 'Test', achievements: [] } }))
    await getPlayerAchievements('k', 'steam-a', 730)
    await getPlayerAchievements('k', 'steam-b', 730)
    expect(schedulerMocks.schedule.mock.calls[0][0].key).toBe('achievements:steam-a:730')
    expect(schedulerMocks.schedule.mock.calls[1][0].key).toBe('achievements:steam-b:730')
  })

  it('直连 fetch 降级遇到非 JSON 429 响应时仍触发限流暂停而非 SyntaxError', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    Object.defineProperty(window, 'electronAPI', { configurable: true, value: undefined })
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('<html>Too Many Requests</html>', {
        status: 429,
        headers: { 'Retry-After': '0' }
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ response: { players: [] } }), { status: 200 }))

    const pending = getPlayerSummaries('k', ['76561198000000000'])
    await vi.advanceTimersByTimeAsync(1000)
    await expect(pending).resolves.toEqual([])
    expect(schedulerMocks.pause).toHaveBeenCalledWith('webApi', 0, true)
    fetchMock.mockRestore()
  })
})
