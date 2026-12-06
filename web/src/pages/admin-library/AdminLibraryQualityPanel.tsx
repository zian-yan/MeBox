import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ImageOff, Loader2, RefreshCw, Search, WifiOff } from 'lucide-react'

import { qualityAPI, type MediaQualityIssue } from '../../api/quality'
import { Button } from '../../components/ui/Button'

type IssueCard = {
  issue: MediaQualityIssue
  title: string
  description: string
  icon: typeof Search
  accent: string
}

const CARDS: IssueCard[] = [
  {
    issue: 'poster',
    title: '缺少海报',
    description: '没有刮到封面，列表与详情页会显示占位图。',
    icon: ImageOff,
    accent: 'text-[var(--app-warning-text)]',
  },
  {
    issue: 'unmatched',
    title: '未匹配元数据',
    description: '扫描入库但还没匹配到 TMDB / Bangumi 等来源。',
    icon: Search,
    accent: 'text-[var(--app-brand-text)]',
  },
  {
    issue: 'missing',
    title: '文件失联',
    description: '源文件已不在原路径，播放时会直接失败。',
    icon: WifiOff,
    accent: 'text-[var(--app-danger-text)]',
  },
]

/**
 * 存储与质量：质量问题计数卡。
 *
 * 只统计总数并跳到已有的 `/quality` 页面处理明细——那边依赖 `useSearchParams`
 * 的 issue/page，直接内嵌会改写当前管理页的 URL。
 */
export function AdminLibraryQualityPanel() {
  const [counts, setCounts] = useState<Record<MediaQualityIssue, number | null>>({
    poster: null,
    unmatched: null,
    missing: null,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    void Promise.all(CARDS.map((card) => qualityAPI.list(card.issue, 1, 1)))
      .then((results) => {
        if (cancelled) return
        const next: Record<MediaQualityIssue, number | null> = { poster: 0, unmatched: 0, missing: 0 }
        results.forEach((result, index) => {
          next[CARDS[index].issue] = result.total ?? 0
        })
        setCounts(next)
      })
      .catch((err) => {
        if (cancelled) return
        console.error('读取质量问题统计失败', err)
        setError('读取质量问题统计失败，请重试')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [revision])

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--app-text)]">媒体质量问题</h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">点击卡片进入质量检查页，按分类逐条处理</p>
        </div>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => setRevision((v) => v + 1)}>
          重新统计
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[var(--app-danger-text)]">
          {error}
          <button
            type="button"
            className="ml-2 underline"
            onClick={() => setRevision((v) => v + 1)}
          >
            重试
          </button>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {CARDS.map((card) => {
          const Icon = card.icon
          const value = counts[card.issue]
          return (
            <Link
              key={card.issue}
              to={card.issue === 'unmatched' ? '/quality' : `/quality?issue=${card.issue}`}
              className="glass-panel group flex flex-col gap-2 transition-all duration-250 ease-apple hover:-translate-y-1 hover:!border-[var(--app-brand-border)]"
            >
              <div className="flex items-center justify-between">
                <span className={`flex h-9 w-9 items-center justify-center rounded-glass-sm bg-[var(--app-control-bg)] ${card.accent}`}>
                  <Icon size={17} />
                </span>
                <ArrowRight
                  size={15}
                  className="text-[var(--app-muted)] transition-transform duration-250 group-hover:translate-x-0.5 group-hover:text-[var(--app-brand-text)]"
                />
              </div>
              <p className="font-display text-2xl font-bold text-[var(--app-text)]">
                {loading || value === null ? (
                  <Loader2 size={20} className="animate-spin text-[var(--app-muted)]" />
                ) : (
                  value.toLocaleString()
                )}
              </p>
              <p className="text-xs font-semibold text-[var(--app-text)]">{card.title}</p>
              <p className="text-[11px] leading-5 text-[var(--app-muted)]">{card.description}</p>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
