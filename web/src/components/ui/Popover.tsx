import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

import { useDialogBehavior } from './useDialogBehavior'

export type PopoverAlign = 'start' | 'end'

export type PopoverProps = {
  open: boolean
  onClose: () => void
  /** 触发元素引用，用于锚定定位 */
  anchorRef: RefObject<HTMLElement | null>
  children: ReactNode
  align?: PopoverAlign
  /** 桌面端面板宽度（Tailwind 类，默认 w-80） */
  widthClassName?: string
  className?: string
  ariaLabel?: string
}

const VIEWPORT_MARGIN = 12

/**
 * 锚定浮层（glass-3）。用于库页筛选面板、排序下拉、用户菜单等。
 * - 桌面端锚定在触发元素下方，自动夹在视口内
 * - 移动端（<640px）自动转为底部抽屉，避免小屏上浮层被裁切
 * - 点击外部 / Esc 关闭，焦点移入与归还，背景滚动锁定
 */
export function Popover({
  open,
  onClose,
  anchorRef,
  children,
  align = 'start',
  widthClassName = 'w-80',
  className,
  ariaLabel,
}: PopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<{ top: number; left: number; maxHeight: number } | null>(null)
  const [isMobile, setIsMobile] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia('(max-width: 639px)').matches,
  )

  useDialogBehavior({ open, onClose, containerRef: panelRef, lockScroll: isMobile })

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const panelWidth = panelRef.current?.offsetWidth ?? 320

    let left = align === 'end' ? rect.right - panelWidth : rect.left
    left = Math.min(Math.max(left, VIEWPORT_MARGIN), Math.max(VIEWPORT_MARGIN, viewportWidth - panelWidth - VIEWPORT_MARGIN))

    // 下方空间不足且上方更宽裕时翻到上方
    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_MARGIN
    const spaceAbove = rect.top - VIEWPORT_MARGIN
    const maxHeight = Math.max(180, spaceBelow >= 240 || spaceBelow >= spaceAbove ? spaceBelow : spaceAbove)
    const top = spaceBelow >= 240 || spaceBelow >= spaceAbove ? rect.bottom + 8 : Math.max(VIEWPORT_MARGIN, rect.top - maxHeight - 8)

    setStyle({ top, left, maxHeight })
  }, [anchorRef, align])

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null)
      return undefined
    }
    updatePosition()
    const media = window.matchMedia('(max-width: 639px)')
    const handleMedia = () => setIsMobile(media.matches)
    handleMedia()
    media.addEventListener('change', handleMedia)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      media.removeEventListener('change', handleMedia)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  // 点击外部关闭（面板与触发元素之外的区域）
  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [open, onClose, anchorRef])

  if (!open) return null

  return createPortal(
    isMobile ? (
      <div className="fixed inset-0 z-[120] flex items-end justify-center">
        <div className="animate-overlay-in absolute inset-0 bg-black/45 backdrop-blur-sm" aria-hidden onClick={onClose} />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          tabIndex={-1}
          className={clsx(
            'popover-panel relative z-10 flex w-full flex-col outline-none',
            'max-h-[86dvh] glass-3 rounded-t-glass-2xl pb-[max(1rem,env(safe-area-inset-bottom))]',
            className,
          )}
        >
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[var(--app-border-strong)]" aria-hidden />
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2 pt-3">{children}</div>
        </div>
      </div>
    ) : (
      <div
        ref={panelRef}
        role="dialog"
        aria-label={ariaLabel}
        tabIndex={-1}
        style={style ? { top: style.top, left: style.left, maxHeight: style.maxHeight } : undefined}
        className={clsx(
          'popover-panel fixed z-[120] flex flex-col outline-none',
          'glass-3 rounded-glass-lg',
          widthClassName,
          className,
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
      </div>
    ),
    document.body,
  )
}
