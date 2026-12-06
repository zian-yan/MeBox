import type { ReactNode } from 'react'
import clsx from 'clsx'

export type EmptyStateProps = {
  icon?: ReactNode
  title: string
  description?: string
  /** 操作区（按钮 / 链接） */
  action?: ReactNode
  className?: string
  /** 紧凑模式：用于面板内嵌的空态 */
  compact?: boolean
}

/** 空态 / 错误态统一玻璃卡。 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'glass-flat flex flex-col items-center justify-center rounded-glass-xl text-center',
        compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-16',
        className,
      )}
    >
      {icon ? (
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--app-control-bg)] text-[var(--app-muted)]">
          {icon}
        </div>
      ) : null}
      <p className={clsx('font-semibold text-[var(--app-text)]', compact ? 'text-sm' : 'text-base')}>
        {title}
      </p>
      {description ? (
        <p className="max-w-md text-sm leading-6 text-[var(--app-muted)]">{description}</p>
      ) : null}
      {action ? <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  )
}
