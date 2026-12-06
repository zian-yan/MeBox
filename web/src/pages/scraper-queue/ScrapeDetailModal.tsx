import { Link } from 'react-router-dom'
import { AlertCircle, Ban, Copy, ExternalLink, RefreshCw, Sparkles, Trash2 } from 'lucide-react'

import { ARTWORK, imageURL } from '../../api/client'
import type { ScrapeTask } from '../../types/scraper'
import { formatTime, taskStatusMeta } from '../StrmManagePage'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { PROVIDER_LABELS, TYPE_LABELS } from './scrapeLabels'

export function ScrapeDetailModal({
  task,
  onClose,
  onRetry,
  onCancel,
  onDelete,
  onCopy,
}: {
  task: ScrapeTask
  onClose: () => void
  onRetry: (t: ScrapeTask) => void
  onCancel: (t: ScrapeTask) => void
  onDelete: (t: ScrapeTask) => void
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
          <Sparkles size={16} className="text-[var(--app-brand-text)]" />
          <span>刮削任务详情</span>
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

            <Button variant="primary" size="sm" onClick={() => onRetry(task)} icon={<RefreshCw size={13} />}>
              重新刮削
            </Button>

            <Button variant="ghost" size="sm" onClick={onClose}>
              关闭
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Matched Poster / Info Banner */}
        {task.matched_title ? (
          <div className="glass-flat flex gap-4 rounded-glass-lg p-4">
            {task.poster_url && (
              <img
                src={imageURL(task.poster_url, undefined, ARTWORK.posterTiny)}
                alt=""
                className="h-28 w-20 shrink-0 rounded-glass-sm object-cover shadow-md"
              />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[var(--app-accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--app-on-accent)]">
                  已匹配
                </span>
                {task.provider && (
                  <span className="rounded border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-text)]">
                    {PROVIDER_LABELS[task.provider] ?? task.provider}
                  </span>
                )}
              </div>
              <h4 className="truncate font-display text-base font-extrabold text-[var(--app-text)]">
                {task.matched_title}
              </h4>
              <div className="flex items-center gap-3 text-[11px] text-[var(--app-muted)]">
                {task.matched_year > 0 && <span>年份：{task.matched_year}</span>}
                <span>类型：{TYPE_LABELS[task.media_type] ?? task.media_type}</span>
              </div>
              {task.media_id && (
                <Link
                  to={`/media/${task.media_id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 pt-1 font-semibold text-[var(--app-brand-text)] hover:underline"
                >
                  <span>在媒体详情中查看</span>
                  <ExternalLink size={11} />
                </Link>
              )}
            </div>
          </div>
        ) : null}

        {/* Media Info Box */}
        <div className="glass-flat space-y-3 rounded-glass-lg p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-muted)]">原始媒体标题</span>
            <span className="select-all truncate font-bold text-[var(--app-text)]">{task.media_title}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-muted)]">所属媒体库</span>
            <span className="font-medium text-[var(--app-text)]">{task.library_name}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-muted)]">媒体库类型</span>
            <span className="font-medium text-[var(--app-text)]">
              {TYPE_LABELS[task.media_type] ?? task.media_type}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-muted)]">当前状态</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.cls}`}>
              {task.status === 'done' ? '已匹配' : task.status === 'failed' ? '未匹配' : status.label}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-muted)]">剧照/海报刮削</span>
            <span className="font-medium text-[var(--app-text)]">{task.episode_images ? '开启' : '关闭'}</span>
          </div>
        </div>

        {/* File path */}
        <div className="space-y-2">
          <div className="flex items-center justify-between font-medium text-[var(--app-muted)]">
            <span>磁盘文件路径</span>
            <button
              type="button"
              onClick={() => onCopy(task.media_path, '文件路径')}
              className="inline-flex items-center gap-1 text-[var(--app-brand-text)] hover:underline"
            >
              <Copy size={11} /> 复制
            </button>
          </div>
          <div className="glass-flat select-all break-all rounded-glass-sm p-3 font-mono text-[11px] text-[var(--app-text)]">
            {task.media_path}
          </div>
        </div>

        {/* Error Message Box */}
        {task.error && (
          <div className="space-y-2">
            <div className="flex items-center justify-between font-medium text-[var(--app-danger-text)]">
              <span className="flex items-center gap-1">
                <AlertCircle size={13} /> 刮削未匹配 / 异常详情
              </span>
              <button
                type="button"
                onClick={() => onCopy(task.error, '错误日志')}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Copy size={11} /> 复制日志
              </button>
            </div>
            <div className="select-all whitespace-pre-wrap break-all rounded-glass-sm border border-[#ff3b30]/30 bg-[var(--app-danger-soft)] p-3 font-mono text-[11px] text-[var(--app-danger-text)]">
              {task.error}
            </div>
          </div>
        )}

        {/* Timeline */}
        <div className="grid grid-cols-2 gap-3 border-t border-[var(--app-border)] pt-2 text-[11px] text-[var(--app-muted)]">
          <div>入队时间：{formatTime(task.created_at)}</div>
          {task.started_at && <div>开始刮削：{formatTime(task.started_at)}</div>}
          {task.finished_at && <div>完成时间：{formatTime(task.finished_at)}</div>}
        </div>
      </div>
    </Modal>
  )
}
