/** ffprobe 全量探测 + 外挂字幕发现的技术信息（详情接口 media_info）。 */
export interface MediaInfoTrack {
  index: number
  type: 'video' | 'audio' | 'subtitle' | string
  codec?: string
  profile?: string
  pix_fmt?: string
  frame_rate?: string
  hdr_format?: string
  video_range?: string
  bit_depth?: number
  level?: number
  ref_frames?: number
  aspect_ratio?: string
  sample_aspect_ratio?: string
  color_space?: string
  color_primaries?: string
  color_transfer?: string
  /** ffprobe 原值：tv（有限）/ pc（完整）。 */
  color_range?: string
  /** ffprobe 原值：progressive / tt / bb / tb / bt。 */
  field_order?: string
  /** Emby VideoRangeType 枚举：SDR / HDR10 / HDR10Plus / HLG / DOVI / DOVIWithEL ... */
  video_range_type?: string
  /** 流内是否存在 SMPTE 2094-40（HDR10+）动态元数据。 */
  hdr10_plus?: boolean
  /** 杜比视界配置（DOVI configuration record）。 */
  dv_profile?: number
  dv_level?: number
  dv_version_major?: number
  dv_version_minor?: number
  dv_bl_compat_id?: number
  rpu_present?: boolean
  el_present?: boolean
  bl_present?: boolean
  /** HDR 内容亮度元数据（nit）。 */
  max_cll?: number
  max_fall?: number
  /** 无损音频位深（FLAC / ALAC / TrueHD）。 */
  bits_per_sample?: number
  codec_tag?: string
  hearing_impaired?: boolean
  comment?: string
  width?: number
  height?: number
  bit_rate?: number
  channels?: number
  channel_layout?: string
  sample_rate?: number
  language?: string
  title?: string
  default: boolean
  forced: boolean
  external: boolean
  delivery?: string
  path?: string
}

export interface MediaInfoChapter {
  index: number
  start_ms: number
  end_ms: number
  title?: string
}

export interface MediaInfo {
  container?: string
  duration_sec: number
  bit_rate?: number
  bit_rate_known: boolean
  size_bytes?: number
  size_source?: string
  video_tracks: MediaInfoTrack[]
  audio_tracks: MediaInfoTrack[]
  subtitle_tracks: MediaInfoTrack[]
  chapters?: MediaInfoChapter[]
  source?: string
  probed: boolean
  probed_at?: string
  stale: boolean
  last_error?: string
}

export interface Media {
  id: string
  availability_state?: 'available' | 'missing' | string
  missing_since?: string
  library_id: string
  library_root_id?: string
  library_name?: string
  library_path?: string
  display_library_id?: string
  display_library_name?: string
  display_library_path?: string
  series_id?: string
  title: string
  original_name?: string
  episode_title?: string
  path: string
  relative_path?: string
  size_bytes: number
  duration_sec: number
  width: number
  height: number
  video_codec?: string
  audio_codec?: string
  container?: string
  poster_url?: string
  backdrop_url?: string
  overview?: string
  /** 整剧简介。剧集条目的 overview 是该集简介，合集页应优先使用这个字段。 */
  series_overview?: string
  /** 刮削落库的演职员（电影为该片，剧集为整剧级演员表）。 */
  people?: MediaPerson[]
  rating: number
  year: number
  release_date?: string
  season_num: number
  episode_num: number
  /** 集号的小数部分（S01E11.5 → 0.5）；没有小数时缺省。 */
  episode_fraction?: number
  scrape_status: string
  tmdb_id: number
  bangumi_id: number
  douban_id?: string
  thetvdb_id?: string
  languages?: string
  countries?: string
  genres?: string
  nsfw: boolean
  /** 人工锁定/编辑过的字段，刮削刷新时会跳过（对齐 Jellyfin LockedFields）。 */
  metadata_locked?: string[]
  /** 为 true 时禁止任何自动元数据覆盖（对齐 Jellyfin LockData）。 */
  lock_data?: boolean
  metadata_last_refreshed?: string
  strm_url?: string
  file_hash?: string
  file_id?: string
  is_duplicate?: boolean
  duplicate_of?: string
  versions?: Media[]
  /** 仅详情接口返回：完整媒体技术信息。 */
  media_info?: MediaInfo
  created_at: string
  updated_at: string
}

/**
 * 演职员。字段与后端 media_credits 对齐：姓名 / 角色 / 照片 / 简介。
 * 非 TMDb 来源（MetaTube、本地 NFO）可能没有 image_url 与 biography。
 */
export interface MediaPerson {
  id: string
  person_id: string
  name: string
  role?: string
  type: string
  image_url?: string
  biography?: string
  birthday?: string
  place_of_birth?: string
  sort_order?: number
}

export interface Playlist {
  id: string
  user_id: string
  name: string
  is_public: boolean
  created_at: string
  updated_at: string
}
