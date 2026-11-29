import type { ReactNode } from 'react'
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

/**
 * 媒体信息页签：按 Emby / Jellyfin「媒体信息」的顺序分段展示视频、音频、字幕，
 * 每个轨道一张卡片，最后补一份文件级信息。
 */
export function MediaDetailMediaInfo({ media }: MediaDetailMetadataProps) {
  const info = media.media_info
  const videoTracks = info?.video_tracks ?? []
  const audioTracks = info?.audio_tracks ?? []
  const subtitleTracks = info?.subtitle_tracks ?? []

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

  if (!info) {
    return (
      <section className="space-y-3">
        <SectionLabel>媒体信息</SectionLabel>
        <p className="rounded-2xl border border-dashed border-[var(--app-border)] px-4 py-10 text-center text-sm text-[var(--app-muted)]">
          尚未探测技术信息。可在「高级操作」里探测媒体轨或播放一次后自动生成。
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      {info.stale && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-600">
          文件已变更，以下参数可能过期，建议重新探测。
        </p>
      )}
      {info.last_error && (
        <p className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-500">
          上次探测失败：{info.last_error}
        </p>
      )}

      <TrackSection
        title="视频"
        tracks={videoTracks}
        gridClass="grid-cols-1"
        fields={videoTrackFields}
        emptyHint="未探测到视频轨"
      />
      <TrackSection
        title="音频"
        tracks={audioTracks}
        gridClass="grid-cols-1 xl:grid-cols-2"
        fields={audioTrackFields}
        emptyHint="未探测到音频轨"
      />
      <TrackSection
        title="字幕"
        tracks={subtitleTracks}
        gridClass="grid-cols-1 xl:grid-cols-2"
        fields={subtitleTrackFields}
        emptyHint="没有字幕轨（含外挂字幕）"
      />

      <section className="space-y-3">
        <SectionLabel>文件信息</SectionLabel>
        <div className="overflow-hidden rounded-2xl border border-[var(--app-border)]">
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
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
      {children}
    </h2>
  )
}

