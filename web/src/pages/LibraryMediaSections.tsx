import { memo, type ReactNode } from 'react'
import { Film } from 'lucide-react'

import { LoadMoreSentinel } from '../components/LoadMoreSentinel'
import { MediaCard } from '../components/MediaCard'
import type { MediaActionGroup } from '../components/MediaActionMenu'
import { VirtualMediaGrid } from '../components/VirtualMediaGrid'
import { EmptyState } from '../components/ui/EmptyState'
import { mediaGridClass, type MediaDensity } from '../utils/mediaDensity'
import type { Media } from '../types'
import type { SeriesCard } from '../utils/groupSeries'

// 超过该数量后切换为虚拟滚动：DOM 只挂载视口内的卡片，大库不再线性劣化。
// 判定必须用“库的总量”而不是“已加载条数”：分页补页会把已加载条数推过阈值，
// 若此时才切换渲染方式，整块网格的 DOM 子树会被替换、容器高度瞬间塌陷，
// 浏览器随之把 scrollTop 夹回顶部，滚动记忆恢复得再好也会当场失效。
const VIRTUALIZE_THRESHOLD = 200

type LibraryMediaSectionsProps = {
  isSeries: boolean
  /** 当前列表的总条数（媒体库总量），用于稳定地决定是否走虚拟滚动。 */
  total: number
  items: Media[]
  seriesCards: SeriesCard[]
  selectedSeries: SeriesCard | null
  loading: boolean
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  cardActions: (media: Media) => ReactNode
  /** 管理员动作，注入统一操作菜单（刮削 / 探测 / NFO / 删除）。 */
  cardActionGroups?: (media: Media) => MediaActionGroup[]
  /** 菜单内操作完成后刷新当前列表。 */
  onMediaChanged?: () => void
  onSeriesClick: (series: SeriesCard) => void
  /** Emby 视图密度：决定卡片形态与网格列数（列表为单列）。 */
  viewMode?: MediaDensity
}

export function LibraryMediaSections({
  isSeries,
  total,
  items,
  seriesCards,
  selectedSeries,
  loading,
  hasMore,
  loadingMore,
  onLoadMore,
  cardActions,
  cardActionGroups,
  onMediaChanged,
  onSeriesClick,
  viewMode = 'poster',
}: LibraryMediaSectionsProps) {
  // 渲染方式在整次浏览里保持不变：总量超过阈值就一开始就用虚拟列表。
  const virtualizeByTotal = total > VIRTUALIZE_THRESHOLD

  return (
    <>
      {!isSeries && items.length > 0 && (
        <MediaGrid
          count={items.length}
          virtualize={virtualizeByTotal}
          density={viewMode}
          renderItem={(index) => {
            const media = items[index]
            // renderActions 传函数引用：MediaCard 重渲染时才构建操作按钮，
            // 配合 memo，父级无关状态变化不再级联重渲染全部卡片。
            return (
              <MediaCard
                key={media.id}
                media={media}
                density={viewMode}
                renderActions={cardActions}
                actionGroups={cardActionGroups}
                onMediaChanged={onMediaChanged}
              />
            )
          }}
        />
      )}

      {!isSeries && items.length === 0 && (
        <LibraryEmptyState message="该媒体库暂无内容，触发一次扫描后再来看看" />
      )}

      {isSeries && seriesCards.length > 0 && !selectedSeries && (
        <MediaGrid
          count={seriesCards.length}
          virtualize={virtualizeByTotal}
          density={viewMode}
          renderItem={(index) => {
            const series = seriesCards[index]
            return (
              <SeriesCardItem
                key={series.key}
                series={series}
                cardActions={cardActions}
                cardActionGroups={cardActionGroups}
                onMediaChanged={onMediaChanged}
                onSeriesClick={onSeriesClick}
                density={viewMode}
              />
            )
          }}
        />
      )}

      {isSeries && seriesCards.length === 0 && !loading && (
        <LibraryEmptyState message="该库尚未发现任何剧集，触发一次扫描后再来看看" />
      )}

      <LoadMoreSentinel hasMore={hasMore} loadingMore={loadingMore} onLoadMore={onLoadMore} />
    </>
  )
}

// 独立 memo 组件：onClick 闭包在其内部创建，props 均为稳定引用，
// 父级重渲染不会穿透到每张剧集卡片。
const SeriesCardItem = memo(function SeriesCardItem({
  series,
  cardActions,
  cardActionGroups,
  onMediaChanged,
  onSeriesClick,
  density,
}: {
  series: SeriesCard
  cardActions: (media: Media) => ReactNode
  cardActionGroups?: (media: Media) => MediaActionGroup[]
  onMediaChanged?: () => void
  onSeriesClick: (series: SeriesCard) => void
  density: MediaDensity
}) {
  return (
    <MediaCard
      media={series.rep}
      count={series.count}
      density={density}
      renderActions={cardActions}
      actionGroups={cardActionGroups}
      onMediaChanged={onMediaChanged}
      onClick={() => onSeriesClick(series)}
    />
  )
})

function MediaGrid({
  count,
  virtualize,
  density,
  renderItem,
}: {
  count: number
  virtualize: boolean
  density: MediaDensity
  renderItem: (index: number) => ReactNode
}) {
  const gridClassName = mediaGridClass(density)
  if (!virtualize) {
    return <div className={gridClassName}>{Array.from({ length: count }, (_, index) => renderItem(index))}</div>
  }
  return (
    <VirtualMediaGrid
      totalCount={count}
      renderItem={renderItem}
      gridClassName={gridClassName}
      density={density}
    />
  )
}

function LibraryEmptyState({ message }: { message: string }) {
  return <EmptyState icon={<Film size={22} />} title="这里还没有内容" description={message} />
}
