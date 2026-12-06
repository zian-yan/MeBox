import { useEffect, useState } from 'react'
import { Check, Copy, Loader2, RefreshCw, Tv } from 'lucide-react'
import toast from 'react-hot-toast'

import { authAPI } from '../api/auth'
import { useAuthStore } from '../stores/auth'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

export function TemporaryPasswordDialog({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const user = useAuthStore((s) => s.user)
  const [code, setCode] = useState('')
  const [expiresIn, setExpiresIn] = useState(0)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const fetchCode = async () => {
    setLoading(true)
    try {
      const res = await authAPI.createTemporaryPassword()
      setCode(res.code)
      setExpiresIn(res.expires_in)
      setCopied(false)
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        '获取临时密码失败'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen) {
      fetchCode()
    } else {
      setCode('')
      setExpiresIn(0)
    }
  }, [isOpen])

  useEffect(() => {
    if (expiresIn <= 0) return
    const timer = setInterval(() => {
      setExpiresIn((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [expiresIn])

  const copyCode = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      toast.success('已复制到剪贴板')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('复制失败，请手动长按复制')
    }
  }

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
            <Tv size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate">电视端临时登录码 (OTP)</span>
            <span className="mt-0.5 block truncate text-[11px] font-normal text-[var(--app-muted)] sm:text-xs">
              适用于 Emby / Jellyfin / Infuse 客户端快速免密登录
            </span>
          </span>
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchCode}
            disabled={loading}
            icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
          >
            重新生成
          </Button>
          <Button variant="outline" size="sm" onClick={onClose}>
            完成并关闭
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between text-[11px] text-[var(--app-muted)] sm:text-xs">
          <div>
            <span>登录账号：</span>
            <span className="font-mono font-bold text-[var(--app-text)]">{user?.username}</span>
          </div>
          {expiresIn > 0 ? (
            <div>
              <span>有效时间剩余：</span>
              <span
                className={`font-mono font-bold ${
                  expiresIn < 60 ? 'text-[var(--app-danger-text)]' : 'text-[var(--app-brand-text)]'
                }`}
              >
                {Math.floor(expiresIn / 60).toString().padStart(2, '0')}:{(expiresIn % 60).toString().padStart(2, '0')}
              </span>
            </div>
          ) : null}
        </div>

        <div className="glass-flat flex items-center justify-between rounded-glass-lg p-3 sm:p-4">
          {loading ? (
            <div className="flex h-10 w-full items-center justify-center text-[var(--app-muted)]">
              <Loader2 size={24} className="animate-spin text-[var(--app-brand-text)]" />
            </div>
          ) : code && expiresIn > 0 ? (
            <>
              <div className="select-all font-mono text-2xl font-black tracking-widest text-[var(--app-brand-text)] sm:text-3xl">
                {code}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={copyCode}
                icon={copied ? <Check size={14} /> : <Copy size={14} />}
              >
                {copied ? '已复制' : '复制密码'}
              </Button>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-2 text-xs text-[var(--app-muted)] sm:text-sm">
              <span>登录码已失效或未生成</span>
              <Button variant="primary" size="sm" onClick={fetchCode} icon={<RefreshCw size={13} />}>
                立即生成
              </Button>
            </div>
          )}
        </div>

        <div className="glass-flat rounded-glass-lg p-3 text-[11px] leading-relaxed text-[var(--app-muted)] sm:text-xs">
          <span className="font-semibold text-[var(--app-text)]">使用方法：</span>
          在电视端或外部设备的 Emby 登录界面输入用户名{' '}
          <code className="font-bold text-[var(--app-brand-text)]">{user?.username}</code>{' '}
          和上方 6 位临时码。登录后临时码立即作废（一次性阅后即焚），客户端将自动获取长期持久令牌。
        </div>
      </div>
    </Modal>
  )
}
