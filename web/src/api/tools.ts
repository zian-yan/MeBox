import { api } from './client'
import type { ScrapeOptions } from './library'

// toolsAPI groups admin-only endpoints that don't fit the other domain
// modules: playing back test notifications, ffmpeg tooling and batch rescrape.
export interface FFmpegToolInfo {
  installed: boolean
  path?: string
  version?: string
}

export interface FFmpegToolsStatus {
  installing?: boolean
  message?: string
  error?: string
  started_at?: string
  finished_at?: string
  install_dir?: string
  target?: { os?: string; arch?: string; label?: string }
  ffmpeg?: FFmpegToolInfo
  ffprobe?: FFmpegToolInfo
}

export const toolsAPI = {
  notifyTest: (title: string, body: string) =>
    api
      .post<{ message: string }>('/admin/notify/test', { title, body })
      .then((r) => r.data),

  // ffToolsStatus 查询 ffmpeg/ffprobe 的安装状态（路径/版本/是否正在安装）。
  ffToolsStatus: () =>
    api.get<FFmpegToolsStatus>('/admin/tools/ffmpeg/status').then((r) => r.data),

  // installFFTools 触发后台下载安装 ffmpeg/ffprobe（自动匹配当前平台）。
  installFFTools: () =>
    api.post<FFmpegToolsStatus>('/admin/tools/ffmpeg/install').then((r) => r.data),

  // repairAndRescrapeAll 触发「全库修复+重刮」：先从媒体路径中的
  // {tmdb-N}/{bangumi-N} 占位符回填缺失/错误的外部 ID，再批量重刮整库。
  // 后端异步执行，立即返回；进度通过 WS "scrape" topic 推送。
  repairAndRescrapeAll: (options?: ScrapeOptions) =>
    api
      .post<{ status: string }>('/admin/media/repair-rescrape', options ?? {})
      .then((r) => r.data),

  // repairAndRescrapeLibrary 触发「单库修复+重刮」：只对指定媒体库回填占位符
  // 外部 ID 并重刮，不影响其它库。后端异步执行，进度通过 WS "scrape" topic 推送。
  repairAndRescrapeLibrary: (libraryID: string, options?: ScrapeOptions) =>
    api
      .post<{ status: string }>(`/admin/libraries/${libraryID}/repair-rescrape`, options ?? {})
      .then((r) => r.data),
}
