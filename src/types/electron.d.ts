export interface SteamFetchResult {
  ok: boolean
  status: number
  statusText: string
  data: unknown
  _error?: string
  retryAfter?: string
  errorCode?: string
}

export interface ElectronAPI {
  minimize: () => Promise<void>
  maximize: () => Promise<boolean>
  close: () => Promise<void>
  isMaximized: () => Promise<boolean>
  onMaximizeChange: (callback: (maximized: boolean) => void) => () => void
  send: (channel: string, ...args: unknown[]) => void
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
  on: (channel: string, callback: (...args: unknown[]) => void) => () => void

  /** 通过 Electron 主进程 Chromium 网络栈发起请求（代理透传） */
  steamFetch: (url: string, options?: {
    method?: string
    timeout?: number
    headers?: Record<string, string>
    requestId?: string
  }) => Promise<SteamFetchResult>
  /** 取消已经交给主进程的请求 */
  cancelSteamFetch: (requestId: string) => Promise<boolean>

  /** 代理变更事件 */
  onProxyChanged: (callback: (proxyUrl: string) => void) => () => void

  /** 网络诊断 */
  diagNetwork: () => Promise<string[]>
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}
