import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronRight,
  Film,
  FolderOpen,
  Library as LibraryIcon,
  MoreHorizontal,
  Music,
  PlayCircle,
  Pin,
  RefreshCw,
  Settings2,
  Sparkles,
  Tv,
} from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import { LibraryListSortDropdown } from '../components/LibraryListSortDropdown'
import { MediaShelf, ShelfHeading } from '../components/MediaShelf'
import { useInViewOnce } from '../hooks/useInViewOnce'
import { useLazyPreviewBatch } from '../hooks/useLazyPreviewBatch'
import { useRememberedListPosition } from '../hooks/useListPositionMemory'
import type { Library } from '../types'
import { getLibraryArtworks, type LibraryPreview } from './librariesPageModel'
import type { LibraryListSortField, LibraryListSortOrder } from '../utils/libraryListSort'

const TYPE_ICONS: Record<string, ReactNode> = {
  movie: <Film size={15} />,
  movies: <Film size={15} />,
  tv: <Tv size={15} />,
  series: <Tv size={15} />,
  anime: <PlayCircle size={15} />,
  shows: <Tv size={15} />,
  variety: <Tv size={15} />,
  music: <Music size={15} />,
  adult: <Film size={15} />,
}
const TYPE_LABELS: Record<string, string> = {
  movie: '电影',
  movies: '电影',
  tv: '剧集',
  series: '剧集',
  anime: '动漫',
  shows: '综艺',
  variety: '综艺',
  music: '音乐',
  adult: 'Adult',
}

// 返回媒体库列表时最多一次性解锁的货架数量。
const MAX_RESTORED_SHELVES = 15
// 首屏先展示前 3 个货架，滚动接近底部再追加 2 个。
const INITIAL_SHELVES = 3
const STEP_SHELVES = 2

/* =========================================================================
   工具栏：排序与管理员操作。示例里区块右侧只有淡色图标，这里保持同样的克制。
   ========================================================================= */

export function LibrariesToolbar({
  isAdmin,
  sortField,
  sortOrder,
  onSortChange,
  repairEpisodeArtwork,
  repairing,
  onRepairEpisodeArtworkChange,
  onRepairRescrape,
  onManageLibraries,
}: {
  isAdmin: boolean
  sortField: LibraryListSortField
  sortOrder: LibraryListSortOrder
  onSortChange: (field: LibraryListSortField, order: LibraryListSortOrder) => void
  repairEpisodeArtwork: boolean
  repairing: boolean
  onRepairEpisodeArtworkChange: (value: boolean) => void
  onRepairRescrape: () => void
  onManageLibraries: () => void
}) {
  return (
    <>
      <LibraryListSortDropdown
        iconOnly
        value={sortField}
        order={sortOrder}
        onChange={onSortChange}
      />
      {isAdmin && (
        <LibrariesAdminMenu
          repairEpisodeArtwork={repairEpisodeArtwork}
          repairing={repairing}
          onRepairEpisodeArtworkChange={onRepairEpisodeArtworkChange}
          onRepairRescrape={onRepairRescrape}
          onManageLibraries={onManageLibraries}
        />
      )}
    </>
  )
}

