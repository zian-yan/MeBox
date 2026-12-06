import clsx from 'clsx'

export type SkeletonProps = {
  className?: string
}

/** 单块骨架屏。呼吸动画遵循 prefers-reduced-motion（index.css 已关闭）。 */
export function Skeleton({ className }: SkeletonProps) {
  return <div className={clsx('skeleton', className)} aria-hidden />
}

/**
 * 海报卡骨架（2:3）。用于网格/货架加载态，避免布局跳动。
 */
export function PosterSkeleton({ className }: SkeletonProps) {
  return (
    <div className={clsx('space-y-2', className)} aria-hidden>
      <Skeleton className="aspect-[2/3] w-full rounded-glass-lg" />
      <Skeleton className="h-3.5 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  )
}

/**
 * 列表行骨架（缩略图在左、文字在右）。用于列表密度与剧集列表。
 */
export function RowSkeleton({ className }: SkeletonProps) {
  return (
    <div className={clsx('flex items-center gap-3 p-2', className)} aria-hidden>
      <Skeleton className="h-16 w-28 shrink-0 rounded-glass-sm" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  )
}

/**
 * 文本块骨架（标题 + 若干行段落）。
 */
export function TextSkeleton({ lines = 3, className }: SkeletonProps & { lines?: number }) {
  return (
    <div className={clsx('space-y-2', className)} aria-hidden>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={clsx('h-3.5', index === lines - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  )
}
