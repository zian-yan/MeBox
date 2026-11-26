import { api } from './client'

export interface FileEntry {
  name: string
  path: string
  is_dir: boolean
  size: number
  modified: number
  ext?: string
}

export interface FileListing {
  path: string
  parent?: string
  roots?: { label: string; path: string }[]
  entries: FileEntry[] | null
}

/**
 * 仅保留目录浏览：阅读模块的「从服务器选择书籍文件」需要它。
 * 独立的文件管理页面（新建/重命名/删除/移动）已移除。
 */
export const filesAPI = {
  list: (path = '', max = 1000, recursive = false) =>
    api
      .get<FileListing>('/files', { params: { path, max, recursive } })
      .then((r) => r.data),
}
