import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Grid2x2,
  List,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react'
import toast from 'react-hot-toast'

import { api } from '../../api/client'
import { libraryAPI, mediaAPI } from '../../api/library'
import { confirmAction } from '../../components/confirmAction'
import { ManualScrapeDialog } from '../../components/ManualScrapeDialog'
import { MetadataEditDialog } from '../../components/MetadataEditDialog'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Segmented } from '../../components/ui/Segmented'
import { invalidateLibraries } from '../../utils/libraryCache'
import { displayMediaTitle } from '../../utils/episodeNumber'
import type { Library, Media } from '../../types'

const PAGE_SIZE = 24

type ViewMode = 'grid' | 'list'

/**
 * 媒体条目管理：选库后分页浏览条目，逐条编辑元数据 / 手动刮削 / 重新探测 / 删除。
 *
 * 只请求当前页，避免大库一次性拉全量；每次操作后重载当前页而不是整页刷新。
 */
export function AdminLibraryItemsPanel() {
  const [libraries, setLibraries] = useState<Library[]>([])
  const [libraryId, setLibraryId] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<Media[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<ViewMode>('grid')
  const [busyId, setBusyId] = useState('')
  const [editing, setEditing] = useState<Media | null>(null)
  const [scraping, setScraping] = useState<Media | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    libraryAPI
      .list({ includeHidden: true })
      .then((rows) => {
        const list = (rows ?? []).filter((lib) => !lib.is_remote_emby)
        setLibraries(list)
        setLibraryId((current) => current || list[0]?.id || '')
      })
      .catch((err) => console.error('加载媒体库失败', err))
  }, [])

  useEffect(() => {
    if (!libraryId) {
      setItems([])
      setTotal(0)
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    void libraryAPI
      .listMedia(libraryId, page, PAGE_SIZE)
      .then((result) => {
        if (cancelled) return
        setItems(result.items ?? [])
        setTotal(result.total ?? 0)
      })
      .catch((err) => {
        if (cancelled) return
        console.error('加载媒体条目失败', err)
        setError('读取媒体条目失败，请重试')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [libraryId, page, revision])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const reload = useCallback(() => setRevision((value) => value + 1), [])

  const handleProbe = async (media: Media) => {
    setBusyId(media.id)
    try {
      await api.post(`/media/${media.id}/probe`)
      toast.success(`「${media.title}」媒体轨探测已提交`)
      reload()
    } catch (err) {
      console.error('探测失败', err)
      toast.error('探测失败，请确认 ffprobe 已安装')
    } finally {
      setBusyId('')
    }
  }

  const handleDelete = async (media: Media) => {
    const confirmed = await confirmAction({
      title: '删除媒体条目',
      message: `确定从媒体库移除「${media.title}」？源文件保留，重新扫描可恢复。`,
      confirmText: '删除',
    })
    if (!confirmed) return
    setBusyId(media.id)
    try {
      await mediaAPI.delete(media.id)
      invalidateLibraries()
      toast.success('媒体条目已删除')
      // 当前页删空时回退一页，避免停在空白页。
      const remaining = items.length - 1
      if (remaining === 0 && page > 1) setPage(page - 1)
      else reload()
    } catch (err) {
      console.error('删除媒体失败', err)
      toast.error('删除失败，请稍后重试')
    } finally {
      setBusyId('')
    }
  }

  const selectedLibrary = useMemo(
    () => libraries.find((lib) => lib.id === libraryId) ?? null,
    [libraries, libraryId],
  )

  if (libraries.length === 0) {
    return (
      <EmptyState
        icon={<Film size={20} />}
        title="还没有可管理的媒体库"
        description="先在「库管理」里创建媒体库并完成扫描，条目会出现在这里。"
      />
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-[var(--app-muted)]">
          媒体库
          <select
            className="glass-input !h-9 !w-auto min-w-[10rem] text-sm"
            value={libraryId}
            onChange={(event) => {
              setLibraryId(event.target.value)
              setPage(1)
            }}
          >
            {libraries.map((lib) => (
              <option key={lib.id} value={lib.id}>
                {lib.name}
              </option>
            ))}
          </select>
        </label>

        <span className="text-xs text-[var(--app-muted)]">
          {selectedLibrary ? `${selectedLibrary.name} · 共 ${total.toLocaleString()} 个条目` : ''}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <Segmented<ViewMode>
            ariaLabel="条目视图切换"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: 'grid', label: <Grid2x2 size={14} />, ariaLabel: '网格视图' },
              { value: 'list', label: <List size={14} />, ariaLabel: '列表视图' },
            ]}
          />
          <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={reload}>
            刷新
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[var(--app-danger-text)]">
          {error}
          <button type="button" className="ml-2 underline" onClick={reload}>
            重试
          </button>
        </p>
      ) : null}

      {loading ? (
        <div className="glass-panel flex items-center justify-center gap-2 py-10 text-sm text-[var(--app-muted)]">
          <Loader2 size={16} className="animate-spin text-[var(--app-brand-text)]" />
          正在读取条目…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Search size={20} />}
          title="这个媒体库还没有条目"
          description="回到「库管理」对该库执行扫描，扫描完成后条目会出现在这里。"
        />
      ) : view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((media) => (
            <MediaGridCard
              key={media.id}
              media={media}
              busy={busyId === media.id}
              onEdit={() => setEditing(media)}
              onScrape={() => setScraping(media)}
              onProbe={() => void handleProbe(media)}
              onDelete={() => void handleDelete(media)}
            />
          ))}
        </div>
      ) : (
        <ul className="glass-panel divide-y divide-[var(--app-border)] !p-0">
          {items.map((media) => (
            <li key={media.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <MediaThumb media={media} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--app-text)]">{displayMediaTitle(media)}</p>
                <p className="truncate text-[11px] text-[var(--app-muted)]" title={media.path}>
                  {media.year || '年份未知'} · {media.scrape_status || '未刮削'} · {media.path}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" icon={<Pencil size={14} />} onClick={() => setEditing(media)} aria-label="编辑元数据" />
                <Button variant="ghost" size="sm" icon={<Wand2 size={14} />} onClick={() => setScraping(media)} aria-label="手动刮削" />
                <Button
                  variant="ghost"
                  size="sm"
                  loading={busyId === media.id}
                  icon={<Search size={14} />}
                  onClick={() => void handleProbe(media)}
                  aria-label="重新探测"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[var(--app-danger-text)]"
                  icon={<Trash2 size={14} />}
                  onClick={() => void handleDelete(media)}
                  aria-label="删除条目"
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 ? (
        <nav aria-label="媒体条目分页" className="flex items-center justify-center gap-3 py-2 text-sm">
          <Button
            variant="outline"
            size="sm"
            icon={<ChevronLeft size={14} />}
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            上一页
          </Button>
          <span className="text-xs text-[var(--app-muted)]">
            第 {page} / {totalPages} 页
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          >
            下一页
            <ChevronRight size={14} />
          </Button>
        </nav>
      ) : null}

      <MetadataEditDialog
        open={Boolean(editing)}
        media={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          reload()
        }}
      />
      <ManualScrapeDialog
        open={Boolean(scraping)}
        media={scraping}
        onClose={() => setScraping(null)}
        onApplied={() => {
          setScraping(null)
          reload()
        }}
      />
    </section>
  )
}

