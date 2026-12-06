import { Link } from 'react-router-dom'
import { ArrowLeft, Menu, X } from 'lucide-react'
import clsx from 'clsx'

import {
  LAYOUT_NAV_ITEMS,
  type LayoutNavItem,
} from './layoutNavigation'
import { SidebarLink } from './LayoutSidebarNav'

export type LayoutSidebarContentProps = {
  isSidebarOpen: boolean
  isMobileDrawerOpen: boolean
  isAdmin: boolean
  can: (key: string) => boolean
  onToggleSidebar: () => void
  onCloseMobileDrawer: () => void
  variant?: 'media' | 'admin'
}

export function LayoutSidebarContent({
  isSidebarOpen,
  isMobileDrawerOpen,
  isAdmin,
  can,
  onToggleSidebar,
  onCloseMobileDrawer,
  variant = 'admin',
}: LayoutSidebarContentProps) {
  const sidebarExpanded = isSidebarOpen || isMobileDrawerOpen
  const adminItems = visibleSidebarItems({ isAdmin, can, items: LAYOUT_NAV_ITEMS })

  return (
    <div className="glass-1 flex h-full min-h-0 flex-col overflow-hidden rounded-glass-xl">
      <LayoutSidebarHeader
        sidebarExpanded={sidebarExpanded}
        onToggleSidebar={onToggleSidebar}
        onCloseMobileDrawer={onCloseMobileDrawer}
      />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
        {/* 窄屏媒体浏览抽屉不展示 MEDIA_NAV_ITEMS：底部导航与用户菜单已覆盖 */}
        {variant !== 'media' || adminItems.length > 0 ? (
          <LayoutSidebarNav items={adminItems} sidebarExpanded={sidebarExpanded} />
        ) : null}
      </div>
      <LayoutSidebarHomeBack sidebarExpanded={sidebarExpanded} />
    </div>
  )
}

function visibleSidebarItems({
  isAdmin,
  can,
  items,
}: Pick<LayoutSidebarContentProps, 'isAdmin' | 'can'> & { items: LayoutNavItem[] }): LayoutNavItem[] {
  return items.filter(
    (item) => (!item.adminOnly || isAdmin) && (!item.permission || can(item.permission)),
  )
}

function LayoutSidebarHeader({
  sidebarExpanded,
  onToggleSidebar,
  onCloseMobileDrawer,
}: {
  sidebarExpanded: boolean
  onToggleSidebar: () => void
  onCloseMobileDrawer: () => void
}) {
  return (
    <div className="flex h-16 shrink-0 items-center justify-between px-4">
      <Link to="/" className="flex items-center gap-2.5">
        <img
          src="/brand/logo-192.png"
          alt="MeBox"
          className="h-9 w-9 shrink-0 rounded-[10px] object-contain"
        />
        {sidebarExpanded && (
          <span className="font-display text-[17px] font-semibold tracking-[-0.01em] text-[var(--app-text)] animate-fade-slide-in">
            MeBox
          </span>
        )}
      </Link>
      <SidebarIconButton className="hidden lg:block" onClick={onToggleSidebar} ariaLabel="折叠或展开侧栏">
        <Menu size={18} />
      </SidebarIconButton>
      <SidebarIconButton className="block lg:hidden" onClick={onCloseMobileDrawer} ariaLabel="关闭菜单">
        <X size={18} />
      </SidebarIconButton>
    </div>
  )
}

function LayoutSidebarNav({
  items,
  sidebarExpanded,
}: {
  items: LayoutNavItem[]
  sidebarExpanded: boolean
}) {
  return (
    <nav className="space-y-0.5 px-2.5 py-3">
      {items.map((item) => {
        const ItemIcon = item.icon
        return (
          <SidebarLink
            key={item.to}
            to={item.to}
            icon={<ItemIcon size={18} />}
            label={item.label}
            end={item.end}
            collapsed={!sidebarExpanded}
          />
        )
      })}
    </nav>
  )
}

function LayoutSidebarHomeBack({ sidebarExpanded }: { sidebarExpanded: boolean }) {
  return (
    <div className="shrink-0 border-t border-[var(--app-border)] p-2.5">
      <Link
        to="/"
        className={clsx(
          'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-300 ease-apple',
          sidebarExpanded
            ? 'justify-start text-[var(--app-muted)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
            : 'justify-center text-[var(--app-muted)] hover:text-[var(--app-text)]',
        )}
        title="返回系统首页"
      >
        <ArrowLeft size={18} className="transition-transform group-hover:-translate-x-0.5" />
        {sidebarExpanded && <span>返回系统首页</span>}
      </Link>
    </div>
  )
}

function SidebarIconButton({
  children,
  className,
  onClick,
  ariaLabel,
}: {
  children: React.ReactNode
  className: string
  onClick: () => void
  ariaLabel: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={clsx(
        'flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-muted)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.94]',
        className,
      )}
    >
      {children}
    </button>
  )
}