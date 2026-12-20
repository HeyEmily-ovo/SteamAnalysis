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

  it('后台补全 headerImage 或更新 coverUrl 后会自动从占位状态恢复加载', () => {
    const initial = createGame({
      name: '动态封面恢复',
      coverUrl: 'https://cdn.example.com/1_2x.jpg',
      headerImage: ''
    })
    const { rerender } = render(<GameCard game={initial} index={0} viewMode="grid" />)

    // 2x 和标准版都失败，进入“暂无封面”
    fireEvent.error(screen.getByRole('img', { name: '动态封面恢复' }))
    fireEvent.error(screen.getByRole('img', { name: '动态封面恢复' }))
    expect(screen.getByText('暂无封面')).toBeInTheDocument()

    // 后台元数据补全了 headerImage，应立即尝试加载 headerImage
    rerender(
      <GameCard
        game={{ ...initial, headerImage: 'https://cdn.example.com/header.jpg' }}
        index={0}
        viewMode="grid"
      />
    )
    expect(screen.getByRole('img', { name: '动态封面恢复' })).toHaveAttribute('src', 'https://cdn.example.com/header.jpg')
  })

  it('列表视图按相对时长填充背景条，全成就使用琥珀金色，普通游戏使用冰蓝色', () => {
    const perfectGame = createGame({
      name: '全成就作品',
      playtimeForever: 600,
      achievements: { total: 20, unlocked: 20, achievements: [] }
    })
    const { rerender } = render(<GameCard game={perfectGame} index={0} viewMode="list" playtimeRatio={1} />)

    const goldFill = screen.getByTestId('list-playtime-fill')
    expect(goldFill).toHaveAttribute('data-tone', 'gold')
    expect(goldFill.style.width).toBe('100%')

    const normalGame = createGame({
      name: '进行中作品',
      playtimeForever: 300,
      achievements: { total: 20, unlocked: 5, achievements: [] }
    })
    rerender(<GameCard game={normalGame} index={1} viewMode="list" playtimeRatio={0.5} />)

    const accentFill = screen.getByTestId('list-playtime-fill')
    expect(accentFill).toHaveAttribute('data-tone', 'accent')
    expect(accentFill.style.width).toBe('50%')
  })
})
