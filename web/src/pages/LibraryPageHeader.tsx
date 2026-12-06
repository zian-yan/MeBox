import type { Library } from '../types'
import { EpisodeArtworkToggle } from '../components/EpisodeArtworkToggle'
import { MediaSortDropdown } from '../components/MediaSortDropdown'
import { Button } from '../components/ui/Button'
import type { SortField, SortOrder } from '../utils/mediaSort'
import { libraryDisplayPath } from './libraryDisplayModel'

type LibraryPageHeaderProps = {
  library: Library | null
  itemCount: number
  loadingAllText: string
  scanProgress: string
  isAdmin: boolean
  scrapeEpisodeArtwork: boolean
  scanning: boolean
  scraping: boolean
  repairing: boolean
  sortField: SortField
  sortOrder: SortOrder
  onSortChange: (field: SortField, order: SortOrder) => void
  onReshuffle: () => void
  onScrapeEpisodeArtworkChange: (checked: boolean) => void
  onScan: () => void
  onScrape: () => void
  onRepairRescrape: () => void
}

/**
 * 媒体库页标题区（Emby 版式：库名 + 数量在上，工具条单独一行）。
 * 排序与管理操作由父级放进工具条，这里只负责标题与状态文字。
 */
export function LibraryPageHeader({
  library,
  itemCount,
  loadingAllText,
  scanProgress,
  sortField,
  sortOrder,
  onSortChange,
  onReshuffle,
}: LibraryPageHeaderProps) {
  const displayPath = library ? libraryDisplayPath(library.path) : ''

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="page-heading">
          {library?.name ?? '媒体库'}
          <span className="text-[var(--app-muted)]"> ({itemCount})</span>
        </h1>
        {library && (
          <p className="page-subtitle truncate" title={library.path}>
            {library.type} · {displayPath}
          </p>
        )}
        {loadingAllText && <p className="mt-1 text-xs text-[var(--app-muted)]">{loadingAllText}</p>}
        {scanProgress && <p className="mt-1 text-xs text-[var(--app-brand-text)]">{scanProgress}</p>}
      </div>
      {/* 窄屏下排序下拉仍留在标题行，桌面端由工具条承载 */}
      <div className="sm:hidden">
        <MediaSortDropdown value={sortField} order={sortOrder} onChange={onSortChange} onReshuffle={onReshuffle} />
      </div>
    </div>
  )
}

/** 工具条里的管理操作区：桌面端平铺，移动端横向可滚。 */
export function LibraryAdminActions({
  isAdmin,
  library,
  scrapeEpisodeArtwork,
  scanning,
  scraping,
  repairing,
  onScrapeEpisodeArtworkChange,
  onScan,
  onScrape,
  onRepairRescrape,
}: {
  isAdmin: boolean
  library: Library | null
  scrapeEpisodeArtwork: boolean
  scanning: boolean
  scraping: boolean
  repairing: boolean
  onScrapeEpisodeArtworkChange: (checked: boolean) => void
  onScan: () => void
  onScrape: () => void
  onRepairRescrape: () => void
}) {
  if (!isAdmin || library?.is_remote_emby) return null

  return (
    <div className="flex shrink-0 items-center gap-2">
      <EpisodeArtworkToggle
        checked={scrapeEpisodeArtwork}
        onChange={onScrapeEpisodeArtworkChange}
        title="关闭后仍会获取主海报和每集文字元数据，只跳过每集图片"
        className="h-9 text-xs sm:text-sm"
      />
      <Button variant="outline" size="sm" onClick={onScan} loading={scanning}>
        {scanning ? '扫描中…' : '扫描媒体库'}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onScrape}
        loading={scraping}
        title="对整个媒体库执行刮削元数据"
      >
        {scraping ? '刮削中…' : '整库刮削元数据'}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onRepairRescrape}
        loading={repairing}
        title="回填本库占位符外部 ID 并重刮，修正空 ID / 拆集问题"
      >
        {repairing ? '修复中…' : '修复+重刮整库'}
      </Button>
    </div>
  )
}
