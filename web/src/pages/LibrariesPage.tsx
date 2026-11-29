import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { libraryAPI } from '../api/library'
import { toolsAPI } from '../api/tools'
import { LibraryTagBar } from '../components/LibraryTagBar'
import { ManageLibraryTagsDialogView } from '../components/ManageLibraryTagsDialogView'
import { openManageLibrariesDialog } from '../components/manageLibrariesDialog'
import { useEpisodeArtworkPreference } from '../hooks/useEpisodeArtworkPreference'
import { useLibraryTags } from '../hooks/useLibraryTags'
import { usePinnedLibraries } from '../hooks/usePinnedLibraries'
import { useLibraryListSort } from '../hooks/useLibraryListSort'
import { useAuthStore } from '../stores/auth'
import {
  LibrariesContent,
  LibrariesEmptyState,
  LibrariesLoadingState,
  LibrariesToolbar,
} from './LibrariesPageSections'
import type { LibraryPreview } from './librariesPageModel'
import type { Library } from '../types'
import type { SeriesCard } from '../utils/groupSeries'
import {
  sortLibraryPreviewsByField,
  type LibraryListSortField,
  type LibraryListSortOrder,
} from '../utils/libraryListSort'
import { fetchLibraries, invalidateLibraries, peekLibraries } from '../utils/libraryCache'
import { ALL_TAG_ID, buildLibraryTagTabs, filterLibrariesByTag } from '../utils/libraryTags'
import type { LibraryTag } from '../utils/libraryTags'
import { partitionPreviewIDs } from '../utils/remoteEmby'

