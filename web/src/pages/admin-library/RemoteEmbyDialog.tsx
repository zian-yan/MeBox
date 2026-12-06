import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { remoteAccountsAPI, type RemoteEmbyAccount } from '../../api/remoteAccounts'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { defaultEmbyRemoteLines, normalizeEmbyRemoteLines, encodeEmbyRemoteConfigLines, type EmbyRemoteLine } from '../../utils/embyRemoteLines'
import { apiErrorMessage } from '../sharedFormat'

const SECRET_PLACEHOLDER = '已配置，留空则不修改'

/**
 * 新增 / 编辑远程 Emby 挂载账号。
 *
 * 只处理 provider=emby_remote：STRM 网盘账号（115/OpenList/CloudDrive2）的
 * 管理入口已随管理模块下线，这里仅保留媒体库来源配置。
 */
export function RemoteEmbyDialog({
  existing,
  onClose,
  onSaved,
}: {
  existing: RemoteEmbyAccount | null
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(existing?.name ?? '')
  const [enabled, setEnabled] = useState(existing?.enabled ?? true)
  const [lines, setLines] = useState<EmbyRemoteLine[]>(defaultEmbyRemoteLines(existing?.emby_lines))
  const [username, setUsername] = useState(existing?.config_preview?.username ?? '')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [proxyPlay, setProxyPlay] = useState(existing?.proxy_play ?? false)
  const [saving, setSaving] = useState(false)
  const hasPassword = Boolean(existing?.config_preview?.has_password)
  const hasToken = Boolean(existing?.config_preview?.has_token || existing?.config_preview?.has_api_key)

  const updateLine = (index: number, patch: Partial<EmbyRemoteLine>) => {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const canSave = normalizeEmbyRemoteLines(lines).length > 0 && (token !== '' || password !== '')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const config: Record<string, string> = {
        ...encodeEmbyRemoteConfigLines(lines),
        ...(username ? { username } : {}),
        ...(password ? { password } : {}),
        ...(token ? { token } : {}),
        proxy_play: proxyPlay ? 'true' : 'false',
      }
      if (existing) {
        await remoteAccountsAPI.update(existing.id, {
          name,
          provider: 'emby_remote',
          enabled,
          config,
        })
        toast.success('远程 Emby 账号已更新')
      } else {
        if (!canSave) {
          toast.error('请填写至少一条线路和服务端 Token 或密码')
          return
        }
        await remoteAccountsAPI.create({ name, provider: 'emby_remote', config })
        toast.success('远程 Emby 账号已添加')
      }
      onSaved()
    } catch (err) {
      toast.error(apiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={existing ? '编辑远程 Emby' : '添加远程 Emby'}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[var(--app-muted)]">名称</span>
          <input
            className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-2 text-sm text-[var(--app-text)] outline-none focus:border-brand-400"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="客厅 Emby"
          />
        </label>

        {existing && (
          <label className="flex items-center gap-2 text-sm text-[var(--app-subtle)]">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            启用该账号
          </label>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--app-muted)]">服务器线路</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--app-brand-text)] hover:underline"
              onClick={() => setLines((current) => [...current, { name: `线路 ${current.length + 1}`, url: '' }])}
            >
              <Plus size={12} />
              添加线路
            </button>
          </div>
          {lines.map((line, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                className="w-28 rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2 py-2 text-xs text-[var(--app-text)] outline-none focus:border-brand-400"
                value={line.name}
                onChange={(e) => updateLine(index, { name: e.target.value })}
                placeholder="线路名"
              />
              <input
                className="min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2 py-2 text-xs text-[var(--app-text)] outline-none focus:border-brand-400"
                value={line.url}
                onChange={(e) => updateLine(index, { url: e.target.value })}
                placeholder="http://192.168.1.10:8096"
              />
              <button
                type="button"
                className="rounded-lg p-1.5 text-[var(--app-muted)] transition-colors hover:text-rose-500 disabled:opacity-40"
                disabled={lines.length <= 1}
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                title="删除线路"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--app-muted)]">用户名</span>
            <input
              className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-2 text-sm text-[var(--app-text)] outline-none focus:border-brand-400"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--app-muted)]">密码</span>
            <input
              type="password"
              className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-2 text-sm text-[var(--app-text)] outline-none focus:border-brand-400"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={hasPassword ? SECRET_PLACEHOLDER : ''}
              autoComplete="new-password"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[var(--app-muted)]">服务端 Token（推荐）</span>
          <input
            className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 py-2 text-sm text-[var(--app-text)] outline-none focus:border-brand-400"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={hasToken ? SECRET_PLACEHOLDER : 'Emby API Key'}
            autoComplete="off"
          />
          <span className="text-[11px] text-[var(--app-muted)]">Token 与密码至少填一项；编辑时留空表示保持原值。</span>
        </label>

        <label className="flex items-start gap-2 text-sm text-[var(--app-subtle)]">
          <input type="checkbox" className="mt-0.5" checked={proxyPlay} onChange={(e) => setProxyPlay(e.target.checked)} />
          <span>
            代理播放
            <span className="mt-0.5 block text-[11px] text-[var(--app-muted)]">
              关闭（推荐）：客户端直连远程 Emby，本服务器不中转流量；开启后由 MeBox 代理，适合远程实例不在同一网络。
            </span>
          </span>
        </label>
      </form>
    </Modal>
  )
}
