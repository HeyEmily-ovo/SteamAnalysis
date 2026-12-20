import { app, BrowserWindow, shell, ipcMain, session, net, nativeImage } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import {
  buildCommandLineProxySwitch,
  buildSessionProxyRules,
  isAllowedSteamFetchUrl,
  isSafeExternalUrl,
  isSteamHostname,
  normalizeProxyUrl,
  sanitizeUrlForLog
} from './network-utils'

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
const ENV_PROXY =
  process.env['STEAM_ANALYSIS_PROXY'] ||
  process.env['HTTPS_PROXY'] ||
  process.env['https_proxy'] ||
  process.env['HTTP_PROXY'] ||
  process.env['http_proxy'] ||
  ''
const SAVED_PROXY = loadProxyConfig()
let currentProxyUrl = ''
try {
  currentProxyUrl = normalizeProxyUrl(ENV_PROXY || SAVED_PROXY)
} catch {
  console.warn('[INIT] 代理配置格式无效，已回退直连模式')
  currentProxyUrl = ''
}

if (currentProxyUrl) {
  app.commandLine.appendSwitch('proxy-server', buildCommandLineProxySwitch(currentProxyUrl))
  console.log('[INIT] 代理已启用(--proxy-server)')
} else {
  console.log('[INIT] 直连模式')
}

const steamRequestControllers = new Map<string, AbortController>()

// ===== 应用图标（读取真实位图/ICO，避免 nativeImage 无法解码 SVG） =====
function loadAppIcon(): Electron.NativeImage | undefined {
  const candidates = [
    join(__dirname, '../../build/icon.ico'),
    join(__dirname, '../../src/assets/app-icon.png')
  ]
  for (const iconPath of candidates) {
    if (!existsSync(iconPath)) continue
    const img = nativeImage.createFromPath(iconPath)
    if (!img.isEmpty()) return img
  }
  return undefined
}

const APP_ICON = loadAppIcon()

// ===== 窗口创建 =====
function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440, height: 900,
    minWidth: 960, minHeight: 640,
    show: false, frame: false,
    titleBarStyle: 'hidden',
    ...(APP_ICON ? { icon: APP_ICON } : {}),
    backgroundColor: '#08111f',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      sandbox: false
    }
  })
  mainWindow = win

  win.on('ready-to-show', () => win.show())
  win.on('maximize', () => win.webContents.send('window:maximizeChange', true))
  win.on('unmaximize', () => win.webContents.send('window:maximizeChange', false))
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  win.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) {
      void shell.openExternal(details.url)
    } else {
      console.warn(`[SECURITY] 已拦截非 HTTP(S) 外链: ${sanitizeUrlForLog(details.url)}`)
    }
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ===== IPC 处理器 =====
function setupIPC(): void {
  // 窗口控制
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) { mainWindow.unmaximize() } else { mainWindow?.maximize() }
    return mainWindow?.isMaximized() ?? false
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false)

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
    const normalized = normalizeProxyUrl(proxyUrl)
    currentProxyUrl = normalized
    saveProxyConfig(normalized)

    if (normalized) {
      await session.defaultSession.setProxy({ proxyRules: buildSessionProxyRules(normalized) })
      console.log('[PROXY] session.setProxy 已更新')

      // 验证代理是否生效
      await session.defaultSession.resolveProxy('https://api.steampowered.com')
      console.log('[PROXY] resolveProxy(api.steampowered.com) 已完成')
    } else {
      await session.defaultSession.setProxy({})
      console.log('[PROXY] 已清除代理')
    }

    mainWindow?.webContents.send('proxy:changed', normalized)
    return normalized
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
    if (!isAllowedSteamFetchUrl(url)) {
      console.warn(`[SECURITY] 拒绝非 Steam 域名请求: ${sanitizeUrlForLog(url)}`)
      return {
        ok: false,
        status: 403,
        statusText: 'Blocked URL',
        data: null,
        _error: '仅允许访问 Steam 官方 HTTPS 域名',
        errorCode: 'ERR_BLOCKED_URL'
      }
    }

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

      // 保持 timeout 覆盖响应体读取，避免流传输中途无限挂起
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

// ===== 启动 =====
app.whenReady().then(async () => {
  console.log(`[INIT] 代理状态: ${currentProxyUrl ? '代理模式' : '直连模式'}`)

  // SSL 证书验证（国内 CRL/OCSP 不可达）
  session.defaultSession.setCertificateVerifyProc((request, callback) => {
    callback(isSteamHostname(request.hostname) ? 0 : -3)
  })

  app.on('certificate-error', (event, _wc, url, _error, _cert, callback) => {
    try {
      const hostname = new URL(url).hostname
      if (isSteamHostname(hostname)) {
        event.preventDefault(); callback(true)
      } else { callback(false) }
    } catch { callback(false) }
  })

  // 先注册 IPC，再创建窗口，避免渲染进程首屏 IPC 竞态
  setupIPC()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
