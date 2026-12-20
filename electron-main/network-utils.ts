export const STEAM_DOMAINS = [
  'steampowered.com',
  'steamstatic.com',
  'steamcommunity.com',
  'akamaihd.net',
  'steamcontent.com',
  'steam-chat.com',
  'steamgames.com',
  'valvesoftware.com'
] as const

const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks4:', 'socks5:', 'socks5h:'])

/** 严格匹配 Steam 域名及其子域名（防止 evil-steampowered.com 等子串绕过）。 */
export function isSteamHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase()
  if (!normalized) return false
  return STEAM_DOMAINS.some((domain) => normalized === domain || normalized.endsWith(`.${domain}`))
}

/** 校验 steam:fetch 目标 URL，仅允许 HTTPS 协议的 Steam 官方域名。 */
export function isAllowedSteamFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' && isSteamHostname(parsed.hostname)
  } catch {
    return false
  }
}

/** 校验外链跳转协议，仅允许 http/https。 */
export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * 规范化用户输入的代理地址：
 * - 空字符串表示直连
 * - 支持 http://、https://、socks4://、socks5://、socks5h://
 * - 无协议前缀（如 127.0.0.1:7890）自动补全 http://
 * - 格式无效时抛出错误
 */
export function normalizeProxyUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    throw new Error('代理地址格式无效，请使用如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080')
  }

  if (!ALLOWED_PROXY_PROTOCOLS.has(parsed.protocol.toLowerCase()) || !parsed.hostname) {
    throw new Error('仅支持 http、https、socks4、socks5 代理协议')
  }

  const portPart = parsed.port ? `:${parsed.port}` : ''
  const authPart = parsed.username
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
    : ''
  return `${parsed.protocol.toLowerCase()}//${authPart}${parsed.hostname}${portPart}`
}

/** 生成 Chromium --proxy-server 开关值。 */
export function buildCommandLineProxySwitch(rawProxyUrl: string): string {
  return normalizeProxyUrl(rawProxyUrl)
}

/** 生成 Electron session.setProxy({ proxyRules }) 规则。 */
export function buildSessionProxyRules(rawProxyUrl: string): string {
  const normalized = normalizeProxyUrl(rawProxyUrl)
  if (!normalized) return ''
  const parsed = new URL(normalized)
  const protocol = parsed.protocol.toLowerCase()
  const hostPort = `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}`
  if (protocol === 'http:') {
    return `http=${hostPort};https=${hostPort}`
  }
  return normalized
}

/** 日志脱敏：隐藏 API Key 与 SteamID。 */
export function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    for (const name of ['key', 'steamid', 'steamids']) {
      if (parsed.searchParams.has(name)) parsed.searchParams.set(name, '[REDACTED]')
    }
    return parsed.toString().substring(0, 180)
  } catch {
    return rawUrl
      .replace(/([?&](?:key|steamid|steamids)=)[^&]*/gi, '$1[REDACTED]')
      .substring(0, 180)
  }
}
