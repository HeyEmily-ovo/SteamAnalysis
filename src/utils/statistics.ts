import type { OwnedGame, PlaytimeDistribution } from '@/types'
import { isGameplayTag } from './gameplay-tags'

export const PLAYTIME_RANGES = [
  { min: 0, max: 1, label: '未游玩' },
  { min: 1, max: 600, label: '0-10h' },
  { min: 600, max: 3000, label: '10-50h' },
  { min: 3000, max: 6000, label: '50-100h' },
  { min: 6000, max: 30000, label: '100-500h' },
  { min: 30000, max: Infinity, label: '500h+' }
] as const

export function buildPlaytimeDistribution(
  games: Pick<OwnedGame, 'playtimeForever'>[]
): PlaytimeDistribution[] {
  return PLAYTIME_RANGES.map((range) => ({
    range: range.label,
    count: games.filter((game) => (
      game.playtimeForever >= range.min && game.playtimeForever < range.max
    )).length,
    label: range.label
  }))
}

export function buildGameplayTagStats(
  games: Pick<OwnedGame, 'playtimeForever' | 'tags'>[],
  limit = 8
): { name: string; hours: number }[] {
  const tagMinutes = new Map<string, number>()

  for (const game of games) {
    if (game.playtimeForever <= 0) continue
    for (const tag of game.tags) {
      if (!isGameplayTag(tag)) continue
      tagMinutes.set(tag, (tagMinutes.get(tag) || 0) + game.playtimeForever)
    }
  }

  return Array.from(tagMinutes.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([name, minutes]) => ({ name, hours: Math.round(minutes / 60) }))
}

export const ACHIEVEMENT_RANGES = [
  { name: '0%', min: 0, max: 0 },
  { name: '1-25%', min: 1, max: 25 },
  { name: '26-50%', min: 26, max: 50 },
  { name: '51-75%', min: 51, max: 75 },
  { name: '76-99%', min: 76, max: 99 },
  { name: '100%', min: 100, max: 100 }
] as const

/** 仅统计已拉取且包含有效成就的游戏，使用互斥整数区间避免边界重复计数。 */
export function buildAchievementDistribution(
  games: Pick<OwnedGame, 'achievements'>[]
): Array<{ name: string; value: number }> {
  const gamesWithAchievements = games.filter((game) => game.achievements && game.achievements.total > 0)
  return ACHIEVEMENT_RANGES.map((range) => {
    const count = gamesWithAchievements.filter((game) => {
      const rate = Math.round((game.achievements!.unlocked / game.achievements!.total) * 100)
      return rate >= range.min && rate <= range.max
    }).length
    return { name: range.name, value: count }
  }).filter((item) => item.value > 0)
}
