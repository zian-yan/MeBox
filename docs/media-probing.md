# 媒体技术参数探测

探测目标：对每个媒体文件（本地 / STRM / 云盘直链）跑一次全量 ffprobe，把容器、视频、音频、
字幕、章节的技术参数结构化落库，并以两种格式对外输出：

1. **MeBox 原生**：`GET /api/media/:id` → `MediaItem.media_info`（详情页「媒体信息」页签的数据源）。
2. **Emby / Jellyfin 兼容**：`GET /emby/Items/:id`、`POST /emby/Items/:id/PlaybackInfo` →
   `MediaSources[].MediaStreams[]`（第三方客户端直接消费）。

两条输出同源（同一份 `media_probes.payload`），字段以 Emby `MediaStream` 命名为准。

## 1. 依赖与支持范围

| 项 | 说明 |
| --- | --- |
| 探测后端 | 外部 `ffprobe`（与 `ffmpeg` 同目录），需 ≥ 4.4；DOVI side data 依赖 ffprobe 自带的 dovi 解析 |
| ffprobe 不可用 | 探测失败并记录 `last_error`，前端展示「尚未探测」，不影响播放与刮削 |
| 容器 | 全部 ffmpeg 可解复用格式：mkv / mp4 / mov / ts / m2ts / avi / flv / webm / rmvb … |
| 视频编码 | h264 / hevc / av1 / vp9 / mpeg2 / vc1 / prores …（`codec_name` 原样小写输出） |
| 音频编码 | aac / ac3 / eac3 / dts / truehd / flac / alac / opus / mp3 / pcm … |
| 字幕 | 内嵌文本与图像字幕（subrip / ass / ssa / webvtt / pgssub / dvdsub），以及同目录外挂字幕 |
| 远端源 | HTTP(S) 直链、WebDAV、115 等；带 `-headers` 转发鉴权头，60 秒超时 |

## 2. 色彩与动态范围识别

判定顺序（前者命中即返回）：

| 优先级 | 依据 | `video_range` | `video_range_type` | `hdr_format` |
| --- | --- | --- | --- | --- |
| 1 | DOVI configuration record 且 `el_present_flag=1` | `HDR` | `DOVIWithEL` | `dolby_vision` |
| 2 | DOVI 且 `dv_bl_signal_compatibility_id=1` | `HDR` | `DOVIWithHDR10` | `dolby_vision` |
| 3 | DOVI 且 `=2` | `HDR` | `DOVIWithSDR` | `dolby_vision` |
| 4 | DOVI 且 `=4` | `HDR` | `DOVIWithHLG` | `dolby_vision` |
| 5 | DOVI 且 `=6` | `HDR` | `DOVIWithHDR10Plus` | `dolby_vision` |
| 6 | DOVI 其他（如 profile 5 单层） | `HDR` | `DOVI` | `dolby_vision` |
| 7 | SMPTE 2094-40 动态元数据 | `HDR` | `HDR10Plus` | `hdr10+` |
| 8 | `color_transfer=smpte2084` | `HDR` | `HDR10` | `hdr10` |
| 9 | `color_transfer=arib-std-b67` | `HDR` | `HLG` | `hlg` |
| 10 | 其余（含未写 transfer 的老片） | `SDR` | `SDR` | 空 |

说明：

- `video_range` 只有 `HDR` / `SDR` 两态，与 Emby `MediaStream.VideoRange` 语义一致；
  杜比视界细分由 `video_range_type` 表达。
- 杜比视界参数来自 `side_data_list` 的 `DOVI configuration record`：
  `dv_version_major/minor`、`dv_profile`、`dv_level`、`rpu_present_flag`、`el_present_flag`、
  `bl_present_flag`、`dv_bl_signal_compatibility_id`。
- HDR10 的 `MaxCLL` / `MaxFALL` 取自 `Content light level metadata` side data（单位 nit）。
- 色彩字段直接沿用 ffprobe：`color_space`（如 bt2020nc / bt709）、`color_primaries`、`color_transfer`、
  `color_range`（`tv` 有限 / `pc` 完整，Emby 侧映射为 `Limited` / `Full`）。

## 3. 探测精度

| 字段 | 精度 | 来源 |
| --- | --- | --- |
| 分辨率 | 精确像素 | `width` / `height` |
| 长宽比 | `display_aspect_ratio`，缺失时按宽高求最大公约数 | `display_aspect_ratio` |
| 帧率 | 3 位小数（`avg_frame_rate`，缺失回退 `r_frame_rate`） | 分数帧率换算 |
| 码率 | 流码率精确到 bit/s；容器码率来自 `format.bit_rate` | `bit_rate` |
| 位深 | 视频取 `bits_per_raw_sample`，回退 `bits_per_sample`；音频同理 | 无损音频才有音频位深 |
| 时长 | 秒（`format.duration`） | 保留整数秒 |
| 章节 | 毫秒 | `start_time` / `end_time` 换算 |
| 交错 | `field_order` 原值（progressive / tt / bb / tb / bt） | Emby 侧映射 `IsInterlaced` + `FieldOrder` |

不可精确获得的项（ffprobe 不提供）：真实峰值码率、逐帧亮度分布、DV RPU 时间轴。

## 4. 数据结构

### 4.1 原生 `media_info`

```json
{
  "container": "matroska",
  "duration_sec": 7200,
  "bit_rate": 73067000,
  "bit_rate_known": true,
  "size_bytes": 56000000000,
  "size_source": "local",
  "probed": true,
  "probed_at": "2026-11-30T10:00:00Z",
  "stale": false,
  "source": "local",
  "video_tracks": ["MediaInfoTrack"],
  "audio_tracks": ["MediaInfoTrack"],
  "subtitle_tracks": ["MediaInfoTrack"],
  "chapters": [{ "index": 0, "start_ms": 0, "end_ms": 600000, "title": "Chapter 1" }]
}
```

