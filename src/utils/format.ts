/**
 * 格式化工具函数
 */

/** 格式化分钟数为可读时长 */
export function formatPlaytime(minutes: number): string {
  if (minutes <= 0) return '0 小时'

  const hours = minutes / 60

  if (hours < 1) {
    return `${minutes} 分钟`
  }

  if (hours < 1000) {
    return `${hours.toFixed(1)} 小时`
  }

  return `${(hours / 1000).toFixed(1)}k 小时`
}

/** 格式化分钟数为 X 小时 Y 分钟 */
export function formatPlaytimeDetail(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} 分钟`
  if (m === 0) return `${h} 小时`
  return `${h} 小时 ${m} 分钟`
}

/** 格式化时间戳为日期 */
export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

/** 格式化毫秒时间戳为相对时间 */
export function formatRelativeTimeMs(timestampMs: number, now = Date.now()): string {
  const diff = Math.max(0, now - timestampMs)
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (hours < 24) return `${hours} 小时前`
  if (days < 30) return `${days} 天前`
  if (days < 365) return `${Math.floor(days / 30)} 个月前`
  return `${Math.floor(days / 365)} 年前`
}

/** 格式化 Unix 秒时间戳为相对时间 */
export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  return formatRelativeTimeMs(timestamp * 1000, now)
}

/** 格式化百分比 */
export function formatPercent(value: number, decimals = 1): string {
  return `${(value * 100).toFixed(decimals)}%`
}

/** 格式化数字（加千分位） */
export function formatNumber(num: number): string {
  return num.toLocaleString('zh-CN')
}

/** 截断文字 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength - 3) + '...'
}
