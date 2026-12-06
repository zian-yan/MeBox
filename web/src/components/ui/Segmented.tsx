import type { ReactNode } from 'react'
import clsx from 'clsx'

export type SegmentedOption<T extends string = string> = {
  value: T
  label: ReactNode
  /** 无障碍名称；label 为纯图标时必填 */
  ariaLabel?: string
  disabled?: boolean
}

export type SegmentedProps<T extends string = string> = {
  options: ReadonlyArray<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  /** 无障碍名称（如「视图切换」） */
  ariaLabel: string
  size?: 'sm' | 'md'
  className?: string
}

/**
 * iOS 分段控件。用于库页视图切换、首页模式切换、播放器选项、季选择等。
 * 键盘可达：Tab 聚焦后用左右方向键切换。
 */
export function Segmented<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className,
}: SegmentedProps<T>) {
  const move = (delta: number) => {
    const enabled = options.filter((option) => !option.disabled)
    if (enabled.length === 0) return
    const current = enabled.findIndex((option) => option.value === value)
    const next = enabled[(current + delta + enabled.length) % enabled.length]
    onChange(next.value)
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={clsx(
        'inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] p-1',
        'scrollbar-hide',
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault()
          move(1)
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault()
          move(-1)
        }
      }}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.ariaLabel}
            disabled={option.disabled}
            tabIndex={active ? 0 : -1}
            data-active={active}
            onClick={() => onChange(option.value)}
            className={clsx(
              'shrink-0 whitespace-nowrap rounded-full font-semibold transition-all duration-200 ease-apple',
              'active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40',
              size === 'sm' ? 'px-3 py-1 text-xs' : 'px-3.5 py-1.5 text-[13px]',
              active
                ? 'bg-[var(--app-panel)] text-[var(--app-text)] shadow-sm'
                : 'text-[var(--app-muted)] hover:text-[var(--app-text)]',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
