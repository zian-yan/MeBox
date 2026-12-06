import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Film, Play, Layers, Star } from 'lucide-react'
import { ARTWORK, imageURL } from '../api/client'
import type { Media } from '../types'
import type { MediaDensity } from '../utils/mediaDensity'
import { formatDuration } from '../pages/libraryPageModel'
import { displayMediaTitle } from '../utils/episodeNumber'
import { MediaActionMenu, type MediaActionGroup } from './MediaActionMenu'
import { MediaCardRow } from './MediaCardRow'

const ACTION_OVERLAY_CLASS =
  'absolute right-2 top-2 z-20 flex flex-wrap justify-end gap-1 opacity-100 transition-opacity sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:focus-within:pointer-events-auto sm:focus-within:opacity-100'

// memo：父级状态变化（如轮播切图、其它卡片操作）不再级联重渲染所有卡片。
// 注意 actions/renderActions 必须引用稳定（用 renderActions 传函数）memo 才生效。
export const MediaCard = memo(function MediaCard({
  media, progress, count, rating, linkTo, linkState, onClick, actions, renderActions, compact, showLibrary, variant = 'default', density = 'poster',
  actionGroups, onMediaChanged, hideMenu,
}: {
  media: Media
  progress?: number
  count?: number
  rating?: number
  linkTo?: string
  linkState?: { from?: string }
  onClick?: () => void
  actions?: ReactNode
  renderActions?: (media: Media) => ReactNode
  compact?: boolean
  showLibrary?: boolean
  /** 页面追加到统一菜单里的动作（如管理员的刮削/删除）。 */
  actionGroups?: (media: Media) => MediaActionGroup[]
  /** 菜单内操作完成后的回调，宿主页面据此刷新列表。 */
  onMediaChanged?: () => void
  /** 某些只读场景（如播放器内推荐位）可关闭菜单。 */
  hideMenu?: boolean
  /**
   * 'shelf'：媒体库/首页货架的「海报墙」形态 —— 无背板、小圆角、悬停压暗 +
   * 中央播放钮、卡下只有片名与年份。默认形态保留给其它页面，避免回归。
   */
  variant?: 'default' | 'shelf'
  /** Emby 视图密度；默认 'poster'，现有调用方行为不变。列表密度委托给 MediaCardRow。 */
  density?: MediaDensity
}) {
  const ref = useRef<HTMLDivElement>(null)
  const isShelf = variant === 'shelf'
  const isCompactDensity = density === 'compact'
  const href = linkTo ?? `/media/${media.id}`
  const [posterFit, setPosterFit] = useState<'cover' | 'contain'>('cover')
  // 固定档位而不是在调用点拼尺寸：紧凑布局与普通卡片共用同一份缩略图缓存。
  const posterSrc = imageURL(media.poster_url, media.updated_at, ARTWORK.posterCard)
  const blurredPosterSrc = imageURL(media.poster_url, media.updated_at, ARTWORK.posterTiny)
  const displayRating = rating ?? media.rating
  const versionCount = media.versions?.length ?? 0
  const libraryName = media.display_library_name || media.library_name
  const cardTitle = displayMediaTitle(media)
  const duration = formatDuration(media.duration_sec)
  // renderActions 延迟到卡片自身渲染时才调用，保证 memo 生效
  const actionContent = actions ?? renderActions?.(media)
  // 统一操作菜单在所有卡片形态里都排在最后，位置与样式一致。
  const menu = hideMenu ? null : (
    <MediaActionMenu
      media={media}
      extraGroups={actionGroups?.(media)}
      onChanged={onMediaChanged}
      compact={isShelf || isCompactDensity}
    />
  )
  const overlayContent = actionContent || menu ? (
    <>
      {actionContent}
      {menu}
    </>
  ) : null

  useEffect(() => {
    setPosterFit('cover')
  }, [media.poster_url, media.updated_at])

  // 列表密度：整行卡片（缩略图左 + 信息右）。放在 hooks 之后返回，保证 hook 顺序稳定。
  if (density === 'list') {
    return (
      <MediaCardRow
        media={media}
        progress={progress}
        count={count}
        rating={rating}
        linkTo={linkTo}
        linkState={linkState}
        onClick={onClick}
        actions={actions}
        renderActions={renderActions}
        showLibrary={showLibrary}
        actionGroups={actionGroups}
        onMediaChanged={onMediaChanged}
        hideMenu={hideMenu}
      />
    )
  }

  const card = (
    <div ref={ref} className="group/card relative flex h-full flex-col">
      {/* Poster：无重边框、无卡片底板，图片本身即卡片（Abyss / Apple TV 语言） */}
      <div className={isShelf
        ? 'relative aspect-[2/3] w-full shrink-0 overflow-hidden rounded-glass-xs bg-[var(--app-panel-soft)]'
        : 'relative aspect-[2/3] w-full shrink-0 overflow-hidden rounded-glass-md bg-[var(--app-panel-soft)] shadow-[0_2px_12px_-6px_rgba(0,0,0,0.45)] transition-all duration-400 ease-apple group-hover/card:-translate-y-1 group-hover/card:shadow-[0_20px_44px_-16px_rgba(0,0,0,0.65)]'}>
        {media.poster_url ? (
          <>
            {posterFit === 'contain' && (
              <img
                src={blurredPosterSrc}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-25 blur-xl"
                referrerPolicy="no-referrer"
              />
            )}
            <img
              src={posterSrc}
              alt={cardTitle}
              loading="lazy"
              decoding="async"
              onLoad={(event) => {
                const img = event.currentTarget
                setPosterFit(img.naturalWidth > img.naturalHeight ? 'contain' : 'cover')
              }}
              className={
                'relative block h-full w-full object-center ' +
                (isShelf ? '' : 'transition-transform duration-600 ease-apple group-hover/card:scale-[1.06] ') +
                (posterFit === 'contain' ? 'object-contain p-1.5' : 'object-cover')
              }
              referrerPolicy="no-referrer"
            />
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--app-panel-soft)] text-[var(--app-muted)]">
            <Film size={28} className="stroke-[1.5]" />
            <span className="text-[10px] font-medium uppercase tracking-wide">No Poster</span>
          </div>
        )}

        {/* Rating Badge：海报墙形态不压角标，保持封面完整。
            角标数量随卡片数线性增长，因此用不透明深色胶囊而非 backdrop-blur
            （离屏模糊在长列表里会明显拖慢滚动）。 */}
        {!isShelf && displayRating > 0 && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            <Star size={9} fill="currentColor" className="shrink-0 text-amber-300" />
            <span>{displayRating.toFixed(1)}</span>
          </span>
        )}
        {media.availability_state === 'missing' && (
          <span className="absolute left-2 top-2 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
            文件失联
          </span>
        )}

        {/* 悬停：压暗 + 中央播放钮（海报墙为圆角方形，其余为圆形） */}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-300 group-hover/card:opacity-100 ${
            isShelf ? 'group-hover/card:bg-black/45' : 'group-hover/card:bg-black/25'
          }`}
        >
          <span
            className={
              isShelf
                ? 'flex h-11 w-14 items-center justify-center rounded-[10px] border border-white/25 bg-black/55 text-white'
                : 'flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white'
            }
          >
            <Play size={isShelf ? 16 : 14} fill="currentColor" />
          </span>
        </div>

        {/* Progress Bar overlay */}
        {progress !== undefined && progress > 0 && progress < 1 && (
          <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Metadata：文字直接落在页面底色上，不再套一层卡片壳 */}
      <div className={isShelf ? 'mt-1.5' : compact || isCompactDensity ? 'mt-1.5 space-y-0.5' : 'mt-2 space-y-1'}>
        <p
          className={`font-medium text-[var(--app-text)] transition-colors duration-200 ${
            isShelf
              ? 'truncate text-[13px] leading-snug'
              : compact || isCompactDensity
                ? 'truncate text-[12.5px]'
                : 'line-clamp-2 text-[13px] leading-snug sm:line-clamp-2'
          }`}
        >
          {media.title}
        </p>
        {isShelf ? (
          <p className="mt-0.5 truncate text-[11.5px] text-[var(--app-muted)]">
            {media.year > 0 ? media.year : '—'}
          </p>
        ) : null}
        {!isShelf && showLibrary && libraryName && (
          <p title={libraryName} className="truncate text-[11px] text-[var(--app-muted)]">
            {libraryName}
          </p>
        )}
        {/* 单行、不折行：年份可截断，徽标永不压缩。折行会让同一行里各卡片的
            徽标落位高低不一，看起来就是「错位」，所以宁可极窄屏上截断年份。
            min-h 统一行高，避免有/无徽标的卡片年份基线差几像素。
            海报墙形态已在上一行独立输出年份，不再渲染这一行徽标。 */}
        {!isShelf && (
          <div className="flex min-h-[18px] items-center gap-x-2 text-[11px] text-[var(--app-muted)]">
            <span className="truncate">
              {media.year > 0 ? media.year : '—'}
              {duration ? ` · ${duration}` : ''}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1">
              {/* 集数/版本数徽标：放在海报下方的信息行而不是压在画面上。海报底部通常
                  自带片名，角标会盖住它（Game of Thrones / Breaking Bad 都很明显）。 */}
              {(count !== undefined && count > 1) || (count === undefined && versionCount > 1) ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-subtle)]">
                  <Layers size={9} className="shrink-0" />
                  <span>{count !== undefined && count > 1 ? `${count} 集` : `${versionCount} 版本`}</span>
                </span>
              ) : null}
              {/* 编码格式在小卡片上没有信息价值，手机上直接隐藏，避免挤掉集数徽标。 */}
              {media.video_codec && (
                <span className="hidden whitespace-nowrap rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-subtle)] sm:inline-block">
                  {media.video_codec.toUpperCase()}
                </span>
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  )

  if (onClick) {
    return (
      <div className="group relative block h-full w-full">
        <button type="button" onClick={onClick} className="block h-full w-full text-left">
          {card}
        </button>
        {overlayContent && <div className={ACTION_OVERLAY_CLASS}>{overlayContent}</div>}
      </div>
    )
  }

  if (overlayContent) {
    return (
      <div className="group relative block h-full">
        <Link to={href} state={linkState} className="block h-full">
          {card}
        </Link>
        <div className={ACTION_OVERLAY_CLASS}>{overlayContent}</div>
      </div>
    )
  }

  return (
    <Link to={href} state={linkState} className="group block h-full">
      {card}
    </Link>
  )
})
