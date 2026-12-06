import type { HTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'

export type BadgeTone = 'brand' | 'neutral' | 'success' | 'warning' | 'danger'

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone
  children?: ReactNode
}

const TONE_CLASS: Record<BadgeTone, string> = {
  brand: 'border-[var(--app-brand-border)] bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]',
  neutral: 'border-[var(--app-border)] bg-[var(--app-control-bg)] text-[var(--app-muted)]',
  success: 'border-[#34c759]/30 bg-[var(--app-success-soft)] text-[var(--app-success-text)]',
  warning: 'border-[#ff9f0a]/30 bg-[var(--app-warning-soft)] text-[var(--app-warning-text)]',
  danger: 'border-[#ff3b30]/30 bg-[var(--app-danger-soft)] text-[var(--app-danger-text)]',
}

/** 胶囊徽标。语义色走主题变量，随 data-theme 切换，不依赖 Tailwind dark: 变体。 */
export function Badge({ tone = 'neutral', className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-2xs font-semibold tracking-wide',
        TONE_CLASS[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  )
}
