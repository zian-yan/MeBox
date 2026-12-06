import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

// 打开中的弹窗栈：嵌套弹窗（弹窗里再开弹窗）时，Esc 与 Tab 环绕只应由最上层处理，
// 否则外层弹窗会先被关掉。React 的 effect 按挂载顺序执行，后打开的弹窗在栈顶。
const dialogStack: symbol[] = []

/**
 * 弹窗 / 浮层的公共行为：Esc 关闭、打开时焦点移入、Tab 焦点环绕、关闭后焦点归还、背景滚动锁定。
 *
 * - 焦点环绕只在容器内可聚焦元素间循环，避免 Tab 跑到背景内容里。
 * - 背景滚动锁定用 overflow:hidden 而非 position:fixed，保留页面滚动位置；
 *   并补偿滚动条宽度，避免锁定瞬间页面横向抖动。
 */
export function useDialogBehavior({
  open,
  onClose,
  containerRef,
  restoreFocus = true,
  lockScroll = true,
}: {
  open: boolean
  onClose: () => void
  containerRef: RefObject<HTMLElement | null>
  restoreFocus?: boolean
  lockScroll?: boolean
}) {
  const previousFocus = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)

  // onClose 常随父组件重渲染变化；用 effect 同步到 ref，
  // 让 keydown 监听器始终调用最新回调而不必反复重绑。
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Esc 关闭 + Tab 焦点环绕
  useEffect(() => {
    if (!open) return undefined

    const id = Symbol('dialog')
    dialogStack.push(id)

    const handleKeyDown = (event: KeyboardEvent) => {
      // 只有栈顶弹窗响应键盘，嵌套时外层保持不动
      if (dialogStack[dialogStack.length - 1] !== id) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const container = containerRef.current
      if (!container) return
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (focusables.length === 0) {
        event.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      const index = dialogStack.lastIndexOf(id)
      if (index !== -1) dialogStack.splice(index, 1)
    }
  }, [open, containerRef])

  // 背景滚动锁定
  useEffect(() => {
    if (!open || !lockScroll) return undefined

    const previousOverflow = document.body.style.overflow
    const previousPadding = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`

    return () => {
      document.body.style.overflow = previousOverflow
      document.body.style.paddingRight = previousPadding
    }
  }, [open, lockScroll])

  // 打开时焦点移入、关闭后归还
  useEffect(() => {
    if (!open) return undefined

    previousFocus.current = document.activeElement as HTMLElement | null
    // 等一帧，确保 Portal 内容已挂载
    const raf = requestAnimationFrame(() => {
      const container = containerRef.current
      if (!container) return
      const target =
        container.querySelector<HTMLElement>('[data-autofocus]') ??
        container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
        container
      target.focus({ preventScroll: true })
    })

    return () => {
      cancelAnimationFrame(raf)
      if (restoreFocus) previousFocus.current?.focus?.({ preventScroll: true })
    }
  }, [open, containerRef, restoreFocus])
}
