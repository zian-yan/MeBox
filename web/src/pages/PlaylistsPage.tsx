import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ListMusic, ListPlus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { playbackAPI } from '../api/playback'
import { confirmAction } from '../components/confirmAction'
import { PageHeader } from '../components/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import type { Playlist } from '../types'

export function PlaylistsPage() {
  const [items, setItems] = useState<Playlist[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  const refresh = () =>
    playbackAPI
      .listPlaylists()
      .then(setItems)
      .finally(() => setLoading(false))

  useEffect(() => {
    refresh().catch(() => undefined)
  }, [])

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    setCreating(true)
    try {
      await playbackAPI.createPlaylist(trimmed)
      toast.success('已创建')
      setName('')
      await refresh()
    } catch {
      toast.error('创建失败')
    } finally {
      setCreating(false)
    }
  }

  const isEmpty = !loading && items.length === 0

  return (
    <div className="space-y-6">
      <PageHeader title="播放列表" description="整理你想稍后观看的影片，随时继续播放" />

      <form onSubmit={onCreate} className="glass-2 flex flex-col gap-3 rounded-glass-xl p-4 sm:flex-row sm:items-center sm:p-5">
        <input
          required
          className="glass-input min-w-0 flex-1"
          placeholder="新播放列表名称"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={creating}
          aria-label="新播放列表名称"
        />
        <Button type="submit" variant="primary" className="shrink-0" loading={creating} icon={<ListPlus size={16} />}>
          {creating ? '创建中…' : '新建'}
        </Button>
      </form>

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-glass-lg" />
          ))}
        </div>
      )}

      {isEmpty && (
        <EmptyState
          icon={<ListMusic size={24} />}
          title="还没有任何播放列表"
          description="在上方输入名称创建列表，或在媒体详情页点击「加入播放列表」"
        />
      )}

      {items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <div
              key={p.id}
              className="glass-flat group flex items-center gap-3 rounded-glass-lg p-4 transition-all duration-250 ease-apple hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <Link to={`/playlist/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)] transition-colors group-hover:bg-[var(--app-brand-emphasis)]">
                  <ListMusic size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[var(--app-text)] transition-colors group-hover:text-[var(--app-brand-text)]">
                    {p.name}
                  </p>
                  {p.is_public && (
                    <Badge tone="brand" className="mt-1">
                      公开
                    </Badge>
                  )}
                </div>
                <ChevronRight
                  size={18}
                  className="shrink-0 text-[var(--app-muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--app-brand-text)]"
                />
              </Link>
              <button
                type="button"
                onClick={async () => {
                  if (
                    !(await confirmAction({
                      title: '删除播放列表',
                      message: `删除「${p.name}」?`,
                      confirmText: '删除',
                    }))
                  ) {
                    return
                  }
                  await playbackAPI.deletePlaylist(p.id)
                  toast.success('已删除')
                  await refresh()
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ff3b30]/30 text-[var(--app-danger-text)] transition-colors hover:bg-[var(--app-danger-soft)]"
                title="删除播放列表"
                aria-label={`删除播放列表 ${p.name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
