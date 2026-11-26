import { Link, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { Menu } from 'lucide-react'

import { MOBILE_BOTTOM_NAV_ITEMS } from './layoutNavigation'

type MobileBottomNavProps = {
  onOpenMenu: () => void
}

export function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const location = useLocation()

  return (
    <nav
      className="fixed inset-x-3 bottom-3 z-40 lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="主导航"
    >
      <div className="mx-auto flex h-14 max-w-lg items-stretch justify-around gap-0.5 rounded-[20px] border border-[var(--app-border)] bg-[var(--app-glass-bg)] px-1.5 shadow-elevated backdrop-blur-2xl backdrop-saturate-150">
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = item.match
            ? item.match(location.pathname)
            : item.end
              ? location.pathname === item.to
              : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)

          return (
            <Link
              key={item.to}
              to={item.to}
              className={clsx(
                'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[10px] font-medium transition-colors duration-200',
                active
                  ? 'text-[var(--app-text)]'
                  : 'text-[var(--app-muted)] hover:text-[var(--app-text)]',
              )}
            >
              <Icon size={19} strokeWidth={active ? 2.5 : 1.9} />
              <span className="truncate">{item.label}</span>
            </Link>
          )
        })}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[10px] font-medium text-[var(--app-muted)] transition-colors duration-200 hover:text-[var(--app-text)]"
          aria-label="打开更多菜单"
        >
          <Menu size={19} strokeWidth={1.9} />
          <span>更多</span>
        </button>
      </div>
    </nav>
  )
}
