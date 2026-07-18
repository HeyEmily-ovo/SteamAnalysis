export type SteamRequestChannel = 'webApi' | 'storeApi'
export type SteamRequestPriority = 'high' | 'normal' | 'low'

interface ChannelConfig {
  maxConcurrent: number
  startIntervalMs: number
}

interface ScheduleOptions<T> {
  channel: SteamRequestChannel
  key: string
  priority?: SteamRequestPriority
  signal?: AbortSignal
  task: () => Promise<T>
}

interface QueueItem<T> {
  key: string
  priority: SteamRequestPriority
  signal?: AbortSignal
  task: () => Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

interface ChannelState {
  config: ChannelConfig
  currentMaxConcurrent: number
  inFlight: number
  lastStartedAt: number
  pausedUntil: number
  timer: ReturnType<typeof setTimeout> | null
  queue: QueueItem<unknown>[]
}

const PRIORITY_WEIGHT: Record<SteamRequestPriority, number> = {
  high: 0,
  normal: 1,
  low: 2
}

const DEFAULT_CONFIG: Record<SteamRequestChannel, ChannelConfig> = {
  webApi: { maxConcurrent: 3, startIntervalMs: 250 },
  storeApi: { maxConcurrent: 4, startIntervalMs: 200 }
}

function abortError(): DOMException {
  return new DOMException('请求已取消', 'AbortError')
}

/** 两个 Steam 主机互不占用配额的小型优先级调度器。 */
export class SteamRequestScheduler {
  private readonly channels: Record<SteamRequestChannel, ChannelState>
  private readonly deduped = new Map<string, Promise<unknown>>()

  constructor(config: Partial<Record<SteamRequestChannel, Partial<ChannelConfig>>> = {}) {
    this.channels = {
      webApi: this.createChannel({ ...DEFAULT_CONFIG.webApi, ...config.webApi }),
      storeApi: this.createChannel({ ...DEFAULT_CONFIG.storeApi, ...config.storeApi })
    }
  }

  private createChannel(config: ChannelConfig): ChannelState {
    return {
      config,
      currentMaxConcurrent: config.maxConcurrent,
      inFlight: 0,
      lastStartedAt: 0,
      pausedUntil: 0,
      timer: null,
      queue: []
    }
  }

  schedule<T>(options: ScheduleOptions<T>): Promise<T> {
    if (options.signal?.aborted) return Promise.reject(abortError())

    const dedupeKey = `${options.channel}:${options.key}`
    const existing = this.deduped.get(dedupeKey)
    if (existing) return existing as Promise<T>

    const promise = new Promise<T>((resolve, reject) => {
      const state = this.channels[options.channel]
      state.queue.push({
        key: options.key,
        priority: options.priority || 'normal',
        signal: options.signal,
        task: options.task,
        resolve,
        reject
      } as QueueItem<unknown>)
      state.queue.sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority])
      this.pump(options.channel)
    })

    this.deduped.set(dedupeKey, promise)
    void promise.finally(() => this.deduped.delete(dedupeKey)).catch(() => undefined)
    return promise
  }

  pause(channel: SteamRequestChannel, durationMs: number, reduceConcurrency = false): void {
    const state = this.channels[channel]
    state.pausedUntil = Math.max(state.pausedUntil, Date.now() + Math.max(0, durationMs))
    if (reduceConcurrency) state.currentMaxConcurrent = 1
    this.pump(channel)
  }

  reset(channel?: SteamRequestChannel): void {
    const targets: SteamRequestChannel[] = channel ? [channel] : ['webApi', 'storeApi']
    for (const target of targets) {
      const state = this.channels[target]
      state.pausedUntil = 0
      state.currentMaxConcurrent = state.config.maxConcurrent
      this.pump(target)
    }
  }

  private pump(channel: SteamRequestChannel): void {
    const state = this.channels[channel]
    if (state.timer) {
      clearTimeout(state.timer)
      state.timer = null
    }

    while (state.queue.length > 0 && state.inFlight < state.currentMaxConcurrent) {
      while (state.queue[0]?.signal?.aborted) {
        state.queue.shift()?.reject(abortError())
      }
      if (state.queue.length === 0) return

      const now = Date.now()
      const waitForPause = Math.max(0, state.pausedUntil - now)
      const waitForInterval = Math.max(0, state.config.startIntervalMs - (now - state.lastStartedAt))
      const waitMs = Math.max(waitForPause, waitForInterval)
      if (waitMs > 0) {
        state.timer = setTimeout(() => {
          state.timer = null
          this.pump(channel)
        }, waitMs)
        return
      }

      const item = state.queue.shift()!
      state.inFlight += 1
      state.lastStartedAt = Date.now()
      void item.task()
        .then(item.resolve, item.reject)
        .finally(() => {
          state.inFlight -= 1
          this.pump(channel)
        })
    }
  }
}

export const steamRequestScheduler = new SteamRequestScheduler()
