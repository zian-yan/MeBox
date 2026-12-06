import { useState } from 'react'
import { Library as LibraryIcon, Plus, RefreshCw } from 'lucide-react'

import { Button } from '../components/ui/Button'
import { Segmented } from '../components/ui/Segmented'
import { AdminLibraryPanel } from './AdminLibraryPanel'
import { AdminLibraryItemsPanel } from './admin-library/AdminLibraryItemsPanel'
import { AdminLibraryPermissionsPanel } from './admin-library/AdminLibraryPermissionsPanel'
import { AdminLibraryQualityPanel } from './admin-library/AdminLibraryQualityPanel'
import { AdminLibraryTagsPanel } from './admin-library/AdminLibraryTagsPanel'
import { LibraryStorageStats } from './LibraryStorageStats'

type SectionKey = 'libraries' | 'taxonomy' | 'permissions' | 'storage' | 'items'

const SECTIONS: Array<{ value: SectionKey; label: string }> = [
  { value: 'libraries', label: '库管理' },
  { value: 'taxonomy', label: '标签与分组' },
  { value: 'permissions', label: '权限' },
  { value: 'storage', label: '存储与质量' },
  { value: 'items', label: '条目' },
]

/**
 * 媒体库管理：把原本分散在浏览页、设置页与独立页的库管理能力集中到一处。
 *
 * 五个分区共用同一份后台鉴权与接口，删除掉的 STRM 管理 / 云下载入口不再出现
 * 在这里，播放链路（STRM 直链、网盘播放）不受影响。
 */
export function AdminLibrariesPage() {
  const [section, setSection] = useState<SectionKey>('libraries')
  // 以 revision 作 key 重新挂载分区，达到「刷新当前分区数据」的效果。
  const [revision, setRevision] = useState(0)

  // 顶部主按钮：切到库管理并把创建表单滚进视口（已在库管理时只滚动）。
  const focusCreateForm = () => {
    setSection('libraries')
    window.requestAnimationFrame(() => {
      document.getElementById('admin-library-create')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <div className="space-y-6 pb-16">
      <header className="glass-panel flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
          <LibraryIcon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-bold text-[var(--app-text)]">媒体库管理</h1>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            集中管理媒体库、标签分组、访问权限、存储与质量以及库内条目
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" icon={<Plus size={16} />} onClick={focusCreateForm}>
            新建媒体库
          </Button>
          <Button
            variant="outline"
            size="md"
            icon={<RefreshCw size={15} />}
            onClick={() => setRevision((value) => value + 1)}
            aria-label="刷新当前分区"
          >
            刷新
          </Button>
        </div>
      </header>

      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <Segmented<SectionKey>
          ariaLabel="媒体库管理分区"
          value={section}
          onChange={setSection}
          options={SECTIONS}
        />
      </div>

      <div key={`${section}-${revision}`} className="animate-page-in">
        {section === 'libraries' ? <AdminLibraryPanel showStorage={false} /> : null}
        {section === 'taxonomy' ? <AdminLibraryTagsPanel /> : null}
        {section === 'permissions' ? <AdminLibraryPermissionsPanel /> : null}
        {section === 'storage' ? (
          <div className="space-y-8">
            <AdminLibraryQualityPanel />
            <LibraryStorageStats />
          </div>
        ) : null}
        {section === 'items' ? <AdminLibraryItemsPanel /> : null}
      </div>
    </div>
  )
}
