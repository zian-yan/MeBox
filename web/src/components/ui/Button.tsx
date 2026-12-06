import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

export type ButtonVariant = 'primary' | 'glass' | 'ghost' | 'outline' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  /** 加载态：显示转圈并禁用，避免重复提交 */
  loading?: boolean
  icon?: ReactNode
  /** 撑满父容器宽度（移动端底部操作按钮常用） */
  block?: boolean
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  // 主按钮：反白胶囊（深色底白字 / 深色模式白底黑字）
  primary:
    'bg-[var(--app-command-bg)] text-[var(--app-command-text)] shadow-sm hover:-translate-y-0.5 hover:shadow-md',
  // 玻璃胶囊：用于图片/视频之上的操作
  glass:
    'border border-white/25 bg-white/15 text-white backdrop-blur-xl hover:bg-white/25 hover:-translate-y-0.5',
  ghost: 'text-[var(--app-subtle)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]',
  outline:
    'border border-[var(--app-border)] bg-[var(--app-panel)] text-[var(--app-text)] shadow-sm hover:border-[var(--app-border-strong)] hover:shadow-md hover:-translate-y-0.5',
  danger: 'bg-[#ff3b30] text-white shadow-sm hover:bg-[#ff453a] hover:-translate-y-0.5 hover:shadow-md',
}

const SIZE_CLASS: Record<ButtonSize, string> = {
  // 移动端触控目标不低于 44px（sm 用于工具条等密集场景，桌面端 36px）
  sm: 'h-9 gap-1.5 px-3.5 text-[13px]',
  md: 'h-11 gap-2 px-5 text-sm',
  lg: 'h-12 gap-2 px-6 text-[15px]',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon, block = false, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition-all duration-250 ease-apple',
        'active:translate-y-0 active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:translate-y-0 disabled:shadow-none',
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})
