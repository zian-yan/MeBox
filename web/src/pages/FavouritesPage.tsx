import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Heart } from 'lucide-react'

import { playbackAPI } from '../api/playback'
import { MediaCard } from '../components/MediaCard'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { PosterSkeleton } from '../components/ui/Skeleton'
import { MEDIA_GRID_CLASS } from '../utils/mediaDensity'
import type { Media } from '../types'

export function FavouritesPage() {
  const [items, setItems] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    playbackAPI
      .listFavourites()
      .then((data) => setItems(data ?? []))
      .catch((err) => {
        const msg =
          (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
          '加载收藏失败'
        setError(msg)
        toast.error(msg)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const isEmpty = !loading && !error && items.length === 0

  return (
    <div className="space-y-6">
      <h1 className="page-heading">我的收藏</h1>

      {loading && (
        <div className={MEDIA_GRID_CLASS} aria-busy="true">
          {Array.from({ length: 12 }, (_, index) => (
            <PosterSkeleton key={index} />
          ))}
        </div>
      )}

      {error && (
        <EmptyState
          compact
          title="加载收藏失败"
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={load}>
              重试
            </Button>
          }
        />
      )}

      {isEmpty && (
        <EmptyState
          icon={<Heart size={22} />}
          title="还没有任何收藏"
          description="在媒体库或详情页点击「加入收藏」即可添加喜欢的内容"
        />
      )}

      {items.length > 0 && (
        <div className={MEDIA_GRID_CLASS}>
          {items.map((m) => (
            <MediaCard key={m.id} media={m} linkState={{ from: '/favourites' }} />
          ))}
        </div>
      )}
    </div>
  )
}
