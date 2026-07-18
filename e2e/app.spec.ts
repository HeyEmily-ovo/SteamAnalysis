import { expect, test, type Page } from '@playwright/test'

interface MockGame {
  appId: number
  name: string
  playtimeForever: number
  playtime2Weeks: number
  playtimeWindows: number
  playtimeMac: number
  playtimeLinux: number
  coverUrl: string
  headerImage: string
  iconUrl: string
  tags: string[]
  achievements?: { total: number; unlocked: number; achievements: [] }
}

function createGames(count: number): MockGame[] {
  return Array.from({ length: count }, (_, index) => ({
    appId: index + 1,
    name: index === count - 1 ? '唯一检索目标' : `脱敏测试游戏 ${String(index + 1).padStart(4, '0')}`,
    playtimeForever: (index + 1) * 17,
    playtime2Weeks: index % 9 === 0 ? 120 : 0,
    playtimeWindows: (index + 1) * 17,
    playtimeMac: 0,
    playtimeLinux: 0,
    coverUrl: '',
    headerImage: '',
    iconUrl: '',
    tags: index % 2 === 0 ? ['动作', '独立'] : ['策略', '模拟'],
    achievements: { total: 10, unlocked: index % 11, achievements: [] }
  }))
}

async function seedApp(page: Page, games = createGames(12)): Promise<void> {
  await page.goto('/#/library')
  await page.evaluate(async (seedGames) => {
    // 使用与页面相同的 stores 入口，避免 Vite 开发态缓存参数产生重复模块实例。
    const { useSettingsStore, useLibraryStore, usePlanStore } = await import('/src/stores/index.ts')

    useSettingsStore.setState({
      apiKey: 'mock-key',
      steamId: 'mock-id',
      isConfigured: true,
      theme: 'dark',
      proxyUrl: ''
    })
    useLibraryStore.setState({
      games: seedGames,
      playerSummary: {
        steamId: 'mock-id',
        personaName: '脱敏测试玩家',
        profileUrl: '',
        avatar: '',
        avatarMedium: '',
        avatarFull: '',
        personaState: 1
      },
      loading: false,
      error: null,
      progress: 100,
      progressText: '',
      lastUpdated: Date.now()
    })
    usePlanStore.setState({ plans: [] })
    usePlanStore.getState().addPlan({
      appId: seedGames[0].appId,
      gameName: seedGames[0].name,
      coverUrl: seedGames[0].coverUrl,
      targetMinutes: 600,
      currentMinutes: seedGames[0].playtimeForever
    })
  }, games)

  await expect(page.getByRole('heading', { name: '我的游戏档案' })).toBeVisible()
}

async function assertNoOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(hasOverflow).toBe(false)
}

test('五个路由、主题和最小窗口均可用', async ({ page }, testInfo) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await seedApp(page)
  await assertNoOverflow(page)

  const routes = [
    ['游戏计划', '推进你的游戏计划'],
    ['数据统计', '从时间里发现趋势'],
    ['玩家画像', '理解你的玩家画像'],
    ['设置', '管理数据连接']
  ] as const

  for (const [navigation, heading] of routes) {
    await page.getByRole('link', { name: navigation }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await assertNoOverflow(page)
  }

  await page.getByRole('button', { name: '亮色模式' }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)

  await page.getByRole('link', { name: '数据统计' }).click()
  await expect(page.getByRole('heading', { name: '从时间里发现趋势' })).toBeVisible()
  await expect(page.locator('.recharts-wrapper').first()).toBeVisible()
  await assertNoOverflow(page)

  await page.getByRole('link', { name: '设置' }).click()
  await page.getByRole('button', { name: '暗色模式' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)

  if (testInfo.project.name === 'desktop-1440') {
    await page.getByRole('link', { name: '游戏库' }).click()
    await expect(page.getByRole('heading', { name: '我的游戏档案' })).toBeVisible()
    await page.screenshot({
      path: 'docs/screenshots/library.png',
      animations: 'disabled'
    })
  }

  expect(consoleErrors).toEqual([])
})

test('游戏库状态矩阵使用统一反馈', async ({ page }) => {
  await page.goto('/#/library')

  const states = [
    [{ configured: false, loading: false, error: null }, '欢迎使用 Steam Analysis'],
    [{ configured: true, loading: true, error: null }, '正在同步游戏档案'],
    [{ configured: true, loading: false, error: { code: 'game_details_private' } }, '无法读取游戏数据'],
    [{ configured: true, loading: false, error: { code: 'network_error' } }, '网络连接失败'],
    [{ configured: true, loading: false, error: { code: 'timeout_error' } }, '连接超时'],
    [{ configured: true, loading: false, error: { code: 'forbidden_error' } }, 'API 访问被拒绝'],
    [{ configured: true, loading: false, error: { code: 'rate_limit_error' } }, '请求过于频繁'],
    [{ configured: true, loading: false, error: { code: 'server_error' } }, 'Steam 服务异常'],
    [{ configured: true, loading: false, error: { code: 'unknown_error', message: '脱敏测试错误' } }, '游戏库加载失败']
  ] as const

  for (const [state, heading] of states) {
    await page.evaluate(async (nextState) => {
      const { useSettingsStore, useLibraryStore } = await import('/src/stores/index.ts')
      useSettingsStore.setState({ isConfigured: nextState.configured })
      useLibraryStore.setState({
        games: [],
        loading: nextState.loading,
        error: nextState.error,
        progress: nextState.loading ? 45 : 0,
        progressText: nextState.loading ? '正在加载测试数据' : ''
      })
    }, state)
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await assertNoOverflow(page)
  }

  await seedApp(page)
  await page.getByRole('searchbox', { name: '搜索游戏名或标签' }).fill('不存在的脱敏检索词')
  await expect(page.getByRole('heading', { name: '没有找到匹配的游戏' })).toBeVisible()
  await expect(page.getByRole('button', { name: '清除搜索' })).toBeVisible()
  await assertNoOverflow(page)
})

test('1000 条游戏库搜索保持响应', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440', '大型游戏库性能仅在桌面基准执行一次')
  await seedApp(page, createGames(1000))

  const input = page.getByRole('searchbox', { name: '搜索游戏名或标签' })
  const startedAt = Date.now()
  await input.fill('唯一检索目标')
  await expect(page.getByText('显示 1 / 1000')).toBeVisible()
  expect(Date.now() - startedAt).toBeLessThan(2500)
  await expect(page.locator('.game-card-auto')).toHaveCount(1)
  await assertNoOverflow(page)
})

