import { Link } from 'react-router-dom'
import { Check, Play, Search } from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import { ExternalPlayerButton } from '../components/ExternalPlayerButton'
import { MediaActionMenu } from '../components/MediaActionMenu'
import type { Media } from '../types'
import {
  isTheatricalFeature,
  seasonLabel,
  seriesTitleFromPath,
  THEATRICAL_SEASON,
} from '../utils/groupSeries'
import { formatSize } from './libraryPageModel'
import { formatEpisodeLabel, formatEpisodeNumber } from '../utils/episodeNumber'
import {
  formatResumeClock,
  progressPercent,
  type EpisodeProgress,
} from './mediaDetailResumeModel'

type SeasonGroup = {
  season: number
  episodes: Media[]
}

type LibrarySeriesEpisodesProps = {
  loading: boolean
  selectedEpisodes: SeasonGroup[]
  selectedSeason: number | null
  visibleEpisodes: Media[]
  playbackFrom: string
  /** 每集（按条目 id）的续播进度，用于卡片上的进度条。 */
  progressById?: Map<string, EpisodeProgress>
  isAdmin?: boolean
  onSeasonChange: (season: number) => void
  onManualScrape?: (media: Media) => void
}

export function LibrarySeriesEpisodes({
  loading,
  selectedEpisodes,
  selectedSeason,
  visibleEpisodes,
  playbackFrom,
  progressById,
  isAdmin = false,
  onSeasonChange,
  onManualScrape,
}: LibrarySeriesEpisodesProps) {
  if (loading) {
    return (
      <div className="glass-2 rounded-glass-xl p-6 text-center text-sm text-[var(--app-muted)]">
        正在加载剧集…
      </div>
    )
  }

  const displaySeason = selectedSeason ?? selectedEpisodes[0]?.season ?? 1

  return (
    <>
      {/* 季选择：玻璃 pill，横向可滚（移动端多季不撑破布局） */}
      <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1">
        {selectedEpisodes.map(({ season, episodes }) => {
          const active = selectedSeason === season
          return (
            <button
              key={season}
              type="button"
              onClick={() => onSeasonChange(season)}
              aria-pressed={active}
              className={
                'shrink-0 whitespace-nowrap rounded-full border px-4 py-1.5 text-[13px] font-medium transition-all duration-200 ease-apple active:scale-[0.98] ' +
                (active
                  ? 'border-[var(--app-border-strong)] bg-[var(--app-panel)] text-[var(--app-text)] shadow-sm'
                  : 'border-[var(--app-border)] bg-[var(--app-control-bg)] text-[var(--app-muted)] hover:text-[var(--app-text)]')
              }
            >
              {seasonLabel(season)} · {episodes.length} {season === THEATRICAL_SEASON ? '部' : '集'}
            </button>
          )
        })}
      </div>

      <div>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="font-display text-[17px] font-semibold tracking-tight text-[var(--app-text)]">
            {seasonLabel(displaySeason)}
          </h3>
          <span className="text-[12px] text-[var(--app-muted)]">
            {visibleEpisodes.length} {displaySeason === THEATRICAL_SEASON ? '部' : '集'}
          </span>
        </div>

        <div className="glass-2 overflow-hidden rounded-glass-xl">
          {visibleEpisodes.map((ep) => {
            const mainTitle = episodeMainTitle(ep, visibleEpisodes)
            const episodeLabel = formatEpisodeLabel(ep)
            const versionCount = ep.versions?.length ?? 1
            const progress = progressById?.get(ep.id)
            const durationLabel =
              ep.duration_sec > 0
                ? `${Math.max(1, Math.round(ep.duration_sec / 60))} 分钟`
                : formatSize(ep.size_bytes)
            const meta = [
              formatAirDate(ep.release_date),
              durationLabel,
              versionCount > 1 ? `${versionCount} 个版本` : '',
            ]
              .filter(Boolean)
              .join(' · ')
            const poster = ep.backdrop_url || ep.poster_url

            return (
              <article
                key={ep.id}
                className="group border-b border-[var(--app-border)] transition-colors duration-200 last:border-b-0 hover:bg-[var(--app-hover)]"
              >
                <div className="flex flex-col gap-3 p-3 sm:flex-row sm:gap-4 sm:p-4">
                  <div
                    className="group/thumb relative aspect-video w-full shrink-0 overflow-hidden rounded-glass-sm border border-[var(--app-border)] bg-[var(--app-panel-soft)] sm:w-[220px] lg:w-[260px]"
                    title={mainTitle}
                  >
                    {/* 点击缩略图/标题进入单集详情；播放用悬浮按钮，避免误触直接起播。 */}
                    <Link
                      to={`/media/${ep.id}`}
                      state={{ from: playbackFrom }}
                      className="block h-full w-full"
                      aria-label={`查看 ${mainTitle}`}
                    >
                      {poster ? (
                        <img
                          src={imageURL(poster, ep.updated_at, ARTWORK.backdropStrip)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover/thumb:scale-[1.03]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-2xl font-semibold text-[var(--app-muted)]">
                          {formatEpisodeNumber(ep) || '—'}
                        </div>
                      )}
                    </Link>

                    <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white">
                        <Play size={18} className="fill-white" />
                      </span>
                    </span>

                    {ep.duration_sec > 0 && (
                      <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-20 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-medium leading-none text-white">
                        {Math.floor(ep.duration_sec / 60)} 分钟
                      </span>
                    )}

                    {progress && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1 bg-black/40">
                        <div
                          className="h-full bg-[var(--app-text)]"
                          style={{ width: `${progressPercent(progress)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          {/* 标题本身已用集号兜底时不再重复输出一遍「第 N 集」 */}
                          {episodeLabel && episodeLabel !== mainTitle && (
                            <span className="shrink-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">
                              {episodeLabel}
                            </span>
                          )}
                          <Link
                            to={`/media/${ep.id}`}
                            state={{ from: playbackFrom }}
                            className="truncate text-[15px] font-semibold leading-6 text-[var(--app-text)] transition-colors hover:underline sm:text-[16px]"
                          >
                            {mainTitle}
                          </Link>
                        </div>
                        {meta && <p className="mt-0.5 text-[12px] text-[var(--app-muted)]">{meta}</p>}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Link
                          to={`/play/${ep.id}`}
                          state={{ from: playbackFrom }}
                          className="btn-primary !px-2.5 !py-1.5 text-[11px]"
                        >
                          <Play size={12} />
                          播放
                        </Link>
                        {progress?.completed && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-muted)]">
                            <Check size={13} />
                            已看完
                          </span>
                        )}
                        {isAdmin && onManualScrape && isTheatricalFeature(ep) && (
                          <button
                            type="button"
                            onClick={() => onManualScrape(ep)}
                            className="btn-outline !px-2 !py-1.5 text-[11px]"
                            title="手动匹配剧场版"
                          >
                            <Search size={12} />
                            匹配
                          </button>
                        )}
                        <ExternalPlayerButton mediaId={ep.id} label="外部" compact />
                        {/* 与海报卡片共用同一套操作项，保证单集在不同列表里的选项一致。 */}
                        <MediaActionMenu media={ep} compact />
                      </div>
                    </div>

                    {ep.overview?.trim() && (
                      <p
                        className="line-clamp-2 max-w-4xl text-[12px] leading-5 text-[var(--app-muted)]"
                        title={ep.overview}
                      >
                        {ep.overview}
                      </p>
                    )}

                    {progress && !progress.completed && (
                      <div className="mt-0.5 flex items-center gap-2" title={progressTitle(progress)}>
                        <div className="h-1 w-24 overflow-hidden rounded-full bg-[var(--app-control-bg)]">
                          <div
                            className="h-full rounded-full bg-[var(--app-text)]"
                            style={{ width: `${progressPercent(progress)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-[var(--app-muted)]">
                          看到 {formatResumeClock(progress.positionMs)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </>
  )
}

function progressTitle(progress: EpisodeProgress): string {
  if (progress.completed) return '已看完'
  const position = formatResumeClock(progress.positionMs)
  const duration = formatResumeClock(progress.durationMs)
  return duration ? `看到 ${position} / ${duration}` : `看到 ${position}`
}

function episodeMainTitle(ep: Media, siblings: Media[]): string {
  let mainTitle = ''
  const epTitle = ep.episode_title?.trim()
  if (epTitle && !looksLikeSeriesTitle(ep, epTitle, siblings)) {
    mainTitle = epTitle
  } else {
    const mediaTitle = ep.title?.trim()
    if (mediaTitle && !looksLikeSeriesTitle(ep, mediaTitle, siblings)) {
      mainTitle = mediaTitle
    }
  }

  // 集号单独展示，标题里重复的「第 11 集 / ep 11」前缀要剥掉。
  const episodeNumber = formatEpisodeNumber(ep)
  if (mainTitle && episodeNumber) {
    const escaped = episodeNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const prefixRegex = new RegExp(
      `^(第\\s*0*${escaped}\\s*集|ep?\\.?\\s*0*${escaped}\\b)\\s*[·:：\\-–—]?\\s*`,
      'i',
    )
    mainTitle = mainTitle.replace(prefixRegex, '').trim()
  }
  // 标题缺失时不写「未命名」，直接用集号兜底（第 12 集），避免占位名污染列表。
  return mainTitle || formatEpisodeLabel(ep)
}

function formatAirDate(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function looksLikeSeriesTitle(ep: Media, title: string, siblings: Media[]): boolean {
  const normalized = normalizeEpisodeTitle(title)
  if (!normalized) return true
  if (ep.original_name && normalizeEpisodeTitle(ep.original_name) === normalized) return true
  const pathTitle = seriesTitleFromPath(ep.path)
  if (pathTitle && normalizeEpisodeTitle(pathTitle) === normalized) return true

  const siblingTitles = new Set(
    siblings
      .map((item) => normalizeEpisodeTitle(item.title))
      .filter(Boolean),
  )
  return siblingTitles.size === 1 && siblingTitles.has(normalized) && siblings.length > 1
}

function normalizeEpisodeTitle(value?: string): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\s*\((?:19|20)\d{2}\)\s*/g, ' ')
    .replace(/\s*\{(?:tmdb|tmdbid|douban|bangumi|bgm|thetvdb|tvdb)[\s:=#-]*[a-z0-9_-]+\}\s*/g, ' ')
    .replace(/[\s._-]+/g, ' ')
    .trim()
}
