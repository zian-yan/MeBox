import { AlertCircle, Ban, Copy, RefreshCw, Trash2 } from 'lucide-react'

import type { StrmTask } from '../../types/strm'
import { STRM_PROVIDER_LABELS } from '../../types/strm'
import { formatBytes, formatTime, taskStatusMeta } from '../StrmManagePage'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { getFileIcon } from './taskFileIcon'

export function TaskDetailModal({
  task,
  isDownload,
  onClose,
  onRetry,
  onCancel,
  onDelete,
  onCopy,
}: {
  task: StrmTask
  isDownload: boolean
  onClose: () => void
  onRetry: (t: StrmTask) => void
  onCancel: (t: StrmTask) => void
  onDelete: (t: StrmTask) => void
  onCopy: (text: string, label: string) => void
}) {
  const status = taskStatusMeta(task.status)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          {getFileIcon(task.file_name)}
          <span>任务详情</span>
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {(task.status === 'done' || task.status === 'failed' || task.status === 'canceled') && (
              <Button variant="danger" size="sm" onClick={() => onDelete(task)} icon={<Trash2 size={13} />}>
                删除记录
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(task.status === 'pending' || task.status === 'running') && (
              <Button variant="outline" size="sm" onClick={() => onCancel(task)} icon={<Ban size={13} />}>
                取消任务
              </Button>
            )}

            {(task.status === 'failed' || task.status === 'canceled') && (
              <Button variant="primary" size="sm" onClick={() => onRetry(task)} icon={<RefreshCw size={13} />}>
                重新入队
              </Button>
            )}

            <Button variant="ghost" size="sm" onClick={onClose}>
              关闭
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Main Info Box */}
        <div className="glass-flat space-y-3 rounded-glass-lg p-4">
          <InfoRow label="任务 ID" value={task.id} mono />
          <InfoRow label="文件名称" value={task.file_name} bold />
          <InfoRow label="文件大小" value={formatBytes(task.size)} mono />
          <div className="flex items-center justify-between">
            <span className="font-medium text-[var(--app-muted)]">当前状态</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.cls}`}>
              {status.label}
            </span>
          </div>
          <InfoRow label="云盘提供方" value={STRM_PROVIDER_LABELS[task.provider] ?? task.provider} />
          {task.retry_count > 0 && (
            <InfoRow label="已重试次数" value={`${task.retry_count} 次`} tone="warning" />
          )}
        </div>

        {/* Paths */}
        <div className="space-y-2">
          <div className="flex items-center justify-between font-medium text-[var(--app-muted)]">
            <span>{isDownload ? '本地输出目标路径' : '本地来源路径'}</span>
            <button
              type="button"
              onClick={() => onCopy(task.local_path, '本地路径')}
              className="inline-flex items-center gap-1 text-[var(--app-brand-text)] hover:underline"
            >
              <Copy size={11} /> 复制
            </button>
          </div>
          <div className="glass-flat select-all break-all rounded-glass-sm p-3 font-mono text-[11px] text-[var(--app-text)]">
            {task.local_path}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between font-medium text-[var(--app-muted)]">
            <span>远端网盘路径</span>
            <button
              type="button"
              onClick={() => onCopy(task.remote_path, '远端路径')}
              className="inline-flex items-center gap-1 text-[var(--app-brand-text)] hover:underline"
            >
              <Copy size={11} /> 复制
            </button>
          </div>
          <div className="glass-flat select-all break-all rounded-glass-sm p-3 font-mono text-[11px] text-[var(--app-text)]">
            {task.remote_path}
          </div>
        </div>

        {/* Error Message Box */}
        {task.error && (
          <div className="space-y-2">
            <div className="flex items-center justify-between font-medium text-[var(--app-danger-text)]">
              <span className="flex items-center gap-1">
                <AlertCircle size={13} /> 错误详情
              </span>
              <button
                type="button"
                onClick={() => onCopy(task.error!, '错误信息')}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Copy size={11} /> 复制错误
              </button>
            </div>
            <div className="select-all whitespace-pre-wrap break-all rounded-glass-sm border border-[#ff3b30]/30 bg-[var(--app-danger-soft)] p-3 font-mono text-[11px] text-[var(--app-danger-text)]">
              {task.error}
            </div>
          </div>
        )}

        {/* Timeline */}
        <div className="grid grid-cols-2 gap-3 border-t border-[var(--app-border)] pt-2 text-[11px] text-[var(--app-muted)]">
          <div>创建时间：{formatTime(task.created_at)}</div>
          {task.started_at && <div>开始时间：{formatTime(task.started_at)}</div>}
          {task.finished_at && <div>结束时间：{formatTime(task.finished_at)}</div>}
        </div>
      </div>
    </Modal>
  )
}

function InfoRow({
  label,
  value,
  mono,
  bold,
  tone,
}: {
  label: string
  value: string
  mono?: boolean
  bold?: boolean
  tone?: 'warning'
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-medium text-[var(--app-muted)]">{label}</span>
      <span
        className={[
          'select-all truncate',
          mono ? 'font-mono' : '',
          bold ? 'font-bold' : 'font-medium',
          tone === 'warning' ? 'text-[var(--app-warning-text)]' : 'text-[var(--app-text)]',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {value}
      </span>
    </div>
  )
}
