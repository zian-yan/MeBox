import { FormEvent, useState } from 'react'
import { LockKeyhole } from 'lucide-react'

import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

export type PinOptions = {
  title?: string
  message?: string
  profileName: string
}

/** 切换观影 Profile 前的 PIN 验证。由 requestPIN 命令式挂载（挂载即显示）。 */
export function PinDialog({
  options,
  onClose,
}: {
  options: PinOptions
  onClose: (value: string | null) => void
}) {
  const [pin, setPin] = useState('')

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = pin.trim()
    if (!trimmed) return
    onClose(trimmed)
  }

  return (
    <Modal
      open
      onClose={() => onClose(null)}
      title={options.title || '需要 PIN 验证'}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onClose(null)}>
            取消
          </Button>
          <Button type="submit" form="pin-dialog-form" disabled={!pin.trim()}>
            验证并切换
          </Button>
        </div>
      }
    >
      <form id="pin-dialog-form" onSubmit={onSubmit} className="flex gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-warning-soft)] text-[var(--app-warning-text)]">
          <LockKeyhole size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-6 text-[var(--app-subtle)]">
            {options.message || `切换到「${options.profileName}」前请输入 PIN。`}
          </p>
          <input
            data-autofocus
            type="password"
            inputMode="numeric"
            minLength={4}
            maxLength={8}
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            className="glass-input mt-4 text-center text-lg font-bold tracking-[0.35em]"
            placeholder="••••"
          />
        </div>
      </form>
    </Modal>
  )
}
