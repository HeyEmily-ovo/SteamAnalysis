/**
 * Steam Web API 服务
 *
 * 架构要点：
 * - 所有请求尽量走 Electron 主进程 net.request（session.setProxy 对其生效）
 * - renderer 的 fetch() 不受 session.setProxy 影响（Chromium bug），仅作兜底
 * - 每次实际 HTTP 尝试都通过按主机隔离的调度器
 * - 内置指数退避、Retry-After 与取消支持
 */
import type {
  PlayerSummary,
  OwnedGame,
  GameAchievementInfo
} from '@/types'
import { translateTag, translateTags } from '@/utils/tags-zh'
import {
  steamRequestScheduler,
  type SteamRequestChannel,
  type SteamRequestPriority
} from './steam-request-scheduler'

const STEAM_API_BASE = 'https://api.steampowered.com'
const STEAM_STORE_API = 'https://store.steampowered.com/api'

// ===== 重试配置 =====
const MAX_RETRIES = 3
const RETRY_BASE_DELAY = 1000
const FETCH_TIMEOUT = 30000

export interface SteamRequestOptions {
  signal?: AbortSignal
  priority?: SteamRequestPriority
  requestKey?: string
}

export interface SteamRequestMetrics {
  webApi: { attempts: number; retries: number; rateLimited: number; failed: number }
  storeApi: { attempts: number; retries: number; rateLimited: number; failed: number }
}

const requestMetrics: SteamRequestMetrics = {
  webApi: { attempts: 0, retries: 0, rateLimited: 0, failed: 0 },
  storeApi: { attempts: 0, retries: 0, rateLimited: 0, failed: 0 }
}
let requestSequence = 0

export function getSteamRequestMetrics(): SteamRequestMetrics {
  return structuredClone(requestMetrics)
}

export function resetSteamRequestMetrics(): void {
  for (const channel of ['webApi', 'storeApi'] as const) {
    requestMetrics[channel] = { attempts: 0, retries: 0, rateLimited: 0, failed: 0 }
  }
}

// ===== 网络诊断 =====
let networkCheckDone = false
let networkReachable = true
let networkCheckError = ''

// ===== 日志 =====
function log(msg: string): void {
  window.electronAPI?.invoke('log', msg)
}

function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    for (const name of ['key', 'steamid', 'steamids']) {
      if (parsed.searchParams.has(name)) parsed.searchParams.set(name, '[REDACTED]')
    }
    return parsed.toString().substring(0, 120)
  } catch {
    return rawUrl
      .replace(/([?&](?:key|steamid|steamids)=)[^&]*/gi, '$1[REDACTED]')
      .substring(0, 120)
  }
}

// ===== 核心：统一请求 =====

/**
 * 判断是否走 Electron 主进程通道
 */
function shouldUseElectronChannel(): boolean {
  return !!(window.electronAPI?.steamFetch)
}

/**
 * 发起一次 HTTP GET 请求（不重试）
 * 自动选择通道：Electron IPC > 直连 fetch
 */
async function requestOnce(
  url: string,
  timeout: number = FETCH_TIMEOUT,
  headers?: Record<string, string>,
  signal?: AbortSignal
): Promise<{
  ok: boolean
  status: number
  data: unknown
  error?: string
  retryAfter?: string
  errorCode?: string
}> {
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')

  if (shouldUseElectronChannel()) {
    const requestId = `steam-request-${Date.now()}-${++requestSequence}`
    const cancel = (): void => { void window.electronAPI!.cancelSteamFetch(requestId) }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      const result = await window.electronAPI!.steamFetch(url, { timeout, headers, requestId })
      const error = result._error || (result.ok ? '' : `HTTP ${result.status}: ${result.statusText}`)
      if (error) log(`IPC错误: ${error}`)
      return {
        ok: result.ok,
        status: result.status,
        data: result.data,
        error,
        retryAfter: result.retryAfter,
        errorCode: result.errorCode
      }
    } finally {
      signal?.removeEventListener('abort', cancel)
    }
  }

  // 降级：直连 fetch
  const controller = new AbortController()
  const cancel = (): void => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  const timeoutId = setTimeout(cancel, timeout)
  try {
    const resp = await fetch(url, { signal: controller.signal, headers })
    const text = await resp.text()
    let data: unknown = text
    try { data = JSON.parse(text) } catch { /* 非 JSON 响应（如 429/502 HTML） */ }
    return {
      ok: resp.ok,
      status: resp.status,
      data,
      error: resp.ok ? '' : `HTTP ${resp.status}: ${resp.statusText}`,
      retryAfter: resp.headers.get('Retry-After') || undefined
    }
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', cancel)
  }
}

