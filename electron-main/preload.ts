import { contextBridge, ipcRenderer } from 'electron'

const ALLOWED_INVOKE_CHANNELS = new Set(['log', 'proxy:get', 'proxy:set', 'proxy:clear'])

contextBridge.exposeInMainWorld('electronAPI', {
  // 窗口控制
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onMaximizeChange: (callback: (maximized: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void => callback(maximized)
    ipcRenderer.on('window:maximizeChange', listener)
    return () => ipcRenderer.removeListener('window:maximizeChange', listener)
  },

  // 白名单 IPC（禁止渲染进程调用任意未授权通道）
  invoke: (channel: string, ...args: unknown[]) => {
    if (!ALLOWED_INVOKE_CHANNELS.has(channel)) {
      return Promise.reject(new Error(`不允许调用未授权 IPC 通道: ${channel}`))
    }
    return ipcRenderer.invoke(channel, ...args)
  },

  // Steam 网络请求（通过主进程 Chromium 网络栈，代理正确透传）
  steamFetch: (url: string, options?: {
    method?: string
    timeout?: number
    headers?: Record<string, string>
    requestId?: string
  }) =>
    ipcRenderer.invoke('steam:fetch', url, options),
  cancelSteamFetch: (requestId: string) => ipcRenderer.invoke('steam:fetch:cancel', requestId),

  // 代理变更事件
  onProxyChanged: (callback: (proxyUrl: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, proxyUrl: string): void => callback(proxyUrl)
    ipcRenderer.on('proxy:changed', listener)
    return () => ipcRenderer.removeListener('proxy:changed', listener)
  },

  // 网络诊断
  diagNetwork: () => ipcRenderer.invoke('diag:network')
})
