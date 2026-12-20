import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  /** Steam Web API Key */
  apiKey: string
  /** 玩家的 SteamID64 */
  steamId: string
  /** 是否已配置 */
  isConfigured: boolean
  /** 主题模式 */
  theme: 'dark' | 'light'
  /** HTTP 代理地址（如 http://127.0.0.1:7890） */
  proxyUrl: string
  /** 设置 API Key */
  setApiKey: (key: string) => void
  /** 设置 SteamID */
  setSteamId: (id: string) => void
  /** 设置主题 */
  setTheme: (theme: 'dark' | 'light') => void
  /** 设置代理 */
  setProxyUrl: (url: string) => void
  /** 恢复默认设置 */
  resetSettings: () => void
}

const DEFAULT_SETTINGS = {
  apiKey: '',
  steamId: '',
  isConfigured: false,
  theme: 'dark' as const,
  proxyUrl: ''
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,

      setApiKey: (key) => {
        set({ apiKey: key })
        // 自动检查是否已配置完整（忽略纯空白字符）
        const state = get()
        set({ isConfigured: !!(key.trim() && state.steamId.trim()) })
      },

      setSteamId: (id) => {
        set({ steamId: id })
        const state = get()
        set({ isConfigured: !!(state.apiKey.trim() && id.trim()) })
      },

      setTheme: (theme) => set({ theme }),
      setProxyUrl: (proxyUrl) => set({ proxyUrl }),
      resetSettings: () => set(DEFAULT_SETTINGS)
    }),
    {
      name: 'steam-analysis-settings',
      partialize: (state) => ({
        apiKey: state.apiKey,
        steamId: state.steamId,
        isConfigured: state.isConfigured,
        theme: state.theme,
        proxyUrl: state.proxyUrl
      })
    }
  )
)
