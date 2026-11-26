import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  FolderOpen,
  Library as LibraryIcon,
  Music,
  Pin,
  Play,
  PlayCircle,
  Sparkles,
  Star,
  Tv,
} from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import { useInViewOnce } from '../hooks/useInViewOnce'
import { useLazyPreviewBatch } from '../hooks/useLazyPreviewBatch'
import { useRememberedListPosition } from '../hooks/useListPositionMemory'
import { MediaCard } from '../components/MediaCard'
import type { HistoryItem } from '../api/playback'
import type { Library, Media } from '../types'
import type { SeriesCard } from '../utils/groupSeries'
import { seriesCardLink } from '../utils/groupSeries'
import { isRemoteEmbyID } from '../utils/remoteEmby'
import { getLibraryArtworks } from './librariesPageModel'
import { formatEpisodeNumber } from '../utils/episodeNumber'

const TYPE_ICONS: Record<string, ReactNode> = {
  movie: <Film size={18} />,
  movies: <Film size={18} />,
  tv: <Tv size={18} />,
  series: <Tv size={18} />,
  anime: <PlayCircle size={18} />,
  shows: <Tv size={18} />,
  variety: <Tv size={18} />,
  music: <Music size={18} />,
  adult: <Film size={18} />,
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

/* =========================================================================
   通用区块标题：大标题 + 计数 + 右侧操作（Apple TV / Abyss 风格，无重分隔线）
   ========================================================================= */

function SectionHeader({
  icon,
  title,
  subtitle,
  actions,
}: {
  icon?: ReactNode
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] text-[var(--app-subtle)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate font-display text-[21px] font-semibold tracking-[-0.02em] text-[var(--app-text)] sm:text-[23px]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-[var(--app-muted)]">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

function RowScrollButtons({
  onScroll,
}: {
  onScroll: (direction: 'left' | 'right') => void
}) {
  return (
    <div className="hidden items-center gap-1 sm:flex">
      <button
        type="button"
        onClick={() => onScroll('left')}
        className="rounded-full border border-[var(--app-border)] bg-[var(--app-panel)]/70 p-1.5 text-[var(--app-muted)] backdrop-blur transition-all duration-200 hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
        title="向左滚动"
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        onClick={() => onScroll('right')}
        className="rounded-full border border-[var(--app-border)] bg-[var(--app-panel)]/70 p-1.5 text-[var(--app-muted)] backdrop-blur transition-all duration-200 hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
        title="向右滚动"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

export function HomeLoadingState() {
  return (
    <div className="flex items-center justify-center py-48">
      <div className="flex flex-col items-center gap-4">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--app-border)] border-t-[var(--app-text)]" />
        <span className="text-xs font-medium tracking-wide text-[var(--app-muted)]">
          正在载入媒体库…
        </span>
      </div>
    </div>
  )
}

export function HomeEmptyState() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center py-32 text-center">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-[24px] border border-[var(--app-border)] bg-[var(--app-control-bg)]">
        <Film className="h-8 w-8 text-[var(--app-muted)]" />
      </div>
      <p className="font-display text-xl font-semibold tracking-tight text-[var(--app-text)]">
        媒体库还是空的
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[var(--app-muted)]">
        添加媒体目录并扫描后，这里会显示海报轮播、继续观看和媒体库内容。
      </p>
      <Link to="/libraries" className="btn-primary mt-8">
        前往媒体库
      </Link>
    </div>
  )
}

// ContinueWatchingSkeleton 与 ContinueWatchingSection 同构的占位块：
// 播放记录请求独立渐进加载时，避免区块突然弹入造成的布局跳动。
export function ContinueWatchingSkeleton() {
  return (
    <section>
      <div className="mb-4 flex items-center gap-3">
        <div className="h-9 w-9 animate-pulse rounded-full bg-[var(--app-control-bg)]" />
        <div className="space-y-1.5">
          <div className="h-5 w-28 animate-pulse rounded-md bg-[var(--app-control-bg)]" />
          <div className="h-3 w-20 animate-pulse rounded-md bg-[var(--app-control-bg)]" />
        </div>
      </div>
      <div className="flex gap-3 overflow-hidden pb-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="aspect-video w-[260px] shrink-0 animate-pulse rounded-[18px] bg-[var(--app-control-bg)] sm:w-[320px]"
          />
        ))}
      </div>
    </section>
  )
}

/* =========================================================================
   1. 海报轮播区 (Hero Carousel) — 全幅剧照 + 黑场渐变 + 反白按钮
   ========================================================================= */

