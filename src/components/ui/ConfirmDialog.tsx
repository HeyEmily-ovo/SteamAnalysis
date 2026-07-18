import { useEffect, useId, useRef } from 'react'
import { AlertTriangle } from 'lucide-react'
import { clsx } from 'clsx'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  cancelLabel?: string
  busy?: boolean
  tone?: 'danger' | 'warning'
}

/** 危险操作确认对话框。 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  cancelLabel = '取消',
  busy = false,
  tone = 'danger'
}: ConfirmDialogProps): JSX.Element | null {
  const titleId = useId()
  const descriptionId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [busy, onCancel, open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-steam-bg/80 p-5 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel()
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-[20px] border border-steam-border bg-steam-card p-6 shadow-2xl shadow-steam-bg/50"
      >
        <div className="flex items-start gap-4">
          <div
            className={clsx(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
              tone === 'danger'
                ? 'border-steam-danger/30 bg-steam-danger/10 text-steam-danger'
                : 'border-steam-warning/30 bg-steam-warning/10 text-steam-warning'
            )}
          >
            <AlertTriangle size={20} aria-hidden="true" />
          </div>
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-steam-text">{title}</h2>
            <p id={descriptionId} className="mt-2 text-sm leading-6 text-steam-textDim">{description}</p>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-11 rounded-xl border border-steam-border px-4 text-sm font-medium text-steam-textDim transition-colors hover:bg-steam-cardHover hover:text-steam-text disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={clsx(
              'h-11 rounded-xl px-4 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              tone === 'danger' ? 'bg-steam-danger hover:bg-steam-danger/80' : 'bg-steam-warning hover:bg-steam-warning/80'
            )}
          >
            {busy ? '正在处理…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
