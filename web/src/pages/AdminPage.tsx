import { Users } from 'lucide-react'

import { AdminUsersPanel } from './AdminUsersPanel'

export function AdminPage() {
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <Users className="h-6 w-6 text-[var(--app-brand-text)]" />
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--app-text)]">用户管理</h1>
          <p className="text-sm text-[var(--app-muted)]">
            管理系统用户账号、角色权限以及密码重置与启禁用操作。
          </p>
        </div>
      </header>

      <AdminUsersPanel />
    </div>
  )
}
