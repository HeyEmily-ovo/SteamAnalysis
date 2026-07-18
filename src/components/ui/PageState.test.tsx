import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PageState } from './PageState'

describe('PageState', () => {
  it('渲染进度与主操作', () => {
    const onRetry = vi.fn()
    render(
      <PageState
        type="loading"
        title="正在同步"
        description="请稍候"
        progress={135}
        progressLabel="加载详情"
        primaryAction={{ label: '重试', onClick: onRetry }}
      />
    )

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
