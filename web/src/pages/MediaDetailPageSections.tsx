import { ArrowLeft, Heart, Layers, Play, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'

import { PageBackButton } from '../components/PageBackButton'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton, TextSkeleton } from '../components/ui/Skeleton'
import { Tabs } from '../components/ui/Tabs'

import { ExternalPlayerButton } from '../components/ExternalPlayerButton'
import { ManualScrapeDialog } from '../components/ManualScrapeDialog'
import { MetadataEditDialog } from '../components/MetadataEditDialog'
import type { Media } from '../types'
import { mediaLibraryTarget } from '../utils/mediaNavigation'
import { formatEpisodeLabel } from '../utils/episodeNumber'
import { isDirectStreamMedia } from './playerPageModel'
import { canContinuePlaying, continueButtonLabel, type MediaDetailResume } from './mediaDetailResumeModel'
import { MediaDetailBackdrop, MediaDetailPoster } from './MediaDetailArtwork'
import { MediaDetailMetadata } from './MediaDetailMetadata'
import { mediaDetailScrapeMediaType } from './MediaDetailPageModel'

export type MediaDetailTab = 'overview' | 'episodes' | 'info'

interface MediaDetailPlaybackActionsProps {
  media: Media
  favourite: boolean
  onToggleFavourite: () => void
  playTargetId?: string
  resume?: MediaDetailResume | null
}

interface MediaDetailMainContentProps extends MediaDetailPlaybackActionsProps {
  onBack: () => void
}

interface MediaDetailDialogsProps {
  media: Media
  manualScrapeOpen: boolean
  metadataEditOpen: boolean
  scrapeEpisodeArtwork: boolean
  onManualScrapeClose: () => void
  onMetadataEditClose: () => void
  onManualScrapeApplied: () => void
  onMetadataSaved: (media: Media) => void | Promise<void>
}

interface MediaDetailManualScrapeDialogProps {
  open: boolean
  media: Media
  episodeArtwork: boolean
  onClose: () => void
  onApplied: () => void
}

export function MediaDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-[460px] w-full rounded-glass-xl sm:h-[500px]" />
      <div className="space-y-3 px-5 sm:px-10">
        <Skeleton className="h-10 w-56 rounded-full" />
        <TextSkeleton lines={4} />
      </div>
    </div>
  )
}

export function MediaDetailMissing() {
  return (
    <div className="space-y-4 py-12">
      <PageBackButton label="返回上一页" className="mx-auto" />
      <EmptyState title="媒体资源已被移除或不存在" />
    </div>
  )
}

export function MediaDetailBackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-black/45 px-4 text-[13px] font-medium text-white transition-all duration-200 ease-apple hover:bg-black/65 active:scale-[0.97]"
    >
      <ArrowLeft size={15} />
      <span>返回</span>
    </button>
  )
}

