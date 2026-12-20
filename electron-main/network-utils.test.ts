import { describe, expect, it } from 'vitest'
import {
  buildCommandLineProxySwitch,
  buildSessionProxyRules,
  isAllowedSteamFetchUrl,
  isSafeExternalUrl,
  isSteamHostname,
  normalizeProxyUrl,
  sanitizeUrlForLog
} from './network-utils'

describe('Electron 主进程网络与安全工具', () => {
  it('严格匹配 Steam 域名，拒绝子串仿冒域名', () => {
    expect(isSteamHostname('api.steampowered.com')).toBe(true)
    expect(isSteamHostname('store.steampowered.com')).toBe(true)
    expect(isSteamHostname('steampowered.com')).toBe(true)
    expect(isSteamHostname('shared.akamai.steamstatic.com')).toBe(true)
    expect(isSteamHostname('steampowered.evil.com')).toBe(false)
    expect(isSteamHostname('evil-steampowered.com')).toBe(false)
    expect(isSteamHostname('')).toBe(false)
  })

  it('steam:fetch URL 仅允许 Steam HTTPS 域名，外链仅允许 HTTP(S)', () => {
    expect(isAllowedSteamFetchUrl('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1')).toBe(true)
    expect(isAllowedSteamFetchUrl('http://api.steampowered.com/IPlayerService/GetOwnedGames/v1')).toBe(false)
    expect(isAllowedSteamFetchUrl('https://127.0.0.1:8080/internal')).toBe(false)
    expect(isAllowedSteamFetchUrl('file:///C:/Windows/win.ini')).toBe(false)

    expect(isSafeExternalUrl('https://steamcommunity.com/dev/apikey')).toBe(true)
    expect(isSafeExternalUrl('http://example.com')).toBe(true)
    expect(isSafeExternalUrl('file:///C:/Windows/notepad.exe')).toBe(false)
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
  })

  it('规范化代理地址并正确支持 HTTP、HTTPS 与 SOCKS5 协议', () => {
    expect(normalizeProxyUrl('  ')).toBe('')
    expect(normalizeProxyUrl('127.0.0.1:7890')).toBe('http://127.0.0.1:7890')
    expect(normalizeProxyUrl(' http://127.0.0.1:7890 ')).toBe('http://127.0.0.1:7890')
    expect(normalizeProxyUrl('socks5://127.0.0.1:1080')).toBe('socks5://127.0.0.1:1080')
    expect(normalizeProxyUrl('https://proxy.example.com:8443')).toBe('https://proxy.example.com:8443')
    expect(() => normalizeProxyUrl('ftp://127.0.0.1:21')).toThrow('仅支持')
    expect(() => normalizeProxyUrl('http://[invalid')).toThrow('格式无效')

    expect(buildCommandLineProxySwitch('socks5://127.0.0.1:1080')).toBe('socks5://127.0.0.1:1080')
    expect(buildSessionProxyRules('http://127.0.0.1:7890')).toBe('http=127.0.0.1:7890;https=127.0.0.1:7890')
    expect(buildSessionProxyRules('socks5://127.0.0.1:1080')).toBe('socks5://127.0.0.1:1080')
    expect(buildSessionProxyRules('https://proxy.example.com:8443')).toBe('https://proxy.example.com:8443')
  })

  it('日志脱敏移除 API Key 与 SteamID', () => {
    const sanitized = sanitizeUrlForLog('https://api.steampowered.com/test?key=SECRET123&steamid=76561198000000000&appid=730')
    expect(sanitized).not.toContain('SECRET123')
    expect(sanitized).not.toContain('76561198000000000')
    expect(sanitized).toContain('appid=730')
  })
})
