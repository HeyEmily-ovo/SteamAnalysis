import { useState, useEffect, useCallback, useRef } from 'react'
import { motion } from 'framer-motion'
import { Key, Database, Trash2, ExternalLink, Wifi, RefreshCw, Bug, Settings2, ShieldCheck, Palette, Eye, EyeOff } from 'lucide-react'
import { useLibraryStore, usePlanStore, useSettingsStore } from '@/stores'
import { clearAllCache, clearAllData, getCacheInfo } from '@/services/cache'
import { checkNetworkConnectivity, resetNetworkCheck } from '@/services/steam-api'
import { ConfirmDialog, PageHeader } from '@/components/ui'

const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks4:', 'socks5:', 'socks5h:'])

function validateProxyInput(raw: string): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, normalized: '' }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  try {
    const parsed = new URL(withScheme)
    if (!ALLOWED_PROXY_PROTOCOLS.has(parsed.protocol.toLowerCase()) || !parsed.hostname) {
      return { ok: false, error: '仅支持 http、https、socks4、socks5 代理地址' }
    }
    const portPart = parsed.port ? `:${parsed.port}` : ''
    const authPart = parsed.username
      ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
      : ''
    return { ok: true, normalized: `${parsed.protocol.toLowerCase()}//${authPart}${parsed.hostname}${portPart}` }
  } catch {
    return { ok: false, error: '代理地址格式无效，例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080' }
  }
}