export function MediaDetailPlaybackActions({
  media,
  favourite,
  onToggleFavourite,
  playTargetId,
  resume,
}: MediaDetailPlaybackActionsProps) {
  // 代表条目可能是 OVA/特别篇：有续播记录时优先打开历史命中的那一集（或那集的
  // 其它版本），并直接把「看到第几秒」写在按钮上。播放器仍会自己读 /resume。
  const resumeTarget = resume && canContinuePlaying(resume) ? resume : null
  const targetId = resumeTarget?.mediaId || media.id || playTargetId || ''
  return (
    <div className="no-scrollbar -mx-5 flex items-center gap-2.5 overflow-x-auto px-5 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      <Link
        to={`/play/${targetId}`}
        state={{ from: `/media/${media.id}` }}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-6 text-sm font-semibold text-[#0a0a0b] shadow-[0_10px_30px_-12px_rgba(255,255,255,0.55)] transition-all duration-300 ease-apple hover:scale-[1.02] hover:bg-white active:scale-[0.98]"
      >
        <Play size={16} fill="currentColor" />
        <span>{resumeTarget ? continueButtonLabel(resumeTarget) : '立即播放'}</span>
      </Link>

      {resumeTarget && (
        <Link
          to={`/play/${resumeTarget.mediaId}?restart=1`}
          state={{ from: `/media/${media.id}` }}
          className="btn-glass h-11 shrink-0 px-4 text-sm"
          title="忽略续播进度，从 0 开始播放"
        >
          <span>从头播放</span>
        </Link>
      )}

      {!isDirectStreamMedia(media) && (
        <Link
          to={`/play/${targetId}?mode=hls`}
          state={{ from: `/media/${media.id}` }}
          className="btn-glass h-11 shrink-0 px-5"
          title="由服务端转码为 HLS 播放，兼容性最好"
        >
          <RefreshCw size={14} />
          <span>转码播放</span>
        </Link>
      )}

      <ExternalPlayerButton mediaId={targetId} tone="onDark" />

      <button
        type="button"
        onClick={onToggleFavourite}
        className={
          'btn-glass h-11 shrink-0 gap-2 px-5 ' +
          (favourite
            ? '!border-red-300/40 !bg-red-500/25 !text-red-100 hover:!bg-red-500/35'
            : '')
        }
      >
        <Heart size={14} fill={favourite ? 'currentColor' : 'none'} />
        <span>{favourite ? '已收藏' : '加入收藏'}</span>
      </button>
    </div>
  )
}

/**
 * 详情页 Hero：剧照铺底 → 返回按钮 → 海报 + 标题/元信息/操作按钮。
 * 排版参考 Emby：海报靠左，信息与按钮在右，整体压在大图上。
 */
export function MediaDetailMainContent({
  media,
  onBack,
  favourite,
  playTargetId,
  resume,
  onToggleFavourite,
}: MediaDetailMainContentProps) {
  return (
    <div className="relative z-0 flex min-h-[460px] flex-col justify-between overflow-hidden bg-[#0a0a0b] sm:min-h-[500px]">
      <MediaDetailBackdrop media={media} />

      <div className="relative z-10 px-5 pt-5 sm:px-8 sm:pt-7">
        <MediaDetailBackButton onBack={onBack} />
      </div>

      <div className="relative z-10 flex flex-col gap-6 px-5 pb-8 pt-6 sm:flex-row sm:items-end sm:gap-8 sm:px-10 sm:pb-9">
        <MediaDetailPoster media={media} />

        <div className="min-w-0 flex-1 space-y-5 pb-1">
          <MediaDetailMetadata media={media} />
          <MediaDetailPlaybackActions
            media={media}
            favourite={favourite}
            onToggleFavourite={onToggleFavourite}
            playTargetId={playTargetId}
            resume={resume}
          />
        </div>
      </div>
    </div>
  )
}

/** 概览 / 剧集 / 媒体信息 页签（玻璃胶囊页签，键盘左右方向键切换）。 */
export function MediaDetailTabBar({
  tab,
  showEpisodes,
  onChange,
}: {
  tab: MediaDetailTab
  showEpisodes: boolean
  onChange: (tab: MediaDetailTab) => void
}) {
  const items: Array<{ id: MediaDetailTab; label: string }> = [
    { id: 'overview', label: '概览' },
    ...(showEpisodes ? [{ id: 'episodes' as const, label: '剧集' }] : []),
    { id: 'info', label: '媒体信息' },
  ]

  return <Tabs items={items} value={tab} onChange={onChange} ariaLabel="详情页签" />
}

/**
 * 单集详情页的「所属剧集」入口。
 *
 * 单集页面不再内嵌整剧剧集列表（同一集会同时出现在自己的信息和列表里），
 * 改为一条通往库内剧集视图的链接，全剧列表统一在 `/library/:id?series=` 里浏览。
 */
export function MediaDetailSeriesLink({ media }: { media: Media }) {
  const target = mediaLibraryTarget(media)
  if (!target) return null
  const seriesTitle = media.title?.trim()
  const episodeLabel = formatEpisodeLabel(media)
  return (
    <Link
      to={target}
      className="glass-flat group inline-flex max-w-full items-center gap-2 rounded-full py-2 pl-3 pr-4 text-[13px] transition-all duration-200 ease-apple hover:!border-[var(--app-border-strong)] active:scale-[0.99]"
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
        <Layers size={13} />
      </span>
      <span className="shrink-0 font-semibold text-[var(--app-text)]">所属剧集</span>
      {seriesTitle ? (
        <span className="min-w-0 truncate text-[var(--app-subtle)]" title={seriesTitle}>
          {seriesTitle}
        </span>
      ) : null}
      {episodeLabel ? (
        <span className="shrink-0 text-[var(--app-muted)]">· {episodeLabel}</span>
      ) : null}
      <span className="shrink-0 text-[var(--app-muted)] transition-colors group-hover:text-[var(--app-brand-text)]">
        查看全部集数
      </span>
    </Link>
  )
}

export function MediaDetailDialogs({
  media,
  manualScrapeOpen,
  metadataEditOpen,
  scrapeEpisodeArtwork,
  onManualScrapeClose,
  onMetadataEditClose,
  onManualScrapeApplied,
  onMetadataSaved,
}: MediaDetailDialogsProps) {
  return (
    <>
      <MediaDetailManualScrapeDialog
        open={manualScrapeOpen}
        media={media}
        onClose={onManualScrapeClose}
        onApplied={onManualScrapeApplied}
        episodeArtwork={scrapeEpisodeArtwork}
      />
      <MetadataEditDialog
        open={metadataEditOpen}
        media={media}
        onClose={onMetadataEditClose}
        onSaved={onMetadataSaved}
      />
    </>
  )
}

function MediaDetailManualScrapeDialog({
  open,
  media,
  episodeArtwork,
  onClose,
  onApplied,
}: MediaDetailManualScrapeDialogProps) {
  return (
    <ManualScrapeDialog
      open={open}
      media={media}
      defaultQuery={media.title}
      mediaType={mediaDetailScrapeMediaType(media)}
      scopeLabel={media.title}
      episodeArtwork={episodeArtwork}
      onClose={onClose}
      onApplied={onApplied}
    />
  )
}
