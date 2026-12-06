import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { MediaCard } from './MediaCard'
import type { SeriesCard } from '../utils/groupSeries'
import { seriesCardLink } from '../utils/groupSeries'

// 海报墙区块：标题（可带 > 入口）+ 右侧淡色左右切换 + 无背板的海报卡片行。
// 视觉参照「我的媒体 / 最近添加的 X」示例：标题左对齐、操作收敛成无边框图标。

const NAV_BUTTON_CLASS =
  'flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-muted)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.94]'

export function ShelfNavButtons({ onScroll }: { onScroll: (direction: 'left' | 'right') => void }) {
  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => onScroll('left')}
        className={NAV_BUTTON_CLASS}
        title="向左滚动"
        aria-label="向左滚动"
      >
        <ChevronLeft size={18} strokeWidth={2.2} />
      </button>
      <button
        type="button"
        onClick={() => onScroll('right')}
        className={NAV_BUTTON_CLASS}
        title="向右滚动"
        aria-label="向右滚动"
      >
        <ChevronRight size={18} strokeWidth={2.2} />
      </button>
    </div>
  )
}

export function ShelfHeading({
  title,
  href,
  actions,
  onScroll,
}: {
  title: string
  href?: string
  actions?: ReactNode
  onScroll?: (direction: 'left' | 'right') => void
}) {
  const titleClass =
    'truncate text-[15px] font-semibold leading-none tracking-[-0.01em] text-[var(--app-text)] sm:text-[17px]'

  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center">
        {href ? (
          <Link to={href} className="group/heading inline-flex min-w-0 items-center gap-1">
            <h2 className={`${titleClass} transition-colors duration-200 group-hover/heading:text-[var(--app-brand-text)]`}>
              {title}
            </h2>
            <ChevronRight
              size={16}
              className="shrink-0 text-[var(--app-muted)] transition-transform duration-200 group-hover/heading:translate-x-0.5"
            />
          </Link>
        ) : (
          <h2 className={titleClass}>{title}</h2>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {actions}
        {onScroll ? <ShelfNavButtons onScroll={onScroll} /> : null}
      </div>
    </div>
  )
}

/** 一组海报卡片：可横向滚动，卡片信息只保留片名与年份。 */
export function MediaShelf({
  title,
  href,
  cards,
  actions,
}: {
  title: string
  href?: string
  cards: SeriesCard[]
  actions?: ReactNode
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  if (cards.length === 0) return null

  const scroll = (direction: 'left' | 'right') => {
    const node = scrollRef.current
    if (!node) return
    node.scrollBy({ left: direction === 'left' ? -node.clientWidth * 0.9 : node.clientWidth * 0.9, behavior: 'smooth' })
  }

  return (
    <section>
      <ShelfHeading title={title} href={href} actions={actions} onScroll={scroll} />
      <div ref={scrollRef} className="no-scrollbar flex snap-x scroll-smooth gap-3 overflow-x-auto sm:gap-4">
        {cards.map((card) => (
          <div
            key={card.key}
            className="w-[100px] shrink-0 snap-start sm:w-[112px] md:w-[128px] lg:w-[144px]"
          >
            <MediaCard media={card.rep} linkTo={seriesCardLink(card)} variant="shelf" />
          </div>
        ))}
      </div>
    </section>
  )
}