type MediaGridCardProps = {
  media: Media
  busy: boolean
  onEdit: () => void
  onScrape: () => void
  onProbe: () => void
  onDelete: () => void
}

function MediaGridCard({ media, busy, onEdit, onScrape, onProbe, onDelete }: MediaGridCardProps) {
  return (
    <article className="glass-panel group flex gap-3 transition-all duration-250 ease-apple hover:-translate-y-0.5 hover:!border-[var(--app-border-strong)]">
      <MediaThumb media={media} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--app-text)]" title={displayMediaTitle(media)}>
          {displayMediaTitle(media)}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-[var(--app-muted)]" title={media.path}>
          {media.year || '年份未知'} · {media.scrape_status || '未刮削'}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" icon={<Pencil size={14} />} onClick={onEdit} aria-label="编辑元数据" />
          <Button variant="ghost" size="sm" icon={<Wand2 size={14} />} onClick={onScrape} aria-label="手动刮削" />
          <Button
            variant="ghost"
            size="sm"
            loading={busy}
            icon={<Search size={14} />}
            onClick={onProbe}
            aria-label="重新探测"
          />
          <Button
            variant="ghost"
            size="sm"
            className="text-[var(--app-danger-text)]"
            icon={<Trash2 size={14} />}
            onClick={onDelete}
            aria-label="删除条目"
          />
        </div>
      </div>
    </article>
  )
}

function MediaThumb({ media, size }: { media: Media; size: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-14 w-10' : 'h-24 w-16'
  if (media.poster_url) {
    return (
      <img
        src={media.poster_url}
        alt=""
        loading="lazy"
        className={`${box} shrink-0 rounded-glass-sm object-cover`}
      />
    )
  }
  return (
    <div className={`${box} flex shrink-0 items-center justify-center rounded-glass-sm bg-[var(--app-control-bg)] text-[var(--app-muted)]`}>
      <Film size={18} />
    </div>
  )
}