class SteamRequestError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: string) {
    super(message)
  }
}

function getChannel(url: string): SteamRequestChannel {
  return new URL(url).hostname === 'store.steampowered.com' ? 'storeApi' : 'webApi'
}

function parseRetryAfter(value?: string): number {
  if (!value) return 60000
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? 60000 : Math.max(0, date - Date.now())
}

function wait(delay: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException('请求已取消', 'AbortError'))
  return new Promise((resolve, reject) => {
    const finish = (): void => {
      signal?.removeEventListener('abort', cancel)
      resolve()
    }
    const timer = setTimeout(finish, delay)
    const cancel = (): void => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      reject(new DOMException('请求已取消', 'AbortError'))
    }
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

/**
 * 带重试的请求入口
 * 支持 GET 参数拼接，自动指数退避
 */
async function steamFetch<T>(
  endpoint: string,
  params?: Record<string, string>,
  headers?: Record<string, string>,
  options: SteamRequestOptions = {}
): Promise<T> {
  const searchParams = new URLSearchParams(params || {})
  const fullUrl = params && searchParams.toString()
    ? `${endpoint}?${searchParams.toString()}`
    : endpoint

  let lastError: Error | null = null
  const channel = getChannel(fullUrl)
  const metrics = requestMetrics[channel]
  const requestKey = options.requestKey || fullUrl

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (attempt > 0) {
        const delay = RETRY_BASE_DELAY * Math.pow(2, attempt - 1) + Math.random() * 500
        log(`🔄 重试 ${attempt}/${MAX_RETRIES}，等待 ${Math.round(delay)}ms...`)
        metrics.retries += 1
        await wait(delay, options.signal)
      }

      log(`fetch: ${sanitizeUrlForLog(fullUrl)}`)
      const result = await steamRequestScheduler.schedule({
        channel,
        key: requestKey,
        priority: options.priority,
        signal: options.signal,
        task: () => {
          metrics.attempts += 1
          return requestOnce(fullUrl, FETCH_TIMEOUT, headers, options.signal)
        }
      })
      const { ok, status, data, error: reqError, retryAfter } = result
      log(`响应: ${status}${reqError ? ' (' + reqError + ')' : ''}`)

      if (!ok) {
        if (status === 429) {
          metrics.rateLimited += 1
          steamRequestScheduler.pause(channel, parseRetryAfter(retryAfter), true)
        }
        if (status === 403) throw new SteamRequestError('Steam API 访问被拒绝（403）：请检查 API Key 是否有效，或确认游戏详情未设为私密', status)
        if (status === 429) throw new SteamRequestError('Steam API 请求过于频繁（429）', status, retryAfter)
        if (status >= 500) throw new SteamRequestError(`Steam 服务器错误（${status}）：Steam 服务暂时不可用`, status)
        if (status === 0) throw new SteamRequestError(reqError || 'network_unreachable', status)
        throw new SteamRequestError(`Steam API 请求失败: ${status}`, status)
      }

      return data as T
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))

      // 判断是否可重试
      const msg = lastError.message
      if (lastError.name === 'AbortError') throw lastError
      const isNet =
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError') ||
        msg.includes('net::ERR_') ||
        msg.includes('ECONNREFUSED') ||
        msg.includes('ENOTFOUND') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('ECONNRESET') ||
        msg.includes('timed out') ||
        msg.includes('aborted') ||
        msg.includes('network_unreachable') ||
        msg.includes('ERR_')  // Chromium 网络错误以 ERR_ 开头
      const isTimeout =
        msg.includes('timeout') ||
        msg.includes('Timeout') ||
        msg.includes('AbortError')
      const status = lastError instanceof SteamRequestError ? lastError.status : -1
      const is5xx = status >= 500 && status < 600
      const is429 = status === 429
      const canRetry = (isNet || isTimeout || is5xx || is429) && attempt < MAX_RETRIES

      if (!canRetry) {
        metrics.failed += 1
        if (isNet || isTimeout) throw new Error('network_unreachable')
        throw lastError
      }
    }
  }

  throw lastError || new Error('请求失败')
}

