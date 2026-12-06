import type { ReactNode } from 'react'
import clsx from 'clsx'

export type TabItem<T extends string = string> = {
  id: T
  label: ReactNode
  /** 右侧计数等附加内容 */
  badge?: ReactNode
  disabled?: boolean
}

export type TabsProps<T extends string = string> = {
  items: ReadonlyArray<TabItem<T>>
  value: T
  onChange: (id: T) => void
  ariaLabel: string
  className?: string
}

/**
 * 玻璃标签页（胶囊分段式）。替代设置页与详情页的 border-b-2 下划线式页签。
 * 横向可滚，移动端多页签不会撑破布局；键盘左右方向键切换。
 */
export function Tabs<T extends string = string>({ items, value, onChange, ariaLabel, className }: TabsProps<T>) {
  const move = (delta: number) => {
    const enabled = items.filter((item) => !item.disabled)
    if (enabled.length === 0) return
    const current = enabled.findIndex((item) => item.id === value)
    const next = enabled[(current + delta + enabled.length) % enabled.length]
    onChange(next.id)
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={clsx('glass-tabs', className)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          move(1)
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          move(-1)
        }
      }}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            disabled={item.disabled}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            className="glass-tab disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              {item.label}
              {item.badge}
            </span>
          </button>
        )
      })}
    </div>
  )
}
