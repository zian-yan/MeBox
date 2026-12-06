import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2, LogOut, MonitorSmartphone, RefreshCw } from 'lucide-react'

import { devicesAPI, type DeviceInfo } from '../api/devices'
import type { User } from '../types'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'

// AdminUserDevicesDialog 让管理员代管某个用户的登录设备。
//
// 使用场景：用户忘记密码/账号疑似外借/需要清掉旧电视端会话时，管理员不必
// 让用户自己操作，也不必进数据库。
type AdminUserDevicesDialogProps = {
  user: User | null
  isOpen: boolean
  onClose: () => void
}

export function AdminUserDevicesDialog({ user, isOpen, onClose }: AdminUserDevicesDialogProps) {
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [kickingAll, setKickingAll] = useState(false)

  const load = useCallback(async (userId: string) => {
    setLoading(true)
    try {
      const rows = await devicesAPI.listForUser(userId)
      setDevices(rows)
    } catch {
      toast.error('加载设备列表失败')
      setDevices([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen || !user) return
    setDevices([])
    void load(user.id)
  }, [isOpen, user, load])

  const kick = async (device: DeviceInfo) => {
    if (!user) return
    const id = device.device_id || device.id
    setBusyId(id)
    try {
      await devicesAPI.kickForUser(user.id, id)
      toast.success('设备已下线')
      await load(user.id)
    } catch {
      toast.error('踢下线失败')
    } finally {
      setBusyId(null)
    }
  }

  const kickAll = async () => {
    if (!user) return
    setKickingAll(true)
    try {
      await devicesAPI.kickAllForUser(user.id)
      toast.success(`已下线 ${user.username} 的全部设备`)
      await load(user.id)
    } catch {
      toast.error('操作失败')
    } finally {
      setKickingAll(false)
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
            <MonitorSmartphone size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate">登录设备管理</span>
            <span className="mt-0.5 block truncate text-xs font-normal text-[var(--app-muted)]">
              用户：<span className="font-semibold text-[var(--app-text)]">{user?.username}</span>
              <span className="ml-2">共 {devices.length} 台</span>
            </span>
          </span>
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => user && void load(user.id)}
            icon={<RefreshCw size={13} />}
          >
            刷新
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={kickingAll}
            disabled={devices.length === 0}
            onClick={() => void kickAll()}
            icon={kickingAll ? undefined : <LogOut size={13} />}
          >
            全部下线
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--app-muted)]">
          <Loader2 size={16} className="animate-spin text-[var(--app-brand-text)]" />
          正在加载设备…
        </div>
      ) : devices.length === 0 ? (
        <div className="glass-flat rounded-glass-lg py-10 text-center text-xs text-[var(--app-muted)]">
          该用户暂无设备记录
        </div>
      ) : (
        <ul className="space-y-2">
          {devices.map((device) => (
            <li
              key={device.id}
              className="glass-flat flex flex-wrap items-center justify-between gap-3 rounded-glass-lg p-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--app-text)]">
                  <span className="truncate">{device.device_name || device.client || '未知设备'}</span>
                  {device.online && <Badge tone="success">在线</Badge>}
                  {device.playing && <Badge tone="brand">播放中</Badge>}
                  {device.kicked && <Badge tone="danger">已下线</Badge>}
                  {device.warnings > 0 && <Badge tone="warning">警告 {device.warnings}</Badge>}
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-[var(--app-muted)]">
                  {device.client && <span>{device.client}</span>}
                  {device.last_ip && <span className="font-mono">{device.last_ip}</span>}
                  {device.last_seen_at && <span>最近活跃 {formatTime(device.last_seen_at)}</span>}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                loading={busyId === (device.device_id || device.id)}
                onClick={() => void kick(device)}
                className="shrink-0"
              >
                {busyId === (device.device_id || device.id) ? '下线中…' : '踢下线'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}
