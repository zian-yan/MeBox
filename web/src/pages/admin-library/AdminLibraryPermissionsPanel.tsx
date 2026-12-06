import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'

import { adminAPI } from '../../api/admin'
import { libraryAPI } from '../../api/library'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import type { Library, User } from '../../types'

/**
 * 库权限：用户 × 媒体库的可访问矩阵。
 *
 * 勾选即时保存（后端 `allowed_library_ids` 语义：空数组=全部可见），
 * 管理员账号固定全部可见，不给开关，避免误配导致自己丢权限。
 */
export function AdminLibraryPermissionsPanel() {
  const [users, setUsers] = useState<User[]>([])
  const [libraries, setLibraries] = useState<Library[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingUserId, setSavingUserId] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    void Promise.all([adminAPI.listUsers(), libraryAPI.list({ includeHidden: true })])
      .then(([userList, libs]) => {
        if (cancelled) return
        setUsers(userList.users ?? [])
        setLibraries((libs ?? []).filter((lib) => !lib.is_remote_emby))
      })
      .catch((err) => {
        if (cancelled) return
        console.error('加载库权限数据失败', err)
        setError('读取用户与媒体库失败，请重试')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [revision])

  const libraryIds = useMemo(() => libraries.map((lib) => lib.id), [libraries])

  const toggleCell = async (user: User, libraryId: string) => {
    if (savingUserId) return
    // 空数组表示全部可见，勾选状态按「全选」展开后再增删。
    const current = user.allowed_library_ids?.length ? user.allowed_library_ids : libraryIds
    const next = new Set(current)
    if (next.has(libraryId)) next.delete(libraryId)
    else next.add(libraryId)
    if (next.size === 0) {
      toast.error('至少保留一个媒体库，或使用「全部可见」')
      return
    }
    const payload = next.size === libraryIds.length ? null : libraryIds.filter((id) => next.has(id))
    setSavingUserId(user.id)
    try {
      const updated = await adminAPI.updateUserLibraries(user.id, payload)
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      toast.success(
        payload && payload.length > 0
          ? `「${user.username}」仅可访问 ${payload.length} 个媒体库`
          : `「${user.username}」恢复全库访问权限`,
      )
    } catch (err) {
      console.error('保存库权限失败', err)
      toast.error('保存库权限失败，请重试')
    } finally {
      setSavingUserId('')
    }
  }

  if (loading) {
    return (
      <div className="glass-panel flex items-center justify-center gap-2 py-10 text-sm text-[var(--app-muted)]">
        <Loader2 size={16} className="animate-spin text-[var(--app-brand-text)]" />
        正在读取用户与媒体库…
      </div>
    )
  }

  if (error) {
    return (
      <EmptyState
        icon={<ShieldCheck size={20} />}
        title="库权限加载失败"
        description={error}
        action={
          <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={() => setRevision((v) => v + 1)}>
            重试
          </Button>
        }
      />
    )
  }

  if (libraries.length === 0 || users.length === 0) {
    return (
      <EmptyState
        icon={<ShieldCheck size={20} />}
        title={libraries.length === 0 ? '还没有媒体库' : '还没有用户'}
        description={
          libraries.length === 0
            ? '先在「库管理」里创建媒体库，再来分配访问范围。'
            : '系统里还没有可配置的账号。'
        }
      />
    )
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--app-text)]">库访问权限</h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            勾选即保存；管理员账号固定可访问全部媒体库
          </p>
        </div>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => setRevision((v) => v + 1)}>
          刷新
        </Button>
      </div>

      <div className="glass-panel table-scroll !p-0">
        <table className="min-w-[560px] w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--app-panel)] text-xs uppercase tracking-wider text-[var(--app-muted)]">
            <tr>
              <th className="sticky left-0 z-20 bg-[var(--app-panel)] px-4 py-3">用户</th>
              {libraries.map((lib) => (
                <th key={lib.id} className="max-w-[140px] px-3 py-3">
                  <span className="block truncate" title={lib.name}>
                    {lib.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const isAdmin = user.role === 'admin'
              const allowed = user.allowed_library_ids?.length ? new Set(user.allowed_library_ids) : null
              const saving = savingUserId === user.id
              return (
                <tr key={user.id} className="border-t border-[var(--app-border)]">
                  <th scope="row" className="sticky left-0 z-10 bg-[var(--app-panel)] px-4 py-2.5 text-left font-semibold text-[var(--app-text)]">
                    <span className="flex items-center gap-2">
                      <span className="truncate">{user.username}</span>
                      {isAdmin ? (
                        <span className="rounded bg-[var(--app-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--app-brand-text)]">
                          管理员
                        </span>
                      ) : null}
                      {saving ? <Loader2 size={12} className="animate-spin text-[var(--app-brand-text)]" /> : null}
                    </span>
                  </th>
                  {libraries.map((lib) => {
                    const checked = isAdmin || !allowed || allowed.has(lib.id)
                    return (
                      <td key={lib.id} className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          disabled={isAdmin || saving}
                          aria-pressed={checked}
                          aria-label={`${user.username} 访问 ${lib.name}`}
                          onClick={() => void toggleCell(user, lib.id)}
                          className={`mx-auto flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                            checked
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                              : 'border-[var(--app-border-strong)] hover:border-[var(--app-text)]'
                          } ${isAdmin ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                        >
                          {checked ? <Check size={12} className="stroke-[3]" /> : null}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
