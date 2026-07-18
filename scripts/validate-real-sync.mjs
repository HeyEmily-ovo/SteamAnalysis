import { _electron as electron } from 'playwright'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const usePackagedApp = process.argv.includes('--packaged')
const electronPath = usePackagedApp
  ? resolve(projectRoot, 'release/win-unpacked/Steam Analysis.exe')
  : resolve(projectRoot, 'node_modules/electron/dist/electron.exe')
const shouldClearCache = process.argv.includes('--cold')
const processLogs = []
const consoleErrors = []

async function launchApp() {
  const app = await electron.launch({
    executablePath: electronPath,
    args: usePackagedApp ? [] : ['.'],
    cwd: projectRoot,
    env: { ...process.env }
  })
  const stdout = app.process().stdout
  const stderr = app.process().stderr
  stdout?.on('data', chunk => processLogs.push(String(chunk)))
  stderr?.on('data', chunk => processLogs.push(String(chunk)))
  const page = await app.firstWindow()
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push({ text: message.text(), url: message.location().url || '' })
  })
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}

async function readLocalConfiguration(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('steam-analysis-settings')
    const state = raw ? JSON.parse(raw)?.state : null
    return {
      configured: Boolean(state?.apiKey && state?.steamId),
      sensitiveValues: [state?.apiKey, state?.steamId, state?.proxyUrl].filter(Boolean)
    }
  })
}

async function waitForSyncComplete(page, timeout = 480000) {
  const button = page.getByRole('button', { name: '刷新游戏库数据' })
  await page.waitForFunction(() => {
    const target = document.querySelector('button[aria-label="刷新游戏库数据"]')
    return target?.textContent?.includes('刚刚同步')
  }, undefined, { timeout })
  return button.textContent()
}

async function loadLibrary(page) {
  await page.getByRole('link', { name: '游戏库' }).click()
  const loadButton = page.getByRole('button', { name: '加载游戏库' })
  const startedAt = Date.now()
  if (await loadButton.isVisible().catch(() => false)) await loadButton.click()
  await page.getByRole('heading', { name: '我的游戏档案' }).waitFor({ timeout: 60000 })
  const readyMs = Date.now() - startedAt
  const countText = await page.locator('main').getByText(/款游戏/).first().textContent()
  const gameCount = Number(countText?.match(/[\d,]+/)?.[0].replace(/,/g, '') || 0)
  await waitForSyncComplete(page)
  const visibleCoverHealth = await page.locator('.game-card-auto img').evaluateAll(images => {
    const sample = images.slice(0, 10)
    return { checked: sample.length, healthy: sample.filter(image => image.naturalWidth > 0).length }
  })
  return { readyMs, completeMs: Date.now() - startedAt, gameCount, visibleCoverHealth }
}

async function clearCache(page) {
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByRole('heading', { name: '管理数据连接' }).waitFor()
  await page.getByRole('button', { name: '清除缓存' }).click()
  await page.getByText('缓存已清除。').waitFor()
}

async function validateRefresh(page, expectedCount) {
  const search = page.getByRole('searchbox', { name: '搜索游戏名或标签' })
  await search.fill('')
  const cardsBefore = await page.locator('.game-card-auto').count()
  await page.getByRole('button', { name: '刷新游戏库数据' }).click()
  const cardsDuring = await page.locator('.game-card-auto').count()
  const searchEnabled = await search.isEnabled()
  await waitForSyncComplete(page)
  return {
    cardsBefore,
    cardsDuring,
    searchEnabled,
    preserved: cardsBefore === cardsDuring && cardsDuring > 0 && expectedCount > 0
  }
}

let first = await launchApp()
const configuration = await readLocalConfiguration(first.page)
if (!configuration.configured) {
  await first.app.close()
  throw new Error('本机尚未配置 Steam API Key 和 SteamID，无法执行真实账号验收。')
}

if (shouldClearCache) {
  await waitForSyncComplete(first.page).catch(() => undefined)
  await clearCache(first.page)
  await first.app.close()
  first = await launchApp()
}

const cold = await loadLibrary(first.page)
const refresh = await validateRefresh(first.page, cold.gameCount)
await first.app.close()

const second = await launchApp()
const hot = await loadLibrary(second.page)
await second.app.close()

const combinedLogs = processLogs.join('\n')
const sensitiveLeak = configuration.sensitiveValues.some(value => combinedLogs.includes(value))
const metricLines = combinedLogs
  .split(/\r?\n/)
  .filter(line => line.includes('同步指标:'))
  .map(line => line.slice(line.indexOf('同步指标:')))
const sanitizeUrlCategory = rawUrl => {
  try {
    const url = new URL(rawUrl)
    return `${url.hostname}${url.pathname.replace(/\d+/g, '{id}')}`.slice(0, 180)
  } catch {
    return ''
  }
}
const sanitizedConsoleErrors = consoleErrors.map(({ text: message, url }) => {
  if (configuration.sensitiveValues.some(value => message.includes(value) || url.includes(value))) {
    return { message: '[已脱敏：错误中包含本机敏感值]', resource: '' }
  }
  return {
    message: message
    .replace(/([?&](?:key|steamid|steamids)=)[^&\s]*/gi, '$1[REDACTED]')
    .replace(/https?:\/\/[^\s]+@/g, '[REDACTED_PROXY]@')
    .slice(0, 240),
    resource: sanitizeUrlCategory(url)
  }
})
const expectedCoverFallbacks = sanitizedConsoleErrors.filter(error =>
  error.message.startsWith('Failed to load resource') &&
  /steamstatic\.com.*\.(?:jpg|png)$/i.test(error.resource)
)
const applicationConsoleErrors = sanitizedConsoleErrors.filter(error => !expectedCoverFallbacks.includes(error))
const translationWarningCount = (combinedLogs.match(/未找到标签翻译|异常语言|西里尔|标签翻译警告/g) || []).length
const unhandledPromiseCount = (combinedLogs.match(/UnhandledPromise|未处理的 Promise/gi) || []).length
const networkFailureCount = (combinedLogs.match(/\[FETCH\] ✗/g) || []).length

console.log(JSON.stringify({
  runtime: usePackagedApp ? 'windows-unpacked' : 'production-build',
  mode: shouldClearCache ? 'cold-hot-refresh' : 'existing-cache-hot-refresh',
  cold,
  refresh,
  hot,
  metrics: metricLines,
  consoleErrorCount: applicationConsoleErrors.length,
  consoleErrors: applicationConsoleErrors,
  expectedCoverFallbackCount: expectedCoverFallbacks.length,
  expectedCoverFallbacks,
  translationWarningCount,
  unhandledPromiseCount,
  networkFailureCount,
  sensitiveLeak
}, null, 2))
