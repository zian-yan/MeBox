import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Virtuoso } from 'react-virtuoso'
import clsx from 'clsx'

import {
  MEDIA_GRID_CLASS,
  fallbackColumns,
  type MediaDensity,
} from '../utils/mediaDensity'

export { MEDIA_GRID_CLASS, MEDIA_GRID_CLASS_COMPACT, MEDIA_GRID_CLASS_LIST } from '../utils/mediaDensity'

// VirtualMediaGrid 大库性能优化：
// 采用按行虚拟滚动（Row-based Virtualization）。相比 VirtuosoGrid 强制要求所有网格项
// 绝对等高且易受 CSS Grid 亚像素尺寸扰动引发死循环闪烁，按行使用基础 Virtuoso 组件
// 天然支持每行真实高度，并且每一行内部保持原生的响应式 CSS Grid 布局。
export function VirtualMediaGrid({
  totalCount,
  renderItem,
  gridClassName = MEDIA_GRID_CLASS,
  density = 'poster',
}: {
  totalCount: number
  renderItem: (index: number) => ReactNode
  /** 网格类名：探针与行渲染共用同一个，列表密度传单列类名即自动得到 columns=1 */
  gridClassName?: string
  /** 探针不可用时的兜底列数依据 */
  density?: MediaDensity
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(() => {
    if (typeof window !== 'undefined') {
      return fallbackColumns(window.innerWidth, density)
    }
    return 4
  })

  const updateColumns = useCallback(() => {
    if (probeRef.current) {
      const computed = window.getComputedStyle(probeRef.current).gridTemplateColumns
      if (computed && computed !== 'none') {
        const count = computed.trim().split(/\s+/).filter(Boolean).length
        if (count > 0) {
          setColumns((prev) => (prev !== count ? count : prev))
          return
        }
      }
    }
    const width = containerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0)
    if (width > 0) {
      const fallback = fallbackColumns(width, density)
      setColumns((prev) => (prev !== fallback ? fallback : prev))
    }
  }, [density])

  useLayoutEffect(() => {
    updateColumns()
  }, [updateColumns, gridClassName])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateColumns)
      return () => window.removeEventListener('resize', updateColumns)
    }
    const observer = new ResizeObserver(() => {
      updateColumns()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateColumns])

  const [scrollParent, setScrollParent] = useState<HTMLElement | null>(() => {
    return typeof document !== 'undefined' ? document.getElementById('app-main-scroll') : null
  })

  useEffect(() => {
    if (!scrollParent) {
      setScrollParent(document.getElementById('app-main-scroll'))
    }
  }, [scrollParent])

  const rowCount = Math.ceil(totalCount / columns)

  return (
    <div ref={containerRef} className="relative w-full">
      {/* 隐藏探针节点：跟随 gridClassName 的响应式断点自动计算当前列数 */}
      <div
        ref={probeRef}
        className={clsx(gridClassName, 'pointer-events-none invisible absolute h-0 w-full overflow-hidden')}
        aria-hidden="true"
      />

      {!scrollParent ? (
        <div className={gridClassName}>
          {Array.from({ length: Math.min(totalCount, columns * 4) }, (_, index) => (
            <div key={index}>{renderItem(index)}</div>
          ))}
        </div>
      ) : (
        <Virtuoso
          customScrollParent={scrollParent}
          totalCount={rowCount}
          overscan={800}
          itemContent={(rowIndex) => {
            const start = rowIndex * columns
            return (
              <div className={clsx(gridClassName, rowIndex < rowCount - 1 && 'pb-3 sm:pb-4')}>
                {Array.from({ length: columns }, (_, colIndex) => {
                  const itemIndex = start + colIndex
                  if (itemIndex >= totalCount) {
                    return <div key={colIndex} aria-hidden="true" />
                  }
                  return <div key={itemIndex}>{renderItem(itemIndex)}</div>
                })}
              </div>
            )
          }}
        />
      )}
    </div>
  )
}
