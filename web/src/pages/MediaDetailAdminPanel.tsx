import { useState } from 'react'
import { ChevronDown, Database, FileText, Pencil, Search, ShieldAlert, Sparkles, Trash2 } from 'lucide-react'

import { EpisodeArtworkToggle } from '../components/EpisodeArtworkToggle'
import type { Media } from '../types'
import { isRemoteEmbyID } from '../utils/remoteEmby'

type MediaDetailAdminPanelProps = {
  media: Media
  scrapeEpisodeArtwork: boolean
  onScrapeEpisodeArtworkChange: (checked: boolean) => void
  onSmartScrape: () => void
  onManualScrape: () => void
  onMetadataEdit: () => void
  onProbe: () => void
  onExportNFO: () => void
  onDelete: () => void
}

/**
 * 管理员高级操作。默认折叠，避免抢走详情页的视觉重心（Emby 也是把
 * 元数据编辑收进「…」或编辑面板里）。
 */
export function MediaDetailAdminPanel({
  media,
  scrapeEpisodeArtwork,
  onScrapeEpisodeArtworkChange,
  onSmartScrape,
  onManualScrape,
  onMetadataEdit,
  onProbe,
  onExportNFO,
  onDelete,
}: MediaDetailAdminPanelProps) {
  const [open, setOpen] = useState(false)

  if (isRemoteEmbyID(media.id)) {
    return null
  }

  return (
    <section className="glass-2 overflow-hidden rounded-glass-lg">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--app-hover)]"
      >
        <span className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
          <ShieldAlert size={14} />
          高级操作
        </span>
        <ChevronDown
          size={15}
          className={`text-[var(--app-muted)] transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--app-border)] px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton icon={<Sparkles size={13} />} label="智能刮削 (TMDB)" onClick={onSmartScrape} />
            <AdminButton icon={<Search size={13} />} label="手动匹配刮削" onClick={onManualScrape} />
            <AdminButton icon={<Pencil size={13} />} label="编辑元数据" onClick={onMetadataEdit} />
            <AdminButton icon={<Database size={13} />} label="探测媒体轨 (ffprobe)" onClick={onProbe} />
            <AdminButton icon={<FileText size={13} />} label="写出本地 NFO 属性" onClick={onExportNFO} />
            <button
              type="button"
              onClick={onDelete}
              className="btn-outline ml-auto h-9 gap-1.5 rounded-full px-3 text-xs !border-[#ff3b30]/30 !text-[var(--app-danger-text)] hover:!border-[#ff3b30]/50 hover:!bg-[var(--app-danger-soft)]"
            >
              <Trash2 size={13} />
              <span>删除</span>
            </button>
          </div>

          {isEpisodeArtworkTarget(media) && (
            <div className="flex flex-wrap items-center gap-2">
              <EpisodeArtworkToggle
                checked={scrapeEpisodeArtwork}
                onChange={onScrapeEpisodeArtworkChange}
                title="关闭后仍会获取每集简介、评分和时长，只跳过单集图片"
                className="h-9 text-xs"
              />
              <span className="text-[11px] text-[var(--app-muted)]">刮削时是否下载单集剧照</span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function AdminButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-outline h-9 gap-1.5 rounded-full px-3 text-xs"
    >
      <span className="text-[var(--app-brand-text)]">{icon}</span>
      <span>{label}</span>
    </button>
  )
}

function isEpisodeArtworkTarget(media: Media): boolean {
  return media.season_num > 0 || media.episode_num > 0
}