export function SettingsPage(): JSX.Element {
  const { apiKey, steamId, setApiKey, setSteamId, isConfigured, theme, setTheme, proxyUrl, setProxyUrl, resetSettings } = useSettingsStore()
  const clearLibrary = useLibraryStore((s) => s.clearLibrary)
  const clearPlans = usePlanStore((s) => s.clearAll)
  const [cacheInfo, setCacheInfo] = useState({ gameMetaCount: 0, achievementCount: 0 })
  const [saved, setSaved] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [proxyChanged, setProxyChanged] = useState(false)
  const [proxyError, setProxyError] = useState<string | null>(null)
  const [networkStatus, setNetworkStatus] = useState<'idle' | 'checking' | 'reachable' | 'unreachable'>('idle')
  const [diagLogs, setDiagLogs] = useState<string[] | null>(null)
  const [diagRunning, setDiagRunning] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [dataStatus, setDataStatus] = useState<string | null>(null)

  const committedSteamIdRef = useRef(steamId.trim())
  // 代理地址草稿（光标离开时才提交到 store）
  const [proxyDraft, setProxyDraft] = useState(proxyUrl)
  const proxyDraftRef = useRef(proxyDraft)
  proxyDraftRef.current = proxyDraft

  useEffect(() => {
    getCacheInfo().then(setCacheInfo)
  }, [])

  // 监听代理变更事件
  useEffect(() => {
    return window.electronAPI?.onProxyChanged((_proxyUrl: string) => {
      setProxyChanged(true)
      resetNetworkCheck()
    })
  }, [])

  // 当 store 中的 proxyUrl 被外部修改时，同步到草稿
  useEffect(() => {
    setProxyDraft(proxyUrl)
  }, [proxyUrl])

  const handleSave = (): void => {
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleApiKeyBlur = (): void => {
    const trimmed = apiKey.trim()
    if (trimmed !== apiKey) setApiKey(trimmed)
    handleSave()
  }

  const handleSteamIdBlur = (): void => {
    const trimmed = steamId.trim()
    if (trimmed !== steamId) setSteamId(trimmed)
    if (trimmed !== committedSteamIdRef.current) {
      committedSteamIdRef.current = trimmed
      clearLibrary()
    }
    handleSave()
  }

  const commitProxy = useCallback(async (url: string): Promise<void> => {
    const validation = validateProxyInput(url)
    if (!validation.ok) {
      setProxyError(validation.error)
      setProxyChanged(false)
      return
    }

    setProxyError(null)
    const normalized = validation.normalized
    setProxyDraft(normalized)
    setProxyUrl(normalized)
    setProxyChanged(true)
    resetNetworkCheck()
    // 通过 IPC 设置代理
    try {
      await window.electronAPI?.invoke('proxy:set', normalized)
      handleSave()
    } catch (e: unknown) {
      setProxyChanged(false)
      setProxyError(e instanceof Error ? e.message : '代理设置失败')
    }
  }, [setProxyUrl])

  const handleProxyBlur = (): void => {
    const draft = proxyDraftRef.current.trim()
    if (draft !== proxyUrl) {
      void commitProxy(draft)
    } else {
      setProxyError(null)
    }
  }

  const handleProxyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      const draft = proxyDraftRef.current.trim()
      if (draft !== proxyUrl) {
        void commitProxy(draft)
      }
      ;(e.target as HTMLInputElement).blur()
    }
  }

  const handleClearProxy = async (): Promise<void> => {
    setProxyDraft('')
    setProxyError(null)
    await commitProxy('')
  }

  const handleClearCache = async (): Promise<void> => {
    await clearAllCache()
    const info = await getCacheInfo()
    setCacheInfo(info)
    setDataStatus('缓存已清除。')
  }

  const handleClearAllData = async (): Promise<void> => {
    setResetting(true)
    try {
      await clearAllData()
      clearLibrary()
      clearPlans()
      resetSettings()
      committedSteamIdRef.current = ''
      const info = await getCacheInfo()
      setCacheInfo(info)
      setDataStatus('全部本地数据已重置。')
      setShowResetConfirm(false)
    } finally {
      setResetting(false)
    }
  }

  const handleTestNetwork = async (): Promise<void> => {
    setNetworkStatus('checking')
    resetNetworkCheck()
    const result = await checkNetworkConnectivity()
    setNetworkStatus(result.reachable ? 'reachable' : 'unreachable')
  }

  const handleDiag = async (): Promise<void> => {
    setDiagRunning(true)
    setDiagLogs(null)
    try {
      resetNetworkCheck()
      const connResult = await checkNetworkConnectivity()
      const logs: string[] = []
      logs.push(`前端网络检查: ${connResult.reachable ? '✅ 可达' : '❌ 不可达'}`)
      if (connResult.error) logs.push(`  错误: ${connResult.error}`)

      // Electron 主进程诊断
      if (window.electronAPI?.diagNetwork) {
        logs.push('--- Electron 主进程诊断 ---')
        try {
          const electronLogs = await window.electronAPI.diagNetwork()
          logs.push(...electronLogs)
        } catch (e: any) {
          logs.push(`主进程诊断失败: ${e?.message || e}`)
        }
      } else {
        logs.push('⚠️ electronAPI.diagNetwork 不可用')
      }

      setDiagLogs(logs)
    } catch (e: any) {
      setDiagLogs([`诊断异常: ${e?.message || e}`])
    } finally {
      setDiagRunning(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-full px-8 py-8"
    >
      <PageHeader
        eyebrow="SYSTEM CONTROL · CONNECTION"
        title="管理数据连接"
        description="集中配置 Steam 身份、网络通道与本地档案，不让系统设置干扰日常浏览。"
        icon={Settings2}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">

      {/* API 配置 */}
      <section className="rounded-[20px] border border-steam-border bg-steam-card p-6">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">IDENTITY SOURCE</p>
        <h2 className="mb-5 mt-2 flex items-center gap-2 text-lg font-medium text-steam-text">
          <Key size={18} className="text-steam-accent" />
          Steam API 配置
        </h2>

        <div className="space-y-4">
          <div>
            <label htmlFor="steam-api-key" className="mb-2 block text-sm text-steam-textDim">
              Steam Web API Key
              <a
                href="https://steamcommunity.com/dev/apikey"
                target="_blank"
                className="ml-2 text-steam-accent hover:underline inline-flex items-center gap-1"
                rel="noreferrer"
              >
                获取 Key <ExternalLink size={12} />
              </a>
            </label>
            <div className="relative">
              <input
                id="steam-api-key"
                type={showApiKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onBlur={handleApiKeyBlur}
                placeholder="输入你的 Steam Web API Key"
                autoComplete="off"
                className="h-12 w-full rounded-xl border border-steam-border bg-steam-bg pl-4 pr-11
                  text-steam-text placeholder:text-steam-textDim/50
                  focus:outline-none focus:border-steam-accent focus:ring-1 focus:ring-steam-accent/30
                  transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text"
              >
                {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="steam-id" className="mb-2 block text-sm text-steam-textDim">
              SteamID64 或自定义 URL
              <span className="ml-2 text-xs text-steam-textDim/70">
                （如 76561198000000000 或 yourname）
              </span>
            </label>
            <input
              id="steam-id"
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              onBlur={handleSteamIdBlur}
              placeholder="输入你的 SteamID64 或个人资料自定义 URL"
              className="h-12 w-full rounded-xl border border-steam-border bg-steam-bg px-4
                text-steam-text placeholder:text-steam-textDim/50
                focus:outline-none focus:border-steam-accent focus:ring-1 focus:ring-steam-accent/30
                transition-colors"
            />
          </div>

          {saved && (
            <motion.p
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              aria-live="polite"
              className="text-sm text-steam-green"
            >
              ✓ 设置已保存
            </motion.p>
          )}

          {isConfigured ? (
            <div className="flex items-center gap-2 px-3 py-2 bg-steam-green/10 border border-steam-green/30 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-steam-green" />
              <span className="text-sm text-steam-green">已配置完成，可以加载游戏库</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 bg-steam-warning/10 border border-steam-warning/30 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-steam-warning" />
              <span className="text-sm text-steam-warning">请填写 API Key 和 SteamID 后使用</span>
            </div>
          )}
        </div>
      </section>

      {/* 网络设置 */}
      <section className="rounded-[20px] border border-steam-border bg-steam-card p-6">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-cyan">NETWORK PATH</p>
        <h2 className="mb-5 mt-2 flex items-center gap-2 text-lg font-medium text-steam-text">
          <Wifi size={18} className="text-steam-accent" />
          网络设置
        </h2>

        {/* 网络测试 */}
        <div className="mb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleTestNetwork}
              disabled={networkStatus === 'checking'}
              className="flex h-10 items-center gap-2 rounded-xl border border-steam-border px-4 text-sm transition-colors hover:bg-steam-cardHover disabled:opacity-50"
            >
              <RefreshCw size={14} className={networkStatus === 'checking' ? 'animate-spin' : ''} />
              检测连通性
            </button>
            <button
              type="button"
              onClick={handleDiag}
              disabled={diagRunning}
              className="flex h-10 items-center gap-2 rounded-xl border border-steam-border px-4 text-sm transition-colors hover:bg-steam-cardHover disabled:opacity-50"
            >
              <Bug size={14} className={diagRunning ? 'animate-spin' : ''} />
              {diagRunning ? '诊断中...' : '主进程诊断'}
            </button>
            <span aria-live="polite">
              {networkStatus === 'checking' ? <span className="text-sm text-steam-textDim">检测中...</span> : null}
              {networkStatus === 'reachable' ? (
                <span className="flex items-center gap-1 text-sm text-steam-green">
                  <span className="h-1.5 w-1.5 rounded-full bg-steam-green" />网络正常
                </span>
              ) : null}
              {networkStatus === 'unreachable' ? (
                <span className="flex items-center gap-1 text-sm text-steam-warning">
                  <span className="h-1.5 w-1.5 rounded-full bg-steam-warning" />无法连接
                </span>
              ) : null}
            </span>
          </div>

          {/* 诊断日志 */}
          {diagLogs && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="mt-3 p-3 bg-steam-bg border border-steam-border rounded-lg max-h-48 overflow-y-auto"
            >
              <pre className="text-xs text-steam-textDim font-mono leading-relaxed whitespace-pre-wrap">
                {diagLogs.join('\n')}
              </pre>
            </motion.div>
          )}
        </div>

        {/* 代理配置 */}
        <div>
          <label htmlFor="proxy-url" className="mb-2 block text-sm text-steam-textDim">
            代理地址
            <span className="ml-2 text-xs text-steam-textDim/70">
              （可选，仅在直连失败时填写）
            </span>
          </label>
          <div className="flex gap-2">
            <input
              id="proxy-url"
              type="text"
              value={proxyDraft}
              onChange={(e) => {
                setProxyDraft(e.target.value)
                if (proxyError) setProxyError(null)
              }}
              onBlur={handleProxyBlur}
              onKeyDown={handleProxyKeyDown}
              placeholder="留空使用直连（支持 http:// 或 socks5://）"
              aria-invalid={!!proxyError}
              className="h-12 flex-1 rounded-xl border border-steam-border bg-steam-bg px-4
                text-steam-text placeholder:text-steam-textDim/50
                focus:outline-none focus:border-steam-accent focus:ring-1 focus:ring-steam-accent/30
                transition-colors"
            />
            {proxyUrl && (
              <button
                type="button"
                onClick={handleClearProxy}
                className="rounded-xl border border-steam-danger/30 px-3 py-2 text-sm text-steam-danger transition-colors hover:bg-steam-danger/10"
              >
                清除
              </button>
            )}
          </div>

          {proxyError && (
            <p role="alert" className="mt-2 text-xs text-steam-danger">
              {proxyError}
            </p>
          )}

          {proxyChanged && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              aria-live="polite"
              className="mt-3 px-3 py-2 bg-steam-green/10 border border-steam-green/30 rounded-lg"
            >
              <p className="text-sm text-steam-green">
                ✓ 代理设置已生效 — 现在可以去游戏库加载数据了
              </p>
            </motion.div>
          )}

          <div className="mt-3">
            <p className="text-xs text-steam-textDim leading-relaxed">
              💡 <span className="text-steam-text font-medium">直连说明：</span>
              Steam Web API（<code className="text-steam-accent bg-steam-bg px-1 rounded">api.steampowered.com</code>）
              在国内通常可以直连访问。如果直连不稳定，可以配置本地代理。
            </p>
            <p className="text-xs text-steam-textDim mt-1.5 leading-relaxed">
              🔧 <span className="text-steam-text font-medium">常用代理工具：</span>
              Clash Verge（端口 7890）、Steam++/Watt Toolkit（端口 26561）、Steamcommunity 302（端口 1242）
            </p>
          </div>
        </div>
      </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-8">
          <section className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className={isConfigured ? 'text-steam-cyan' : 'text-steam-warning'} />
              <h2 className="text-sm font-medium text-steam-text">系统状态</h2>
            </div>
            <div className="mt-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-steam-textDim">身份配置</span>
                <span className={isConfigured ? 'text-steam-cyan' : 'text-steam-warning'}>{isConfigured ? '已完成' : '待配置'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-steam-textDim">网络通道</span>
                <span className="text-steam-text">{proxyUrl ? '代理' : '直连'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-steam-textDim">本地缓存</span>
                <span className="text-steam-text">{cacheInfo.gameMetaCount + cacheInfo.achievementCount} 条</span>
              </div>
            </div>
          </section>

      {/* 缓存管理 */}
      <section className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-steam-textMuted">LOCAL ARCHIVE</p>
        <h2 className="mb-4 mt-2 flex items-center gap-2 text-sm font-medium text-steam-text">
          <Database size={18} className="text-steam-accent" />
          数据管理
        </h2>

        <div className="space-y-4">
          {/* 缓存信息 */}
          <div className="space-y-4">
            <div>
              <p className="text-sm text-steam-text">
                游戏元数据缓存：<span className="text-steam-accent font-medium">{cacheInfo.gameMetaCount}</span> 条
              </p>
              <p className="text-sm text-steam-text mt-1">
                成就数据缓存：<span className="text-steam-accent font-medium">{cacheInfo.achievementCount}</span> 条
              </p>
              <p className="text-xs text-steam-textDim mt-2">
                游戏资料缓存 30 天；成就按活跃度使用 1～7 天。过期数据会先展示，再在后台更新。
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearCache}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-steam-warning/30 bg-steam-warning/10 px-4 text-sm text-steam-warning transition-colors hover:bg-steam-warning/20"
            >
              <Trash2 size={14} />
              清除缓存
            </button>
          </div>

          {/* 分隔线 */}
          <div className="border-t border-steam-border" />

          {/* 清除全部数据 */}
          <div className="space-y-4">
            <div>
              <p className="text-sm text-steam-text font-medium">重置所有数据</p>
              <p className="text-xs text-steam-textDim mt-1">
                清除 IndexedDB 缓存 + localStorage（设置/计划）+ 代理配置 + 游戏库状态。相当于恢复出厂数据状态。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-steam-danger/30 bg-steam-danger/10 px-4 text-sm text-steam-danger transition-colors hover:bg-steam-danger/20"
            >
              <Trash2 size={14} />
              重置全部
            </button>
          </div>
        </div>
      </section>

      {/* 外观设置 */}
      <section className="rounded-[20px] border border-steam-border bg-steam-bgSoft p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-medium text-steam-text">
          <Palette size={15} className="text-steam-cyan" />
          外观模式
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`rounded-xl border px-3 py-3 text-sm transition-colors ${
              theme === 'dark'
                ? 'border-steam-accent bg-steam-accent/10 text-steam-accent'
                : 'border-steam-border text-steam-textDim hover:border-steam-textDim'
            }`}
          >
            🌙 暗色模式
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`rounded-xl border px-3 py-3 text-sm transition-colors ${
              theme === 'light'
                ? 'border-steam-accent bg-steam-accent/10 text-steam-accent'
                : 'border-steam-border text-steam-textDim hover:border-steam-textDim'
            }`}
          >
            ☀️ 亮色模式
          </button>
        </div>
      </section>
        </aside>
      </div>

      <div className="sr-only" role="status" aria-live="polite">{dataStatus}</div>

      <ConfirmDialog
        open={showResetConfirm}
        title="重置全部本地数据？"
        description="这会清除 API 配置、SteamID、游戏计划、代理设置、缓存和当前游戏库状态。该操作无法撤销。"
        confirmLabel="确认全部重置"
        onConfirm={handleClearAllData}
        onCancel={() => setShowResetConfirm(false)}
        busy={resetting}
      />
    </motion.div>
  )
}
