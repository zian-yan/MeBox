import { useState } from 'react'
import { Database, FileText, Pencil, Search, Sparkles, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { api } from '../api/client'
import { libraryAPI } from '../api/library'
import { mediaAPI } from '../api/library'
import { toolsAPI } from '../api/tools'
import { confirmActionResult } from '../components/confirmAction'
import type { MediaActionGroup } from '../components/MediaActionMenu'
import { useEpisodeArtworkPreference } from '../hooks/useEpisodeArtworkPreference'
import type { Library, Media } from '../types'
import { seriesTitle, type SeriesCard } from '../utils/groupSeries'
import { isRemoteEmbyID } from '../utils/remoteEmby'

type UseLibraryAdminActionsOptions = {
  libraryID: string
  role?: string
  library: Library | null
  selectedSeries: SeriesCard | null
  selectedSeriesEpisodes: Media[]
  reloadCurrentLibrary: () => void
  clearSelectedSeries: () => void
  setManualMovie: (media: Media | null) => void
  /** 打开条目元数据编辑弹窗。 */
  setMetadataMovie: (media: Media | null) => void
}

export function useLibraryAdminActions({
  libraryID,
  role,
  selectedSeries,
  selectedSeriesEpisodes,
  reloadCurrentLibrary,
  clearSelectedSeries,
  setManualMovie,
  setMetadataMovie,
}: UseLibraryAdminActionsOptions) {
  const [scraping, setScraping] = useState(false)
  const [scrapeEpisodeArtwork, setScrapeEpisodeArtwork] = useEpisodeArtworkPreference()
  const [repairing, setRepairing] = useState(false)
  const [seriesToolBusy, setSeriesToolBusy] = useState('')
  const [movieToolBusy, setMovieToolBusy] = useState('')

  const handleScrape = async () => {
    setScraping(true)
    try {
      await libraryAPI.scrape(libraryID, { episode_images: scrapeEpisodeArtwork, refresh_matched: true })
      toast.success('刮削已加入后台队列')
    } catch {
      toast.error('刮削失败')
    } finally {
      setScraping(false)
    }
  }

  const handleRepairRescrape = async () => {
    if (repairing) return
    setRepairing(true)
    try {
      await toolsAPI.repairAndRescrapeLibrary(libraryID, { episode_images: scrapeEpisodeArtwork, refresh_matched: true })
      toast.success('本库修复+重刮已加入后台队列，进度可在任务中查看')
    } catch {
      toast.error('修复+重刮启动失败')
    } finally {
      setRepairing(false)
    }
  }

  const runSeriesTool = async (key: string, label: string, action: (media: Media) => Promise<unknown>) => {
    if (selectedSeriesEpisodes.length === 0) return
    setSeriesToolBusy(key)
    try {
      for (const ep of selectedSeriesEpisodes) {
        await action(ep)
      }
      toast.success(`${label}完成：${selectedSeriesEpisodes.length} 个媒体`)
      reloadCurrentLibrary()
    } catch (err: unknown) {
      const serverErr = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      const msg = serverErr || (err instanceof Error ? err.message : '')
      toast.error(msg ? `${label}失败：${msg}` : `${label}失败`)
    } finally {
      setSeriesToolBusy('')
    }
  }

  const handleSeriesSmartScrape = () => {
    runSeriesTool('scrape', '整剧智能刮削', (media) =>
      api.post(`/media/${media.id}/scrape`, smartScrapeOptions(scrapeEpisodeArtwork)),
    )
  }

  const handleSeriesProbe = () => {
    runSeriesTool('probe', '整剧媒体轨探测', (media) => api.post(`/media/${media.id}/probe`))
  }

  const handleSeriesNFO = () => {
    runSeriesTool('nfo', '整剧 NFO 写出', (media) => mediaAPI.exportNFO(media.id))
  }

  const handleSeriesDelete = async () => {
    if (!selectedSeries || selectedSeriesEpisodes.length === 0) return
    const result = await confirmActionResult({
      title: '删除整剧',
      message: `确定从媒体库删除「${seriesTitle(selectedSeries.rep)}」的 ${selectedSeriesEpisodes.length} 个媒体？\n默认仅移除索引记录，磁盘文件会保留。`,
      confirmText: '删除',
      checkboxLabel: '同时删除本地文件（含同名 NFO）',
    })
    if (!result.confirmed) return
    await runSeriesTool('delete', '整剧删除', (media) => mediaAPI.delete(media.id, { deleteFiles: result.checked }))
    clearSelectedSeries()
  }

  const runMovieTool = async (media: Media, key: string, label: string, action: (media: Media) => Promise<unknown>) => {
    const busyKey = `${key}:${media.id}`
    setMovieToolBusy(busyKey)
    try {
      await action(media)
      toast.success(`${label}完成：${media.title}`)
      reloadCurrentLibrary()
    } catch (err: unknown) {
      const serverErr = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      const msg = serverErr || (err instanceof Error ? err.message : '')
      toast.error(msg ? `${label}失败：${msg}` : `${label}失败`)
    } finally {
      setMovieToolBusy('')
    }
  }

  const handleMovieSmartScrape = (media: Media) => {
    runMovieTool(media, 'scrape', '智能刮削', (item) =>
      api.post(`/media/${item.id}/scrape`, smartScrapeOptions(scrapeEpisodeArtwork)),
    )
  }

  const handleMovieProbe = (media: Media) => {
    runMovieTool(media, 'probe', '媒体轨探测', (item) => api.post(`/media/${item.id}/probe`))
  }

  const handleMovieNFO = (media: Media) => {
    runMovieTool(media, 'nfo', 'NFO 写出', (item) => mediaAPI.exportNFO(item.id))
  }

  const handleMovieDelete = async (media: Media) => {
    const result = await confirmActionResult({
      title: '删除媒体',
      message: `确定从媒体库删除「${media.title}」？\n默认仅移除索引记录，磁盘文件会保留。`,
      confirmText: '删除',
      checkboxLabel: '同时删除本地文件（含同名 NFO）',
    })
    if (!result.confirmed) return
    await runMovieTool(media, 'delete', '删除', (item) => mediaAPI.delete(item.id, { deleteFiles: result.checked }))
  }

  // 管理员动作注入卡片的统一操作菜单，与通用项（播放/收藏/标记已看…）同处一个下拉，
  // 不再在封面上平铺一排小图标；远程 Emby 条目只读，不给管理项。
  const cardActionGroups = (media: Media): MediaActionGroup[] => {
    if (role !== 'admin' || isRemoteEmbyID(media.id)) return []
    const busy = movieToolBusy.endsWith(`:${media.id}`)
    return [
      {
        label: '管理',
        items: [
          {
            id: 'metadata',
            label: '编辑元数据',
            icon: Pencil,
            onSelect: () => setMetadataMovie(media),
          },
          {
            id: 'smart-scrape',
            label: '智能刮削',
            icon: Sparkles,
            disabled: busy,
            onSelect: () => handleMovieSmartScrape(media),
          },
          {
            id: 'manual-scrape',
            label: '手动匹配刮削',
            icon: Search,
            disabled: busy,
            onSelect: () => setManualMovie(media),
          },
          {
            id: 'probe',
            label: '探测媒体轨',
            icon: Database,
            disabled: busy,
            onSelect: () => handleMovieProbe(media),
          },
          {
            id: 'nfo',
            label: '写出本地 NFO',
            icon: FileText,
            disabled: busy,
            onSelect: () => handleMovieNFO(media),
          },
          {
            id: 'delete',
            label: '删除条目',
            icon: Trash2,
            tone: 'danger',
            disabled: busy,
            onSelect: () => handleMovieDelete(media),
          },
        ],
      },
    ]
  }

  return {
    scraping,
    scrapeEpisodeArtwork,
    repairing,
    seriesToolBusy,
    setScrapeEpisodeArtwork,
    handleScrape,
    handleRepairRescrape,
    handleSeriesSmartScrape,
    handleSeriesProbe,
    handleSeriesNFO,
    handleSeriesDelete,
    cardActionGroups,
  }
}

function smartScrapeOptions(episodeImages: boolean) {
  return {
    episode_images: episodeImages,
    refresh_matched: true,
    include_matched: true,
  }
}
