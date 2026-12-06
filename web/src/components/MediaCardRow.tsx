import { memo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Film, Layers, Star } from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import type { Media } from '../types'
import { formatDuration } from '../pages/libraryPageModel'
import { displayMediaTitle } from '../utils/episodeNumber'
import { MediaActionMenu, type MediaActionGroup } from './MediaActionMenu'

const ACTION_OVERLAY_CLASS =
  'absolute right-2 top-2 z-20 flex flex-wrap justify-end gap-1 opacity-100 transition-opacity sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:focus-within:pointer-events-auto sm:focus-within:opacity-100'

export type MediaCardRowProps = {
  media: Media
  progress?: number
  count?: number
  rating?: number
  linkTo?: string
  linkState?: { from?: string }
  onClick?: () => void
  actions?: ReactNode
  renderActions?: (media: Media) => ReactNode
  showLibrary?: boolean
  actionGroups?: (media: Media) => MediaActionGroup[]
  onMediaChanged?: () => void
  hideMenu?: boolean
}

/**
 * Emby 列表视图的整行卡片：缩略图在左，标题 / 年份 / 时长 / 评分 / 集数在右。
 *
 * 性能约定：**不开 backdrop-filter**（列表可能有上百行，离屏模糊成本随行数线性增长）。
 * 用半透明填充 + 1px 高光描边 + 分层阴影表达玻璃质感。
 */
export const MediaCardRow = memo(function MediaCardRow({
  media,
  progress,
  count,
  rating,
  linkTo,
  linkState,
  onClick,
  actions,
  renderActions,
  showLibrary,
  actionGroups,
  onMediaChanged,
  hideMenu,
}: MediaCardRowProps) {
  const href = linkTo ?? `/media/${media.id}`
  const displayRating = rating ?? media.rating
  const versionCount = media.versions?.length ?? 0
  const libraryName = media.display_library_name || media.library_name
  const cardTitle = displayMediaTitle(media)
  const actionContent = actions ?? renderActions?.(media)
  const menu = hideMenu ? null : (
    <MediaActionMenu
      media={media}
      extraGroups={actionGroups?.(media)}
      onChanged={onMediaChanged}
      compact
    />
  )
  const overlayContent = actionContent || menu ? (
    <>
      {actionContent}
      {menu}
    </>
  ) : null
  const thumbSrc = imageURL(media.backdrop_url || media.poster_url, media.updated_at, ARTWORK.posterCard)
  const duration = formatDuration(media.duration_sec)

  const row = (
    <div className="glass-flat group/card relative flex h-full items-center gap-3 rounded-glass-lg p-2 transition-all duration-250 ease-apple hover:-translate-y-0.5 hover:shadow-card-hover sm:gap-4 sm:p-2.5">
      <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-glass-sm bg-[var(--app-panel-soft)] sm:w-40">
        {media.poster_url || media.backdrop_url ? (
          <img
            src={thumbSrc}
            alt={cardTitle}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--app-muted)]">
            <Film size={20} className="stroke-[1.5]" />
          </div>
        )}
        {progress !== undefined && progress > 0 && progress < 1 && (
          <div className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/30">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-[14px] font-semibold text-[var(--app-text)] transition-colors duration-200 group-hover/card:text-[var(--app-brand-text)] sm:text-[15px]">
          {cardTitle}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--app-muted)]">
          <span>{media.year > 0 ? media.year : '—'}</span>
          {duration ? (
            <>
              <span className="h-1 w-1 rounded-full bg-[var(--app-border-strong)]" aria-hidden />
              <span>{duration}</span>
            </>
          ) : null}
          {displayRating > 0 ? (
            <>
              <span className="h-1 w-1 rounded-full bg-[var(--app-border-strong)]" aria-hidden />
              <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--app-warning-text)]">
                <Star size={10} fill="currentColor" />
                {displayRating.toFixed(1)}
              </span>
            </>
          ) : null}
          {(count !== undefined && count > 1) || (count === undefined && versionCount > 1) ? (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-subtle)]">
              <Layers size={9} className="shrink-0" />
              {count !== undefined && count > 1 ? `${count} 集` : `${versionCount} 版本`}
            </span>
          ) : null}
          {media.video_codec ? (
            <span className="hidden rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--app-subtle)] sm:inline-block">
              {media.video_codec}
            </span>
          ) : null}
        </div>
        {showLibrary && libraryName ? (
          <p title={libraryName} className="truncate text-[11px] text-[var(--app-muted)]">
            {libraryName}
          </p>
        ) : null}
      </div>
    </div>
  )

  if (onClick) {
    return (
      <div className="group relative block h-full w-full">
        <button type="button" onClick={onClick} className="block h-full w-full text-left">
          {row}
        </button>
        {overlayContent ? <div className={ACTION_OVERLAY_CLASS}>{overlayContent}</div> : null}
      </div>
    )
  }

  if (overlayContent) {
    return (
      <div className="group relative block h-full">
        <Link to={href} state={linkState} className="block h-full">
          {row}
        </Link>
        <div className={ACTION_OVERLAY_CLASS}>{overlayContent}</div>
      </div>
    )
  }

  return (
    <Link to={href} state={linkState} className="group block h-full">
      {row}
    </Link>
  )
})
