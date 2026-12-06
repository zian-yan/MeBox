import { useEffect, useState } from 'react'
import { Dices, Loader2, X } from 'lucide-react'

import type { LibraryFacets } from '../api/library'
import { Button } from '../components/ui/Button'
import { Switch } from '../components/ui/Switch'
import {
  hasActiveFilters,
  normalizeYearRange,
  type LibraryFilterParams,
} from '../utils/libraryFilters'

type LibraryFilterBarProps = {
  facets: LibraryFacets | null
  loadingFacets: boolean
  filters: LibraryFilterParams
  onApply: (filters: LibraryFilterParams) => void
  onReset: () => void
  /** 「随便看看」：接收面板当前有效草稿（已与 URL 保持同步后）作为筛选条件。 */
  onRandom: (filters: LibraryFilterParams) => void
  randomBusy: boolean
  /** 面板由父级的 Popover 承载：关闭时回调（应用/重置/随机后自动收起）。 */
  onClose?: () => void
}

// LibraryFilterBar 提供库内筛选与「随便看看」。
//
// 交互约定：面板内的改动先落到本地 draft，点「应用」才写回 URL 并重新查询。
// 类型多选是高频操作，逐个触发请求会让大库反复重扫，因此不做即时生效。
//
// Emby 版式：筛选不再是常驻面板，而是由工具条「筛选」按钮触发的浮层内容。
export function LibraryFilterBar({
  facets,
  loadingFacets,
  filters,
  onApply,
  onReset,
  onRandom,
  randomBusy,
  onClose,
}: LibraryFilterBarProps) {
  const [draft, setDraft] = useState<LibraryFilterParams>(filters)
  const [yearMin, setYearMin] = useState(filters.year_min ? String(filters.year_min) : '')
  const [yearMax, setYearMax] = useState(filters.year_max ? String(filters.year_max) : '')
  const [ratingMin, setRatingMin] = useState(filters.rating_min ? String(filters.rating_min) : '')

  // URL 变化（例如浏览器返回）时把草稿同步回来，避免面板显示与结果不一致。
  useEffect(() => {
    setDraft(filters)
    setYearMin(filters.year_min ? String(filters.year_min) : '')
    setYearMax(filters.year_max ? String(filters.year_max) : '')
    setRatingMin(filters.rating_min ? String(filters.rating_min) : '')
  }, [filters])

  const active = hasActiveFilters(filters)
  // facets 缺失或结构不符（例如接口报错返回了别的载荷）时按「没有类型」处理，
  // 不让面板因为一次异常响应整页崩掉。
  const genreList = Array.isArray(facets?.genres) ? facets.genres : []
  const draftGenres = Array.isArray(draft.genres) ? draft.genres : []

  const toggleGenre = (name: string) => {
    setDraft((prev) => {
      const current = Array.isArray(prev.genres) ? prev.genres : []
      const exists = current.includes(name)
      return {
        ...prev,
        genres: exists ? current.filter((item) => item !== name) : [...current, name],
      }
    })
  }

  /** 把当前草稿（含年份/评分输入框）合并成一个完整的 LibraryFilterParams。 */
  const collectDraft = (): LibraryFilterParams => {
    const range = normalizeYearRange(
      yearMin ? Number(yearMin) : undefined,
      yearMax ? Number(yearMax) : undefined,
    )
    const rating = ratingMin ? Number(ratingMin) : undefined
    return {
      genres: draftGenres,
      ...range,
      rating_min: Number.isFinite(rating) && (rating ?? 0) > 0 ? rating : undefined,
      unwatched: draft.unwatched,
    }
  }

  const apply = () => {
    onApply(collectDraft())
    onClose?.()
  }

  /** 随便看看：若草稿与已应用的筛选不同，先把草稿写入 URL，再用草稿发起随机。
   *  这样「应用筛选」与「随便看看」之间的不一致窗口缩短到零。 */
  const handleRandom = () => {
    const effective = collectDraft()
    // 简单比对：序列化为 JSON 后对比，草稿改动均可检测到。
    const draftChanged = JSON.stringify(effective) !== JSON.stringify(filters)
    if (draftChanged) {
      onApply(effective)
    }
    onRandom(effective)
    onClose?.()
  }

  const reset = () => {
    setDraft({ genres: [] })
    setYearMin('')
    setYearMax('')
    setRatingMin('')
    onReset()
    onClose?.()
  }

  return (
    <div className="w-full min-w-[280px] space-y-4 sm:w-80">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--app-text)]">筛选</span>
        <div className="flex items-center gap-2">
          {active && (
            <Button variant="ghost" size="sm" onClick={reset} icon={<X size={12} />}>
              清除筛选
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleRandom}
            loading={randomBusy}
            icon={randomBusy ? undefined : <Dices size={13} />}
            title="按当前筛选条件随机播放一条"
          >
            随便看看
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--app-muted)]">类型</div>
        {loadingFacets ? (
          <div className="flex items-center gap-2 py-2 text-xs text-[var(--app-muted)]">
            <Loader2 size={14} className="animate-spin" />
            正在加载类型…
          </div>
        ) : genreList.length === 0 ? (
          <div className="py-2 text-xs text-[var(--app-muted)]">这个媒体库还没有刮削出类型信息</div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {genreList.map((genre) => {
              const selected = draftGenres.includes(genre.name)
              return (
                <button
                  key={genre.name}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleGenre(genre.name)}
                  className={
                    'rounded-full border px-2.5 py-1 text-xs transition-all duration-200 ease-apple active:scale-[0.97] ' +
                    (selected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                      : 'border-[var(--app-border)] text-[var(--app-subtle)] hover:bg-[var(--app-hover)]')
                  }
                >
                  {genre.name}
                  <span className="ml-1 opacity-70">{genre.count}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold text-[var(--app-muted)]">
          年份
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="number"
              className="glass-input w-20 !py-2"
              placeholder={facets?.year_min ? String(facets.year_min) : '不限'}
              value={yearMin}
              onChange={(e) => setYearMin(e.target.value)}
            />
            <span className="text-[var(--app-muted)]">–</span>
            <input
              type="number"
              className="glass-input w-20 !py-2"
              placeholder={facets?.year_max ? String(facets.year_max) : '不限'}
              value={yearMax}
              onChange={(e) => setYearMax(e.target.value)}
            />
          </div>
        </label>

        <label className="text-xs font-semibold text-[var(--app-muted)]">
          最低评分
          <input
            type="number"
            step="0.5"
            min="0"
            max="10"
            className="glass-input mt-1 w-20 !py-2"
            placeholder="不限"
            value={ratingMin}
            onChange={(e) => setRatingMin(e.target.value)}
          />
        </label>

        <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-[var(--app-muted)]">
          <Switch
            checked={Boolean(draft.unwatched)}
            onChange={(checked) => setDraft((prev) => ({ ...prev, unwatched: checked }))}
            ariaLabel="只看未看完"
          />
          只看未看完
        </label>
      </div>

      <div className="flex justify-end border-t border-[var(--app-border)] pt-3">
        <Button variant="primary" size="sm" onClick={apply}>
          应用筛选
        </Button>
      </div>
    </div>
  )
}
