import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, CheckSquare, Film, FolderLock, Layers, Loader2, Square, Tv } from 'lucide-react'

import { adminAPI } from '../api/admin'
import { libraryAPI } from '../api/library'
import type { Library, User } from '../types'
import { libraryDisplayPath } from '../pages/libraryDisplayModel'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

type AdminUserLibrariesDialogProps = {
  user: User | null
  isOpen: boolean
  onClose: () => void
  onSaved: (updatedUser: User) => void
}

export function AdminUserLibrariesDialog({
  user,
  isOpen,
  onClose,
  onSaved,
}: AdminUserLibrariesDialogProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [libraries, setLibraries] = useState<Library[]>([])
  const [mode, setMode] = useState<'all' | 'custom'>('all')
  const [selectedIDs, setSelectedIDs] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!isOpen || !user) return

    setLoading(true)
    libraryAPI
      .list({ includeHidden: true })
      .then((libs) => {
        setLibraries(libs ?? [])
      })
      .catch(() => {
        toast.error('加载媒体库列表失败')
      })
      .finally(() => {
        setLoading(false)
      })

    const initialIDs = user.allowed_library_ids ?? []
    if (initialIDs.length > 0) {
      setMode('custom')
      setSelectedIDs(new Set(initialIDs))
    } else {
      setMode('all')
      setSelectedIDs(new Set())
    }
  }, [isOpen, user])

  const toggleLibrary = (libID: string) => {
    setSelectedIDs((prev) => {
      const next = new Set(prev)
      if (next.has(libID)) {
        next.delete(libID)
      } else {
        next.add(libID)
      }
      return next
    })
  }

  const handleSelectAll = () => {
    setSelectedIDs(new Set(libraries.map((l) => l.id)))
  }

  const handleSelectNone = () => {
    setSelectedIDs(new Set())
  }

  const handleSave = async () => {
    if (!user) return
    setSaving(true)
    try {
      let payloadIDs: string[] | null = null
      if (mode === 'custom') {
        const arr = Array.from(selectedIDs)
        // 如果勾选了全部，或者勾选为空
        if (arr.length === 0) {
          toast.error('请至少选择一个媒体库，或切换为“允许访问全部媒体库”')
          setSaving(false)
          return
        }
        if (arr.length < libraries.length) {
          payloadIDs = arr
        }
      }

      const updated = await adminAPI.updateUserLibraries(user.id, payloadIDs)
      toast.success(
        payloadIDs && payloadIDs.length > 0
          ? `已成功配置用户【${user.username}】仅可访问 ${payloadIDs.length} 个媒体库`
          : `已恢复用户【${user.username}】全库访问权限`,
      )
      onSaved(updated)
      onClose()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        '保存配置失败'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={isOpen && Boolean(user)}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
            <FolderLock size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate">配置媒体库访问权限</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-[var(--app-muted)]">
              <span>
                用户：<span className="font-semibold text-[var(--app-text)]">{user?.username}</span>
              </span>
              {user?.role === 'admin' ? <Badge tone="warning">管理员拥有所有库访问权限</Badge> : null}
            </span>
          </span>
        </span>
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" loading={saving} disabled={loading} onClick={handleSave}>
            保存配置
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 模式选择 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode('all')}
            className={`glass-flat flex items-center gap-3 rounded-glass-lg p-3.5 text-left transition-all duration-200 ease-apple active:scale-[0.99] ${
              mode === 'all'
                ? '!border-[var(--app-brand-border)] ring-1 ring-[var(--app-brand-border)]'
                : 'hover:!border-[var(--app-border-strong)]'
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-glass-sm ${
                mode === 'all'
                  ? 'bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                  : 'bg-[var(--app-control-bg)] text-[var(--app-muted)]'
              }`}
            >
              <Layers size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--app-text)]">全部媒体库 (默认)</div>
              <div className="text-[11px] text-[var(--app-muted)]">用户可访问系统所有已建媒体库</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('custom')
              if (selectedIDs.size === 0) {
                setSelectedIDs(new Set(libraries.map((l) => l.id)))
              }
            }}
            className={`glass-flat flex items-center gap-3 rounded-glass-lg p-3.5 text-left transition-all duration-200 ease-apple active:scale-[0.99] ${
              mode === 'custom'
                ? '!border-[var(--app-brand-border)] ring-1 ring-[var(--app-brand-border)]'
                : 'hover:!border-[var(--app-border-strong)]'
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-glass-sm ${
                mode === 'custom'
                  ? 'bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                  : 'bg-[var(--app-control-bg)] text-[var(--app-muted)]'
              }`}
            >
              <FolderLock size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--app-text)]">指定可访问媒体库</div>
              <div className="text-[11px] text-[var(--app-muted)]">仅允许访问管理员勾选的媒体库</div>
            </div>
          </button>
        </div>

        {/* 媒体库列表 */}
        {mode === 'custom' && (
          <div className="space-y-2 border-t border-[var(--app-border)] pt-3">
            <div className="flex items-center justify-between px-1 text-xs text-[var(--app-muted)]">
              <span>
                已选择 <strong className="text-[var(--app-brand-text)]">{selectedIDs.size}</strong> /{' '}
                {libraries.length} 个媒体库
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--app-brand-text)] transition-opacity hover:opacity-80"
                >
                  <CheckSquare size={13} />
                  全选
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={handleSelectNone}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
                >
                  <Square size={13} />
                  全不选
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--app-muted)]">
                <Loader2 size={16} className="animate-spin text-[var(--app-brand-text)]" />
                正在加载媒体库…
              </div>
            ) : libraries.length === 0 ? (
              <div className="glass-flat rounded-glass-lg py-10 text-center text-xs text-[var(--app-muted)]">
                暂无可用媒体库
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {libraries.map((lib) => {
                  const isChecked = selectedIDs.has(lib.id)
                  const isTv = lib.type === 'tv' || lib.type === 'anime' || lib.type === 'variety'
                  return (
                    <button
                      key={lib.id}
                      type="button"
                      onClick={() => toggleLibrary(lib.id)}
                      aria-pressed={isChecked}
                      className={`glass-flat group flex items-center justify-between rounded-glass-md p-3 text-left transition-all duration-200 ease-apple active:scale-[0.99] ${
                        isChecked
                          ? '!border-[var(--app-brand-border)]'
                          : 'hover:!border-[var(--app-border-strong)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-glass-sm ${
                            isChecked
                              ? 'bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                              : 'bg-[var(--app-control-bg)] text-[var(--app-muted)]'
                          }`}
                        >
                          {isTv ? <Tv size={15} /> : <Film size={15} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[var(--app-text)]">
                            {lib.name}
                            {lib.is_remote_emby ? (
                              <span className="ml-1.5 rounded bg-[var(--app-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--app-brand-text)]">
                                Emby 挂载
                              </span>
                            ) : null}
                          </p>
                          <p
                            className="truncate text-[10px] text-[var(--app-muted)]"
                            title={lib.is_remote_emby ? lib.remote_source || lib.name : lib.path}
                          >
                            {lib.is_remote_emby
                              ? `远程 · ${lib.remote_source || 'Emby'}`
                              : `${lib.type} · ${libraryDisplayPath(lib.path)}`}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          isChecked
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                            : 'border-[var(--app-border-strong)] group-hover:border-[var(--app-text)]'
                        }`}
                      >
                        {isChecked && <Check size={12} className="stroke-[3]" />}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