`MediaInfoTrack` 关键字段：

| 字段 | 适用 | 说明 |
| --- | --- | --- |
| `index` / `type` / `codec` / `title` / `language` | 全部 | `codec`、`language` 小写 |
| `profile` / `level` / `ref_frames` | 视频/音频 | 轨道配置 |
| `width` / `height` / `aspect_ratio` / `sample_aspect_ratio` | 视频 | 分辨率与变形 |
| `pix_fmt` / `bit_depth` | 视频 | 像素格式与位深 |
| `frame_rate` | 视频 | 字符串，3 位小数 |
| `bit_rate` | 全部 | bit/s |
| `color_space` / `color_primaries` / `color_transfer` / `color_range` | 视频 | ffprobe 原值 |
| `hdr_format` / `video_range` / `video_range_type` | 视频 | 见第 2 节 |
| `hdr10_plus` | 视频 | 是否存在 SMPTE 2094-40 元数据 |
| `dv_profile` / `dv_level` / `dv_version_major` / `dv_version_minor` / `dv_bl_compat_id` | 视频 | 杜比视界配置 |
| `rpu_present` / `el_present` / `bl_present` | 视频 | 杜比视界层标记 |
| `max_cll` / `max_fall` | 视频 | HDR 内容亮度（nit） |
| `channels` / `channel_layout` / `sample_rate` / `bits_per_sample` | 音频 | 声道与采样 |
| `default` / `forced` / `external` / `hearing_impaired` | 全部 | disposition |
| `delivery` / `path` | 字幕 | 内嵌（`Embedded` / `burn`）或外挂文件路径 |

### 4.2 Emby `MediaStreams`

每个 `MediaSource` 携带 `MediaStreams`，字段与官方 `MediaStream` 同名：

- 视频：`Codec / Profile / Level / Width / Height / AspectRatio / BitRate / BitDepth / PixelFormat /
  RefFrames / ColorSpace / ColorTransfer / ColorPrimaries / ColorRange / VideoRange / VideoRangeType /
  DvVersionMajor / DvVersionMinor / DvProfile / DvLevel / RpuPresentFlag / ElPresentFlag /
  BlPresentFlag / DvBlSignalCompatibilityId / IsInterlaced / FieldOrder / AverageFrameRate /
  RealFrameRate / IsDefault / IsForced / IsExternal / IsHearingImpaired / DisplayTitle`
- 音频：`Codec / Profile / Channels / ChannelLayout / SampleRate / BitRate / BitDepth /
  IsDefault / IsForced / IsExternal / IsHearingImpaired / DisplayTitle`
- 字幕：`Codec / IsTextSubtitleStream / SupportsExternalStream / DeliveryMethod / DeliveryUrl /
  IsDefault / IsForced / IsExternal / IsHearingImpaired / DisplayTitle`

`MediaSource` 级新增：`Bitrate`（容器总码率）、`DefaultAudioStreamIndex`、
`DefaultSubtitleStreamIndex`（字幕仅在存在 `IsDefault` 轨时下发）。

## 5. 异常与缺失处理

| 场景 | 行为 |
| --- | --- |
| ffprobe 未安装 / 路径错误 | 探测失败，`media_probes.last_error` 记录原因；`media_info.probed=false` |
| 单次探测超时（60s） | 同上，不阻塞扫描与播放 |
| 某字段 ffprobe 未输出 | JSON 里省略（`omitempty`），前端显示 `—`，Emby 侧给零值/空串 |
| `format.size` 缺失（HTTP 源） | 回落 Content-Range / Content-Length，`size_source` 标注来源 |
| 老 payload（探测字段升级前） | `mediaProbeSchemaVersion` 已升到 `v3`，签名变化后下一次播放自动重探 |
| 文件变更（大小/mtime 变化） | 签名不匹配 → `media_info.stale=true`，前端提示「建议重新探测」 |
| 未探测 | `media_info` 缺失：前端显示「尚未探测」，Emby 侧退化为 `media` 行摘要（codec/宽高） |
| 杜比视界字段不全 | 缺 `dv_profile` 时不下发 DV 明细，`video_range_type` 退化为 `DOVI` |
| 无法判定色彩 | 不猜测，按 `SDR` 输出并在 `video_range_type` 给 `SDR` |

## 6. 输出约束

- **单位固定**：码率 bit/s、时长秒、采样率 Hz、章节毫秒、亮度 nit。
- **枚举固定**：`video_range_type` 仅取值
  `SDR | HDR10 | HDR10Plus | HLG | DOVI | DOVIWithHDR10 | DOVIWithSDR | DOVIWithHLG | DOVIWithEL | DOVIWithHDR10Plus`；
  `color_range` 在 Emby 侧仅 `Limited | Full`（无法判定时省略）。
- **大小写**：`codec` / `language` 一律小写；`MediaStream.Type` 为 `Video | Audio | Subtitle`。
- **顺序稳定**：轨道按 ffprobe `index` 升序；外挂字幕追加在末尾并顺延 `Index`。
- **不落原始 JSON**：只保存白名单结构（`mediaProbePayload`），避免 `format.filename`
  中的播放直链、签名、pickcode 外泄。
- **向后兼容**：新增字段只加不改；旧客户端忽略未知字段，旧 payload 由 schema 版本触发重探。

## 7. 重探入口

| 方式 | 入口 |
| --- | --- |
| 播放起播后自动 | STRM 起播 5 秒后 `EnsureAfterPlaybackStart` |
| 手动 | `POST /api/media/:id/probe`（管理员），详情页「高级操作 → 探测媒体轨」 |
| 批量 | 扫描入库后 `EnsureAsync` 兜底 |