// ===== 网络连通性预检 =====

/**
 * 检测能否访问 Steam 服务器
 * 使用与 steamFetch 完全相同的通道，确保代理正确生效
 */
export async function checkNetworkConnectivity(): Promise<{ reachable: boolean; error: string }> {
  if (networkCheckDone) {
    return { reachable: networkReachable, error: networkCheckError }
  }

  log('🔍 正在检测网络连通性...')

  const endpoints = [
    'https://api.steampowered.com/ISteamWebAPIUtil/GetServerInfo/v1/',
    'https://store.steampowered.com/api/appdetails?appids=730'
  ]

  let anyReachable = false
  const errors: string[] = []

  for (const url of endpoints) {
    try {
      const { ok, error: reqErr } = await requestOnce(url, 10000)
      if (ok) { anyReachable = true; break }
      if (reqErr) errors.push(reqErr)
    } catch (e: any) {
      errors.push(e?.message || String(e))
    }
  }

  networkReachable = anyReachable
  networkCheckDone = true

  if (!anyReachable) {
    networkCheckError = `无法连接到 Steam 服务器。${errors.length ? ' 详情: ' + errors.join('; ') : ''}`
    log(`❌ 网络预检失败: ${networkCheckError}`)
  } else {
    networkCheckError = ''
    log('✅ 网络连通性正常')
  }

  return { reachable: networkReachable, error: networkCheckError }
}

/**
 * 重置网络检查状态（代理变更后调用）
 */
export function resetNetworkCheck(): void {
  networkCheckDone = false
  networkReachable = true
  networkCheckError = ''
}

// ===== 真正的游戏玩法类型白名单 =====
// Steam genres 字段混入了非游戏类型（商业模式、开发状态、内容分级、软件工具）
// 这里只保留与游戏玩法相关的类型，其余归入 categories（后续会被过滤）
const GAMEPLAY_GENRES = new Set([
  'Action', 'Adventure', 'RPG', 'Strategy', 'Simulation',
  'Sports', 'Racing', 'Casual', 'Indie', 'Massively Multiplayer'
])

// ===== Steam API 方法 =====

