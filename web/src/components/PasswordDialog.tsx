import { FormEvent, useState } from 'react'
import { KeyRound } from 'lucide-react'

import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

export type PasswordOptions = {
  title?: string
  message?: string
  confirmText?: string
}

/** 敏感操作前校验当前账号密码。由 requestPassword 命令式挂载（挂载即显示）。 */
export function PasswordDialog({
  options,
  onClose,
}: {
  options: PasswordOptions
  onClose: (value: string | null) => void
}) {
  const [password, setPassword] = useState('')

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!password) return
    onClose(password)
  }

  return (
    <Modal
      open
      onClose={() => onClose(null)}
      title={options.title || '需要密码确认'}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onClose(null)}>
            取消
          </Button>
          <Button type="submit" form="password-dialog-form" disabled={!password}>
            {options.confirmText || '确认'}
          </Button>
        </div>
      }
    >
      <form id="password-dialog-form" onSubmit={onSubmit} className="flex gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
          <KeyRound size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-6 text-[var(--app-subtle)]">
            {options.message || '请输入当前账号密码以继续。'}
          </p>
          <input
            data-autofocus
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="glass-input mt-4"
            placeholder="当前账号密码"
            autoComplete="current-password"
          />
        </div>
      </form>
    </Modal>
  )
}
