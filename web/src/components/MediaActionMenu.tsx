import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Copy,
  Heart,
  HeartOff,
  Info,
  Loader2,
  MoreHorizontal,
  Play,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'

import { api } from '../api/client'
import { playbackAPI } from '../api/playback'
import type { Media } from '../types'
import { displayMediaTitle } from '../utils/episodeNumber'

export type MediaActionItem = {
  id: string
  label: string
  icon: LucideIcon
  onSelect: () => void | Promise<void>
  /** 补充说明，如「需管理员」或出错原因。 */
  hint?: string
  tone?: 'default' | 'danger'
  disabled?: boolean
}

export type MediaActionGroup = {
  label?: string
  items: MediaActionItem[]
}

type MediaActionMenuProps = {
  media: Media
  /** 页面追加的条目（如管理员的刮削/删除），结构与内置项一致，排在通用项之后。 */
  extraGroups?: MediaActionGroup[]
  /** 通用操作完成后的回调，供宿主页面刷新列表。 */
  onChanged?: () => void
  /** 行视图等紧凑场景用更小的触发按钮。 */
  compact?: boolean
  className?: string
}

const MENU_WIDTH = 224
const VIEWPORT_MARGIN = 8

/**
 * 条目统一操作菜单（Jellyfin 风格）。
 *
 * 所有卡片共用同一份通用项（播放 / 详情 / 收藏 / 标记已看 / 标记未看 / 复制链接），
 * 页面通过 `extraGroups` 追加自己的动作，保证结构、样式与键盘交互在各处一致。
 * 窄屏（<640px）自动改为底部操作面板，避免小屏上的定位抖动。
 */
