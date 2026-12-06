import { useCallback, useState } from 'react'

import { MEDIA_DENSITY_VALUES, type MediaDensity } from '../utils/mediaDensity'

const GLOBAL_KEY = 'mebox_lib_view'

/**
 * 库页视图模式（海报 / 紧凑 / 列表）。
 *
 * 纯前端展示状态：按库记忆到 localStorage，**不写 URL、不触发任何请求**，
 * 因此不影响筛选/排序语义与后端查询。
 */
export function useLibraryViewMode(libraryID: string): [MediaDensity, (mode: MediaDensity) => void] {
  const perLibraryKey = libraryID ? `${GLOBAL_KEY}_${libraryID}` : GLOBAL_KEY

  const [mode, setMode] = useState<MediaDensity>(() => {
    if (typeof window === 'undefined') return 'poster'
    const saved = window.localStorage.getItem(perLibraryKey) ?? window.localStorage.getItem(GLOBAL_KEY)
    return MEDIA_DENSITY_VALUES.includes(saved as MediaDensity) ? (saved as MediaDensity) : 'poster'
  })

  const update = useCallback(
    (next: MediaDensity) => {
      setMode(next)
      if (typeof window === 'undefined') return
      window.localStorage.setItem(perLibraryKey, next)
      window.localStorage.setItem(GLOBAL_KEY, next)
    },
    [perLibraryKey],
  )

  return [mode, update]
}
