import { BookOpen, Check, Loader2 } from 'lucide-react'

import type { ReaderSearchOrigin } from '../../api/reader'
import { Modal } from '../../components/ui/Modal'

/**
 * SourcePickerDialog 换源弹窗：列出同一本书可用的书源，选中即切换。
 *
 * 书源对同一本书的封面 / 最新章节等覆盖能力不同，所以列表里带上各源的最新章节，
 * 方便挑一个更全的源；当前正在使用的源会标注「当前」且不可重复选择。
 */
export function SourcePickerDialog({
  title,
  origins,
  current,
  loading = false,
  emptyHint = '没有找到其它书源',
  onPick,
  onClose,
}: {
  title: string
  origins: ReaderSearchOrigin[]
  /** 当前正在使用的源：优先按书本地址匹配（同源可能承载多本书），其次按书源地址 */
  current?: { originURL?: string; bookURL?: string }
  loading?: boolean
  emptyHint?: string
  onPick: (origin: ReaderSearchOrigin) => void
  onClose: () => void
}) {
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={
        <span className="block min-w-0">
          <span className="block truncate text-sm font-bold">换源 · {title}</span>
          <span className="mt-0.5 block truncate text-2xs font-normal text-[var(--app-muted)]">
            {loading ? '正在搜索其它书源…' : `共 ${origins.length} 个可用书源 · 阅读进度会保留`}
          </span>
        </span>
      }
    >
      <div className="-mx-2 min-h-[160px]">
        {loading ? (
          <div className="flex justify-center py-12 text-[var(--app-muted)]">
            <Loader2 className="animate-spin" size={20} />
          </div>
        ) : origins.length === 0 ? (
          <p className="py-12 text-center text-xs text-[var(--app-muted)]">{emptyHint}</p>
        ) : (
          <div className="space-y-1">
            {origins.map((origin) => {
              const isCurrent =
                (!!current?.bookURL && origin.book_url === current.bookURL) ||
                (!current?.bookURL && !!current?.originURL && origin.origin === current.originURL)
              return (
                <button
                  key={`${origin.source_id}|${origin.origin}|${origin.book_url}`}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => onPick(origin)}
                  className="flex w-full items-center gap-3 rounded-glass-sm px-3 py-2.5 text-left transition-colors hover:bg-[var(--app-hover)] disabled:opacity-60"
                >
                  <BookOpen size={15} className="shrink-0 text-[var(--app-brand-text)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-[var(--app-text)]">
                      {origin.origin_name || origin.origin}
                    </span>
                    <span className="block truncate text-2xs text-[var(--app-muted)]">
                      {origin.latest_chapter
                        ? `最新：${origin.latest_chapter}`
                        : `书源：${origin.origin || origin.source_id}`}
                    </span>
                  </span>
                  {isCurrent ? (
                    <span className="flex shrink-0 items-center gap-1 text-2xs font-bold text-[var(--app-brand-text)]">
                      <Check size={12} /> 当前
                    </span>
                  ) : (
                    <span className="shrink-0 text-2xs text-[var(--app-brand-text)]">切换</span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </Modal>
  )
}
