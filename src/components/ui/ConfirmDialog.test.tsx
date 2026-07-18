import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('打开后聚焦取消按钮，并允许 Escape 关闭', () => {
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="删除计划？"
        description="此操作无法撤销。"
        confirmLabel="确认删除"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    )

    expect(screen.getByRole('button', { name: '取消' })).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('处理中禁用关闭和确认操作', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        busy
        title="正在清理"
        description="请稍候。"
        confirmLabel="确认"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )

    expect(screen.getByRole('button', { name: '取消' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '正在处理…' })).toBeDisabled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).not.toHaveBeenCalled()
  })
})