/** 管理员操作入口：整库修复、刮削队列、媒体库管理收进一个下拉面板。 */
function LibrariesAdminMenu({
  repairEpisodeArtwork,
  repairing,
  onRepairEpisodeArtworkChange,
  onRepairRescrape,
  onManageLibraries,
}: {
  repairEpisodeArtwork: boolean
  repairing: boolean
  onRepairEpisodeArtworkChange: (value: boolean) => void
  onRepairRescrape: () => void
  onManageLibraries: () => void
}) {
  const [open, setOpen] = useState(false)
  // 窄屏上按钮本身就在页面中间，absolute 面板必然溢出视口，改用视口内固定定位。
  const [pinnedPosition, setPinnedPosition] = useState<{ top: number; left: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const handleToggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    const trigger = triggerRef.current
    if (trigger && window.innerWidth < 640) {
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(264, window.innerWidth - 24)
      setPinnedPosition({
        top: rect.bottom + 8,
        left: Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12),
      })
    } else {
      setPinnedPosition(null)
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    // 固定定位面板不会跟随页面滚动，滚动时直接收起。
    const handleScroll = () => setOpen(false)
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    if (pinnedPosition) {
      document.addEventListener('scroll', handleScroll, { passive: true, capture: true })
    }
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('scroll', handleScroll, { capture: true })
    }
  }, [open, pinnedPosition])

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[var(--app-text)] transition-colors duration-150 hover:bg-[var(--app-hover)]'

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="媒体库管理操作"
        title="媒体库管理操作"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 ease-apple ${
          open
            ? 'bg-[var(--app-hover)] text-[var(--app-text)]'
            : 'text-[var(--app-muted)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
        }`}
      >
        <MoreHorizontal size={16} />
      </button>

      {open && (
        <div
          role="menu"
          style={pinnedPosition ? { position: 'fixed', top: pinnedPosition.top, left: pinnedPosition.left } : undefined}
          className={`z-50 w-[min(16.5rem,calc(100vw-2rem))] rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-1.5 shadow-elevated ${
            pinnedPosition ? '' : 'absolute right-0 mt-2 origin-top-right'
          }`}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
            媒体库操作
          </p>

          <button
            type="button"
            role="switch"
            aria-checked={repairEpisodeArtwork}
            onClick={() => onRepairEpisodeArtworkChange(!repairEpisodeArtwork)}
            className={itemClass}
            title="关闭后仍会获取主海报和每集文字元数据，只跳过每集图片"
          >
            <Sparkles size={15} className="shrink-0 text-[var(--app-muted)]" />
            <span className="min-w-0 flex-1">抓取每集图片</span>
            <span
              className={`relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                repairEpisodeArtwork ? 'bg-[var(--app-brand-text)]' : 'bg-[var(--app-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  repairEpisodeArtwork ? 'translate-x-[14px]' : 'translate-x-[2px]'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onRepairRescrape}
            disabled={repairing}
            className={`${itemClass} disabled:cursor-not-allowed disabled:opacity-50`}
            title="从媒体路径回填缺失/错误的外部 ID，再批量重刮整库"
          >
            <RefreshCw
              size={15}
              className={`shrink-0 text-[var(--app-muted)] ${repairing ? 'animate-spin' : ''}`}
            />
            <span>{repairing ? '正在启动…' : '全库修复 + 重刮'}</span>
          </button>

          <Link
            to="/scraper/queue"
            className={itemClass}
            title="查看正在进行的刮削任务与进度"
            onClick={() => setOpen(false)}
          >
            <Sparkles size={15} className="shrink-0 text-[var(--app-brand-text)]" />
            <span>刮削队列</span>
            <ChevronRight size={14} className="ml-auto shrink-0 text-[var(--app-muted)]" />
          </Link>

          <div className="my-1 h-px bg-[var(--app-border)]" />

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onManageLibraries()
            }}
            className={itemClass}
          >
            <Settings2 size={15} className="shrink-0 text-[var(--app-muted)]" />
            <span>管理媒体库</span>
          </button>
        </div>
      )}
    </div>
  )
}

/* =========================================================================
   空态 / 加载态
   ========================================================================= */

export function LibrariesEmptyState({
  isAdmin = false,
  onManageLibraries,
}: {
  isAdmin?: boolean
  onManageLibraries?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--app-border)] py-24 text-center">
      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-[14px] bg-[var(--app-control-bg)] text-[var(--app-muted)]">
        <LibraryIcon size={26} />
      </span>
      <p className="text-sm text-[var(--app-muted)]">
        {isAdmin ? '暂无媒体库，请先添加目录。' : '暂无可用媒体库。'}
      </p>
      {isAdmin && onManageLibraries ? (
        <button type="button" onClick={onManageLibraries} className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--app-brand-text)]">
          <Settings2 size={15} />
          管理媒体库
        </button>
      ) : null}
    </div>
  )
}