test('本地快照在核心网络挂起时仍于 1 秒内可操作', async ({ page }) => {
  await page.goto('/#/library')
  await page.evaluate(async () => {
    const { useSettingsStore, useLibraryStore } = await import('/src/stores/index.ts')
    const { saveLibrarySnapshot, clearAllCache } = await import('/src/services/cache.ts')
    // 先完成请求层模块转换，避免首次开发态动态导入干扰快照计时。
    await import('/src/services/steam-api.ts')
    await clearAllCache()
    await saveLibrarySnapshot({
      steamId: 'mock-id',
      playerSummary: {
        steamId: 'mock-id', personaName: '快照玩家', profileUrl: '', avatar: '',
        avatarMedium: '', avatarFull: '', personaState: 1
      },
      games: [{
        appId: 42,
        name: '快照恢复游戏',
        playtimeForever: 600,
        playtime2Weeks: 60,
        playtimeWindows: 600,
        playtimeMac: 0,
        playtimeLinux: 0,
        iconUrl: '',
        communityVisibleStats: true
      }]
    })
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: {
        steamFetch: () => new Promise(() => undefined),
        cancelSteamFetch: async () => true,
        invoke: async () => undefined
      }
    })
    useLibraryStore.getState().clearLibrary()
    useSettingsStore.setState({ apiKey: 'mock-key', steamId: 'mock-id', isConfigured: true })
  })

  await expect(page.getByRole('heading', { name: '我的游戏档案' })).toBeVisible()
  await expect(page.getByRole('article').getByRole('heading', { name: '快照恢复游戏' })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: '搜索游戏名或标签' })).toBeEnabled()
  const snapshotReadyMs = await page.evaluate(async () => {
    const { useLibraryStore } = await import('/src/stores/index.ts')
    return useLibraryStore.getState().performanceMetrics.snapshotReadyMs
  })
  expect(snapshotReadyMs).not.toBeNull()
  expect(snapshotReadyMs!).toBeLessThanOrEqual(1000)
  await assertNoOverflow(page)
})

test('后台同步和手动刷新不清空游戏卡片或禁用浏览操作', async ({ page }, testInfo) => {
  await seedApp(page)
  await page.evaluate(async () => {
    const { useLibraryStore } = await import('/src/stores/index.ts')
    useLibraryStore.setState({
      loading: false,
      syncing: true,
      syncStage: 'metadata',
      syncProgress: {
        metadata: { completed: 3, total: 12, failed: 0 },
        achievements: { completed: 0, total: 6, failed: 0 }
      },
      refreshLibrary: async () => {
        useLibraryStore.setState({ loading: false, syncing: true, syncStage: 'core' })
      }
    })
  })

  await expect(page.getByRole('heading', { name: '我的游戏档案' })).toBeVisible()
  await expect(page.getByText('正在后台更新游戏资料')).toBeVisible()
  const search = page.getByRole('searchbox', { name: '搜索游戏名或标签' })
  await search.fill('唯一检索目标')
  await expect(page.getByText('显示 1 / 12')).toBeVisible()
  await page.getByRole('button', { name: '列表视图' }).click()
  await expect(page.getByRole('button', { name: '列表视图' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '网格视图' }).click()
  await page.getByRole('button', { name: /游玩时长/ }).click()
  await page.getByRole('button', { name: '游戏名称', exact: true }).click()

  if (testInfo.project.name === 'desktop-1440') {
    await page.getByRole('button', { name: '刷新游戏库数据' }).click()
  } else {
    await page.evaluate(async () => {
      const { useLibraryStore } = await import('/src/stores/index.ts')
      await useLibraryStore.getState().refreshLibrary()
    })
  }
  await expect(page.getByText('唯一检索目标')).toBeVisible()
  await expect(page.getByRole('searchbox', { name: '搜索游戏名或标签' })).toHaveValue('唯一检索目标')
  await assertNoOverflow(page)
})
