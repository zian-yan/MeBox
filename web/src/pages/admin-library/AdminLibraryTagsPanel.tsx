import { useEffect, useMemo, useState } from 'react'
import { BookMarked, FolderTree, Tags } from 'lucide-react'

import { libraryAPI } from '../../api/library'
import { ManageBookGroupsDialogView } from '../../components/ManageBookGroupsDialogView'
import { ManageLibraryTagsDialogView } from '../../components/ManageLibraryTagsDialogView'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { useBookGroups } from '../../hooks/useBookGroups'
import { useLibraryTags } from '../../hooks/useLibraryTags'
import type { Library } from '../../types'

/**
 * 标签与书库分组：媒体库标签（影视）与书架分组（阅读）的集中维护入口。
 *
 * 两个管理弹窗的交互（拖拽排序、批量归类、重命名）直接复用前台组件，
 * 这里只负责把数据源接上，并在关闭弹窗后展示最新的胶囊清单。
 */
export function AdminLibraryTagsPanel() {
  const libraryTags = useLibraryTags()
  const bookGroups = useBookGroups()
  const [libraries, setLibraries] = useState<Library[]>([])
  const [tagsOpen, setTagsOpen] = useState(false)
  const [groupsOpen, setGroupsOpen] = useState(false)

  useEffect(() => {
    libraryAPI
      .list({ includeHidden: true })
      .then((rows) => setLibraries((rows ?? []).filter((row) => !row.is_remote_emby)))
      .catch((err) => console.error('加载媒体库列表失败', err))
  }, [])

  // 分组管理弹窗只统计真实挂在组里的书（这里没有书架数据，用 ID 数量近似）。
  const groupBookCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const group of bookGroups.groups) counts[group.name] = group.book_ids.length
    return counts
  }, [bookGroups.groups])

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="glass-panel flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
              <Tags size={19} />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--app-text)]">媒体库标签</h2>
              <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                把影视媒体库归入标签，浏览页的标签栏按这里的顺序展示
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setTagsOpen(true)}>
            管理标签
          </Button>
        </header>

        {libraryTags.tags.length === 0 ? (
          <EmptyState
            compact
            icon={<FolderTree size={20} />}
            title="还没有标签"
            description="例如「电影」「剧集」「动漫」，归组后浏览页顶部会出现对应的标签栏。"
            action={
              <Button variant="outline" size="sm" onClick={() => setTagsOpen(true)}>
                新建标签
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-wrap gap-2">
            {libraryTags.tags.map((tag) => (
              <li
                key={tag.name}
                className="flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)]"
              >
                <span className="truncate">{tag.name}</span>
                <span className="rounded-full bg-[var(--app-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--app-brand-text)]">
                  {tag.library_ids.length}
                </span>
              </li>
            ))}
          </ul>
        )}

        {libraryTags.loadError ? (
          <p className="text-[11px] text-[var(--app-muted)]">标签接口暂不可用，改动会先保存在本地。</p>
        ) : null}

        {tagsOpen ? (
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
            onClose={() => setTagsOpen(false)}
          />
        ) : null}
      </section>

      <section className="glass-panel flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
              <BookMarked size={19} />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--app-text)]">书库分组</h2>
              <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                阅读书架的分组栏顺序与命名，影响阅读模式首页的归类展示
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setGroupsOpen(true)}>
            管理分组
          </Button>
        </header>

        {bookGroups.groups.length === 0 ? (
          <EmptyState
            compact
            icon={<BookMarked size={20} />}
            title="还没有书库分组"
            description="把书架里的书按题材分组，例如「科幻」「历史」「技术」，阅读页可按分组筛选。"
            action={
              <Button variant="outline" size="sm" onClick={() => setGroupsOpen(true)}>
                新建分组
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-wrap gap-2">
            {bookGroups.groups.map((group) => (
              <li
                key={group.name}
                className="flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)]"
              >
                <span className="truncate">{group.name}</span>
                <span className="rounded-full bg-[var(--app-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--app-brand-text)]">
                  {group.book_ids.length} 本
                </span>
              </li>
            ))}
          </ul>
        )}

        {groupsOpen ? (
          <ManageBookGroupsDialogView
            groups={bookGroups.groups}
            bookCounts={groupBookCounts}
            saving={bookGroups.saving}
            onCreate={bookGroups.createGroup}
            onRename={bookGroups.renameGroup}
            onRemove={bookGroups.removeGroup}
            onReorder={bookGroups.reorderGroups}
            onClose={() => setGroupsOpen(false)}
          />
        ) : null}
      </section>
    </div>
  )
}
