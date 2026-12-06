import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ListMusic, X } from 'lucide-react'
import toast from 'react-hot-toast'

import { playbackAPI, type PlaylistDetail } from '../api/playback'
import { MediaCard } from '../components/MediaCard'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui/EmptyState'
import { PosterSkeleton } from '../components/ui/Skeleton'
import { MEDIA_GRID_CLASS } from '../utils/mediaDensity'

export function PlaylistDetailPage() {
  const { id = '' } = useParams()
  const [detail, setDetail] = useState<PlaylistDetail | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(() => {
    return playbackAPI
      .getPlaylist(id)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (loading) {
    return (
      <div className="space-y-6">
        <div className={MEDIA_GRID_CLASS} aria-busy="true">
          {Array.from({ length: 12 }, (_, index) => (
            <PosterSkeleton key={index} />
          ))}
        </div>
      </div>
    )
  }

  if (!detail) {
    return <EmptyState compact title="播放列表不存在或已被删除" />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        backTo="/playlists"
        backLabel="播放列表"
        title={detail.playlist.name}
        description={`${detail.items.length} 部影片`}
      />

      {detail.items.length === 0 && (
        <EmptyState
          icon={<ListMusic size={22} />}
          title="暂无内容"
          description="前往媒体详情页通过「加入播放列表」添加。"
        />
      )}

      <div className={MEDIA_GRID_CLASS}>
        {detail.items.map((m) => (
          <div key={m.id} className="relative">
            <MediaCard media={m} />
            <button
              type="button"
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white transition-all duration-200 ease-apple hover:bg-[#ff3b30] active:scale-[0.92]"
              onClick={async () => {
                await playbackAPI.removeFromPlaylist(detail.playlist.id, m.id)
                toast.success('已移除')
                await refresh()
              }}
              title="从播放列表移除"
              aria-label={`从播放列表移除 ${m.title}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
