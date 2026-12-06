import { isRemoteEmbyID } from '../utils/remoteEmby'
import { Link } from 'react-router-dom'
import { ArrowLeft, Database, FileText, Film, Pencil, Play, Search, Sparkles, Star, Trash2 } from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import { ExternalPlayerButton } from '../components/ExternalPlayerButton'
import { MediaFavouriteButton } from '../components/MediaFavouriteButton'
import { Button } from '../components/ui/Button'
import type { Media } from '../types'
import { isTheatricalFeature, seriesTitle, type SeriesCard } from '../utils/groupSeries'
import { episodeNumberValue } from '../utils/episodeNumber'
import { canContinuePlaying, continueButtonLabel, type MediaDetailResume } from './mediaDetailResumeModel'

type LibrarySeriesDetailHeaderProps = {
  series: SeriesCard
  allEpisodes: Media[]
  resume: MediaDetailResume | null
  playbackFrom: string
  isAdmin: boolean
  canFavorite: boolean
  favourite: boolean
  favouriteBusy: boolean
  onToggleFavourite: () => void
  seriesToolBusy: string
  onBack: () => void
  onSmartScrape: () => void
  onManualScrape: () => void
  onMetadataEdit: () => void
  onProbe: () => void
  onNFO: () => void
  onDelete: () => void
}

/**
 * 剧集聚合页 Hero（Emby 剧集页版式）：
 * 背景图压暗 → 返回按钮 → 海报靠左 + 标题/集数/评分/简介/操作在右。
 * 管理面板改为玻璃内容面板，与详情页的「封面压字」体系一致。
 */
