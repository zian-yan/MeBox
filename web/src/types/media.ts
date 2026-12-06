/**
 * Emby 官方 MediaStream（emby_openapi.json#/components/schemas/MediaStream）。
 *
 * 媒体探测、原生详情接口与 Emby 兼容层共用同一份字段集合：与官方定义一一对应，
 * 唯一例外是 VideoRangeType（Emby 4.8 / Jellyfin 已有、本项目 openapi 快照未收录），
 * 第三方客户端靠它区分杜比视界。
 * 未探测到的字段后端直接省略，前端按「有值才展示」渲染；
 * 布尔字段缺省表示「未探测」，false 是探测结论。
 */
export interface EmbyMediaStream {
  Codec: string
  CodecTag?: string
  Language?: string
  ColorTransfer?: string
  ColorPrimaries?: string
  ColorSpace?: string
  Comment?: string
  TimeBase?: string
  CodecTimeBase?: string
  Title?: string
  Extradata?: string
  /** Emby 官方口径只有 HDR / SDR 两态；杜比视界 Profile 细分看 MediaInfo.hdr_format。 */
  VideoRange?: string
  /**
   * Jellyfin 的细化枚举：SDR / HDR10 / HDR10Plus / HLG / DOVI / DOVIWithEL /
   * DOVIWithHDR10 / DOVIWithHLG。Jellyfin 系客户端据此显示「Dolby Vision」。
   */
  VideoRangeType?: string
  /**
   * Emby 官方推荐的枚举：None / Hdr10 / Hdr10Plus / HyperLogGamma / DolbyVision。
   * Emby 客户端据此显示「Dolby Vision」，比纯文本的 VideoRange 稳定。
   */
  ExtendedVideoType?: string
  DisplayTitle?: string
  DisplayLanguage?: string
  NalLengthSize?: string
  IsInterlaced?: boolean
  IsAVC?: boolean
  ChannelLayout?: string
  BitRate?: number
  BitDepth?: number
  RefFrames?: number
  PacketLength?: number
  Channels?: number
  SampleRate?: number
  IsDefault?: boolean
  IsForced?: boolean
  Height?: number
  Width?: number
  AverageFrameRate?: number
  RealFrameRate?: number
  Profile?: string
  /** Video / Audio / Subtitle */
  Type: string
  AspectRatio?: string
  Index: number
  Score?: number
  IsExternal?: boolean
  DeliveryMethod?: string
  DeliveryUrl?: string
  IsExternalUrl?: boolean
  IsTextSubtitleStream?: boolean
  SupportsExternalStream?: boolean
  Path?: string
  PixelFormat?: string
  Level?: number
  IsAnamorphic?: boolean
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
  /**
   * 主视频轨的动态范围细分：dolby_vision_p5 / dolby_vision_p7 /
   * dolby_vision_p8 / dolby_vision / hdr10_plus / hdr10 / hlg。
   * Emby 的 VideoRange 只有 HDR/SDR 两态，杜比视界 Profile 差异看这个字段。
   */
  hdr_format?: string
  /** 只包含探测到的轨道（外加文件系统发现的外挂字幕）。 */
  MediaStreams: EmbyMediaStream[]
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
