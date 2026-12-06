// 任务队列 / 操作反馈共用的格式化与状态工具。
//
// 原先这些函数寄居在 STRM 管理页里，随 STRM 管理模块下线迁移到独立文件，
// 供 PlayerPage、ScraperQueuePage、TaskQueuePage 等继续复用。

export function formatTime(value?: string | null): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function apiErrorMessage(err: unknown): string {
  const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
  return msg ?? '操作失败'
}

export function formatBytes(size: number): string {
  if (!size) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = size
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`
}

// 队列状态徽章
export function taskStatusMeta(status: string): { label: string; cls: string } {
  switch (status) {
    case 'pending':
      return { label: '排队中', cls: 'bg-[var(--app-control-bg)] text-[var(--app-muted)]' }
    case 'running':
      return { label: '进行中', cls: 'bg-brand-100 text-[var(--app-brand-text)]' }
    case 'done':
      return { label: '已完成', cls: 'bg-emerald-100 text-emerald-600' }
    case 'failed':
      return { label: '失败', cls: 'bg-rose-100 text-rose-600' }
    case 'canceled':
      return { label: '已取消', cls: 'bg-amber-100 text-amber-600' }
    default:
      return { label: status, cls: 'bg-[var(--app-control-bg)] text-[var(--app-muted)]' }
  }
}
