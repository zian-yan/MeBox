import { useMemo } from 'react'

import type { Media } from '../types'
import { isEpisodeArtworkTarget } from './ManualScrapeDialogModel'
import {
  ManualScrapeCandidateList,
  ManualScrapeSearchControls,
  ManualScrapeTargetList,
} from './ManualScrapeDialogSections'
import { Modal } from './ui/Modal'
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

  return (
    <Modal
      open={open && Boolean(media)}
      onClose={onClose}
      size="xl"
      scrollBody={false}
      // 内容区做成 flex 容器：待匹配清单与搜索栏固定在顶部，
      // 候选列表用 flex-1 + min-h-0 自己滚动（百分比高度在自动高度面板里拿不到约束，
      // 这正是之前「整页无法下滑」的原因）。
      bodyClassName="flex flex-col overflow-hidden"
      // 固定高度而非仅 max-height：内部 flex-1 的候选列表需要确定的可用高度才能滚动。
      className="h-[88dvh] sm:h-[86dvh] sm:max-h-[86dvh]"
      title={
        <span className="block min-w-0">
          <span className="block truncate">手动搜索刮削</span>
          <span className="mt-0.5 block truncate text-xs font-normal text-[var(--app-muted)]">
            {scopeLabel || media?.title} ·{' '}
            {dialog.targetIds.length > 1 ? `将应用到 ${dialog.targetIds.length} 个媒体` : '单个媒体'}
          </span>
        </span>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <ManualScrapeTargetList targets={targetMedia} />

        <ManualScrapeSearchControls
          query={dialog.query}
          selectedProviders={dialog.selectedProviders}
          searching={dialog.searching}
          includeEpisodeArtwork={dialog.includeEpisodeArtwork}
          showEpisodeArtworkToggle={
            media ? isEpisodeArtworkTarget(media, mediaType, dialog.targetIds.length) : false
          }
          onQueryChange={dialog.setQuery}
          onProviderChange={dialog.setSelectedProviders}
          onSearch={dialog.runSearch}
          onEpisodeArtworkChange={dialog.setIncludeEpisodeArtwork}
        />

        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto pt-4">
          <ManualScrapeCandidateList items={dialog.items} applyingKey={dialog.applyingKey} onApply={dialog.apply} />
        </div>
      </div>
    </Modal>
  )
}
