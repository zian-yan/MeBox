import { Outlet } from 'react-router-dom'
import clsx from 'clsx'

import { LayoutSidebarContent, type LayoutSidebarContentProps } from './LayoutSidebarContent'
import { isPlayerRoute } from './layoutNavigation'
import { RouteErrorBoundary } from './RouteErrorBoundary'
import { useScrollMemory } from '../hooks/useScrollMemory'
import type { useLayoutSidebar } from './useLayoutSidebar'

type LayoutSidebarState = ReturnType<typeof useLayoutSidebar>

type LayoutSidebarProps = {
  children: React.ReactNode
  isSidebarOpen: boolean
}

type LayoutMobileSidebarProps = {
  children: React.ReactNode
  isOpen: boolean
  onClose: () => void
}

type LayoutSidebarsProps = Omit<
  LayoutSidebarContentProps,
  'isSidebarOpen' | 'isMobileDrawerOpen' | 'onToggleSidebar' | 'onCloseMobileDrawer'
> & {
  sidebar: LayoutSidebarState
  showSidebar: boolean
  sidebarVariant?: 'media' | 'admin'
}

type LayoutWorkspaceProps = {
  routeKey: string
  /** 滚动记忆的 key：含 query，让同一路径下的不同视图（如剧集面板）各记一份位置。 */
  scrollKey?: string
  userKey?: string
  showMobileBottomNav?: boolean
}

export { LayoutHeader } from './LayoutHeaderSections'

export function LayoutDesktopSidebar({ children, isSidebarOpen }: LayoutSidebarProps) {
  return (
    <aside
      className={clsx(
        'hidden min-h-0 h-full shrink-0 flex-col py-3 pl-3 transition-[width] duration-400 ease-apple lg:flex',
        isSidebarOpen ? 'w-[268px]' : 'w-[92px]',
      )}
    >
      {children}
    </aside>
  )
}

export function LayoutMobileSidebar({ children, isOpen, onClose }: LayoutMobileSidebarProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex lg:hidden">
      <div
        onClick={onClose}
        className="animate-overlay-in fixed inset-0 bg-black/40 backdrop-blur-md"
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="导航菜单"
        className="relative z-10 my-3 ml-3 flex h-[calc(100%-1.5rem)] min-h-0 w-[272px] max-w-[85vw] flex-col overflow-hidden rounded-glass-xl shadow-glass-3 animate-drawer-in"
      >
        {children}
      </div>
    </div>
  )
}

export function LayoutSidebars({
  sidebar,
  isAdmin,
  can,
  showSidebar,
  sidebarVariant = 'admin',
}: LayoutSidebarsProps) {
  const content = (
    <LayoutSidebarContent
      isSidebarOpen={sidebar.isSidebarOpen}
      isMobileDrawerOpen={sidebar.isMobileDrawerOpen}
      isAdmin={isAdmin}
      can={can}
      onToggleSidebar={sidebar.toggleSidebar}
      onCloseMobileDrawer={() => sidebar.setIsMobileDrawerOpen(false)}
      variant={sidebarVariant}
    />
  )

  if (!showSidebar) {
    return (
      <>
        <LayoutMobileSidebar
          isOpen={sidebar.isMobileDrawerOpen}
          onClose={() => sidebar.setIsMobileDrawerOpen(false)}
        >
          {content}
        </LayoutMobileSidebar>
      </>
    )
  }

  return (
    <>
      <LayoutDesktopSidebar isSidebarOpen={sidebar.isSidebarOpen}>{content}</LayoutDesktopSidebar>
      <LayoutMobileSidebar
        isOpen={sidebar.isMobileDrawerOpen}
        onClose={() => sidebar.setIsMobileDrawerOpen(false)}
      >
        {content}
      </LayoutMobileSidebar>
    </>
  )
}

export function LayoutWorkspace({
  routeKey,
  scrollKey,
  userKey = 'anonymous',
  showMobileBottomNav = false,
}: LayoutWorkspaceProps) {
  useScrollMemory(scrollKey ?? routeKey, userKey)

  const bottomPad = showMobileBottomNav
    ? 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-14'
    : ''

  if (isPlayerRoute(routeKey)) {
    return (
      <main className="flex flex-1 h-full w-full overflow-hidden">
        <RouteErrorBoundary>
          <Outlet />
        </RouteErrorBoundary>
      </main>
    )
  }

  return (
    <main
      id="app-main-scroll"
      className={clsx(
        'flex-1 overflow-y-auto [overflow-anchor:none] px-4 py-6 sm:px-6 md:px-8 md:py-9 lg:px-10',
        bottomPad,
      )}
    >
      <div className="mx-auto w-full max-w-[1680px]">
        <div key={routeKey} className="animate-page-in">
          <RouteErrorBoundary>
            <Outlet />
          </RouteErrorBoundary>
        </div>
      </div>
    </main>
  )
}

export { LayoutSidebarContent }
