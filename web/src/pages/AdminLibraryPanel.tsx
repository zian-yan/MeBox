import { AdminLibraryCreateForm } from './AdminLibraryPanelSections'
import { AdminLibraryTable } from './AdminLibraryTable'
import { LibraryScrapeSettingsDialog } from './LibraryScrapeSettingsDialog'
import { LibraryStorageStats } from './LibraryStorageStats'
import { useAdminLibraryPanel } from './useAdminLibraryPanel'

/**
 * 库管理面板：创建表单 + 库表格 + 刮削设置。
 *
 * `showStorage` 为 false 时不再内嵌存储统计，供「媒体库管理」页把存储
 * 与质量合并到单独分区，避免同一页出现两份统计。
 */
export function AdminLibraryPanel({ showStorage = true }: { showStorage?: boolean } = {}) {
  const { libs, createForm, editableRoots, rootActions, libraryActions } = useAdminLibraryPanel()

  return (
    <div className="space-y-8">
      <AdminLibraryCreateForm
        name={createForm.name}
        type={createForm.type}
        coverURL={createForm.coverURL}
        roots={createForm.roots}
        createPerSubfolder={createForm.createPerSubfolder}
        creating={createForm.creating}
        onNameChange={createForm.setName}
        onTypeChange={createForm.setType}
        onCoverURLChange={createForm.setCoverURL}
        onCreatePerSubfolderChange={createForm.setCreatePerSubfolder}
        onRootChange={createForm.updateRoot}
        onAddRoot={createForm.addRoot}
        onRemoveRoot={createForm.removeRoot}
        onSubmit={createForm.handleCreate}
      />
      <AdminLibraryTable
        libs={libs}
        editableRootDraft={editableRoots.editableRootDraft}
        onEditableRootChange={editableRoots.setEditableRootDraft}
        onSaveRoot={rootActions.saveLibraryRoot}
        onScanRoot={rootActions.scanLibraryRoot}
        onToggleRoot={rootActions.toggleLibraryRoot}
        onRemoveRoot={rootActions.removeLibraryRoot}
        onScanLibrary={libraryActions.scanLibrary}
        onRemoveLibrary={libraryActions.removeLibrary}
        onAddLibraryRoot={libraryActions.addLibraryRoot}
        onEditLibraryCover={libraryActions.editLibraryCover}
        onToggleCarousel={libraryActions.toggleCarouselLibrary}
        onReorder={libraryActions.reorderLibraries}
        onScrapeSettings={libraryActions.openLibraryScrapeSettings}
      />
      <LibraryScrapeSettingsDialog
        open={Boolean(libraryActions.scrapeConfigLibrary)}
        library={libraryActions.scrapeConfigLibrary}
        saving={libraryActions.savingScrapeConfig}
        onSave={libraryActions.saveLibraryScrapeSettings}
        onClose={libraryActions.closeLibraryScrapeSettings}
      />
      {showStorage ? <LibraryStorageStats /> : null}
    </div>
  )
}
