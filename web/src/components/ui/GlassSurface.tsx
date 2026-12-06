import type { ElementType, HTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'

/**
 * 玻璃材质层级。全站统一入口，页面不再手写 backdrop-filter。
 *
 * - bar      外壳层（顶栏 / 侧栏 / 底部导航 / 工具条），最通透
 * - panel    内容面板（详情卡 / 设置分组 / 剧集列表容器）
 * - elevated 内容面板 + 更深阴影（Hero 上的浮块、统计卡）
 * - popover  浮层（弹窗 / 抽屉 / 下拉 / 筛选面板 / Toast），最实
 * - card     重复内容卡片（海报 / 列表行 / 剧集行 / 头像），默认不开模糊
 */
export type GlassLevel = 'bar' | 'card' | 'panel' | 'elevated' | 'popover'

export type GlassSurfaceProps = HTMLAttributes<HTMLElement> & {
  level?: GlassLevel
  /**
   * 是否启用 backdrop-filter。默认仅 card 层级关闭：
   * backdrop-filter 需对背后内容做离屏模糊，成本随元素数量与面积线性增长，
   * 长列表里每张卡都开会明显拖慢滚动。
   */
  blurred?: boolean
  as?: 'div' | 'section' | 'aside' | 'header' | 'nav' | 'article' | 'ul' | 'li'
  /** 悬停上浮 + 阴影加深（仅鼠标设备生效，依赖 tailwind hoverOnlyWhenSupported） */
  interactive?: boolean
  children?: ReactNode
}

const LEVEL_CLASS: Record<GlassLevel, string> = {
  bar: 'glass-1 rounded-glass-xl',
  panel: 'glass-2 rounded-glass-xl',
  elevated: 'glass-2 rounded-glass-xl shadow-glass-2',
  popover: 'glass-3 rounded-glass-lg',
  card: 'glass-flat rounded-glass-lg',
}

const BLURRED_CLASS: Record<GlassLevel, string> = {
  bar: 'glass-1 rounded-glass-xl',
  panel: 'glass-2 rounded-glass-xl',
  elevated: 'glass-2 rounded-glass-xl shadow-glass-2',
  popover: 'glass-3 rounded-glass-lg',
  card: 'glass-2 rounded-glass-lg',
}

export function GlassSurface({
  level = 'panel',
  blurred,
  as: Component = 'div',
  interactive = false,
  className,
  children,
  ...rest
}: GlassSurfaceProps) {
  // card 默认不模糊，其余层级默认模糊；显式传入 blurred 时以传入值为准。
  const useBlur = blurred ?? level !== 'card'
  const Tag = Component as ElementType

  return (
    <Tag
      className={clsx(
        useBlur ? BLURRED_CLASS[level] : LEVEL_CLASS[level],
        interactive &&
          'transition-all duration-250 ease-apple hover:-translate-y-0.5 hover:shadow-card-hover active:translate-y-0 active:scale-[0.99]',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}
