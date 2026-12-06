import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'

import { Button } from './ui/Button'
import { Modal } from './ui/Modal'
import { Switch } from './ui/Switch'

export type ConfirmOptions = {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  checkboxLabel?: string
  checkboxDefaultChecked?: boolean
}

export type ConfirmResult = {
  confirmed: boolean
  checked: boolean
}

/**
 * 危险操作二次确认。由 confirmAction 命令式挂载（挂载即显示），
 * 因此 Modal 的 open 恒为 true，关闭由 onClose 回调交给调用方卸载。
 */
export function ConfirmDialog({
  options,
  onClose,
}: {
  options: ConfirmOptions
  onClose: (value: ConfirmResult) => void
}) {
  const danger = options.danger ?? true
  const hasCheckbox = Boolean(options.checkboxLabel)
  const [checked, setChecked] = useState(Boolean(options.checkboxDefaultChecked))
  const close = (confirmed: boolean) => onClose({ confirmed, checked })

  return (
    <Modal
      open
      onClose={() => close(false)}
      title={options.title || '确认操作'}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => close(false)}>
            {options.cancelText || '取消'}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} data-autofocus onClick={() => close(true)}>
            {options.confirmText || '确认'}
          </Button>
        </div>
      }
    >
      <div className="flex gap-4">
        <div
          className={
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md ' +
            (danger
              ? 'bg-[var(--app-danger-soft)] text-[var(--app-danger-text)]'
              : 'bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]')
          }
        >
          <AlertTriangle size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-line text-sm leading-6 text-[var(--app-subtle)]">{options.message}</p>
          {hasCheckbox ? (
            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-[var(--app-text)]">
              <Switch checked={checked} onChange={setChecked} ariaLabel={options.checkboxLabel} />
              <span>{options.checkboxLabel}</span>
            </label>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
