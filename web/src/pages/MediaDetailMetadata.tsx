import type { ReactNode } from 'react'
import { Star } from 'lucide-react'

import type { EmbyMediaStream, Media } from '../types'
import { displayMediaTitle } from '../utils/episodeNumber'

type MediaDetailMetadataProps = {
  media: Media
}

/**
 * Hero 区标题与元信息。位于剧照之上，因此统一使用白色/半透明白，
 * 与 Emby 详情页的「封面压字」排版一致。
 */
export function MediaDetailMetadata({ media }: MediaDetailMetadataProps) {
  // 单集标题为空时用集号当主标题，避免 Hero 区出现空白或「未命名」。
  const heading = media.episode_title?.trim() || displayMediaTitle(media)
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">
          {libraryName}
        </p>
      )}

      <h1 className="font-display text-[30px] font-semibold leading-[1.06] tracking-[-0.03em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:text-4xl lg:text-[46px]">
        {heading}
      </h1>

      {showTitleContext && (
        <p className="text-sm font-medium text-white/80">{media.title}</p>
      )}

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-white/85">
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
              className="inline-flex items-center rounded-full border border-white/25 bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white"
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

/**
 * 媒体信息页签：按 Emby「媒体信息」的顺序分段展示视频、音频、字幕。
 *
 * 字段集合与 Emby 官方 MediaStream 完全一致，且只渲染本次探测到有值的字段：
 * 没有探测到的属性不出现空行，也不做「—」占位。
 */