/** 与真实海报墙同构的骨架：标题行 + 大卡行 + 海报行。 */
export function LibrariesLoadingState() {
  return (
    <div className="space-y-8 sm:space-y-9">
      <div>
        <div className="mb-3 h-4 w-20 animate-pulse rounded bg-[var(--app-control-bg)]" />
        <div className="no-scrollbar flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="aspect-[16/9] w-[220px] shrink-0 animate-pulse rounded-[8px] bg-[var(--app-control-bg)] sm:w-[260px] lg:w-[calc((100%-4rem)/5)]"
            />
          ))}
        </div>
      </div>
      <div className="space-y-8">
        {Array.from({ length: 2 }).map((_, row) => (
          <div key={row}>
            <div className="mb-3 h-4 w-32 animate-pulse rounded bg-[var(--app-control-bg)]" />
            <div className="no-scrollbar flex gap-3 overflow-hidden sm:gap-4">
              {Array.from({ length: 8 }).map((__, index) => (
                <div
                  key={index}
                  className="aspect-[2/3] w-[100px] shrink-0 animate-pulse rounded-[8px] bg-[var(--app-control-bg)] sm:w-[112px] md:w-[128px] lg:w-[144px]"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* =========================================================================
   「我的媒体」入口大卡：海报拼贴封面 + 居中库名
   ========================================================================= */

function LibraryEntryTile({
  library,
  cards,
  pinned = false,
  onTogglePin,
  onVisible,
}: {
  library: Library
  cards: LibraryPreview['cards']
  pinned?: boolean
  onTogglePin?: () => void
  onVisible: () => void
}) {
  const ref = useInViewOnce<HTMLDivElement>(onVisible)
  const artwork = getLibraryArtworks(library, cards)

  return (
    <div
      ref={ref}
      className="group/tile relative w-[220px] shrink-0 snap-start sm:w-[260px] lg:w-[calc((100%-4rem)/5)]"
    >
      <Link
        to={`/library/${library.id}`}
        className="relative block aspect-[16/9] overflow-hidden rounded-[8px] bg-[var(--app-panel-soft)]"
        title={`${library.name} · ${TYPE_LABELS[library.type] || '自定义'}`}
      >
        <div className={`absolute inset-0 ${artwork.length > 1 ? 'grid grid-cols-2 gap-px' : ''}`}>
          {artwork.length > 0 ? (
            artwork.map(({ src, version }, index) => (
              <img
                key={`${src}-${index}`}
                src={imageURL(src, version, library.cover_url ? undefined : ARTWORK.backdropStrip)}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden'
                }}
              />
            ))
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[var(--app-panel-soft)] text-[var(--app-muted)]">
              {TYPE_ICONS[library.type] || <FolderOpen size={24} />}
            </div>
          )}
        </div>

        {/* 暗化层：让白色库名在任何封面上都清晰，悬停时再压暗一档 */}
        <div className="absolute inset-0 bg-black/45 transition-colors duration-300 ease-apple group-hover/tile:bg-black/60" />

        <span className="absolute inset-0 flex items-center justify-center px-4 text-center font-display text-[16px] font-semibold tracking-[-0.01em] text-white sm:text-[18px]">
          <span className="line-clamp-2 drop-shadow-[0_1px_8px_rgba(0,0,0,0.55)]">{library.name}</span>
        </span>
      </Link>

      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className={`absolute right-2 top-2 z-10 rounded-full p-1.5 backdrop-blur-md transition-all duration-200 opacity-0 focus-visible:opacity-100 group-hover/tile:opacity-100 ${
            pinned ? 'bg-white/90 text-[#0a0a0b]' : 'bg-black/40 text-white hover:bg-black/65'
          }`}
          title={pinned ? '取消置顶' : '置顶媒体库'}
          aria-label={pinned ? '取消置顶' : '置顶媒体库'}
          aria-pressed={pinned}
        >
          <Pin size={12} className={pinned ? 'fill-current' : ''} />
        </button>
      )}
    </div>
  )
}

/* =========================================================================
   主体内容：「我的媒体」大卡行 + 按需解锁的库货架
   ========================================================================= */

export function LibrariesContent({
  previews,
  pinnedIds,
  onTogglePin,
  onNeedPreviews,
  tagBar,
  toolbar,
}: {
  previews: LibraryPreview[]
  pinnedIds: string[]
  onTogglePin: (libraryId: string) => void
  onNeedPreviews?: (ids: string[], limit?: number) => void
  /** 标签筛选行，放在「我的媒体」卡片行下方，不打断标题与卡片的节奏。 */
  tagBar?: ReactNode
  /** 区块右侧的淡色工具（排序 / 管理）。 */
  toolbar?: ReactNode
}) {
  const entryScrollRef = useRef<HTMLDivElement>(null)
  const [visibleCount, setVisibleCount] = useRememberedListPosition(
    'libraries-shelves',
    INITIAL_SHELVES,
    MAX_RESTORED_SHELVES,
  )
  const sentinelRef = useRef<HTMLButtonElement | null>(null)
  const userScrolledRef = useRef(false)
  const queuePreview = useLazyPreviewBatch((ids) => onNeedPreviews?.(ids, 2))

  const scrollEntries = (direction: 'left' | 'right') => {
    const node = entryScrollRef.current
    if (!node) return
    node.scrollBy({
      left: direction === 'left' ? -node.clientWidth * 0.9 : node.clientWidth * 0.9,
      behavior: 'smooth',
    })
  }

  const revealMoreShelves = useCallback(() => {
    setVisibleCount((prev) => {
      if (prev >= previews.length) return prev
      return Math.min(prev + STEP_SHELVES, previews.length)
    })
  }, [previews.length, setVisibleCount])

  useEffect(() => {
    const currentTargets = previews.slice(0, visibleCount).map((preview) => preview.library.id)
    onNeedPreviews?.(currentTargets, 10)
  }, [previews, visibleCount, onNeedPreviews])

  useEffect(() => {
    const scrollParent = document.getElementById('app-main-scroll')
    if (!scrollParent) return

    const handleCheckBottom = () => {
      if (scrollParent.scrollTop <= 0) return
      userScrolledRef.current = true
      const remaining = scrollParent.scrollHeight - scrollParent.scrollTop - scrollParent.clientHeight
      if (remaining < 600) {
        revealMoreShelves()
      }
    }

    scrollParent.addEventListener('scroll', handleCheckBottom, { passive: true })

    const sentinel = sentinelRef.current
    let observer: IntersectionObserver | null = null
    if (sentinel) {
      observer = new IntersectionObserver(
        (entries) => {
          const [entry] = entries
          if (entry?.isIntersecting && userScrolledRef.current) {
            revealMoreShelves()
          }
        },
        { root: scrollParent, rootMargin: '600px 0px', threshold: 0 },
      )
      observer.observe(sentinel)
    }

    return () => {
      scrollParent.removeEventListener('scroll', handleCheckBottom)
      if (observer) observer.disconnect()
    }
  }, [revealMoreShelves])

  const visiblePreviews = useMemo(
    () => previews.slice(0, visibleCount),
    [previews, visibleCount],
  )

  return (
    <div className="space-y-8 sm:space-y-9">
      <section>
        <ShelfHeading title="我的媒体" actions={toolbar} onScroll={scrollEntries} />
        <div
          ref={entryScrollRef}
          className="no-scrollbar flex snap-x scroll-smooth gap-4 overflow-x-auto"
        >
          {previews.map((preview) => (
            <LibraryEntryTile
              key={preview.library.id}
              library={preview.library}
              cards={preview.cards}
              pinned={pinnedIds.includes(preview.library.id)}
              onTogglePin={() => onTogglePin(preview.library.id)}
              onVisible={() => {
                // 服务端已生成库封面时不必再为首屏卡片拉成员预览。
                if (!preview.library.cover_url && !preview.library.cover_image_url) {
                  queuePreview(preview.library.id)
                }
              }}
            />
          ))}
        </div>
        {tagBar ? <div className="mt-3.5">{tagBar}</div> : null}
      </section>

      <div className="space-y-8 sm:space-y-9">
        {visiblePreviews.map((preview) => (
          <MediaShelf
            key={preview.library.id}
            title={preview.library.name}
            href={`/library/${preview.library.id}`}
            cards={preview.cards}
          />
        ))}

        {visibleCount < previews.length && (
          <button
            ref={sentinelRef}
            type="button"
            onClick={revealMoreShelves}
            className="flex h-10 w-full items-center justify-center py-2 opacity-60 transition-opacity hover:opacity-100"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--app-muted)]">
              <div className="h-1.5 w-1.5 animate-ping rounded-full bg-brand-500" />
              <span>加载更多媒体库货架…</span>
            </div>
          </button>
        )}
      </div>
    </div>
  )
}
