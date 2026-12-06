import { Check, FolderInput, Layers } from 'lucide-react'

import type { BookGroup, ReaderBook } from '../api/reader'
import { Modal } from './ui/Modal'

/**
 * 「移到分组」选择框：给一本书指定所属分组。
 *
 * 书籍归组没有放在分组管理弹窗里 —— 书架可能有上千本，逐个列出来既慢又难找，
 * 直接在卡片上点「分组」更顺手。一本书只归一个分组，选「未分组」即移出所有分组。
 */
export function BookGroupPickerDialog({
  book,
  groups,
  currentGroupId,
  busy = false,
  onPick,
  onClose,
}: {
  book: ReaderBook
  groups: BookGroup[]
  /** 当前所属分组名；空串表示未分组。 */
  currentGroupId: string
  busy?: boolean
  onPick: (groupName: string) => void
  onClose: () => void
}) {
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={
        <span className="block min-w-0">
          <span className="block truncate text-sm font-bold">移到分组</span>
          <span className="mt-0.5 block truncate text-2xs font-normal text-[var(--app-muted)]">
            《{book.name}》
          </span>
        </span>
      }
    >
      <div className="-mx-2 space-y-0.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick('')}
          className="flex w-full items-center gap-2 rounded-glass-sm px-3 py-2.5 text-left transition-colors hover:bg-[var(--app-hover)] disabled:opacity-50"
        >
          <Layers size={14} className="shrink-0 text-[var(--app-muted)]" />
          <span className="min-w-0 flex-1 truncate text-xs font-bold text-[var(--app-text)]">未分组</span>
          {currentGroupId === '' && <Check size={14} className="shrink-0 text-[var(--app-brand-text)]" />}
        </button>

        {groups.length === 0 ? (
          <p className="px-3 py-6 text-center text-2xs text-[var(--app-muted)]">
            还没有分组，先在书架分组栏的「管理分组」里新建一个
          </p>
        ) : (
          groups.map((group) => (
            <button
              key={group.name}
              type="button"
              disabled={busy}
              onClick={() => onPick(group.name)}
              className="flex w-full items-center gap-2 rounded-glass-sm px-3 py-2.5 text-left transition-colors hover:bg-[var(--app-hover)] disabled:opacity-50"
            >
              <FolderInput size={14} className="shrink-0 text-[var(--app-brand-text)]" />
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-[var(--app-text)]">
                {group.name}
              </span>
              {currentGroupId === group.name && (
                <Check size={14} className="shrink-0 text-[var(--app-brand-text)]" />
              )}
            </button>
          ))
        )}
      </div>
    </Modal>
  )
}