export function HomeCarouselSection({
  items,
  libraryMap,
}: {
  items: Media[]
  libraryMap: Map<string, Library>
}) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)

  const currentItem = items[currentIndex] || items[0]
  const count = items.length

  useEffect(() => {
    if (count <= 1 || isPaused) return
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % count)
    }, 6000)
    return () => clearInterval(timer)
  }, [count, isPaused])

  if (!currentItem) return null

  const handlePrev = () => setCurrentIndex((prev) => (prev - 1 + count) % count)
  const handleNext = () => setCurrentIndex((prev) => (prev + 1) % count)

  const visual = currentItem.backdrop_url || currentItem.poster_url || ''
  const lib = libraryMap.get(currentItem.display_library_id || currentItem.library_id)
  const meta = [
    currentItem.year > 0 ? `${currentItem.year}` : null,
    currentItem.video_codec ? currentItem.video_codec.toUpperCase() : null,
    currentItem.container ? currentItem.container.toUpperCase() : null,
    lib ? lib.name : null,
  ].filter(Boolean) as string[]

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="group relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden rounded-[28px] border border-[var(--app-border)] bg-black shadow-hero sm:min-h-[480px] md:min-h-[540px]"
    >
      {/* Backdrop */}
      <div className="absolute inset-0 z-0">
        <div className="theme-hero-bg h-full w-full" />
        {visual && (
          <img
            key={visual + currentItem.id}
            src={imageURL(visual, currentItem.updated_at, ARTWORK.backdropHero)}
            alt=""
            {...{ fetchpriority: 'high' }}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center animate-hero-in"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        )}
        <div className="theme-hero-overlay absolute inset-0" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black via-black/60 to-transparent" />
      </div>

      {/* Content */}
      <div className="relative z-10 max-w-[46rem] px-6 pb-16 pt-24 sm:px-10 sm:pb-20 md:px-14 md:pb-24">
        <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
          <span className="inline-flex items-center gap-1.5 text-white/80">
            <Sparkles size={12} fill="currentColor" />
            焦点推荐
          </span>
          {meta.map((item) => (
            <span key={item} className="inline-flex items-center gap-2.5">
              <span className="h-1 w-1 rounded-full bg-white/35" />
              {item}
            </span>
          ))}
        </div>

        <h1
          key={currentItem.title + currentItem.id}
          className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] text-white animate-title-in sm:text-5xl md:text-6xl"
        >
          {currentItem.title}
        </h1>

        {currentItem.original_name && currentItem.original_name !== currentItem.title && (
          <p className="mt-2 text-sm font-medium text-white/55">{currentItem.original_name}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-white/70">
          {currentItem.rating > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
              <Star size={12} fill="currentColor" />
              {currentItem.rating.toFixed(1)}
            </span>
          )}
          <p className="line-clamp-2 max-w-2xl text-[13px] leading-relaxed text-white/70 sm:line-clamp-3">
            {currentItem.overview || '家庭私人媒体中心收藏，支持多端播放与高码率串流。'}
          </p>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            to={`/play/${currentItem.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-6 py-3 text-sm font-semibold text-[#0a0a0b] shadow-[0_10px_30px_-10px_rgba(255,255,255,0.6)] transition-all duration-300 ease-apple hover:scale-[1.02] hover:bg-white active:scale-[0.98]"
          >
            <Play size={15} fill="currentColor" />
            <span>播放</span>
          </Link>
          <Link to={`/media/${currentItem.id}`} className="btn-glass">
            <span>查看详情</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      {/* Controls */}
      {count > 1 && (
        <>
          <div className="absolute bottom-6 right-6 z-20 flex items-center gap-3 sm:bottom-8 sm:right-10">
            <div className="flex items-center gap-1.5">
              {items.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`第 ${idx + 1} 张`}
                  className={`h-1.5 rounded-full transition-all duration-300 ease-apple ${
                    idx === currentIndex
                      ? 'w-6 bg-white'
                      : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                className="rounded-full border border-white/20 bg-white/10 p-1.5 text-white/80 backdrop-blur transition-colors hover:bg-white/20 hover:text-white"
                title="上一张"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="rounded-full border border-white/20 bg-white/10 p-1.5 text-white/80 backdrop-blur transition-colors hover:bg-white/20 hover:text-white"
                title="下一张"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

/* =========================================================================
   2. 媒体库卡片区 (Libraries Grid)
   ========================================================================= */

export function HomeLibrariesSection({
  libraries,
  libraryData,
  libraryCounts,
  onNeedPreviews,
  pinnedIds = [],
  onTogglePin,
  showAllLink = true,
  title = '媒体库',
}: {
  libraries: Library[]
  libraryData?: Record<string, { cards: SeriesCard[]; items: Media[]; total: number }>
  libraryCounts: Record<string, number>
  onNeedPreviews?: (ids: string[], limit?: number) => void
  pinnedIds?: string[]
  onTogglePin?: (libraryId: string) => void
  showAllLink?: boolean
  title?: string
}) {
  const PAGE_SIZE = 20
  // 分页位置按路由分别记忆：首页「媒体库」和 /libraries 的「媒体库入口」
  // 各自保留自己的页码，进入媒体库详情再返回时不会掉回第一页。
  const { pathname } = useLocation()
  const [currentPage, setCurrentPage] = useRememberedListPosition(
    `libraries-grid:${pathname}`,
    1,
  )
  const totalPages = Math.max(1, Math.ceil(libraries.length / PAGE_SIZE))
  const effectivePage = Math.min(currentPage, totalPages)
  const queuePreview = useLazyPreviewBatch((ids) => onNeedPreviews?.(ids, 2))

  const pagedLibraries = useMemo<Library[]>(() => {
    const start = (effectivePage - 1) * PAGE_SIZE
    return libraries.slice(start, start + PAGE_SIZE)
  }, [libraries, effectivePage])

  return (
    <section>
      <SectionHeader
        icon={<LibraryIcon size={16} />}
        title={title}
        subtitle={`${libraries.length} 个媒体库 · 点击进入浏览`}
        actions={
          <>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={effectivePage <= 1}
                  className="rounded-full p-1 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] disabled:opacity-30 disabled:hover:bg-transparent"
                  title="上一页"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-1 font-mono text-[11px] text-[var(--app-subtle)]">
                  {effectivePage}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={effectivePage >= totalPages}
                  className="rounded-full p-1 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] disabled:opacity-30 disabled:hover:bg-transparent"
                  title="下一页"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
            {showAllLink && (
              <Link
                to="/libraries"
                className="group inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
              >
                全部
                <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {pagedLibraries.map((lib) => (
          <HomeLibraryCard
            key={lib.id}
            library={lib}
            count={libraryCounts[lib.id] ?? 0}
            cards={libraryData?.[lib.id]?.cards ?? []}
            pinned={pinnedIds.includes(lib.id)}
            onTogglePin={onTogglePin ? () => onTogglePin(lib.id) : undefined}
            onVisible={() => {
              // 服务端会生成库封面时不必再为首屏卡片拉成员预览；
              // 远程挂载库的封面仍由卡片拼图兜底。
              if (!lib.cover_url && !lib.cover_image_url) {
                queuePreview(lib.id)
              }
            }}
          />
        ))}
      </div>
    </section>
  )
}

export function HomeLibraryCard({
  library,
  count,
  cards,
  pinned = false,
  onTogglePin,
  onVisible,
}: {
  library: Library
  count: number
  cards: SeriesCard[]
  pinned?: boolean
  onTogglePin?: () => void
  onVisible: () => void
}) {
  const ref = useInViewOnce<HTMLDivElement>(onVisible)
  const artwork = getLibraryArtworks(library, cards)

  return (
    <div
      ref={ref}
      className={`group relative overflow-hidden rounded-[20px] border bg-[var(--app-panel)] transition-all duration-400 ease-apple hover:-translate-y-1 hover:shadow-card-hover ${
        pinned ? 'border-[var(--app-border-strong)] ring-1 ring-[var(--app-accent)]/30' : 'border-[var(--app-border)]'
      }`}
    >
      <Link to={`/library/${library.id}`} className="block" title={library.name}>
        <div
          className={`relative aspect-[16/10] w-full overflow-hidden bg-[linear-gradient(135deg,var(--app-panel-soft),var(--app-panel))] ${
            artwork.length > 1 ? 'grid grid-cols-2 gap-px' : ''
          }`}
        >
          {artwork.length > 0 ? (
            artwork.map(({ src, version }, index) => (
              <img
                key={`${src}-${index}`}
                src={imageURL(
                  src,
                  version,
                  library.cover_url ? undefined : ARTWORK.backdropStrip,
                )}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-600 ease-apple group-hover:scale-[1.06]"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden'
                }}
              />
            ))
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--app-muted)]">
              {TYPE_ICONS[library.type] || <FolderOpen size={28} />}
            </div>
          )}

          {/* 底部渐变让标题始终可读 */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

          <span className="absolute left-2.5 top-2.5 rounded-full border border-white/20 bg-black/35 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md">
            {TYPE_LABELS[library.type] || '自定义'}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5">
          <h3 className="line-clamp-1 break-words font-display text-[13px] font-semibold text-white drop-shadow" title={library.name}>
            {library.name}
          </h3>
          <p className="mt-0.5 text-[11px] text-white/65">
            {count > 0 ? `${count} 部` : '暂无条目'}
          </p>
        </div>
      </Link>

      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className={`absolute right-2 top-2 z-10 rounded-full border p-1.5 backdrop-blur-md transition-all duration-200 opacity-100 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:focus-visible:pointer-events-auto sm:focus-visible:opacity-100 ${
            pinned
              ? 'border-white/30 bg-[#f5f5f7] text-[#0a0a0b]'
              : 'border-white/20 bg-black/40 text-white hover:bg-black/65'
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
   3. 单个媒体库内容行 (Horizontal Shelf)
   ========================================================================= */

export function HomeLibraryRowSection({
  library,
  cards,
}: {
  library: Library
  cards: SeriesCard[]
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  if (!cards || cards.length === 0) return null

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -560 : 560
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' })
    }
  }

  return (
    <section>
      <SectionHeader
        icon={TYPE_ICONS[library.type] || <FolderOpen size={16} />}
        title={library.name}
        subtitle={`共 ${cards.length} 部`}
        actions={
          <>
            <Link
              to={`/library/${library.id}`}
              className="group inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
            >
              查看全部
              <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <RowScrollButtons onScroll={scroll} />
          </>
        }
      />

      <div
        ref={scrollRef}
        className="no-scrollbar flex snap-x scroll-smooth gap-3 overflow-x-auto pb-2 pt-0.5 sm:gap-4"
      >
        {cards.map((card) => (
          <div key={card.key} className="w-[118px] shrink-0 snap-start sm:w-[140px] md:w-[156px] lg:w-[168px]">
            <MediaCard
              media={card.rep}
              count={card.count}
              linkTo={seriesCardLink(card)}
              compact
            />
          </div>
        ))}
      </div>
    </section>
  )
}

/* =========================================================================
   4. 继续观看行 (Continue Watching) — 16:9 横版卡片
   ========================================================================= */

export function ContinueWatchingSection({ history }: { history: HistoryItem[] }) {
  const scrollRef = useRef<HTMLDivElement>(null)

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: direction === 'left' ? -480 : 480, behavior: 'smooth' })
    }
  }

  return (
    <section>
      <SectionHeader
        icon={<Clock size={16} />}
        title="继续观看"
        subtitle={`${history.length} 条未看完`}
        actions={<RowScrollButtons onScroll={scroll} />}
      />

      <div
        ref={scrollRef}
        className="no-scrollbar flex snap-x scroll-smooth gap-3 overflow-x-auto pb-2 pt-0.5 sm:gap-4"
      >
        {history.slice(0, 12).map((h) => {
          const media: Media = h.media ?? ({
            id: h.media_id,
            title: isRemoteEmbyID(h.media_id) ? '远程媒体' : '媒体',
            poster_url: '',
            updated_at: h.watched_at,
          } as Media)
          const progress = h.duration_ms > 0 ? h.position_ms / h.duration_ms : 0
          return (
            <div key={h.id} className="w-[260px] shrink-0 snap-start sm:w-[320px]">
              <ContinueCard media={media} progress={progress} />
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ContinueCard({ media, progress }: { media: Media; progress: number }) {
  const landscape = media.backdrop_url || media.poster_url || ''

  return (
    <Link
      to={`/play/${media.id}`}
      className="group relative block aspect-video overflow-hidden rounded-[18px] border border-[var(--app-border)] bg-[var(--app-panel-soft)] transition-all duration-400 ease-apple hover:-translate-y-1 hover:shadow-card-hover"
    >
      {landscape ? (
        <img
          src={imageURL(
            landscape,
            media.updated_at,
            media.backdrop_url ? ARTWORK.backdropStrip : ARTWORK.posterCard,
          )}
          alt=""
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-600 ease-apple group-hover:scale-[1.05]"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.style.display = 'none'
          }}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[var(--app-muted)]">
          <Film size={22} />
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-300 group-hover:opacity-100">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md">
          <Play size={16} fill="currentColor" />
        </span>
      </div>

      <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3">
        <p className="truncate text-[13px] font-semibold text-white drop-shadow">
          {media.title}
        </p>
        <div className="flex items-center gap-2 text-[11px] text-white/65">
          {media.year > 0 && <span>{media.year}</span>}
          {media.season_num !== undefined && media.episode_num !== undefined && (
            <span>
              S{media.season_num}E{formatEpisodeNumber(media)}
            </span>
          )}
        </div>
        {progress > 0 && progress < 1 && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </div>
    </Link>
  )
}
