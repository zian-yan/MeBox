import { FileText, Play } from 'lucide-react'
import { Link } from 'react-router-dom'

import { ARTWORK, imageURL } from '../api/client'
import type { Media } from '../types'

type MediaDetailArtworkProps = {
  media: Media
}

/**
 * 详情页顶部剧照：整张图铺满 hero 区域，左侧压暗保证白色标题可读，
 * 底部渐隐到面板底色，和下方正文自然衔接（Emby 详情页的做法）。
 */
export function MediaDetailBackdrop({ media }: MediaDetailArtworkProps) {
  const src = media.backdrop_url || media.poster_url || ''

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {src ? (
        <img
          src={imageURL(src, media.updated_at, ARTWORK.backdropHero)}
          alt=""
          decoding="async"
          {...{ fetchpriority: 'high' }}
          className="h-full w-full object-cover object-center"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="theme-hero-bg h-full w-full" />
      )}

      {/* 左→右压暗：标题、按钮落在左侧时始终可读（对比度按 4.5:1 校准） */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/92 via-black/60 to-black/25" />
      {/* 顶部轻压暗，避免亮剧照与返回按钮/顶栏撞色 */}
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />
      {/* 底部渐隐到面板底色 */}
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--app-panel)] to-transparent" />
    </div>
  )
}

export function MediaDetailPoster({ media }: MediaDetailArtworkProps) {
  return (
    <div className="mx-auto w-36 shrink-0 sm:mx-0 sm:w-44 md:w-52">
      <div className="group relative aspect-[2/3] w-full overflow-hidden rounded-glass-md border border-white/15 bg-[var(--app-poster-shell)] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.85)] transition-transform duration-400 ease-apple hover:scale-[1.02]">
        {media.poster_url ? (
          <img
            src={imageURL(media.poster_url, media.updated_at, ARTWORK.posterDetail)}
            alt={media.title}
            decoding="async"
            {...{ fetchpriority: 'high' }}
            className="h-full w-full object-cover transition-transform duration-500 ease-apple group-hover:scale-[1.04]"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--app-muted)]"
            style={{ background: 'var(--app-poster-empty)' }}
          >
            <FileText size={38} className="stroke-[1.2]" />
            <span className="text-[11px] font-medium">无海报</span>
          </div>
        )}

        <Link
          to={`/play/${media.id}`}
          state={{ from: `/media/${media.id}` }}
          className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          aria-label="播放"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-black shadow-xl transition-transform duration-300 group-hover:scale-105">
            <Play size={22} fill="currentColor" />
          </span>
        </Link>
      </div>
    </div>
  )
}
