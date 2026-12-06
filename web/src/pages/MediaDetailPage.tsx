import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { MediaVersionSwitcher } from '../components/MediaVersionSwitcher'
import { useAuthStore } from '../stores/auth'
import { LibrarySeriesEpisodes } from './LibrarySeriesEpisodes'
import { MediaDetailAdminPanel } from './MediaDetailAdminPanel'
import { MediaDetailMediaInfo, MediaDetailOverview } from './MediaDetailMetadata'
import { MediaDetailPeople } from './MediaDetailPeople'
import {
  MediaDetailDialogs,
  MediaDetailLoading,
  MediaDetailMainContent,
  MediaDetailMissing,
  MediaDetailSeriesLink,
  MediaDetailTabBar,
  type MediaDetailTab,
} from './MediaDetailPageSections'
import { useMediaDetailPageState } from './useMediaDetailPageState'

export function MediaDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const role = useAuthStore((s) => s.user?.role)
  const detail = useMediaDetailPageState({ id, navigate })
  const [tab, setTab] = useState<MediaDetailTab>('overview')

  // 切换到另一部影片时回到「概览」，避免停留在上一部的剧集页签。
  useEffect(() => {
    setTab('overview')
  }, [id])

  if (detail.loading) return <MediaDetailLoading />
  if (!detail.media) return <MediaDetailMissing />
  const media = detail.media
  const isAdmin = role === 'admin'
  // 单集详情页没有「剧集」页签：页面只解释这一集，整剧列表回到库内剧集视图。
  const showEpisodes = detail.showEpisodeList
  const activeTab: MediaDetailTab = tab === 'episodes' && !showEpisodes ? 'overview' : tab

  return (
    <div className="glass-2 relative overflow-hidden rounded-glass-xl">
      {/* Hero：剧照 + 海报 + 标题/操作 */}
      <MediaDetailMainContent
        media={media}
        onBack={detail.goBack}
        favourite={detail.favourite}
        playTargetId={media.id || detail.firstPlayableEpisode?.id}
        resume={detail.resume}
        onToggleFavourite={detail.toggleFavourite}
      />

      {/* 概览 / 剧集 / 媒体信息 */}
      <div className="relative z-10 px-5 pb-10 sm:px-10">
        <MediaDetailTabBar tab={activeTab} showEpisodes={showEpisodes} onChange={setTab} />

        <div className="pt-6">
          {activeTab === 'overview' && (
            <div className="space-y-8">
              {detail.isSingleEpisode ? <MediaDetailSeriesLink media={media} /> : null}
              <MediaDetailOverview media={media} />
              <MediaDetailPeople people={media.people} />
              <MediaVersionSwitcher media={media} className="max-w-2xl" />
              {isAdmin && (
                <MediaDetailAdminPanel
                  media={media}
                  scrapeEpisodeArtwork={detail.scrapeEpisodeArtwork}
                  onScrapeEpisodeArtworkChange={detail.setScrapeEpisodeArtwork}
                  onSmartScrape={detail.rescrape}
                  onManualScrape={() => detail.setManualScrapeOpen(true)}
                  onMetadataEdit={() => detail.setMetadataEditOpen(true)}
                  onProbe={detail.reprobe}
                  onExportNFO={detail.exportNFO}
                  onDelete={detail.deleteMedia}
                />
              )}
            </div>
          )}

          {activeTab === 'episodes' && showEpisodes && (
            <LibrarySeriesEpisodes
              loading={detail.loadingEpisodes}
              selectedEpisodes={detail.seasonGroups}
              selectedSeason={detail.selectedSeason}
              visibleEpisodes={detail.visibleEpisodes}
              progressById={detail.episodeProgress}
              playbackFrom={`/media/${media.id}`}
              onSeasonChange={detail.setSelectedSeason}
            />
          )}

          {activeTab === 'info' && <MediaDetailMediaInfo media={media} />}
        </div>
      </div>

      <MediaDetailDialogs
        media={media}
        manualScrapeOpen={detail.manualScrapeOpen}
        metadataEditOpen={detail.metadataEditOpen}
        scrapeEpisodeArtwork={detail.scrapeEpisodeArtwork}
        onManualScrapeClose={() => detail.setManualScrapeOpen(false)}
        onMetadataEditClose={() => detail.setMetadataEditOpen(false)}
        onManualScrapeApplied={detail.refresh}
        onMetadataSaved={detail.handleMetadataSaved}
      />
    </div>
  )
}