export function MediaDetailMediaInfo({ media }: MediaDetailMetadataProps) {
  const info = media.media_info
  const streams = info?.MediaStreams ?? []

  const fileRows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: '媒体库', value: media.display_library_name || media.library_name || '—' },
    { label: '封装格式', value: (media.container || info?.container || '').toUpperCase() || '—', mono: true },
    { label: '时长', value: media.duration_sec > 0 ? fmtDuration(media.duration_sec) : '—' },
    {
      label: '总码率',
      value: info?.bit_rate_known && info.bit_rate ? `${(info.bit_rate / 1_000_000).toFixed(2)} Mbps` : '—',
    },
    {
      label: '文件大小',
      value: media.size_bytes > 0 ? `${fmtSize(media.size_bytes)}${info?.size_source === 'strm-file' ? '（STRM）' : ''}` : '—',
    },
    {
      label: '章节',
      value: info?.chapters?.length ? `${info.chapters.length} 个` : '—',
    },
    {
      label: '入库时间',
      value: media.created_at ? new Date(media.created_at).toLocaleString() : '—',
    },
    { label: '文件路径', value: media.path || '—', mono: true },
  ]

  const fileInfoSection = (
    <section className="space-y-3">
      <SectionLabel>文件信息</SectionLabel>
      <div className="glass-flat overflow-hidden rounded-glass-lg">
        {fileRows.map((row, index) => (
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
  )

  if (!info) {
    return (
      <section className="space-y-3">
        <SectionLabel>媒体信息</SectionLabel>
        <p className="glass-flat rounded-glass-lg px-4 py-10 text-center text-sm text-[var(--app-muted)]">
          尚未探测技术信息。可在「高级操作」里探测媒体轨或播放一次后自动生成。
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      {info.stale && (
        <p className="rounded-glass-sm border border-[#ff9f0a]/30 bg-[var(--app-warning-soft)] px-3 py-2 text-[12px] text-[var(--app-warning-text)]">
          文件已变更，以下参数可能过期，建议重新探测。
        </p>
      )}
      {info.last_error && (
        <p className="rounded-glass-sm border border-[#ff3b30]/25 bg-[var(--app-danger-soft)] px-3 py-2 text-[12px] text-[var(--app-danger-text)]">
          上次探测失败：{info.last_error}
        </p>
      )}

      {streams.length === 0 ? (
        <p className="glass-flat rounded-glass-lg px-4 py-8 text-center text-sm text-[var(--app-muted)]">
          尚未探测到轨道信息。可在「高级操作」里探测媒体轨或播放一次后自动生成。
        </p>
      ) : (
        TRACK_SECTIONS.map((section) => (
          <TrackSection
            key={section.type}
            title={section.title}
            tracks={streams.filter((stream) => sameStreamType(stream.Type, section.type))}
            gridClass={section.gridClass}
            fields={trackFieldsFor(section.type, info.hdr_format)}
            emptyHint={section.emptyHint}
          />
        ))
      )}

      {fileInfoSection}
    </div>
  )
}

const TRACK_SECTIONS: Array<{ type: string; title: string; gridClass: string; emptyHint: string }> = [
  { type: 'Video', title: '视频', gridClass: 'grid-cols-1', emptyHint: '未探测到视频轨' },
  { type: 'Audio', title: '音频', gridClass: 'grid-cols-1 xl:grid-cols-2', emptyHint: '未探测到音频轨' },
  { type: 'Subtitle', title: '字幕', gridClass: 'grid-cols-1 xl:grid-cols-2', emptyHint: '没有字幕轨（含外挂字幕）' },
]

function sameStreamType(a: string, b: string): boolean {
  return (a || '').toLowerCase() === b.toLowerCase()
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
      {children}
    </h2>
  )
}

type FieldValue = string | undefined

/** 一行字段：返回 undefined 表示本次探测没有该值，整行不渲染。 */
type FieldDef = [label: string, value: FieldValue]

function TrackSection({
  title,
  tracks,
  fields,
  gridClass,
  emptyHint,
}: {
  title: string
  tracks: EmbyMediaStream[]
  fields: (track: EmbyMediaStream) => FieldDef[]
  gridClass: string
  emptyHint: string
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <SectionLabel>{title}</SectionLabel>
        <span className="rounded-full bg-[var(--app-control-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--app-subtle)]">
          {tracks.length}
        </span>
      </div>
      {tracks.length === 0 ? (
        <p className="glass-flat rounded-glass-sm px-3 py-4 text-[12px] text-[var(--app-muted)]">
          {emptyHint}
        </p>
      ) : (
        <div className={`grid gap-3 ${gridClass}`}>
          {tracks.map((track) => (
            <TrackInfoCard
              key={`${title}-${track.Index}-${track.Path || ''}`}
              title={trackTitle(track, title)}
              fields={fields(track).filter((row): row is [string, string] => Boolean(row[1]))}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** 卡片标题优先用探测到的 DisplayTitle（Emby 客户端同样如此）。 */
function trackTitle(track: EmbyMediaStream, fallback: string): string {
  if (track.DisplayTitle) return track.DisplayTitle
  const parts: string[] = []
  if (track.Codec) parts.push(track.Codec.toUpperCase())
  if (sameStreamType(track.Type, 'Audio')) {
    if (track.ChannelLayout) parts.push(track.ChannelLayout)
    else if (track.Channels) parts.push(`${track.Channels} ch`)
  } else if (sameStreamType(track.Type, 'Video') && track.Width && track.Height) {
    parts.push(`${track.Width}×${track.Height}`)
  }
  if (track.Language && track.Language !== 'und') parts.push(track.Language)
  if (track.IsExternal) parts.push('外挂')
  return parts.length > 0 ? parts.join(' · ') : fallback
}

function trackFieldsFor(type: string, hdrFormat?: string): (track: EmbyMediaStream) => FieldDef[] {
  switch (type) {
    case 'Video':
      return (track) => videoTrackFields(track, hdrFormat)
    case 'Audio':
      return audioTrackFields
    default:
      return subtitleTrackFields
  }
}

/**
 * 杜比视界兼容层说明。
 *
 * 不再把整条动态范围压成一句中文（「杜比视界 P5」），而是按 Jellyfin 的字段
 * 拆开：动态范围 = HDR/SDR，动态范围类型 = DOVI/HDR10 原始枚举，
 * 杜比视界标题 = 「Dolby Vision Profile N」，兼容层单列一行。
 */
const DV_COMPAT_LABELS: Record<number, string> = {
  5: '无（需支持杜比视界的设备）',
  7: '含增强层（BL+EL）',
  8: 'HDR10 / HLG 兼容层',
}

/** 从 hdr_format、Jellyfin 枚举或探测出的标题里猜出杜比视界 Profile 号。 */
function dolbyVisionProfile(track: EmbyMediaStream, hdrFormat?: string): number | undefined {
  const fromFormat = /dolby_vision_p(\d)/i.exec(hdrFormat || '')?.[1]
  if (fromFormat) return Number(fromFormat)

  const formatKey = (hdrFormat || '').trim().toLowerCase()
  if (formatKey === 'doviwithel') return 7
  if (formatKey === 'doviwithhdr10' || formatKey === 'doviwithhlg') return 8

  const fromRangeType = /dovi(?:withel|withhdr10|withhlg)?/i.exec(track.VideoRangeType || '')?.[0]
  if (fromRangeType) {
    const key = fromRangeType.toLowerCase()
    if (key === 'doviwithhdr10' || key === 'doviwithhlg') return 8
    if (key === 'doviwithel') return 7
  }

  const fromTitle = /(?:dv|profile)\s*p?(\d)\b/i.exec(`${track.DisplayTitle || ''} ${track.Title || ''}`)?.[1]
  return fromTitle ? Number(fromTitle) : undefined
}

function isDolbyVision(track: EmbyMediaStream, profile?: number): boolean {
  if (profile !== undefined) return true
  const keys = [track.VideoRangeType, track.ExtendedVideoType]
  return keys.some((raw) => /dovi|dolby/i.test(raw || ''))
}

/** 动态范围类型：优先用原始枚举（DOVI / DOVIWithEL / HDR10Plus…），缺省时按片级格式推断。 */
function dynamicRangeType(track: EmbyMediaStream, hdrFormat?: string, dv?: boolean): string | undefined {
  const rawType = text(track.VideoRangeType)
  if (rawType) return rawType
  const key = (hdrFormat || '').trim().toLowerCase()
  if (dv) return 'DOVI'
  if (key === 'hdr10_plus' || key === 'hdr10plus') return 'HDR10Plus'
  if (key === 'hdr10') return 'HDR10'
  if (key === 'hlg' || key === 'hyperloggamma') return 'HLG'
  return undefined
}

function videoTrackFields(track: EmbyMediaStream, hdrFormat?: string): FieldDef[] {
  const dvProfile = dolbyVisionProfile(track, hdrFormat)
  const dv = isDolbyVision(track, dvProfile)
  return [
    ['标题', text(track.Title)],
    ['语言', languageLabel(track)],
    ['编码', upper(track.Codec)],
    ['编码标签', text(track.CodecTag)],
    ['配置', text(track.Profile)],
    ['等级', numeric(track.Level)],
    ['分辨率', resolution(track)],
    ['长宽比', text(track.AspectRatio)],
    ['变形', yesNo(track.IsAnamorphic)],
    ['隔行扫描', yesNo(track.IsInterlaced)],
    ['平均帧率', fps(track.AverageFrameRate)],
    ['实际帧率', fps(track.RealFrameRate)],
    ['比特率', bitRate(track.BitRate)],
    ['位深度', bitDepth(track.BitDepth)],
    ['参考帧', numeric(track.RefFrames)],
    // 动态范围拆成 Jellyfin 的四行：范围 / 类型 / 杜比视界标题 / 兼容层。
    ['动态范围', text(track.VideoRange)],
    ['动态范围类型', dynamicRangeType(track, hdrFormat, dv)],
    ['杜比视界标题', dv ? (dvProfile ? `Dolby Vision Profile ${dvProfile}` : 'Dolby Vision') : undefined],
    ['杜比视界兼容层', dv && dvProfile ? DV_COMPAT_LABELS[dvProfile] : undefined],
    ['色彩空间', text(track.ColorSpace)],
    ['色彩转换', text(track.ColorTransfer)],
    ['色彩原色', text(track.ColorPrimaries)],
    ['像素格式', text(track.PixelFormat)],
    ['是否 AVC', yesNo(track.IsAVC)],
    ['时间基准', text(track.TimeBase)],
    ['编码时间基准', text(track.CodecTimeBase)],
    ['NAL 长度', text(track.NalLengthSize)],
  ]
}

function audioTrackFields(track: EmbyMediaStream): FieldDef[] {
  return [
    ['标题', text(track.Title)],
    ['语言', languageLabel(track)],
    ['编码', upper(track.Codec)],
    ['配置', text(track.Profile)],
    ['声道布局', text(track.ChannelLayout)],
    ['声道', numeric(track.Channels) ? `${track.Channels} ch` : undefined],
    ['比特率', bitRate(track.BitRate)],
    ['采样率', track.SampleRate ? `${track.SampleRate} Hz` : undefined],
    ['位深度', bitDepth(track.BitDepth)],
    ['编码标签', text(track.CodecTag)],
    ['默认', yesNo(track.IsDefault)],
    ['强制', yesNo(track.IsForced)],
    ['外部', yesNo(track.IsExternal)],
    ['备注', text(track.Comment)],
  ]
}

function subtitleTrackFields(track: EmbyMediaStream): FieldDef[] {
  return [
    ['标题', text(track.Title)],
    ['语言', languageLabel(track)],
    ['编码', upper(track.Codec)],
    ['类型', yesNo(track.IsExternal) ? (track.IsExternal ? '外挂' : '内嵌') : undefined],
    ['文本字幕', yesNo(track.IsTextSubtitleStream)],
    ['支持外部流', yesNo(track.SupportsExternalStream)],
    ['交付方式', text(track.DeliveryMethod)],
    ['默认', yesNo(track.IsDefault)],
    ['强制', yesNo(track.IsForced)],
    ['分辨率', resolution(track)],
    ['路径', text(track.Path)],
  ]
}

/** 空串与 und 都视为「未探测到」，不占一行。 */
function text(value?: string): string | undefined {
  const trimmed = (value || '').trim()
  return trimmed === '' ? undefined : trimmed
}

function languageLabel(track: EmbyMediaStream): string | undefined {
  const raw = (track.Language || '').trim()
  if (raw === '' || raw.toLowerCase() === 'und') return undefined
  return track.DisplayLanguage ? `${track.DisplayLanguage}（${raw}）` : raw
}

function upper(value?: string): string | undefined {
  const raw = text(value)
  return raw ? raw.toUpperCase() : undefined
}

function numeric(value?: number): string | undefined {
  if (value === undefined || value === null || value <= 0) return undefined
  return String(value)
}

function yesNo(value?: boolean): string | undefined {
  if (value === undefined || value === null) return undefined
  return value ? '是' : '否'
}

function resolution(track: EmbyMediaStream): string | undefined {
  if (!track.Width || !track.Height) return undefined
  return `${track.Width}×${track.Height}`
}

function fps(value?: number): string | undefined {
  if (!value || value <= 0) return undefined
  return `${value.toFixed(3)} fps`
}

function bitRate(value?: number): string | undefined {
  if (!value || value <= 0) return undefined
  return `${Math.round(value / 1000)} kbps`
}

function bitDepth(value?: number): string | undefined {
  if (!value || value <= 0) return undefined
  return `${value} bit`
}

function TrackInfoCard({ title, fields }: { title: string; fields: Array<[string, string]> }) {
  return (
    <div className="glass-flat rounded-glass-lg">
      <h3 className="border-b border-[var(--app-border)] px-4 py-2.5 text-[13px] font-semibold text-[var(--app-text)]">
        {title}
      </h3>
      <div className="divide-y divide-[var(--app-border)]">
        {fields.map(([label, value]) => (
          <div key={label} className="flex items-start gap-3 px-4 py-2">
            <span className="w-36 shrink-0 text-[12px] leading-5 text-[var(--app-muted)]">{label}：</span>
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
