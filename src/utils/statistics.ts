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
