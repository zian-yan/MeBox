import { Star } from 'lucide-react'

import type { Media, MediaInfoTrack } from '../types'

type MediaDetailMetadataProps = {
  media: Media
}

/**
 * Hero 区标题与元信息。位于剧照之上，因此统一使用白色/半透明白，
 * 与 Emby 详情页的「封面压字」排版一致。
 */
export function MediaDetailMetadata({ media }: MediaDetailMetadataProps) {
  const heading = media.episode_title?.trim() || media.title
  const showTitleContext = Boolean(media.episode_title?.trim() && media.title && media.title !== heading)
  const libraryName = media.display_library_name || media.library_name
  const genres = parseCSV(media.genres)

  const facts = [
    media.year > 0 ? `${media.year} 年` : null,
    media.width > 0 && media.height > 0 ? `${media.width}×${media.height}` : null,
    media.duration_sec > 0 ? fmtDuration(media.duration_sec) : null,
    media.size_bytes > 0 ? fmtSize(media.size_bytes) : null,
    media.video_codec ? media.video_codec.toUpperCase() : null,
    media.container ? media.container.toUpperCase() : null,
  ].filter(Boolean) as string[]

  return (
    <div className="space-y-3">
      {libraryName && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">
          {libraryName}
        </p>
      )}

      <h1 className="font-display text-[30px] font-semibold leading-[1.06] tracking-[-0.03em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:text-4xl lg:text-[46px]">
        {heading}
      </h1>

      {showTitleContext && (
        <p className="text-sm font-medium text-white/60">{media.title}</p>
      )}

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-white/75">
        {media.rating > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
            <Star size={12} fill="currentColor" />
            {media.rating.toFixed(1)}
          </span>
        )}
        {facts.map((fact) => (
          <span key={fact} className="inline-flex items-center gap-2.5">
            <span className="h-1 w-1 rounded-full bg-white/35" />
            {fact}
          </span>
        ))}
      </div>

      {genres.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {genres.slice(0, 6).map((genre) => (
            <span
              key={genre}
              className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 backdrop-blur-md"
            >
              {genre}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** 概览页签：简介 + 分类信息（Emby 的 Overview 区块）。 */
export function MediaDetailOverview({ media }: MediaDetailMetadataProps) {
  const hasTaxonomy =
    parseCSV(media.genres).length > 0 ||
    parseCSV(media.languages).length > 0 ||
    parseCSV(media.countries).length > 0

  return (
    <div className="space-y-7">
      <section className="space-y-2.5">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
          剧情简介
        </h2>
        <p className="max-w-4xl whitespace-pre-line text-[15px] leading-7 text-[var(--app-subtle)]">
          {media.overview?.trim() ||
            media.series_overview?.trim() ||
            '暂无简介信息。可在管理后台通过智能刮削或编辑元数据补充。'}
        </p>
      </section>

      {hasTaxonomy && (
        <section className="space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
            影片信息
          </h2>
          <div className="max-w-3xl space-y-2.5">
            <FactRow label="类型" values={parseCSV(media.genres)} />
            <FactRow label="语言" values={parseCSV(media.languages)} />
            <FactRow label="地区" values={parseCSV(media.countries)} />
          </div>
        </section>
      )}
    </div>
  )
}

/** 媒体信息页签：文件与技术参数（Emby 的 Media Info）。 */
export function MediaDetailMediaInfo({ media }: MediaDetailMetadataProps) {
  const info = media.media_info
  const primaryVideo = info?.video_tracks?.[0]
  const primaryAudio = info?.audio_tracks?.[0]
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: '媒体库', value: media.display_library_name || media.library_name || '—' },
    {
      label: '分辨率',
      value:
        media.width > 0 && media.height > 0
          ? `${media.width} × ${media.height}`
          : primaryVideo?.width && primaryVideo?.height
            ? `${primaryVideo.width} × ${primaryVideo.height}`
            : '—',
    },
    { label: '视频编码', value: (media.video_codec || primaryVideo?.codec || '').toUpperCase() || '—' },
    { label: '音频编码', value: (media.audio_codec || primaryAudio?.codec || '').toUpperCase() || '—' },
    {
      label: '总码率',
      value: info?.bit_rate_known && info.bit_rate ? `${(info.bit_rate / 1_000_000).toFixed(2)} Mbps` : '—',
    },
    { label: '封装格式', value: (media.container || info?.container || '').toUpperCase() || '—', mono: true },
    { label: '时长', value: media.duration_sec > 0 ? fmtDuration(media.duration_sec) : '—' },
    {
      label: '文件大小',
      value: media.size_bytes > 0 ? `${fmtSize(media.size_bytes)}${info?.size_source === 'strm-file' ? '（STRM）' : ''}` : '—',
    },
    {
      label: '入库时间',
      value: media.created_at ? new Date(media.created_at).toLocaleString() : '—',
    },
    { label: '文件路径', value: media.path || '—', mono: true },
  ]

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
          媒体信息
        </h2>
        <div className="overflow-hidden rounded-2xl border border-[var(--app-border)]">
          {rows.map((row, index) => (
            <div
              key={row.label}
              className={`flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 ${
                index > 0 ? 'border-t border-[var(--app-border)]' : ''
              }`}
            >
              <span className="w-24 shrink-0 text-[12px] font-medium text-[var(--app-muted)]">
                {row.label}
              </span>
              <span
                className={`min-w-0 flex-1 break-all text-[13px] text-[var(--app-text)] ${
                  row.mono ? 'font-mono text-[12px]' : ''
                }`}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      {info && (
        <section className="space-y-2">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
            轨道详情
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {info.video_tracks.map((track) => (
              <TrackInfoCard
                key={`v-${track.index}`}
                title="视频"
                fields={videoTrackFields(track, info.bit_rate)}
              />
            ))}
            {info.audio_tracks.map((track) => (
              <TrackInfoCard key={`a-${track.index}`} title="音频" fields={audioTrackFields(track)} />
            ))}
            {info.subtitle_tracks.map((track) => (
              <TrackInfoCard
                key={`s-${track.index}-${track.path || ''}`}
                title="字幕"
                fields={subtitleTrackFields(track)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function videoTrackFields(track: MediaInfoTrack, fallbackBitRate?: number): Array<[string, string]> {
  const bitRate = track.bit_rate || fallbackBitRate || 0
  return [
    ['标题', track.title || '—'],
    ['语言', track.language || '—'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['配置文件', track.profile || '—'],
    ['等级', track.level ? String(track.level) : '—'],
    ['分辨率', track.width && track.height ? `${track.width}x${track.height}` : '—'],
    ['宽高比', track.aspect_ratio || '—'],
    ['帧率', track.frame_rate || '—'],
    ['比特率', formatTrackBitRate(bitRate)],
    ['视频范围', track.video_range || (track.hdr_format ? 'HDR' : 'SDR')],
    ['基色', track.color_primaries || '—'],
    ['色域', track.color_space || '—'],
    ['色偏', track.color_transfer || '—'],
    ['位深度', track.bit_depth ? `${track.bit_depth} bit` : '—'],
    ['像素格式', track.pix_fmt || '—'],
    ['参考帧', track.ref_frames ? String(track.ref_frames) : '—'],
  ]
}

function audioTrackFields(track: MediaInfoTrack): Array<[string, string]> {
  return [
    ['标题', track.title || '—'],
    ['语言', track.language || '—'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['声道布局', track.channel_layout || '—'],
    ['声道数', track.channels ? `${track.channels} ch` : '—'],
    ['采样率', track.sample_rate ? `${track.sample_rate} Hz` : '—'],
    ['配置文件', track.profile || '—'],
    ['比特率', formatTrackBitRate(track.bit_rate || 0)],
    ['默认', track.default ? '是' : '否'],
  ]
}

function subtitleTrackFields(track: MediaInfoTrack): Array<[string, string]> {
  return [
    ['标题', track.title || '—'],
    ['语言', track.language || 'und'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['类型', track.external ? '外挂' : '内嵌'],
    ['默认', track.default ? '是' : '否'],
    ['强制', track.forced ? '是' : '否'],
    ['格式', track.delivery || '—'],
  ]
}

function formatTrackBitRate(value: number): string {
  if (!value || value <= 0) return '—'
  return `${Math.round(value / 1000)} kbps`
}

function TrackInfoCard({ title, fields }: { title: string; fields: Array<[string, string]> }) {
  return (
    <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)]">
      <h3 className="border-b border-[var(--app-border)] px-4 py-2.5 text-[13px] font-semibold text-[var(--app-text)]">
        {title}
      </h3>
      <div className="divide-y divide-[var(--app-border)]">
        {fields.map(([label, value]) => (
          <div key={label} className="flex items-start gap-3 px-4 py-2">
            <span className="w-24 shrink-0 text-[12px] text-[var(--app-muted)]">{label}：</span>
            <span className="min-w-0 flex-1 break-all text-[13px] text-[var(--app-text)]">{value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function FactRow({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null
  return (
    <div className="grid grid-cols-[3.5rem_1fr] items-start gap-3">
      <span className="pt-1 text-[12px] font-medium text-[var(--app-muted)]">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-subtle)]"
          >
            {value}
          </span>
        ))}
      </div>
    </div>
  )
}

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return '—'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h > 0 ? `${h} 小时 ${m} 分` : `${m} 分钟`
}

function fmtSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(2)} ${units[i]}`
}

function parseCSV(s?: string): string[] {
  if (!s) return []
  return s.split(',').map((x) => x.trim()).filter(Boolean)
}
