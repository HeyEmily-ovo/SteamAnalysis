import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PersonaPage } from './PersonaPage'
import { useLibraryStore } from '@/stores'
import { createGame } from '@/test/fixtures'

describe('PersonaPage 深度画像渲染', () => {
  beforeEach(() => {
    useLibraryStore.getState().clearLibrary()
  })

  it('展示代表作、注意力结构、近期动态、六维评分依据与成就作息板块', () => {
    const lateNightSec = Math.floor(new Date(2026, 5, 20, 2, 30, 0).getTime() / 1000)
    const unlockedList = Array.from({ length: 10 }, (_, idx) => ({
      name: `a_${idx}`,
      displayName: `成就 ${idx}`,
      description: '',
      icon: '',
      iconGray: '',
      achieved: true,
      unlockTime: lateNightSec + idx * 60
    }))

    useLibraryStore.setState({
      playerSummary: {
        steamId: '76561198000000000',
        personaName: '深度测试玩家',
        profileUrl: '',
        avatar: '',
        avatarMedium: '',
        avatarFull: '',
        personaState: 1,
        timeCreated: Math.floor((Date.now() - 4 * 365.25 * 86400 * 1000) / 1000)
      },
      games: [
        createGame({
          appId: 1,
          name: '博德之门测试作',
          playtimeForever: 12000,
          playtime2Weeks: 600,
          playtimeWindows: 12000,
          tags: ['角色扮演'],
          achievements: { total: 10, unlocked: 10, achievements: unlockedList }
        }),
        createGame({
          appId: 2,
          name: '轻度独立测试作',
          playtimeForever: 180,
          playtime2Weeks: 0,
          playtimeWindows: 180,
          tags: ['独立']
        })
      ]
    })

    render(<PersonaPage />)

    expect(screen.getByRole('heading', { name: '理解你的玩家画像' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '代表作与游玩深度结构' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '近期动态与品味迁移' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '六维倾向与评分依据' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '成就风格与作息规律' })).toBeInTheDocument()
    expect(screen.getAllByText('博德之门测试作').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('重温常驻老友')).toBeInTheDocument()
    expect(screen.getAllByText('深夜肝帝').length).toBeGreaterThanOrEqual(1)
  })
})
