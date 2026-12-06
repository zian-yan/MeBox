import type { LucideIcon } from 'lucide-react'
import {
  Clock,
  AlertTriangle,
  ListChecks as SetupIcon,
  Heart,
  Home,
  Library,
  ListChecks,
  ListMusic,
  Settings,
  User,
  Users,
} from 'lucide-react'

export type LayoutNavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  permission?: string
  adminOnly?: boolean
}

export type HeaderBackTarget = {
  to: string
  label: string
}

export type MobileBottomNavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  match?: (pathname: string) => boolean
}

/** Desktop admin sidebar and admin mobile drawer. */
export const LAYOUT_NAV_ITEMS: LayoutNavItem[] = [
  { to: '/profile', label: '个人资料', icon: User },
  { to: '/admin/libraries', label: '媒体库管理', icon: Library, adminOnly: true },
  { to: '/queue', label: '任务队列', icon: ListChecks, adminOnly: true },
  { to: '/quality', label: '媒体质量', icon: AlertTriangle, adminOnly: true },
  { to: '/setup', label: '首次配置', icon: SetupIcon, adminOnly: true },
  { to: '/admin', label: '用户管理', icon: Users, adminOnly: true, end: true },
  { to: '/settings', label: '系统设置', icon: Settings, adminOnly: true },
]

/** Media browsing links for the mobile drawer when browsing libraries. */
export const MEDIA_NAV_ITEMS: LayoutNavItem[] = [
  { to: '/', label: '首页', icon: Home, end: true },
  { to: '/libraries', label: '媒体库', icon: Library },
  { to: '/favourites', label: '我的收藏', icon: Heart },
  { to: '/playlists', label: '播放列表', icon: ListMusic },
  { to: '/history', label: '观看历史', icon: Clock },
]

export const MOBILE_BOTTOM_NAV_ITEMS: MobileBottomNavItem[] = [
  { to: '/', label: '首页', icon: Home, end: true },
  {
    to: '/libraries',
    label: '媒体库',
    icon: Library,
    match: (p) => p === '/libraries' || p.startsWith('/library'),
  },
  { to: '/favourites', label: '收藏', icon: Heart },
  {
    to: '/playlists',
    label: '列表',
    icon: ListMusic,
    match: (p) => p === '/playlists' || p.startsWith('/playlist'),
  },
]

const ROOT_MEDIA_PATHS = new Set(['/', '/search', '/libraries', '/favourites', '/playlists', '/history'])

/** True only for the fullscreen player route (`/play` or `/play/:id`), not `/playlists`. */
export function isPlayerRoute(pathname: string): boolean {
  return pathname === '/play' || pathname.startsWith('/play/')
}

export function isRootMediaPath(pathname: string): boolean {
  return ROOT_MEDIA_PATHS.has(pathname)
}

export function isLibraryPath(pathname: string): boolean {
  return pathname === '/libraries' || pathname.startsWith('/library')
}

/** 侧边栏高亮：带 `end` 的链接要求精确匹配，其余按路径前缀匹配子路由。 */
export function isSidebarLinkActive(to: string, pathname: string, end?: boolean): boolean {
  return end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)
}

export function resolveHeaderBack(pathname: string): HeaderBackTarget | null {
  if (pathname.startsWith('/library/')) {
    return { to: '/libraries', label: '媒体库' }
  }
  // 统计页从观看历史进入，返回链也回到那里，而不是一路跳回首页。
  if (pathname === '/history/stats') {
    return { to: '/history', label: '观看历史' }
  }
  if (pathname === '/search' || pathname === '/playlists' || pathname === '/favourites' || pathname === '/history') {
    return { to: '/', label: '首页' }
  }
  if (pathname.startsWith('/playlist/')) {
    return { to: '/playlists', label: '播放列表' }
  }
  if (pathname.startsWith('/media/')) {
    return null
  }
  if (pathname === '/scraper/queue') {
    return { to: '/queue', label: '任务队列' }
  }
  if (
    pathname === '/profile' ||
    pathname === '/dlna' ||
    pathname === '/play-profiles' ||
    pathname === '/poster-wall'
  ) {
    return { to: '/', label: '首页' }
  }
  if (
    pathname === '/settings' ||
    pathname === '/admin' ||
    pathname === '/admin/libraries' ||
    pathname === '/queue' ||
    pathname === '/quality' ||
    pathname === '/setup'
  ) {
    return { to: '/', label: '首页' }
  }
  return null
}

export function shouldShowMobileBottomNav(pathname: string): boolean {
  if (isPlayerRoute(pathname)) return false
  return (
    pathname === '/' ||
    pathname === '/search' ||
    pathname === '/libraries' ||
    pathname.startsWith('/library') ||
    pathname.startsWith('/media') ||
    pathname === '/favourites' ||
    pathname === '/playlists' ||
    pathname.startsWith('/playlist') ||
    pathname === '/history' ||
    pathname === '/poster-wall'
  )
}
