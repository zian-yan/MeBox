import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'

import { Button } from './ui/Button'
import { EmptyState } from './ui/EmptyState'

/**
 * 路由级错误边界：只包住当前路由内容（Outlet），崩溃时侧边栏 / 顶栏仍然保留，
 * 用户可以点「返回首页」或直接用侧边栏切换到别的页面（切换 pathname 会让父层
 * 的 keyed motion.div 重新挂载本边界，从而自动恢复），避免整页只剩一个刷新按钮
 * 导致「无法返回」。
 */
function RouteErrorFallback() {
  const navigate = useNavigate()
  return (
    <EmptyState
      className="mx-auto max-w-lg"
      icon={<AlertTriangle size={22} />}
      title="页面加载失败"
      description="当前页面遇到异常。你可以返回首页继续使用，或刷新后重试；其他页面不受影响。"
      action={
        <>
          <Button variant="primary" onClick={() => navigate('/')}>
            返回首页
          </Button>
          <Button variant="outline" onClick={() => window.location.reload()}>
            刷新页面
          </Button>
        </>
      }
    />
  )
}

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MeBox route crashed', error, info)
  }

  render() {
    if (this.state.hasError) return <RouteErrorFallback />
    return this.props.children
  }
}
