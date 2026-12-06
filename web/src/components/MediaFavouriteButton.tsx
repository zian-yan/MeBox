import { Heart } from 'lucide-react'
import clsx from 'clsx'

type MediaFavouriteButtonProps = {
  favourite: boolean
  onToggle: () => void
  disabled?: boolean
  variant?: 'compact' | 'inline'
  className?: string
}

export function MediaFavouriteButton({
  favourite,
  onToggle,
  disabled = false,
  variant = 'inline',
  className = '',
}: MediaFavouriteButtonProps) {
  if (variant === 'compact') {
    // 卡片右上角的小圆钮：数量随卡片数线性增长，用不透明底而非 backdrop-blur。
    return (
      <button
        type="button"
        title={favourite ? '取消收藏' : '加入收藏'}
        aria-label={favourite ? '取消收藏' : '加入收藏'}
        aria-pressed={favourite}
        disabled={disabled}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onToggle()
        }}
        className={clsx(
          'flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-200 ease-apple active:scale-[0.92] disabled:opacity-50',
          favourite
            ? 'border-[#ff3b30]/40 bg-[#ff3b30] text-white'
            : 'border-white/20 bg-black/60 text-white hover:bg-black/75',
          className,
        )}
      >
        <Heart size={13} fill={favourite ? 'currentColor' : 'none'} />
      </button>
    )
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={favourite}
      onClick={onToggle}
      className={clsx(
        'btn-outline gap-2',
        favourite
          ? '!border-[#ff3b30]/30 !bg-[var(--app-danger-soft)] !text-[var(--app-danger-text)]'
          : 'hover:!border-[#ff3b30]/30 hover:!text-[var(--app-danger-text)]',
        className,
      )}
    >
      <Heart size={14} fill={favourite ? 'currentColor' : 'none'} />
      <span>{favourite ? '取消收藏' : '加入收藏'}</span>
    </button>
  )
}
