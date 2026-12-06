import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'

type PageBackButtonProps = {
  to?: string
  label?: string
  onClick?: () => void
  className?: string
  compact?: boolean
}

/** 玻璃胶囊返回按钮。 */
export function PageBackButton({
  to,
  label = '返回',
  onClick,
  className,
  compact = false,
}: PageBackButtonProps) {
  const navigate = useNavigate()

  const handleClick = () => {
    if (onClick) {
      onClick()
      return
    }
    if (to) {
      navigate(to)
      return
    }
    navigate(-1)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={clsx(
        'inline-flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] font-semibold text-[var(--app-subtle)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.97]',
        compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-sm',
        className,
      )}
    >
      <ArrowLeft size={compact ? 15 : 16} />
      <span>{label}</span>
    </button>
  )
}