export function MediaActionMenu({ media, extraGroups, onChanged, compact, className }: MediaActionMenuProps) {
  const navigate = useNavigate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [isSheet, setIsSheet] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [favourite, setFavourite] = useState<boolean | null>(null)
  const [busyId, setBusyId] = useState('')

  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }, [])

  const openMenu = () => {
    if (open) {
      close()
      return
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    const sheet = window.innerWidth < 640
    setIsSheet(sheet)
    if (!sheet && rect) {
      const left = Math.min(
        Math.max(rect.right - MENU_WIDTH, VIEWPORT_MARGIN),
        window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN,
      )
      const estimated = 320
      const top =
        rect.bottom + VIEWPORT_MARGIN + estimated > window.innerHeight
          ? Math.max(VIEWPORT_MARGIN, rect.top - estimated - VIEWPORT_MARGIN)
          : rect.bottom + VIEWPORT_MARGIN
      setPos({ left, top })
    }
    setOpen(true)
  }

  // 打开时按需拉一次收藏状态：列表接口不带收藏标记，避免为每张卡多发请求。
  useEffect(() => {
    if (!open || favourite !== null) return
    let cancelled = false
    playbackAPI
      .favouriteStatus(media.id)
      .then((value) => {
        if (!cancelled) setFavourite(value)
      })
      .catch(() => {
        if (!cancelled) setFavourite(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, favourite, media.id])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onScrollOrResize = () => setOpen(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('scroll', onScrollOrResize, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('scroll', onScrollOrResize, true)
    }
  }, [open])

  // 打开后把焦点移到第一个可用菜单项，键盘用户不必再 Tab 一次。
  useLayoutEffect(() => {
    if (!open) return
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')
    first?.focus({ preventScroll: true })
  }, [open])

  const run = async (id: string, action: () => void | Promise<void>) => {
    setBusyId(id)
    try {
      await action()
      setOpen(false)
      onChanged?.()
    } finally {
      setBusyId('')
    }
  }

  const guarded = (id: string, action: () => Promise<void>) =>
    run(id, async () => {
      try {
        await action()
      } catch (err) {
        console.error('媒体操作失败', err)
        toast.error('操作失败，请稍后重试')
      }
    })

  const playHref = `/play/${media.id}`
  const durationMs = Math.max(Math.round((media.duration_sec || 0) * 1000), 0)

  const universalGroups: MediaActionGroup[] = [
    {
      label: '播放',
      items: [
        {
          id: 'play',
          label: '播放',
          icon: Play,
          onSelect: () => navigate(playHref),
        },
        {
          id: 'detail',
          label: '查看详情',
          icon: Info,
          onSelect: () => navigate(`/media/${media.id}`),
        },
      ],
    },
    {
      label: '我的',
      items: [
        {
          id: 'favourite',
          label: favourite ? '取消收藏' : '收藏',
          icon: favourite ? HeartOff : Heart,
          onSelect: () =>
            guarded('favourite', async () => {
              const next = await playbackAPI.toggleFavourite(media.id)
              setFavourite(next)
              toast.success(next ? '已加入收藏' : '已取消收藏')
            }),
        },
        {
          id: 'watched',
          label: '标记为已看',
          icon: CheckCircle2,
          disabled: durationMs <= 0,
          hint: durationMs <= 0 ? '缺少时长信息' : undefined,
          onSelect: () =>
            guarded('watched', async () => {
              await playbackAPI.recordProgress({
                media_id: media.id,
                position_ms: durationMs,
                duration_ms: durationMs,
              })
              toast.success('已标记为已看')
            }),
        },
        {
          id: 'unwatched',
          label: '标记为未看',
          icon: RotateCcw,
          onSelect: () =>
            guarded('unwatched', async () => {
              await api.delete('/watch-history', { params: { media_item_id: media.id } })
              toast.success('已清除观看记录')
            }),
        },
      ],
    },
    {
      label: '链接',
      items: [
        {
          id: 'copy-link',
          label: '复制播放链接',
          icon: Copy,
          onSelect: () =>
            guarded('copy-link', async () => {
              await navigator.clipboard.writeText(`${window.location.origin}${playHref}`)
              toast.success('播放链接已复制')
            }),
        },
      ],
    },
  ]

  const groups = extraGroups?.length ? [...universalGroups, ...extraGroups] : universalGroups
  const menuItems = groups.flatMap((group) => group.items)
  const hasBusy = Boolean(busyId)

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') {
      return
    }
    event.preventDefault()
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [],
    )
    if (nodes.length === 0) return
    const active = document.activeElement as HTMLButtonElement | null
    const index = active ? nodes.indexOf(active) : -1
    let next: number
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = nodes.length - 1
    else if (event.key === 'ArrowDown') next = (index + 1) % nodes.length
    else next = index <= 0 ? nodes.length - 1 : index - 1
    nodes[next]?.focus()
  }

  const panel = (
    <>
      <div
        className={`fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] ${isSheet ? '' : 'bg-transparent backdrop-blur-0'}`}
        aria-hidden
        onClick={() => setOpen(false)}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label={`${displayMediaTitle(media)} 的操作`}
        onKeyDown={onMenuKeyDown}
        className={
          isSheet
            ? 'fixed inset-x-0 bottom-0 z-[81] max-h-[70vh] overflow-y-auto rounded-t-3xl border-t border-[var(--app-border)] bg-[var(--app-panel)] px-2 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-glass'
            : 'fixed z-[81] max-h-[70vh] overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-1.5 shadow-glass backdrop-blur-xl'
        }
        style={isSheet ? undefined : { left: pos?.left ?? 0, top: pos?.top ?? 0, width: MENU_WIDTH }}
      >
        {isSheet ? (
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--app-border-strong)]" aria-hidden />
        ) : null}
        {groups.map((group, groupIndex) => (
          <div key={group.label ?? groupIndex} className={groupIndex > 0 ? 'mt-1 border-t border-[var(--app-border)] pt-1' : ''}>
            {group.label ? (
              <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-muted)]">
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon
              const busy = busyId === item.id
              const disabled = hasBusy || item.disabled
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => {
                    // 先收起面板再执行：跳转类动作（播放/详情）不会因等 Promise 而闪一下。
                    setOpen(false)
                    void item.onSelect()
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                    item.tone === 'danger'
                      ? 'text-[var(--app-danger-text)] hover:bg-[var(--app-danger-soft)]'
                      : 'text-[var(--app-text)] hover:bg-[var(--app-control-bg)]'
                  } ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'}`}
                >
                  {busy ? (
                    <Loader2 size={15} className="shrink-0 animate-spin" />
                  ) : (
                    <Icon size={15} className="shrink-0 opacity-80" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint ? (
                    <span className="shrink-0 text-[10px] font-normal text-[var(--app-muted)]">{item.hint}</span>
                  ) : null}
                </button>
              )
            })}
          </div>
        ))}
        {menuItems.length === 0 ? (
          <p className="px-3 py-2 text-xs text-[var(--app-muted)]">暂无可执行操作</p>
        ) : null}
      </div>
    </>
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`更多操作：${displayMediaTitle(media)}`}
        title="更多操作"
        onClick={openMenu}
        className={
          className ??
          `flex items-center justify-center rounded-full border border-white/25 bg-black/55 text-white shadow-sm backdrop-blur transition hover:border-white/50 hover:bg-black/70 ${
            compact ? 'h-7 w-7' : 'h-8 w-8'
          }`
        }
      >
        <MoreHorizontal size={compact ? 14 : 16} />
      </button>
      {open ? createPortal(panel, document.body) : null}
    </>
  )
}
