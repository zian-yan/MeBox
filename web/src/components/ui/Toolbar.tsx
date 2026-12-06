import type { ReactNode } from 'react'
import clsx from 'clsx'

export type ToolbarProps = {
  children: ReactNode
  /** 右侧操作区（桌面端平铺的管理按钮等） */
  actions?: ReactNode
  className?: string
  ariaLabel?: string
}

/**
 * 玻璃工具条。桌面端左右平铺，移动端横向可滚（不换行、不撑破布局）。
 * 用于媒体库页的「筛选 / 排序 / 视图切换 / 随便看看」一行，以及其余页面的工具区。
 */
export function Toolbar({ children, actions, className, ariaLabel }: ToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className={clsx('flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between', className)}
    >
      <div className="glass-toolbar scrollbar-hide max-w-full overflow-x-auto">{children}</div>
      {actions ? (
        <div className="scrollbar-hide flex max-w-full items-center gap-2 overflow-x-auto sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

/** 工具条内的竖向分隔线。 */
export function ToolbarDivider() {
  return <span className="h-5 w-px shrink-0 bg-[var(--app-border)]" aria-hidden />
}
