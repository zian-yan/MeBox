import { AdminLibraryPanel } from '../pages/AdminLibraryPanel'
import { Modal } from './ui/Modal'

/**
 * 管理媒体库（内部直接渲染 AdminLibraryPanel）。
 * 由 manageLibrariesDialog 命令式挂载（挂载即显示），因此 open 恒为 true。
 * 近全屏：Modal 的 size="xl" + 更高的 max-height，移动端自动转底部抽屉。
 */
export function ManageLibrariesDialogView({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title="管理媒体库"
      className="sm:max-h-[90dvh]"
    >
      <AdminLibraryPanel />
    </Modal>
  )
}
