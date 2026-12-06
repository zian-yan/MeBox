import { useCallback, useEffect, useState } from 'react'
import { Activity, Pencil, Plus, RefreshCw, Server, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'

import { remoteAccountsAPI, type RemoteEmbyAccount } from '../../api/remoteAccounts'
import { confirmAction } from '../../components/confirmAction'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Skeleton } from '../../components/ui/Skeleton'
import { apiErrorMessage, formatTime } from '../sharedFormat'
import { RemoteEmbyDialog } from './RemoteEmbyDialog'

type DialogState = { mode: 'create' } | { mode: 'edit'; account: RemoteEmbyAccount } | null

/**
 * 远程 Emby 挂载：媒体库来源配置。
 *
 * 远程 Emby 库是只读挂载，不出现在本地库管理表格里，因此单独作为一个分区：
 * 账号即媒体库来源，线路、Token/密码、代理播放都在这里维护。
 */
export function RemoteEmbyPanel() {
  const [accounts, setAccounts] = useState<RemoteEmbyAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [testingId, setTestingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await remoteAccountsAPI.list()
      setAccounts(rows.filter((row) => row.provider === 'emby_remote'))
    } catch (err) {
      toast.error(apiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const runTest = async (account: RemoteEmbyAccount) => {
    setTestingId(account.id)
    try {
      const fresh = await remoteAccountsAPI.test(account.id)
      toast[fresh.last_test_ok ? 'success' : 'error'](fresh.last_test_ok ? '连接正常' : fresh.last_test_result || '连接失败')
      await load()
    } catch (err) {
      toast.error(apiErrorMessage(err))
    } finally {
      setTestingId(null)
    }
  }

  const remove = async (account: RemoteEmbyAccount) => {
    const ok = await confirmAction({
      title: '删除远程 Emby',
      message: `确定删除「${account.name}」？该来源下的远程媒体库将同时移除（本地媒体不受影响）。`,
      confirmText: '删除',
    })
    if (!ok) return
    try {
      await remoteAccountsAPI.remove(account.id)
      toast.success('已删除')
      await load()
    } catch (err) {
      toast.error(apiErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--app-text)]">远程 Emby</h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">把另一台 Emby 上的媒体库以只读方式挂载进来；支持多线路与代理播放。</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => void load()} title="刷新">
            <RefreshCw size={14} />
          </Button>
          <Button variant="primary" onClick={() => setDialog({ mode: 'create' })}>
            <Plus size={14} />
            添加远程 Emby
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-glass" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<Server size={20} />}
          title="还没有远程 Emby"
          description="添加一个远程 Emby 实例后，它的媒体库会以只读库的形式出现在媒体库列表中。"
        />
      ) : (
        <div className="space-y-2">
          {accounts.map((account) => (
            <div
              key={account.id}
              className="flex flex-wrap items-center gap-3 rounded-glass border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--app-text)]">{account.name || '未命名'}</span>
                  <span
                    className={clsx(
                      'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                      account.enabled ? 'bg-emerald-100 text-emerald-600' : 'bg-[var(--app-control-bg)] text-[var(--app-muted)]',
                    )}
                  >
                    {account.enabled ? '启用' : '停用'}
                  </span>
                  {account.proxy_play && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-[var(--app-brand-text)]">代理播放</span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--app-muted)]">
                  <span>{(account.emby_lines ?? []).map((line) => line.url).filter(Boolean).join(' · ') || '未配置线路'}</span>
                  <span>线路 {(account.emby_lines ?? []).length || 0}</span>
                  {account.last_test_at && (
                    <span className={account.last_test_ok ? 'text-emerald-600' : 'text-rose-500'}>
                      最近测试 {formatTime(account.last_test_at)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="rounded-lg p-2 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-brand-text)] disabled:opacity-40"
                  onClick={() => void runTest(account)}
                  disabled={testingId === account.id}
                  title="测试连接"
                >
                  <Activity size={15} className={testingId === account.id ? 'animate-pulse' : undefined} />
                </button>
                <button
                  type="button"
                  className="rounded-lg p-2 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
                  onClick={() => setDialog({ mode: 'edit', account })}
                  title="编辑"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="rounded-lg p-2 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-rose-500"
                  onClick={() => void remove(account)}
                  title="删除"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {dialog && (
        <RemoteEmbyDialog
          existing={dialog.mode === 'edit' ? dialog.account : null}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            void load()
          }}
        />
      )}
    </div>
  )
}
