/**
 * Emby 视图密度契约（纯前端展示状态，不改 URL 语义与后端查询）。
 *
 * - poster  海报视图：2:3 海报 + 标题 + 年份/时长
 * - compact 紧凑视图：更小的海报 + 单行标题 + 年份·时长
 * - list    列表视图：整行卡片（缩略图在左，标题/年份/时长/评分/集数在右）
 */
export type MediaDensity = 'poster' | 'compact' | 'list'

export const MEDIA_DENSITY_VALUES: ReadonlyArray<MediaDensity> = ['poster', 'compact', 'list']

/** 海报视图网格：与原有断点保持一致（手机上单卡约 100px 宽，间距收到 gap-3）。 */
export const MEDIA_GRID_CLASS =
  'grid grid-cols-3 gap-3 sm:gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8'

/** 紧凑视图网格：列数更多、间距更小。 */
export const MEDIA_GRID_CLASS_COMPACT =
  'grid grid-cols-4 gap-2.5 sm:grid-cols-5 sm:gap-3 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-9 2xl:grid-cols-10'

/** 列表视图网格：单列，行高由内容决定（Virtuoso 原生测量支持不等高行）。 */
export const MEDIA_GRID_CLASS_LIST = 'grid grid-cols-1 gap-2 sm:gap-2.5'

export function mediaGridClass(density: MediaDensity): string {
  if (density === 'compact') return MEDIA_GRID_CLASS_COMPACT
  if (density === 'list') return MEDIA_GRID_CLASS_LIST
  return MEDIA_GRID_CLASS
}

/** 探针不可用时的兜底列数（与 grid 类名的断点保持一致）。 */
export function fallbackColumns(width: number, density: MediaDensity = 'poster'): number {
  if (density === 'list') return 1
  if (density === 'compact') {
    if (width >= 1536) return 10
    if (width >= 1280) return 9
    if (width >= 1024) return 8
    if (width >= 768) return 6
    if (width >= 640) return 5
    return 4
  }
  if (width >= 1536) return 8
  if (width >= 1280) return 7
  if (width >= 1024) return 6
  if (width >= 768) return 5
  if (width >= 640) return 4
  return 3
}
