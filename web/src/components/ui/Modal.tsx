import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { X } from 'lucide-react'

import { useDialogBehavior } from './useDialogBehavior'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl'

export type ModalProps = {
  open: boolean
  onClose: () => void
  title?: ReactNode
  /** 桌面居中玻璃卡 / 移动端自动转底部抽屉 */
  size?: ModalSize
  footer?: ReactNode
  children: ReactNode
  /** 关闭时是否归还焦点（默认 true） */
  restoreFocus?: boolean
  /** 点击遮罩是否关闭（默认 true） */
  closeOnOverlay?: boolean
  /** 隐藏右上角关闭按钮（表单类弹窗自己提供取消按钮时可用） */
  hideCloseButton?: boolean
  className?: string
  /** 面板内容区是否可滚动（默认 true） */
  scrollBody?: boolean
  /**
   * 内容区附加类名。滚动交给内部分区接管时（`scrollBody={false}`），
   * 用它把内容区变成 `flex flex-col`，让内部 `flex-1 min-h-0` 的列表真正拿到高度。
   */
  bodyClassName?: string
}

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
}

/**
 * 统一弹窗。23 处手写覆盖层的落点：
 * - 桌面端居中玻璃卡，移动端底部抽屉（圆角只在顶部）
 * - role="dialog" + aria-modal、Esc 关闭、焦点移入与归还、背景滚动锁定
 * - 底部操作区在移动端留出 safe-area，按钮不低于 44px
 */
export function Modal({
  open,
  onClose,
  title,
  size = 'md',
  footer,
  children,
  restoreFocus = true,
  closeOnOverlay = true,
  hideCloseButton = false,
  className,
  scrollBody = true,
  bodyClassName,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogBehavior({ open, onClose, containerRef: panelRef, restoreFocus })

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
      onClick={closeOnOverlay ? onClose : undefined}
    >
      <div className="animate-overlay-in absolute inset-0 bg-black/45 backdrop-blur-sm" aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className={clsx(
          'modal-panel relative z-10 flex w-full flex-col outline-none',
          'max-h-[90dvh] sm:max-h-[86dvh]',
          'glass-3 rounded-t-glass-2xl sm:rounded-glass-xl',
          SIZE_CLASS[size],
          className,
        )}
      >
        {title ? (
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
            <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-[var(--app-text)]">{title}</h2>
            {hideCloseButton ? null : (
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition-colors duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
              >
                <X size={18} />
              </button>
            )}
          </div>
        ) : null}

        <div
          className={clsx(
            'min-h-0 flex-1 px-5 pb-5 sm:px-6',
            !title && 'pt-5',
            scrollBody && 'overflow-y-auto overscroll-contain',
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-[var(--app-border)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
