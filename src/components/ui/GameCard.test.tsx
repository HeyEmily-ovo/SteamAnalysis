import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GameCard } from './GameCard'
import { createGame } from '@/test/fixtures'

describe('GameCard', () => {
  it('按 2x、标准、横版、占位符顺序回退封面', () => {
    const game = createGame({ name: '封面测试' })
    render(<GameCard game={game} index={0} viewMode="grid" />)

    let image = screen.getByRole('img', { name: '封面测试' })
    expect(image).toHaveAttribute('src', game.coverUrl)

    fireEvent.error(image)
    image = screen.getByRole('img', { name: '封面测试' })
    expect(image).toHaveAttribute('src', game.coverUrl.replace('_2x', ''))

    fireEvent.error(image)
    image = screen.getByRole('img', { name: '封面测试' })
    expect(image).toHaveAttribute('src', game.headerImage)

    fireEvent.error(image)
    expect(screen.getByText('暂无封面')).toBeInTheDocument()
  })

  it('选择模式支持 Enter 键', () => {
    const onSelect = vi.fn()
    const game = createGame({ name: '键盘测试' })
    render(<GameCard game={game} index={0} viewMode="list" onSelect={onSelect} />)

    fireEvent.keyDown(screen.getByRole('button', { name: '选择 键盘测试' }), { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith(game)
  })

  it('网格卡片以单行 h 单位展示时长，并提供明确选择态', () => {
    const game = createGame({ name: '选择态测试', playtimeForever: 615 })
    render(<GameCard game={game} index={0} viewMode="grid" onSelect={vi.fn()} selected />)

    const card = screen.getByRole('button', { name: '取消选择 选择态测试' })
    expect(card).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('累计游玩 10.3 小时')).toHaveTextContent('10.3h')
    expect(screen.getByText('已选择')).toBeInTheDocument()
  })
})
