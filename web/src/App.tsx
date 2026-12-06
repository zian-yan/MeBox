import { Component, Suspense, lazy, type ErrorInfo, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'

import { appRoutes, type AppRoute } from './appRoutes'
import { Layout } from './components/Layout'
import { RequireAdmin, RequireAuth } from './components/RequireAuth'
import { Button } from './components/ui/Button'
import { EmptyState } from './components/ui/EmptyState'
import { Skeleton } from './components/ui/Skeleton'
import { ReaderMiniPlayer } from './pages/reader/ReaderMiniPlayer'
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const ReaderRoutes = lazy(() => import('./pages/reader/ReaderRoutes').then((m) => ({ default: m.default })))

const Loading = () => (
  <div className="mx-auto w-full max-w-[1680px] space-y-4 px-4 py-8 sm:px-6 md:px-8" aria-busy="true">
    <Skeleton className="h-8 w-56" />
    <Skeleton className="h-4 w-80" />
    <div className="grid grid-cols-2 gap-4 pt-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: 12 }, (_, index) => (
        <Skeleton key={index} className="aspect-[2/3] w-full rounded-glass-lg" />
      ))}
    </div>
  </div>
)

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MeBox UI crashed', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--app-bg)] px-6 py-16">
          <EmptyState
            className="w-full max-w-xl"
            icon={<AlertTriangle size={22} />}
            title="页面加载失败"
            description="当前页面遇到异常，刷新后会重新加载资源和登录状态。"
            action={
              <>
                <Button variant="primary" onClick={() => window.location.assign('/')}>
                  返回首页
                </Button>
                <Button variant="outline" onClick={() => window.location.reload()}>
                  刷新页面
                </Button>
              </>
            }
          />
        </div>
      )
    }
    return this.props.children
  }
}

function routeElement(route: AppRoute) {
  if (!route.adminOnly) return route.element
  return <RequireAdmin>{route.element}</RequireAdmin>
}

export default function App() {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* 阅读独立布局（不套影视 Layout，全屏沉浸） */}
          <Route
            path="/reader/*"
            element={
              <RequireAuth>
                <Suspense fallback={<Loading />}>
                  <ReaderRoutes />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/"
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            {appRoutes.map((route) => (
              <Route
                key={route.index ? 'index' : route.path}
                index={route.index}
                path={route.path}
                element={routeElement(route)}
              />
            ))}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {/* 听书迷你条：播放引擎常驻，离开阅读页后仍可从这里控制 */}
        <ReaderMiniPlayer />
      </Suspense>
    </AppErrorBoundary>
  )
}