export function LibrariesPage() {
  const isAdmin = useAuthStore((state) => state.user?.role === 'admin')
  // 会话缓存命中时首屏即用缓存渲染（避免先闪一帧占位再被撑高），
  // 这样 useScrollMemory 的布局期恢复才能在返回列表时立刻落到原位置。
  const [libraries, setLibraries] = useState<Library[]>(() => peekLibraries() ?? [])
  const [libraryData, setLibraryData] = useState<Record<string, { cards: SeriesCard[]; total: number }>>({})
  const { pinnedIds, togglePin } = usePinnedLibraries()
  const libraryTags = useLibraryTags()
  const [loading, setLoading] = useState(() => peekLibraries() === null)
  const [repairing, setRepairing] = useState(false)
  const [repairEpisodeArtwork, setRepairEpisodeArtwork] = useEpisodeArtworkPreference()
  const [repairMsg, setRepairMsg] = useState('')
  const { field: sortField, order: sortOrder, setSort: setLibrarySort } = useLibraryListSort()

  // 缓存每个库已加载到的预览数量：入口网格只需要 2 张，横向货架需要 10 张。
  const fetchedPreviewLimitsRef = useRef<Map<string, number>>(new Map())
  const fetchingPreviewLimitsRef = useRef<Map<string, number>>(new Map())

  const fetchPreviews = useCallback(async (ids: string[], limit = 10) => {
    const targets = ids.filter(
      (id) =>
        (fetchedPreviewLimitsRef.current.get(id) ?? 0) < limit &&
        (fetchingPreviewLimitsRef.current.get(id) ?? 0) < limit,
    )
    if (targets.length === 0) return
    targets.forEach((id) => fetchingPreviewLimitsRef.current.set(id, limit))

    const batches = partitionPreviewIDs(targets)
    await Promise.allSettled(
      batches.map(async (batch) => {
        let loaded = false
        try {
          const rows = await libraryAPI.listPreviews(batch, limit)
          loaded = true
          const accepted = rows.filter(
            (row) => (fetchedPreviewLimitsRef.current.get(row.id) ?? 0) < limit,
          )
          accepted.forEach((row) => {
            fetchedPreviewLimitsRef.current.set(
              row.id,
              Math.max(fetchedPreviewLimitsRef.current.get(row.id) ?? 0, limit),
            )
          })
          setLibraryData((prev) => {
            const next = { ...prev }
            for (const row of accepted) {
              next[row.id] = {
                cards: row.cards ?? [],
                total: row.total ?? 0,
              }
            }
            return accepted.length > 0 ? next : prev
          })
        } catch {
          // 单个批次失败不影响其他批次。
        } finally {
          batch.forEach((id) => {
            if (loaded) {
              fetchedPreviewLimitsRef.current.set(
                id,
                Math.max(fetchedPreviewLimitsRef.current.get(id) ?? 0, limit),
              )
            }
            if (fetchingPreviewLimitsRef.current.get(id) === limit) {
              fetchingPreviewLimitsRef.current.delete(id)
            }
          })
        }
      }),
    )
  }, [])

  const loadLibraries = useCallback(async (options?: { force?: boolean }) => {
    if (options?.force) invalidateLibraries()
    // 会话缓存命中时先行渲染，避免每次进入都白等一轮请求
    const cached = peekLibraries()
    if (cached) {
      setLibraries(cached)
      setLoading(false)
    } else {
      setLoading(true)
    }
    try {
      const libs = await fetchLibraries()
      setLibraries(libs)
    } finally {
      setLoading(false)
    }
  }, [])

  async function handleRepairRescrape() {
    if (!isAdmin || repairing) return
    setRepairing(true)
    setRepairMsg('')
    try {
      await toolsAPI.repairAndRescrapeAll({ episode_images: repairEpisodeArtwork, refresh_matched: true })
      setRepairMsg('已开始全库修复+重刮，进度可在任务中查看。')
    } catch {
      setRepairMsg('启动失败，请稍后重试。')
    } finally {
      setRepairing(false)
    }
  }

  const handleManageLibraries = async () => {
    if (!isAdmin) return
    await openManageLibrariesDialog()
    await loadLibraries({ force: true })
  }

  useEffect(() => {
    loadLibraries().catch(() => undefined)
  }, [loadLibraries])

  const previews: LibraryPreview[] = useMemo(() => {
    return libraries.map((library) => {
      const data = libraryData[library.id]
      return {
        library,
        items: [],
        total: library.total ?? data?.total ?? 0,
        cards: data?.cards ?? [],
      }
    })
  }, [libraries, libraryData])

  const sortedPreviews = useMemo(
    () => sortLibraryPreviewsByField(previews, pinnedIds, sortField, sortOrder),
    [previews, pinnedIds, sortField, sortOrder],
  )

  const handleSortChange = useCallback((field: LibraryListSortField, order: LibraryListSortOrder) => {
    setLibrarySort(field, order)
  }, [setLibrarySort])

  const handleTogglePin = useCallback((libraryId: string) => {
    void togglePin(libraryId)
  }, [togglePin])

  const [libraryTagsOpen, setLibraryTagsOpen] = useState(false)
  const effectiveTagId = libraryTags.selectedTagId
  const tagTabs = useMemo(
    () => buildLibraryTagTabs(sortedPreviews.map((preview) => preview.library), libraryTags.tags),
    [sortedPreviews, libraryTags.tags],
  )
  const taggedPreviews = useMemo(
    () => filterPreviewsByTag(sortedPreviews, libraryTags.tags, effectiveTagId),
    [sortedPreviews, libraryTags.tags, effectiveTagId],
  )
  const taggedTotal = useMemo(
    () => taggedPreviews.reduce((sum, preview) => sum + preview.total, 0),
    [taggedPreviews],
  )

  if (loading) {
    return <LibrariesLoadingState />
  }

  // 页面级标题只保留给读屏与 SEO：视觉层级直接由「我的媒体」区块承担，
  // 与示例保持一致（示例里第一屏没有大标题，只有区块标题）。
  return (
    <div className="space-y-6 pb-20">
      <h1 className="sr-only">
        媒体库 · {taggedPreviews.length} 个目录 · {taggedTotal.toLocaleString()} 个条目
      </h1>

      {repairMsg ? (
        <p className="text-[12px] text-[var(--app-brand-text)]">{repairMsg}</p>
      ) : null}

      {previews.length === 0 ? (
        <LibrariesEmptyState isAdmin={isAdmin} onManageLibraries={handleManageLibraries} />
      ) : taggedPreviews.length === 0 ? (
        <div className="space-y-4">
          <p className="rounded-[10px] border border-dashed border-[var(--app-border)] px-4 py-20 text-center text-sm text-[var(--app-muted)]">
            「{effectiveTagId}」标签下还没有媒体库，可在「管理标签」里把媒体库归入该标签。
          </p>
          <div className="flex justify-center">
            <LibraryTagBar
              tabs={tagTabs}
              selectedTagId={effectiveTagId}
              onSelect={libraryTags.setSelectedTagId}
              onCreate={(name) => {
                void libraryTags.createTag(name)
              }}
              onManage={() => setLibraryTagsOpen(true)}
              busy={libraryTags.saving}
            />
          </div>
        </div>
      ) : (
        <LibrariesContent
          previews={taggedPreviews}
          pinnedIds={pinnedIds}
          onTogglePin={handleTogglePin}
          onNeedPreviews={fetchPreviews}
          toolbar={
            <LibrariesToolbar
              isAdmin={isAdmin}
              sortField={sortField}
              sortOrder={sortOrder}
              onSortChange={handleSortChange}
              repairEpisodeArtwork={repairEpisodeArtwork}
              repairing={repairing}
              onRepairEpisodeArtworkChange={setRepairEpisodeArtwork}
              onRepairRescrape={handleRepairRescrape}
              onManageLibraries={handleManageLibraries}
            />
          }
          tagBar={
            <>
              <LibraryTagBar
                tabs={tagTabs}
                selectedTagId={effectiveTagId}
                onSelect={libraryTags.setSelectedTagId}
                onCreate={(name) => {
                  void libraryTags.createTag(name)
                }}
                onManage={() => setLibraryTagsOpen(true)}
                busy={libraryTags.saving}
              />
              {libraryTagsOpen && (
                <ManageLibraryTagsDialogView
                  tags={libraryTags.tags}
                  libraries={libraries}
                  saving={libraryTags.saving}
                  onCreate={libraryTags.createTag}
                  onRename={libraryTags.renameTag}
                  onRemove={libraryTags.removeTag}
                  onReorder={libraryTags.reorderTags}
                  onAssign={libraryTags.assignLibrary}
                  onAssignBatch={libraryTags.assignLibraries}
                  onClose={() => setLibraryTagsOpen(false)}
                />
              )}
            </>
          }
        />
      )}
    </div>
  )
}

/**
 * 按选中标签过滤媒体库预览：复用共享的成员筛选（保持输入顺序），
 * 这样排序下拉（含倒序）在标签页与「全部」页行为一致。
 */
function filterPreviewsByTag(previews: LibraryPreview[], tags: LibraryTag[], tagId: string): LibraryPreview[] {
  if (!tagId || tagId === ALL_TAG_ID) return previews
  const byId = new Map(previews.map((preview) => [preview.library.id, preview]))
  const kept: LibraryPreview[] = []
  for (const library of filterLibrariesByTag(previews.map((preview) => preview.library), tags, tagId)) {
    const preview = byId.get(library.id)
    if (preview) kept.push(preview)
  }
  return kept
}