export function LibrarySeriesDetailHeader({
  series,
  allEpisodes,
  resume,
  playbackFrom,
  isAdmin,
  canFavorite,
  favourite,
  favouriteBusy,
  onToggleFavourite,
  seriesToolBusy,
  onBack,
  onSmartScrape,
  onManualScrape,
  onMetadataEdit,
  onProbe,
  onNFO,
  onDelete,
}: LibrarySeriesDetailHeaderProps) {
  const tvEpisodes = allEpisodes.filter((media) => !isTheatricalFeature(media))
  const theatricalCount = allEpisodes.length - tvEpisodes.length
  const firstEpisode = firstPlayableEpisode(tvEpisodes)
  // 看过的剧先给「继续播放 · 第N集 · mm:ss」，指向真正看的那一集；
  // 没有可用进度时保持原来的「从第一集开始播放」。
  const resumeTarget = resume && canContinuePlaying(resume) ? resume : null
  const backdrop = series.rep.backdrop_url || series.rep.poster_url
  const rating = series.rep.rating ?? 0
  const year = series.rep.year ?? 0

  return (
    <div className="relative z-0 flex min-h-[420px] flex-col justify-between overflow-hidden rounded-glass-xl bg-[#0a0a0b] sm:min-h-[460px]">
      {backdrop ? (
        <img
          src={imageURL(backdrop, series.rep.updated_at, ARTWORK.backdropStrip)}
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
          referrerPolicy="no-referrer"
        />
      ) : null}
      {/* 压暗 + 底部渐隐：保证压字可读 */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/35" aria-hidden />

      <div className="relative z-10 px-5 pt-5 sm:px-8 sm:pt-7">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-black/40 px-4 text-[13px] font-medium text-white transition-all duration-200 ease-apple hover:bg-black/60 active:scale-[0.97]"
        >
          <ArrowLeft size={15} />
          <span>返回列表</span>
        </button>
      </div>

      <div className="relative z-10 flex flex-col gap-6 px-5 pb-8 pt-6 sm:flex-row sm:items-end sm:gap-8 sm:px-10 sm:pb-9">
        <div className="w-36 shrink-0 overflow-hidden rounded-glass-md bg-[var(--app-panel-soft)] shadow-hero sm:w-44">
          {series.rep.poster_url ? (
            <img
              src={imageURL(series.rep.poster_url, series.rep.updated_at, ARTWORK.posterDetail)}
              alt={series.rep.title}
              loading="lazy"
              decoding="async"
              className="aspect-[2/3] w-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex aspect-[2/3] items-center justify-center text-white/60">
              <Film size={40} />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-4 pb-1">
          <div className="space-y-2">
            <h2 className="font-display text-[28px] font-semibold leading-[1.08] tracking-[-0.03em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:text-4xl">
              {seriesTitle(series.rep)}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-white/80">
              {rating > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                  <Star size={12} fill="currentColor" />
                  {rating.toFixed(1)}
                </span>
              )}
              {year > 0 && (
                <span className="inline-flex items-center gap-2.5">
                  <span className="h-1 w-1 rounded-full bg-white/35" />
                  {year} 年
                </span>
              )}
              <span className="inline-flex items-center gap-2.5">
                <span className="h-1 w-1 rounded-full bg-white/35" />
                共 {tvEpisodes.length} 集{theatricalCount > 0 ? ` · ${theatricalCount} 部剧场版` : ''}
              </span>
            </div>
          </div>

          <p className="line-clamp-4 max-w-4xl text-sm leading-relaxed text-white/80">
            {/* 剧集合集用整剧简介；series_overview 缺失时才退回条目简介。 */}
            {series.rep.series_overview?.trim() || series.rep.overview || '暂无简介'}
          </p>

          <div className="flex flex-wrap gap-2">
            {resumeTarget ? (
              <>
                <Link
                  to={`/play/${resumeTarget.mediaId}`}
                  state={{ from: playbackFrom }}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-6 text-sm font-semibold text-[#0a0a0b] shadow-[0_10px_30px_-12px_rgba(255,255,255,0.55)] transition-all duration-300 ease-apple hover:scale-[1.02] hover:bg-white active:scale-[0.98]"
                >
                  <Play size={16} fill="currentColor" />
                  {continueButtonLabel(resumeTarget)}
                </Link>
                <Link
                  to={`/play/${resumeTarget.mediaId}?restart=1`}
                  state={{ from: playbackFrom }}
                  className="btn-glass h-11 px-4"
                  title="忽略续播进度，从 0 开始播放"
                >
                  从头播放
                </Link>
                <ExternalPlayerButton mediaId={resumeTarget.mediaId} label="外部播放器播放" tone="onDark" />
              </>
            ) : (
              firstEpisode && (
                <>
                  <Link
                    to={`/play/${firstEpisode.id}`}
                    state={{ from: playbackFrom }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-6 text-sm font-semibold text-[#0a0a0b] shadow-[0_10px_30px_-12px_rgba(255,255,255,0.55)] transition-all duration-300 ease-apple hover:scale-[1.02] hover:bg-white active:scale-[0.98]"
                  >
                    <Play size={16} fill="currentColor" />
                    从第一集开始播放
                  </Link>
                  <ExternalPlayerButton mediaId={firstEpisode.id} label="外部播放器播放" tone="onDark" />
                </>
              )
            )}
            {canFavorite && (
              <MediaFavouriteButton
                favourite={favourite}
                disabled={favouriteBusy}
                onToggle={onToggleFavourite}
                className="btn-glass h-11"
              />
            )}
          </div>

          {isAdmin && allEpisodes.length > 0 && !isRemoteEmbyID(series.rep.id) && (
            <div className="glass-2 rounded-glass-lg p-4">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--app-muted)]">
                系统后台高级控制面板
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onSmartScrape}
                  disabled={!!seriesToolBusy}
                  icon={<Sparkles size={13} className="text-[var(--app-brand-text)]" />}
                >
                  {seriesToolBusy === 'scrape' ? '刮削中…' : '整剧智能刮削'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onManualScrape}
                  disabled={!!seriesToolBusy}
                  icon={<Search size={13} className="text-[var(--app-brand-text)]" />}
                >
                  {theatricalCount > 0 ? '手动匹配 TV 版' : '手动匹配整剧'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onMetadataEdit}
                  disabled={!!seriesToolBusy}
                  icon={<Pencil size={13} />}
                >
                  编辑元数据
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onProbe}
                  disabled={!!seriesToolBusy}
                  icon={<Database size={13} />}
                >
                  {seriesToolBusy === 'probe' ? '探测中…' : '探测媒体轨'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onNFO}
                  disabled={!!seriesToolBusy}
                  icon={<FileText size={13} />}
                >
                  {seriesToolBusy === 'nfo' ? '写出中…' : '写出本地 NFO'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onDelete}
                  disabled={!!seriesToolBusy}
                  icon={<Trash2 size={13} />}
                  className="!text-[var(--app-danger-text)]"
                >
                  {seriesToolBusy === 'delete' ? '处理中…' : '删除'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function firstPlayableEpisode(episodes: Media[]): Media | null {
  const sorted = [...episodes]
  sorted.sort((a, b) =>
    (a.season_num || 0) - (b.season_num || 0)
    || episodeNumberValue(a) - episodeNumberValue(b),
  )
  return sorted[0] ?? null
}
