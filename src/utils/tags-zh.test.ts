import { describe, expect, it } from 'vitest'
import { translateTag } from './tags-zh'

describe('translateTag', () => {
  it('保留带 Steam 拉丁缩写的已翻译中文标签', () => {
    expect(translateTag('Steam 成就')).toBe('Steam 成就')
    expect(translateTag('Steam 云存档')).toBe('Steam 云存档')
  })

  it('翻译真实数据中出现的手柄推荐标签', () => {
    expect(translateTag('Gamepad Recommended')).toBe('推荐使用手柄')
  })

  it.each([
    ['Adjustable Difficulty', '可调节难度'],
    ['DualSense Controller Support', 'DualSense 控制器支持'],
    ['Steam Input API Support', 'Steam 输入 API 支持'],
    ['Playable without Timed Input', '无需限时输入即可游玩'],
    ['VR Supported', 'VR 支持']
  ])('翻译真实 Store API 类别 %s', (input, expected) => {
    expect(translateTag(input)).toBe(expected)
  })
})
