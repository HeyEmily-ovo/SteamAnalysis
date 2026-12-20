import { describe, expect, it } from 'vitest'
import { formatPlaytime, formatRelativeTimeMs } from './format'

describe('format 工具函数', () => {
  it('正确格式化毫秒级相对时间，并处理未来时间偏移', () => {
    const now = 1_700_000_000_000
    expect(formatRelativeTimeMs(now + 5000, now)).toBe('刚刚')
    expect(formatRelativeTimeMs(now - 30_000, now)).toBe('刚刚')
    expect(formatRelativeTimeMs(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatRelativeTimeMs(now - 3 * 3_600_000, now)).toBe('3 小时前')
    expect(formatRelativeTimeMs(now - 4 * 86_400_000, now)).toBe('4 天前')
  })

  it('正确格式化游玩时长', () => {
    expect(formatPlaytime(0)).toBe('0 小时')
    expect(formatPlaytime(45)).toBe('45 分钟')
    expect(formatPlaytime(90)).toBe('1.5 小时')
    expect(formatPlaytime(60_000)).toBe('1.0k 小时')
  })
})
