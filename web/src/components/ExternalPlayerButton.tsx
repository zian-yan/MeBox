import { useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, ExternalLink, PlaySquare } from 'lucide-react'

import { playbackAPI, type ExternalPlayer } from '../api/playback'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

export function ExternalPlayerButton({
  mediaId,
  label = '外部播放器',
  compact = false,
  tone = 'default',
}: {
  mediaId: string
  label?: string
  compact?: boolean
  /** onDark：放在剧照 hero 上时使用玻璃按钮，避免白色面板按钮太重 */
  tone?: 'default' | 'onDark'
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [players, setPlayers] = useState<ExternalPlayer[]>([])
  const [streamURL, setStreamURL] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [playerData, urlData] = await Promise.all([
        playbackAPI.externalPlayers(mediaId),
        playbackAPI.externalURL(mediaId),
      ])
      setPlayers(playerData.players ?? [])
      setStreamURL(urlData.url)
      setOpen(true)
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        '生成外部播放链接失败'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        title={compact ? '使用外部播放器播放' : undefined}
        disabled={loading}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          load()
        }}
        className={
          compact
            ? 'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2.5 py-1 text-xs font-medium text-[var(--app-subtle)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.97] disabled:opacity-50'
            : tone === 'onDark'
              ? 'btn-glass h-11 shrink-0 px-5'
              : 'btn-outline h-11 shrink-0 px-5'
        }
      >
        <PlaySquare size={compact ? 13 : 14} className="mr-1 inline" />
        {loading ? '生成中…' : label}
      </button>
      <ExternalPlayerModal
        open={open}
        players={players}
        streamURL={streamURL}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

function ExternalPlayerModal({
  open,
  players,
  streamURL,
  onClose,
}: {
  open: boolean
  players: ExternalPlayer[]
  streamURL: string
  onClose: () => void
}) {
  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value)
    toast.success('播放链接已复制')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="外部播放器播放"
      footer={
        <div className="flex justify-end">
          <Button variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs leading-5 text-[var(--app-muted)]">
          链接已包含临时播放 Token，可复制到 VLC、Infuse、VidHub、SenPlayer 等客户端。
        </p>

        <div className="glass-flat rounded-glass-lg p-3">
          <div className="mb-2 text-xs font-semibold text-[var(--app-muted)]">直链播放地址</div>
          <div className="flex gap-2">
            <input readOnly value={streamURL} className="glass-input min-w-0 flex-1 font-mono text-xs" />
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => copy(streamURL)} icon={<Copy size={14} />}>
              复制
            </Button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {players.map((player) => (
            <a
              key={player.name}
              href={player.url}
              className="glass-flat flex items-center justify-between rounded-glass-lg px-4 py-3 text-sm font-semibold text-[var(--app-text)] transition-all duration-200 ease-apple hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <span>{player.name}</span>
              <ExternalLink size={15} className="text-[var(--app-brand-text)]" />
            </a>
          ))}
        </div>
      </div>
    </Modal>
  )
}
