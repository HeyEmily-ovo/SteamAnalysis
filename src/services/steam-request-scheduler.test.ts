import { afterEach, describe, expect, it, vi } from 'vitest'
import { SteamRequestScheduler } from './steam-request-scheduler'

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Steam 请求调度器', () => {
  it('Web API 与 Store API 使用独立并发额度', async () => {
    const scheduler = new SteamRequestScheduler({
      webApi: { maxConcurrent: 1, startIntervalMs: 0 },
      storeApi: { maxConcurrent: 2, startIntervalMs: 0 }
    })
    const gate = deferred<void>()
    const started: string[] = []
    const task = (name: string) => async (): Promise<string> => {
      started.push(name)
      await gate.promise
      return name
    }

    const promises = [
      scheduler.schedule({ channel: 'webApi', key: 'w1', task: task('w1') }),
      scheduler.schedule({ channel: 'webApi', key: 'w2', task: task('w2') }),
      scheduler.schedule({ channel: 'storeApi', key: 's1', task: task('s1') }),
      scheduler.schedule({ channel: 'storeApi', key: 's2', task: task('s2') })
    ]
    await Promise.resolve()
    expect(started).toEqual(['w1', 's1', 's2'])
    gate.resolve()
    await Promise.all(promises)
    expect(started).toContain('w2')
  })

  it('高优先级任务先于尚未启动的低优先级任务', async () => {
    const scheduler = new SteamRequestScheduler({ webApi: { maxConcurrent: 1, startIntervalMs: 0 } })
    const gate = deferred<void>()
    const started: string[] = []
    const first = scheduler.schedule({
      channel: 'webApi', key: 'first', task: async () => { started.push('first'); await gate.promise }
    })
    const low = scheduler.schedule({
      channel: 'webApi', key: 'low', priority: 'low', task: async () => { started.push('low') }
    })
    const high = scheduler.schedule({
      channel: 'webApi', key: 'high', priority: 'high', task: async () => { started.push('high') }
    })

    gate.resolve()
    await Promise.all([first, low, high])
    expect(started).toEqual(['first', 'high', 'low'])
  })

  it('相同请求键只执行一次', async () => {
    const scheduler = new SteamRequestScheduler({ storeApi: { maxConcurrent: 2, startIntervalMs: 0 } })
    const task = vi.fn().mockResolvedValue('ok')
    const [a, b] = await Promise.all([
      scheduler.schedule({ channel: 'storeApi', key: 'same', task }),
      scheduler.schedule({ channel: 'storeApi', key: 'same', task })
    ])
    expect([a, b]).toEqual(['ok', 'ok'])
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('取消后队列任务不会执行', async () => {
    const scheduler = new SteamRequestScheduler({ webApi: { maxConcurrent: 1, startIntervalMs: 0 } })
    const gate = deferred<void>()
    const controller = new AbortController()
    const first = scheduler.schedule({ channel: 'webApi', key: 'first', task: () => gate.promise })
    const queuedTask = vi.fn().mockResolvedValue('never')
    const queued = scheduler.schedule({
      channel: 'webApi', key: 'queued', signal: controller.signal, task: queuedTask
    })
    controller.abort()
    gate.resolve()
    await first
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' })
    expect(queuedTask).not.toHaveBeenCalled()
  })

  it('启动间隔与通道暂停都会延后下一次请求', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const scheduler = new SteamRequestScheduler({ webApi: { maxConcurrent: 2, startIntervalMs: 100 } })
    const started: number[] = []
    const first = scheduler.schedule({ channel: 'webApi', key: 'a', task: async () => { started.push(Date.now()) } })
    const second = scheduler.schedule({ channel: 'webApi', key: 'b', task: async () => { started.push(Date.now()) } })
    await first
    expect(started).toEqual([1000])
    await vi.advanceTimersByTimeAsync(99)
    expect(started).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    await second
    expect(started).toEqual([1000, 1100])

    scheduler.pause('webApi', 200)
    const third = scheduler.schedule({ channel: 'webApi', key: 'c', task: async () => { started.push(Date.now()) } })
    await vi.advanceTimersByTimeAsync(199)
    expect(started).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    await third
    expect(started[2]).toBe(1300)
  })

  it('取消旧请求后同键新请求不会复用正在中止的 Promise', async () => {
    const scheduler = new SteamRequestScheduler({ webApi: { maxConcurrent: 2, startIntervalMs: 0 } })
    const oldGate = deferred<string>()
    const oldController = new AbortController()
    const newController = new AbortController()

    const oldPromise = scheduler.schedule({
      channel: 'webApi',
      key: 'same-key',
      signal: oldController.signal,
      task: async () => oldGate.promise
    })
    oldController.abort()

    const newPromise = scheduler.schedule({
      channel: 'webApi',
      key: 'same-key',
      signal: newController.signal,
      task: async () => 'fresh-result'
    })

    await expect(newPromise).resolves.toBe('fresh-result')
    oldGate.resolve('stale-result')
    await oldPromise
  })

  it('限流降并发后在暂停结束且请求成功时自动恢复并发度', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const scheduler = new SteamRequestScheduler({ storeApi: { maxConcurrent: 2, startIntervalMs: 0 } })
    scheduler.pause('storeApi', 100, true)

    await vi.advanceTimersByTimeAsync(100)
    // 第一次成功探针后，并发从 1 恢复到 2
    await scheduler.schedule({ channel: 'storeApi', key: 'probe', task: async () => 'ok' })

    const gate = deferred<void>()
    const started: string[] = []
    const p1 = scheduler.schedule({
      channel: 'storeApi', key: 'r1', task: async () => { started.push('r1'); await gate.promise }
    })
    const p2 = scheduler.schedule({
      channel: 'storeApi', key: 'r2', task: async () => { started.push('r2'); await gate.promise }
    })
    await Promise.resolve()
    expect(started).toEqual(['r1', 'r2'])
    gate.resolve()
    await Promise.all([p1, p2])
  })
})