function TrackSection({
  title,
  tracks,
  fields,
  gridClass,
  emptyHint,
}: {
  title: string
  tracks: MediaInfoTrack[]
  fields: (track: MediaInfoTrack) => Array<[string, string]>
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
        <p className="rounded-xl border border-dashed border-[var(--app-border)] px-3 py-4 text-[12px] text-[var(--app-muted)]">
          {emptyHint}
        </p>
      ) : (
        <div className={`grid gap-3 ${gridClass}`}>
          {tracks.map((track) => (
            <TrackInfoCard
              key={`${title}-${track.index}-${track.path || ''}`}
              title={trackTitle(track, title)}
              fields={fields(track)}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** 卡片标题：沿用 Emby 的「编码 · 声道/分辨率 · 语言」组合，便于多轨区分。 */
function trackTitle(track: MediaInfoTrack, fallback: string): string {
  const parts: string[] = []
  if (track.codec) parts.push(track.codec.toUpperCase())
  if (track.type === 'audio') {
    if (track.channel_layout) parts.push(track.channel_layout)
    else if (track.channels) parts.push(`${track.channels} ch`)
  } else if (track.type === 'video') {
    if (track.width && track.height) parts.push(`${track.width}×${track.height}`)
  }
  if (track.language && track.language !== 'und') parts.push(track.language)
  if (track.external) parts.push('外挂')
  return parts.length > 0 ? parts.join(' · ') : fallback
}

function videoTrackFields(track: MediaInfoTrack): Array<[string, string]> {
  const isDovi =
    Boolean(track.dv_profile) ||
    track.hdr_format === 'dolby_vision' ||
    (track.video_range_type || '').startsWith('DOVI')

  const fields: Array<[string, string]> = [
    ['标题', track.title || '—'],
    ['语言', track.language || '—'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['配置', track.profile || '—'],
    ['等级', track.level ? String(track.level) : '—'],
    ['分辨率', track.width && track.height ? `${track.width}x${track.height}` : '—'],
    ['长宽比', track.aspect_ratio || '—'],
    ['变形', track.sample_aspect_ratio ? (track.sample_aspect_ratio === '1:1' ? '否' : '是') : '—'],
    ['隔行扫描', formatInterlaced(track)],
    ['帧率', track.frame_rate || '—'],
    ['比特率', formatTrackBitRate(track.bit_rate || 0)],
    ['位深度', track.bit_depth ? `${track.bit_depth} bit` : '—'],
    ['动态范围', track.video_range || (track.hdr_format ? 'HDR' : 'SDR')],
    ['动态范围类型', track.video_range_type || fallbackRangeType(track)],
  ]

  if (isDovi) {
    fields.push(
      ['杜比视界标题', dolbyVisionTitle(track)],
      ['杜比视界主要版本', formatOptional(track.dv_version_major)],
      ['杜比视界次要版本', formatOptional(track.dv_version_minor)],
      ['杜比视界配置', formatOptional(track.dv_profile)],
      ['杜比视界等级', formatOptional(track.dv_level)],
      ['杜比视界 RPU 存在标记', formatPresence(track.rpu_present)],
      ['杜比视界 EL 存在标记', formatPresence(track.el_present)],
      ['杜比视界 BL 存在标记', formatPresence(track.bl_present)],
      ['杜比视界 BL 兼容性序号', formatOptional(track.dv_bl_compat_id)],
    )
  }

  fields.push(
    ['色彩空间', track.color_space || '—'],
    ['色彩转换', track.color_transfer || '—'],
    ['色彩原色', track.color_primaries || '—'],
    ['色彩范围', colorRangeLabel(track.color_range)],
    ['像素格式', track.pix_fmt || '—'],
    ['参考帧', track.ref_frames ? String(track.ref_frames) : '—'],
  )

  if (track.max_cll || track.max_fall) {
    fields.push([
      '内容亮度',
      [track.max_cll ? `MaxCLL ${track.max_cll} nit` : '', track.max_fall ? `MaxFALL ${track.max_fall} nit` : '']
        .filter(Boolean)
        .join(' · '),
    ])
  }
  if (track.codec_tag) fields.push(['编码标签', track.codec_tag])
  return fields
}

function audioTrackFields(track: MediaInfoTrack): Array<[string, string]> {
  return [
    ['标题', track.title || '—'],
    ['语言', track.language || '—'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['配置', track.profile || '—'],
    ['布局', track.channel_layout || '—'],
    ['声道', track.channels ? `${track.channels} ch` : '—'],
    ['比特率', formatTrackBitRate(track.bit_rate || 0)],
    ['采样率', track.sample_rate ? `${track.sample_rate} Hz` : '—'],
    ['位深度', track.bits_per_sample ? `${track.bits_per_sample} bit` : '—'],
    ['默认', formatYesNo(track.default)],
    ['强制', formatYesNo(track.forced)],
    ['外部', formatYesNo(track.external)],
  ]
}

function subtitleTrackFields(track: MediaInfoTrack): Array<[string, string]> {
  return [
    ['标题', track.title || '—'],
    ['语言', track.language || 'und'],
    ['编码', track.codec?.toUpperCase() || '—'],
    ['类型', track.external ? '外挂' : '内嵌'],
    ['分辨率', track.width && track.height ? `${track.width}x${track.height}` : '—'],
    ['默认', formatYesNo(track.default)],
    ['强制', formatYesNo(track.forced)],
    ['外部', formatYesNo(track.external)],
  ]
}

/** 隔行扫描：只有明确 progressive 才算否，其余按字段值展示。 */
function formatInterlaced(track: MediaInfoTrack): string {
  switch (track.field_order) {
    case 'progressive':
      return '否'
    case 'tt':
    case 'tb':
      return '是（上下）'
    case 'bb':
    case 'bt':
      return '是（下上）'
    case '':
    case undefined:
      return '—'
    default:
      return `是（${track.field_order}）`
  }
}

function colorRangeLabel(raw?: string): string {
  switch ((raw || '').toLowerCase()) {
    case 'tv':
    case 'limited':
      return '有限（Limited）'
    case 'pc':
    case 'full':
      return '完整（Full）'
    case '':
      return '—'
    default:
      return raw ?? '—'
  }
}

/** 老 payload 没有 video_range_type 时，按动态范围兜底成同样的枚举值。 */
function fallbackRangeType(track: MediaInfoTrack): string {
  switch ((track.hdr_format || '').toLowerCase()) {
    case 'dolby_vision':
      return 'DOVI'
    case 'hdr10+':
      return 'HDR10Plus'
    case 'hdr10':
      return 'HDR10'
    case 'hlg':
      return 'HLG'
    default:
      return track.hdr_format ? 'HDR' : 'SDR'
  }
}

/** 杜比视界标题：Dolby Vision Profile {profile}.{level} ({兼容基座}) */
function dolbyVisionTitle(track: MediaInfoTrack): string {
  const profile = track.dv_profile ?? 0
  const level = track.dv_level ?? 0
  if (!profile) return track.hdr_format === 'dolby_vision' ? 'Dolby Vision' : '—'
  const base = dvBaseLayerLabel(track)
  return `Dolby Vision Profile ${profile}.${level}${base ? ` (${base})` : ''}`
}

function dvBaseLayerLabel(track: MediaInfoTrack): string {
  switch (track.dv_bl_compat_id) {
    case 1:
      return 'HDR10'
    case 2:
      return 'SDR'
    case 4:
      return 'HLG'
    case 6:
      return 'HDR10+'
    default:
      return track.el_present ? 'DOVI' : ''
  }
}

function formatOptional(value?: number): string {
  return value === undefined || value === null ? '—' : String(value)
}

/** 杜比视界的 RPU/EL/BL 标记：缺省（未探测）与 0 区分开。 */
function formatPresence(value?: boolean): string {
  if (value === undefined || value === null) return '—'
  return value ? '1' : '0'
}

function formatYesNo(value: boolean): string {
  return value ? '是' : '否'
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
