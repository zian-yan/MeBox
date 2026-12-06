import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Folder, FolderPlus, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { filesAPI, type FileEntry } from '../api/files'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

function apiErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const res = (err as { response?: { data?: { error?: string; message?: string } } }).response
    if (res?.data?.error) return res.data.error
    if (res?.data?.message) return res.data.message
  }
  if (err instanceof Error) return err.message
  return '请求失败'
}

/**
 * LocalDirBrowserDialog 选择服务器上的本地目录。
 *
 * 走 /api/files（仅管理员，且只能浏览已配置的存储根目录）：媒体库根目录、
 * 本地 STRM 目录等都复用它。STRM 管理模块下线后，原 /admin/strm/local-dirs
 * 端点被移除，数据源切换为通用文件浏览接口。
 */
export function LocalDirBrowserDialog({
  initialDir,
  title = '选择本地目录',
  onSelect,
  onClose,
}: {
  initialDir?: string
  title?: string
  onSelect: (path: string) => void
  onClose: () => void
}) {
  const [listing, setListing] = useState<{
    path: string
    parent?: string
    roots?: { label: string; path: string }[]
    entries: FileEntry[] | null
  } | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (target: string) => {
    setLoading(true)
    try {
      const data = await filesAPI.list(target)
      setListing({ path: data.path, parent: data.parent, roots: data.roots, entries: data.entries })
    } catch (err) {
      toast.error(apiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(initialDir ?? '')
  }, [initialDir, load])

  const atRoot = !listing?.path
  const children = atRoot
    ? (listing?.roots ?? []).map((root) => ({ name: root.label, path: root.path }))
    : (listing?.entries ?? []).filter((entry) => entry.is_dir).map((entry) => ({ name: entry.name, path: entry.path }))
  const selectable = !atRoot && listing?.path

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="hidden text-xs text-[var(--app-muted)] sm:inline">
            单击目录进入下一级，点击「选择当前目录」完成选择
          </span>
          <Button
            variant="primary"
            className="ml-auto"
            disabled={!selectable || loading}
            onClick={() => {
              if (listing?.path) onSelect(listing.path)
            }}
          >
            选择当前目录
          </Button>
        </div>
      }
    >
      <div className="-mx-5 mb-3 flex items-center gap-2 border-b border-[var(--app-border)] px-5 pb-3 text-xs text-[var(--app-muted)] sm:-mx-6 sm:px-6">
        {atRoot ? (
          <span>选择盘符 / 根目录</span>
        ) : (
          <>
            <button type="button" className="transition-colors hover:text-[var(--app-brand-text)]" onClick={() => load('')}>
              盘符 / 根
            </button>
            <ChevronRight size={12} />
            <span className="truncate" title={listing?.path}>
              {listing?.path}
            </span>
          </>
        )}
      </div>

      <div className="min-h-[260px]">
        {loading ? (
          <div className="flex justify-center py-10 text-[var(--app-muted)]">
            <Loader2 className="animate-spin" />
          </div>
        ) : children.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--app-muted)]">该目录下没有子目录</p>
        ) : (
          <div className="space-y-1">
            {!atRoot && (listing?.parent ?? '') !== '' && (
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-glass-sm px-3 py-2 text-left text-sm text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-hover)]"
                onClick={() => load(listing?.parent ?? '')}
              >
                <FolderPlus size={16} className="text-[var(--app-muted)]" />
                <span>..（上级目录）</span>
              </button>
            )}
            {children.map((entry) => (
              <button
                key={entry.path}
                type="button"
                className="flex w-full items-center gap-3 rounded-glass-sm px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--app-hover)]"
                onClick={() => load(entry.path)}
              >
                <Folder size={16} className="text-[var(--app-brand-text)]" />
                <span className="flex-1 truncate text-[var(--app-text)]">{entry.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
