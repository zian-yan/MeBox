import { useMemo } from 'react'

import type { Media } from '../types'
import { isEpisodeArtworkTarget } from './ManualScrapeDialogModel'
import {
  ManualScrapeCandidateList,
  ManualScrapeDialogHeader,
  ManualScrapeSearchControls,
  ManualScrapeTargetList,
} from './ManualScrapeDialogSections'
import { useManualScrapeDialogState } from './useManualScrapeDialogState'

interface ManualScrapeDialogProps {
  open: boolean
  media: Media | null
  mediaIds?: string[]
  /**
   * 本次刮削会写入的全部媒体：用于逐条展示所在文件夹路径。
   * 不传时回退到单个 media（单部电影 / 单集）。
   */
  targets?: Media[]
  defaultQuery?: string
  mediaType?: string
  scopeLabel?: string
  episodeArtwork?: boolean
  onClose: () => void
  onApplied?: () => void
}

export function ManualScrapeDialog({
  open,
  media,
  mediaIds,
  targets,
  defaultQuery,
  mediaType,
  scopeLabel,
  episodeArtwork,
  onClose,
  onApplied,
}: ManualScrapeDialogProps) {
  const dialog = useManualScrapeDialogState({
    open,
    media,
    mediaIds,
    defaultQuery,
    mediaType,
    episodeArtwork,
    onClose,
    onApplied,
  })

  // 目标的完整信息优先用调用方给的集合（整剧/多选），单条场景回退到 media。
  // 顺序与 targetIds 对齐，保证清单条目数与「将应用到 N 个媒体」一致。
  const targetMedia = useMemo(() => {
    const source = targets && targets.length > 0 ? targets : media ? [media] : []
    if (dialog.targetIds.length === 0) return source
    const byId = new Map(source.map((item) => [item.id, item]))
    const ordered = dialog.targetIds
      .map((id) => byId.get(id))
      .filter((item): item is Media => Boolean(item))
    return ordered.length > 0 ? ordered : source
  }, [dialog.targetIds, media, targets])

  if (!open || !media) return null

  return (
    <div className="fixed inset-0 z-50 flex min-w-0 items-center justify-center overflow-hidden bg-ink-900/40 px-4 py-8 backdrop-blur-sm">
      <div className="flex min-w-0 max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-2xl">
        <ManualScrapeDialogHeader title={scopeLabel || media.title} targetCount={dialog.targetIds.length} onClose={onClose} />

        <ManualScrapeTargetList targets={targetMedia} />

        <ManualScrapeSearchControls
          query={dialog.query}
          selectedProviders={dialog.selectedProviders}
          searching={dialog.searching}
          includeEpisodeArtwork={dialog.includeEpisodeArtwork}
          showEpisodeArtworkToggle={isEpisodeArtworkTarget(media, mediaType, dialog.targetIds.length)}
          onQueryChange={dialog.setQuery}
          onProviderChange={dialog.setSelectedProviders}
          onSearch={dialog.runSearch}
          onEpisodeArtworkChange={dialog.setIncludeEpisodeArtwork}
        />

        <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-5">
          <ManualScrapeCandidateList items={dialog.items} applyingKey={dialog.applyingKey} onApply={dialog.apply} />
        </div>
      </div>
    </div>
  )
}
