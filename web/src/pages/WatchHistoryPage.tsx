import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Clock, Play, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { historyAPI } from '../api/history'
import { ARTWORK, imageURL } from '../api/client'
import { confirmAction } from '../components/confirmAction'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { RowSkeleton } from '../components/ui/Skeleton'
import { isRemoteEmbyID } from '../utils/remoteEmby'
import { displayMediaTitle } from '../utils/episodeNumber'
import type { HistoryItem, Media } from '../types'

function fmtDuration(ms: number): string {
  if (!ms || ms <= 0) return '—'
  const sec = Math.floor(ms / 1000)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

// WatchHistoryPage shows a full paginated view of the user's playback
// history with progress bars and resume links.
export function WatchHistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')

  const load = () => {
    setLoading(true)
    historyAPI
      .list(200)
      .then(setItems)
      .catch((err: unknown) => {
        const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? '加载观看历史失败'
        toast.error(msg)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const removeOne = async (id: string) => {
    if (!(await confirmAction({ title: '移除观看历史', message: '确定移除此条观看历史？不会删除媒体文件。', confirmText: '移除' }))) return
    setBusy(id)
    try {
      await historyAPI.remove(id)
      setItems((prev) => prev.filter((item) => item.id !== id))
      toast.success('已移除观看历史')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? '移除观看历史失败'
      toast.error(msg)
    } finally {
      setBusy('')
    }
  }

  const clearByStatus = async (status: 'completed' | 'incomplete') => {
    const label = status === 'completed' ? '已看完' : '未看完'
    if (!(await confirmAction({ title: '清除观看历史', message: `确定清除所有${label}的观看历史？不会删除媒体文件。`, confirmText: '清除' }))) return
    setBusy(status)
    try {
      await historyAPI.clear(undefined, status)
      setItems((prev) => prev.filter((item) => status === 'completed' ? !item.completed : item.completed))
      toast.success(`已清除${label}记录`)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? `清除${label}记录失败`
      toast.error(msg)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
            <Clock size={22} />
          </span>
          <h1 className="page-heading">观看历史</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/history/stats" className="btn-outline h-9 px-3.5 text-xs">
            <BarChart3 size={14} />
            观看统计
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => clearByStatus('incomplete')}
            disabled={busy !== '' || items.every((item) => item.completed)}
          >
            清除未看完
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => clearByStatus('completed')}
            disabled={busy !== '' || items.every((item) => !item.completed)}
          >
            清除已看完
          </Button>
        </div>
      </header>

      {loading && (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <RowSkeleton key={index} className="glass-flat rounded-glass-lg" />
          ))}
        </div>
      )}
      {!loading && items.length === 0 && <EmptyState compact title="暂无观看记录" />}

      <div className="space-y-3">
        {items.map((h) => {
          const m: Media = h.media || ({
            id: h.media_id,
            title: isRemoteEmbyID(h.media_id) ? '远程媒体' : h.media_id,
            poster_url: '',
            updated_at: h.watched_at,
          } as Media)
          const progress =
            h.duration_ms > 0 ? h.position_ms / h.duration_ms : 0
          return (
            <div
              key={h.id}
              className="glass-flat flex flex-col gap-3 rounded-glass-lg p-3 transition-all duration-250 ease-apple hover:shadow-card-hover sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="h-16 w-12 shrink-0 overflow-hidden rounded-glass-sm bg-[var(--app-panel-soft)]">
                {m.poster_url ? (
                  <img
                    src={imageURL(m.poster_url, m.updated_at, ARTWORK.posterCard)}
                    alt={displayMediaTitle(m)}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  to={`/media/${m.id}`}
                  state={{ from: '/history' }}
                  className="block truncate font-medium text-[var(--app-text)] transition-colors hover:text-[var(--app-brand-text)]"
                >
                  {displayMediaTitle(m)}
                </Link>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--app-muted)]">
                  <span>{fmtDuration(h.position_ms)} / {fmtDuration(h.duration_ms)}</span>
                  <span>{new Date(h.watched_at).toLocaleString()}</span>
                  {h.completed && <Badge tone="success">已看完</Badge>}
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--app-control-bg)]">
                  <div
                    className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-300"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
                <Link to={`/play/${m.id}`} state={{ from: '/history' }} className="btn-primary h-9 px-3.5 text-xs">
                  <Play size={12} fill="currentColor" /> 继续
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => removeOne(h.id)}
                  disabled={busy === h.id}
                  icon={<Trash2 size={12} />}
                  title="移除此条观看历史"
                >
                  移除
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
