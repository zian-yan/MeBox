import clsx from 'clsx'

export type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** 无障碍名称；没有可见 label 时必填 */
  ariaLabel?: string
  id?: string
  disabled?: boolean
  className?: string
}

/**
 * iOS 风格开关。替代设置页与筛选面板里的原生 checkbox，
 * 提供 role="switch"、键盘可达（空格/回车）与明确的焦点环。
 */
export function Switch({ checked, onChange, ariaLabel, id, disabled = false, className }: SwitchProps) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      data-state={checked ? 'checked' : 'unchecked'}
      onClick={() => onChange(!checked)}
      className={clsx('glass-switch', className)}
    >
      <span className="glass-switch__thumb" aria-hidden />
    </button>
  )
}
