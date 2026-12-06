import { Sparkles } from 'lucide-react'

import { BackgroundTasksPanel } from './BackgroundTasksPanel'
import { ScraperQueuePage } from './ScraperQueuePage'

/**
 * 任务队列：刮削任务与后台任务的统一入口。
 *
 * STRM 元数据下载/上传队列与云下载模块已下线，这里只保留刮削队列；
 * 旧链接中的 ?type=download / ?type=upload 会被忽略而非报错。
 */
export function TaskQueuePage() {
  return (
    <div className="space-y-5">
      <BackgroundTasksPanel />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--app-text)]">任务队列</h1>
          <p className="mt-0.5 text-sm text-[var(--app-muted)]">刮削任务与后台任务的统一入口，按状态与媒体库筛选查看</p>
        </div>
      </div>

      <section>
        <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold text-[var(--app-text)]">
          <Sparkles size={18} className="text-[var(--app-brand-text)]" />
          刮削队列
        </h2>
        <ScraperQueuePage embedded />
      </section>
    </div>
  )
}