export async function resolveSteamId(
  apiKey: string,
  input: string,
  options: SteamRequestOptions = {}
): Promise<string> {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('SteamID 不能为空')

  // 支持直接粘贴 Steam 个人资料链接
  const profileMatch = trimmed.match(/steamcommunity\.com\/profiles\/(\d{17})\/?/i)
  if (profileMatch) return profileMatch[1]

  const vanityUrlMatch = trimmed.match(/steamcommunity\.com\/id\/([^/?#]+)\/?/i)
  const candidate = vanityUrlMatch ? vanityUrlMatch[1] : trimmed

  if (/^\d{17}$/.test(candidate)) return candidate
  if (/^STEAM_/i.test(candidate)) return steamIdTo64(candidate)

  const data = await steamFetch<{ response?: { steamid?: string; success: number; message?: string } }>(
    `${STEAM_API_BASE}/ISteamUser/ResolveVanityURL/v1`,
    { key: apiKey.trim(), vanityurl: candidate },
    undefined,
    options
  )
  if (data.response?.success !== 1 || !data.response.steamid) {
    throw new Error(`无法找到玩家: ${data.response?.message || candidate}`)
  }
  return data.response.steamid
}

function steamIdTo64(steamId: string): string {
  const match = steamId.trim().match(/^STEAM_[0-5]:([01]):(\d+)$/i)
  if (!match) throw new Error(`无效的 SteamID 格式: ${steamId}`)
  const y = BigInt(match[1])
  const z = BigInt(match[2])
  return (z * 2n + 0x0110000100000000n + y).toString()
}

export async function getPlayerSummaries(
  apiKey: string,
  steamIds: string[],
  options: SteamRequestOptions = {}
): Promise<PlayerSummary[]> {
  const data = await steamFetch<{
    response: { players: Array<{
      steamid: string; personaname: string; profileurl: string
      avatar: string; avatarmedium: string; avatarfull: string
      personastate: number; timecreated?: number; loccountrycode?: string
    }> }
  }>(`${STEAM_API_BASE}/ISteamUser/GetPlayerSummaries/v2`, {
    key: apiKey, steamids: steamIds.join(',')
  }, undefined, options)

  return (data.response.players || []).map(p => ({
    steamId: p.steamid, personaName: p.personaname, profileUrl: p.profileurl,
    avatar: p.avatar, avatarMedium: p.avatarmedium, avatarFull: p.avatarfull,
    personaState: p.personastate, timeCreated: p.timecreated, countryCode: p.loccountrycode
  }))
}

export async function getOwnedGames(
  apiKey: string,
  steamId: string,
  includeAppInfo = true,
  includeFreeGames = true,
  options: SteamRequestOptions = {}
): Promise<OwnedGame[]> {
  const data = await steamFetch<{
    response: { game_count: number; games: Array<{
      appid: number; name: string; playtime_forever: number; playtime_2weeks: number
      playtime_windows_forever: number; playtime_mac_forever: number; playtime_linux_forever: number
      rtime_last_played: number; content_descriptorids: number[]; img_icon_url: string
      has_community_visible_stats?: boolean
    }> }
  }>(`${STEAM_API_BASE}/IPlayerService/GetOwnedGames/v1`, {
    key: apiKey, steamid: steamId,
    include_appinfo: includeAppInfo ? '1' : '0',
    include_played_free_games: includeFreeGames ? '1' : '0'
  }, undefined, options)

  return (data.response.games || []).map(g => ({
    appId: g.appid, name: g.name,
    playtimeForever: g.playtime_forever, playtime2Weeks: g.playtime_2weeks || 0,
    playtimeWindows: g.playtime_windows_forever, playtimeMac: g.playtime_mac_forever,
    playtimeLinux: g.playtime_linux_forever,
    coverUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/library_600x900_2x.jpg`,
    iconUrl: g.img_icon_url
      ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg`
      : '',
    tags: [],
    contentDescriptorIds: g.content_descriptorids,
    rtimeLastPlayed: g.rtime_last_played,
    communityVisibleStats: g.has_community_visible_stats
  }))
}

export async function getPlayerAchievements(
  apiKey: string,
  steamId: string,
  appId: number,
  options: SteamRequestOptions = {}
): Promise<GameAchievementInfo | null> {
  try {
    const data = await steamFetch<{
      playerstats: { gameName: string; achievements: Array<{
        apiname: string; achieved: number; unlocktime: number; name?: string; description?: string
      }> }
    }>(`${STEAM_API_BASE}/ISteamUserStats/GetPlayerAchievements/v1`, {
      key: apiKey, steamid: steamId, appid: String(appId), l: 'zh-CN'
    }, undefined, { ...options, requestKey: options.requestKey || `achievements:${steamId}:${appId}` })
    if (!data.playerstats?.achievements) return null

    const achievements = data.playerstats.achievements.map(a => ({
      name: a.apiname, displayName: a.name || a.apiname, description: a.description || '',
      icon: '', iconGray: '', achieved: a.achieved === 1, unlockTime: a.unlocktime
    }))
    return { total: achievements.length, unlocked: achievements.filter(a => a.achieved).length, achievements }
  } catch (err) {
    // 400 通常表示该游戏没有可见成就，允许调用方写入短期负缓存。
    log(`成就获取失败 appId=${appId}: ${err instanceof Error ? err.message : String(err)}`)
    if (err instanceof SteamRequestError && err.status === 400) return null
    throw err
  }
}

export async function getGlobalAchievementPercentages(appId: number): Promise<Record<string, number>> {
  try {
    const data = await steamFetch<{
      achievementpercentages: { achievements: Array<{ name: string; percent: number }> }
    }>(`${STEAM_API_BASE}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2`, { gameid: String(appId) })
    const result: Record<string, number> = {}
    for (const a of data.achievementpercentages.achievements) result[a.name] = a.percent
    return result
  } catch { return {} }
}

export async function getStoreAppDetails(appId: number, options: SteamRequestOptions = {}): Promise<{
  coverUrl: string; tags: string[]; genres: string[]; categories: string[]; headerImage: string
} | null> {
  try {
    const data = await steamFetch<{
      [key: string]: { success: boolean; data?: { header_image: string; genres?: Array<{ description: string }>; categories?: Array<{ description: string }> } }
    }>(
      `${STEAM_STORE_API}/appdetails`,
      { appids: String(appId), cc: 'US', filters: 'basic,genres,categories' },
      { 'Accept-Language': 'en-US' },
      { ...options, requestKey: options.requestKey || `store:${appId}` }
    )
    const appData = data[String(appId)]
    if (!appData?.success || !appData?.data) return null
    const rawGenres = (appData.data.genres || []).map(g => g.description)
    const rawCategories = (appData.data.categories || []).map(c => c.description)
    const headerImage = appData.data.header_image

    // 从 header_image URL 提取 CDN 域名和路径前缀（兼容 ?t= 缓存参数和哈希目录），构造同源 library capsule URL
    let coverUrl = `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900_2x.jpg`
    if (headerImage) {
      const match = headerImage.match(/^(https:\/\/[^/]+\/(?:.*\/)?)steam\/apps\/\d+\/(?:[^/?#]+\/)?header\.jpg(?:[?#].*)?$/i)
      if (match) {
        coverUrl = `${match[1]}steam/apps/${appId}/library_600x900_2x.jpg`
      }
    }

    // 拆分真正的游戏类型 vs 非游戏类条目
    // genres 里混有：商业模式(Free to Play)、开发状态(Early Access)、
    // 内容分级(Violent)、软件工具(Utilities/Education) 等 → 归入 categories
    const gameplayGenres = rawGenres.filter(g => GAMEPLAY_GENRES.has(g))
    const nonGameplayGenres = rawGenres.filter(g => !GAMEPLAY_GENRES.has(g))
    // categories 全部是非游戏标签，不会进入画像分析
    const allCategories = [...rawCategories, ...nonGameplayGenres]

    return {
      coverUrl,
      headerImage,
      // ✅ tags 仅含真正的游戏玩法类型（动作/冒险/RPG/策略…绝不包含"免费"/"抢先体验"等）
      tags: translateTags(gameplayGenres),
      genres: gameplayGenres.map(g => translateTag(g)),
      // categories 包含所有非游戏标签（平台特性+商业模式+内容分级+软件工具）
      categories: translateTags(allCategories)
    }
  } catch (error) {
    if (error instanceof SteamRequestError && error.status === 400) return null
    throw error
  }
}

export async function getAchievementSchema(apiKey: string, appId: number): Promise<{
  achievements: Array<{ name: string; displayName: string; description: string; icon: string; iconGray: string }>
} | null> {
  try {
    const data = await steamFetch<{
      game?: { availableGameStats?: { achievements: Array<{ name: string; displayName: string; description?: string; icon: string; icongray: string }> } }
    }>(`${STEAM_API_BASE}/ISteamUserStats/GetSchemaForGame/v2`, { key: apiKey, appid: String(appId), l: 'zh-CN' })
    return {
      achievements: (data.game?.availableGameStats?.achievements || []).map(a => ({
        name: a.name, displayName: a.displayName, description: a.description || '',
        icon: a.icon, iconGray: a.icongray
      }))
    }
  } catch { return null }
}

export async function getRecentlyPlayedGames(apiKey: string, steamId: string): Promise<Array<{
  appId: number; name: string; playtime2Weeks: number; playtimeForever: number; iconUrl: string
}>> {
  try {
    const data = await steamFetch<{
      response: { games: Array<{ appid: number; name: string; playtime_2weeks: number; playtime_forever: number; img_icon_url: string }> }
    }>(`${STEAM_API_BASE}/IPlayerService/GetRecentlyPlayedGames/v1`, { key: apiKey, steamid: steamId })
    return (data.response.games || []).map(g => ({
      appId: g.appid, name: g.name, playtime2Weeks: g.playtime_2weeks, playtimeForever: g.playtime_forever,
      iconUrl: g.img_icon_url
        ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg`
        : ''
    }))
  } catch { return [] }
}
