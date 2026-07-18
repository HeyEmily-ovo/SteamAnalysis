import { app, BrowserWindow, shell, ipcMain, session, net, nativeImage } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'

let mainWindow: BrowserWindow | null = null

// ===== 持久化代理配置 =====
function getProxyConfigPath(): string {
  const dir = join(app.getPath('userData'), 'config')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return join(dir, 'proxy.json')
}

function loadProxyConfig(): string {
  try {
    if (existsSync(getProxyConfigPath())) {
      const data = readFileSync(getProxyConfigPath(), 'utf-8')
      return JSON.parse(data)?.proxyUrl || ''
    }
  } catch { /* ignore */ }
  return ''
}

function saveProxyConfig(proxyUrl: string): void {
  try {
    writeFileSync(getProxyConfigPath(), JSON.stringify({ proxyUrl, updatedAt: Date.now() }))
  } catch { /* ignore */ }
}

// ===== 代理初始化（app.whenReady 前） =====
const ENV_PROXY = process.env['STEAM_ANALYSIS_PROXY'] || process.env['HTTP_PROXY'] || process.env['http_proxy'] || ''
const SAVED_PROXY = loadProxyConfig()
const PROXY_URL = ENV_PROXY || SAVED_PROXY

if (PROXY_URL) {
  const addr = PROXY_URL.replace(/^https?:\/\//, '')
  app.commandLine.appendSwitch('proxy-server', `http://${addr}`)
  console.log('[INIT] 代理已启用(--proxy-server)')
} else {
  console.log('[INIT] 直连模式')
}

let currentProxyUrl = PROXY_URL
const steamRequestControllers = new Map<string, AbortController>()

// 日志只能保留请求用途，绝不能写入 Steam API Key 或账号标识。
function sanitizeUrlForLog(rawUrl: string): string {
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

// ===== 应用图标（游戏手柄） =====
const APP_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="8" cy="14" r="1.5"/><circle cx="12" cy="14" r="1.5"/><circle cx="16" cy="14" r="1.5"/><path d="M6.68 5h10.64a4 4 0 0 1 3.978 3.59c.695 3.01.702 4.76.702 6.41 0 2-.69 4-3 4-1.5 0-2.5-1.5-4-1.5s-2.5 1.5-4 1.5-2.5-1.5-4-1.5-1.5 1.5-3 1.5c-2.31 0-3-2-3-4 0-1.65.007-3.4.702-6.41A4 4 0 0 1 6.68 5z"/></svg>`
const APP_ICON = nativeImage.createFromDataURL(
  `data:image/svg+xml;base64,${Buffer.from(APP_ICON_SVG).toString('base64')}`
)

// ===== 窗口创建 =====
function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900,
    minWidth: 960, minHeight: 640,
    show: false, frame: false,
    titleBarStyle: 'hidden',
    icon: APP_ICON,
    backgroundColor: '#08111f',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ===== IPC 处理器 =====
function setupIPC(): void {
  // 窗口控制
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) { mainWindow.unmaximize() } else { mainWindow?.maximize() }
    return mainWindow?.isMaximized()
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized())
  mainWindow?.on('maximize', () => mainWindow?.webContents.send('window:maximizeChange', true))
  mainWindow?.on('unmaximize', () => mainWindow?.webContents.send('window:maximizeChange', false))

  // 日志
  ipcMain.handle('log', (_event, msg: string) => {
    console.log(`[RENDERER] ${msg}`)
  })

  // 获取当前代理
  ipcMain.handle('proxy:get', () => currentProxyUrl)

  // 清除代理持久化配置
  ipcMain.handle('proxy:clear', async () => {
    try {
      saveProxyConfig('')
      currentProxyUrl = ''
      await session.defaultSession.setProxy({})
      console.log('[PROXY] 已清除代理配置并重置网络')
    } catch { /* ignore */ }
  })

  // 设置代理
  ipcMain.handle('proxy:set', async (_event, proxyUrl: string) => {
    currentProxyUrl = proxyUrl
    saveProxyConfig(proxyUrl)

    if (proxyUrl) {
      const addr = proxyUrl.replace(/^https?:\/\//, '')
      await session.defaultSession.setProxy({ proxyRules: `http=${addr};https=${addr}` })
      console.log('[PROXY] session.setProxy 已更新')

      // 验证代理是否生效
      await session.defaultSession.resolveProxy('https://api.steampowered.com')
      console.log('[PROXY] resolveProxy(api.steampowered.com) 已完成')
    } else {
      await session.defaultSession.setProxy({})
      console.log('[PROXY] 已清除代理')
    }

    mainWindow?.webContents.send('proxy:changed', proxyUrl)
    return true
  })

  // === 核心：steam:fetch — 使用 net.fetch() 走 Chromium 网络栈 ===
  // 注意：不抛异常，错误通过返回值的 ok/status 字段表达，方便诊断
  ipcMain.handle('steam:fetch', async (_event, url: string, opts?: {
    method?: string; timeout?: number; headers?: Record<string, string>; requestId?: string
  }): Promise<{
    ok: boolean
    status: number
    statusText: string
    data: unknown
    _error?: string
    retryAfter?: string
    errorCode?: string
  }> => {
    const timeoutMs = opts?.timeout || 30000
    console.log(`[FETCH] → ${sanitizeUrlForLog(url)}`)

    const controller = new AbortController()
    if (opts?.requestId) steamRequestControllers.set(opts.requestId, controller)
    const timer = setTimeout(() => {
      console.log(`[FETCH] ⏰ 超时 (${timeoutMs}ms)`)
      controller.abort()
    }, timeoutMs)

    try {
      const resp = await net.fetch(url, {
        method: opts?.method || 'GET',
        signal: controller.signal,
        headers: opts?.headers
      })

      clearTimeout(timer)
      const text = await resp.text()
      let data: unknown = text
      try { data = JSON.parse(text) } catch { /* 非 JSON 响应 */ }

      console.log(`[FETCH] ← ${resp.status} (${text.length} bytes)`)
      return {
        ok: resp.ok,
        status: resp.status,
        statusText: resp.statusText,
        data,
        retryAfter: resp.headers.get('Retry-After') || undefined
      }
    } catch (err: any) {
      clearTimeout(timer)
      const msg = err?.message || String(err)
      const name = err?.name || 'Error'
      console.error(`[FETCH] ✗ ${name}: ${msg}`)

      // 返回错误信息而非抛出，方便前端诊断
      return {
        ok: false,
        status: 0,
        statusText: `${name}: ${msg}`,
        data: null,
        _error: msg,
        errorCode: name
      }
    } finally {
      clearTimeout(timer)
      if (opts?.requestId) steamRequestControllers.delete(opts.requestId)
    }
  })

  ipcMain.handle('steam:fetch:cancel', (_event, requestId: string) => {
    const controller = steamRequestControllers.get(requestId)
    if (!controller) return false
    controller.abort()
    return true
  })

  // === 网络诊断（供渲染进程调试用） ===
  ipcMain.handle('diag:network', async () => {
    const result: string[] = []
    const add = (s: string, logText = s) => { result.push(s); console.log(`[DIAG] ${logText}`) }

    add('=== 网络诊断 ===')

    // 检查代理
    const resolved = await session.defaultSession.resolveProxy('https://api.steampowered.com')
    add(`代理解析: ${resolved || '(直连)'}`, resolved && resolved !== 'DIRECT' ? '代理解析完成' : '当前为直连')

    // 测试 net.fetch，避免诊断请求无限等待。
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)
    try {
      const resp = await net.fetch('https://api.steampowered.com/ISteamWebAPIUtil/GetServerInfo/v1/', {
        signal: controller.signal
      })
      add(`net.fetch → ${resp.status}`)
    } catch (e: any) {
      add(`net.fetch 失败: ${e?.message || e}`)
    } finally {
      clearTimeout(timer)
    }

    add('=== 诊断完毕 ===')
    return result
  })
}

// ===== SSL =====
const STEAM_DOMAINS = [
  'steampowered.com', 'steamstatic.com', 'steamcommunity.com',
  'akamaihd.net', 'steamcontent.com', 'steam-chat.com',
  'steamgames.com', 'valvesoftware.com'
]

// ===== 启动 =====
app.whenReady().then(async () => {
  console.log(`[INIT] 代理状态: ${PROXY_URL ? '代理模式' : '直连模式'}`)

  // SSL 证书验证（国内 CRL/OCSP 不可达）
  session.defaultSession.setCertificateVerifyProc((request, callback) => {
    const isSteam = STEAM_DOMAINS.some(d => request.hostname === d || request.hostname.endsWith('.' + d))
    callback(isSteam ? 0 : -3)
  })

  app.on('certificate-error', (event, _wc, url, _error, _cert, callback) => {
    try {
      const hostname = new URL(url).hostname
      if (['steampowered','steamstatic','steamcommunity','akamaihd'].some(d => hostname.includes(d))) {
        event.preventDefault(); callback(true)
      } else { callback(false) }
    } catch { callback(false) }
  })

  createWindow()
  setupIPC()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
