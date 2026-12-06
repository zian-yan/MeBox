# 媒体技术参数探测

探测目标：对每个媒体文件（本地 / STRM / 云盘直链）跑一次全量 ffprobe，把容器、视频、音频、
字幕、章节的技术参数结构化落库，并以两种格式对外输出：

1. **MeBox 原生**：`GET /api/media/:id` → `MediaItem.media_info.MediaStreams`（详情页「媒体信息」页签的数据源）。
2. **Emby / Jellyfin 兼容**：`GET /emby/Items/:id`、`POST /emby/Items/:id/PlaybackInfo` →
   `MediaSources[].MediaStreams[]`（第三方客户端直接消费）。

两条输出同源（同一份 `media_probes.payload`），轨道字段**严格采用 Emby 官方
`MediaStream` 定义**（`emby_openapi.json#/components/schemas/MediaStream`，45 个字段）：
不多也不少，未探测到的属性直接省略，前端只渲染有值的字段。

## 1. 依赖与支持范围

| 项 | 说明 |
| --- | --- |
| 探测后端 | 外部 `ffprobe`（与 `ffmpeg` 同目录），需 ≥ 4.4；DOVI side data 依赖 ffprobe 自带的 dovi 解析 |
| ffprobe 不可用 | 探测失败并记录 `last_error`，前端展示「尚未探测」，不影响播放与刮削 |
| 容器 | 全部 ffmpeg 可解复用格式：mkv / mp4 / mov / ts / m2ts / avi / flv / webm / rmvb … |
| 视频编码 | h264 / hevc / av1 / vp9 / mpeg2 / vc1 / prores …（`Codec` 原样小写输出） |
| 音频编码 | aac / ac3 / eac3 / dts / truehd / flac / alac / opus / mp3 / pcm … |
| 字幕 | 内嵌文本与图像字幕（subrip / ass / ssa / webvtt / pgssub / dvdsub），以及同目录外挂字幕 |
| 远端源 | HTTP(S) 直链、WebDAV、115 等；带 `-headers` 转发鉴权头，60 秒超时 |

数据流 / 附件等 Emby 不建模的轨道（`codec_type` 为 `data` / `attachment`）直接丢弃，
不进入 `MediaStreams`。

## 2. 色彩与动态范围识别

Emby `MediaStream` 只有 `VideoRange`（`HDR` / `SDR`）两态，没有 DynamicRangeType、
杜比视界参数或内容亮度字段，因此探测结果也按同一口径裁剪：

判定顺序（前者命中即返回 `HDR`）：

| 优先级 | 依据 | `VideoRange` |
| --- | --- | --- |
| 1 | `side_data_list` 含 DOVI configuration record | `HDR` |
| 2 | `side_data_list` 含 SMPTE 2094-40（HDR10+）动态元数据 | `HDR` |
| 3 | `color_transfer=smpte2084`（HDR10） | `HDR` |
| 4 | `color_transfer=arib-std-b67`（HLG） | `HDR` |
| 5 | 其余（含未写 transfer 的老片） | `SDR` |

说明：

- 杜比视界、HDR10+、HLG 的细分信息**不再作为字段下发**：官方 `MediaStream` 没有对应属性，
  客户端的解码链路选择只依赖 `VideoRange` 与编码/像素格式。
- 色彩字段直接沿用 ffprobe：`ColorSpace`（如 bt2020nc / bt709）、`ColorPrimaries`、
  `ColorTransfer`。ffprobe 的 `color_range`（tv/pc）官方结构里没有对应字段，故不下发。
- 内容亮度（MaxCLL / MaxFALL）同为非官方字段，不再落库。

## 3. 探测精度

| 字段 | 精度 | 来源 |
| --- | --- | --- |
| `Width` / `Height` | 精确像素 | `width` / `height` |
| `AspectRatio` | 字符串（如 `16:9`），缺失时按宽高求最大公约数 | `display_aspect_ratio` |
| `AverageFrameRate` / `RealFrameRate` | 数值（如 `23.976`） | `avg_frame_rate` / `r_frame_rate` 分数换算 |
| `BitRate` | bit/s；容器码率来自 `format.bit_rate` | `bit_rate` |
| `BitDepth` | 视频取 `bits_per_raw_sample`，回退 `bits_per_sample`；音频同理 | 无损音频才有音频位深 |
| 时长 | 秒（`format.duration`） | 保留整数秒 |
| 章节 | 毫秒 | `start_time` / `end_time` 换算 |
| `IsInterlaced` | 布尔；`field_order` ∈ tt/tb/bt/bb 为 true | Emby 侧不再下发 FieldOrder 原值 |
| `IsAnamorphic` | 布尔；像素宽高比非 1:1 | `sample_aspect_ratio` |

不可精确获得的项（ffprobe 不提供）：`Extradata`、`PacketLength`、`Score`（Emby 内部字段），
以及真实峰值码率、逐帧亮度分布。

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
  "MediaStreams": [
    {
      "Codec": "hevc",
      "CodecTag": "hvc1",
      "Type": "Video",
      "Index": 0,
      "Width": 3840,
      "Height": 2160,
      "AspectRatio": "16:9",
      "Profile": "Main 10",
      "Level": 153,
      "BitRate": 70000000,
      "BitDepth": 10,
      "RefFrames": 1,
      "PixelFormat": "yuv420p10le",
      "ColorSpace": "bt2020nc",
      "ColorPrimaries": "bt2020",
      "ColorTransfer": "smpte2084",
      "VideoRange": "HDR",
      "AverageFrameRate": 23.976,
      "RealFrameRate": 23.976,
      "IsInterlaced": false,
      "IsAVC": false,
      "IsAnamorphic": false,
      "DisplayTitle": "4K HEVC HDR",
      "DisplayLanguage": "中文",
      "Language": "chi",
      "TimeBase": "1/1000"
    },
    {
      "Codec": "eac3",
      "Type": "Audio",
      "Index": 1,
      "Channels": 6,
      "ChannelLayout": "5.1(side)",
      "SampleRate": 48000,
      "BitRate": 640000,
      "BitDepth": 24,
      "IsDefault": true,
      "Language": "jpn",
      "DisplayTitle": "EAC3 5.1(side)"
    },
    {
      "Codec": "ass",
      "Type": "Subtitle",
      "Index": 2,
      "Language": "chi",
      "IsExternal": false,
      "IsDefault": false,
      "IsForced": false,
      "IsTextSubtitleStream": true,
      "SupportsExternalStream": false,
      "DeliveryMethod": "Embedded",
      "DisplayTitle": "简中"
    }
  ],
  "chapters": [{ "index": 0, "start_ms": 0, "end_ms": 600000, "title": "Chapter 1" }]
}
```

外层容器/大小/时长/探测状态仍是 MeBox 原生字段；轨道使用 Emby 的 PascalCase 结构。
文件系统发现的外挂字幕同样以 `MediaStream` 形式追加在数组末尾并顺延 `Index`，
带 `IsExternal=true`、`DeliveryMethod=External`、`Path`；原生接口不下发 Emby 路由形式的
`DeliveryUrl`。

`MediaStream` 字段全集（与官方定义一一对应）：

| 字段 | 来源 | 说明 |
| --- | --- | --- |
| `Codec` | ffprobe `codec_name` | 小写 |
| `CodecTag` | `codec_tag_string` | 如 hvc1 / avc1 |
| `Language` | `tags.language` | 小写，缺失时省略 |
| `DisplayLanguage` | 由 `Language` 推导 | 如 中文 / English，认不出时省略 |
| `ColorTransfer` / `ColorPrimaries` / `ColorSpace` | ffprobe 原值 | 视频 |
| `Comment` | `tags.comment` | 流备注 |
| `TimeBase` / `CodecTimeBase` | ffprobe 原值 | 如 `1/1000` |
| `NalLengthSize` | `nal_length_size` | 如 `4` |
| `Title` | `tags.title` | 容器内轨道标题 |
| `VideoRange` | 第 2 节判定 | 仅 `HDR` / `SDR` |
| `DisplayTitle` | 服务端生成 | 视频 `1080p H.264`、音频 `AAC stereo`、字幕 `字幕 (ASS)` |
| `IsInterlaced` | `field_order` 派生 | 布尔 |
| `IsAVC` | `codec` 派生 | h264/avc 为 true |
| `ChannelLayout` / `Channels` / `SampleRate` | ffprobe 原值 | 音频 |
| `BitRate` / `BitDepth` / `RefFrames` | ffprobe 原值 | 位深取 `bits_per_raw_sample` → `bits_per_sample` |
| `IsDefault` / `IsForced` | `disposition` | 布尔，未探测时省略 |
| `Width` / `Height` / `AspectRatio` / `IsAnamorphic` | ffprobe 原值 / 派生 | 视频 |
| `AverageFrameRate` / `RealFrameRate` | 帧率分数换算 | 数值，不是字符串 |
| `Profile` / `Level` / `PixelFormat` | ffprobe 原值 | 视频/音频 |
| `Type` / `Index` | ffprobe | `Video` / `Audio` / `Subtitle`，恒下发 |
| `Score` / `PacketLength` / `Extradata` | ffprobe 不提供 | 一般省略 |
| `IsExternal` | 探测为 false；外挂字幕为 true | 布尔 |
| `DeliveryMethod` | 内嵌 `Embedded`；外挂 `External` | 字符串 |
| `DeliveryUrl` / `IsExternalUrl` | 仅 Emby 兼容层 | 原生接口不下发 |
| `IsTextSubtitleStream` / `SupportsExternalStream` | 由编码判定 | 字幕 |
| `Path` | 外挂字幕文件路径 | 内嵌轨省略 |

### 4.2 Emby `MediaStreams`

与 4.1 完全同构：兼容层把同一份 `model.EmbyMediaStream` 转成响应 map，只额外补上
`DeliveryUrl`（`/Videos/{Id}/{MediaSourceId}/Subtitles/{Index}/Stream.{Format}`）与
`IsExternalUrl`，供客户端拉取外挂字幕。

`MediaSource` 级：`Bitrate`（容器总码率）、`DefaultAudioStreamIndex`、
`DefaultSubtitleStreamIndex`（字幕仅在存在 `IsDefault` 轨时下发）。

## 5. 异常与缺失处理

| 场景 | 行为 |
| --- | --- |
| ffprobe 未安装 / 路径错误 | 探测失败，`media_probes.last_error` 记录原因；`media_info.probed=false` |
| 单次探测超时（60s） | 同上，不阻塞扫描与播放 |
| 某字段 ffprobe 未输出 | JSON 里省略该字段；前端不渲染这一行，不显示占位 |
| `format.size` 缺失（HTTP 源） | 回落 Content-Range / Content-Length，`size_source` 标注来源 |
| 老 payload（v3 及以前） | `mediaProbeSchemaVersion` 已升到 `v4`，签名变化后下一次播放自动重探；旧结构反序列化后 `MediaStreams` 为空，页面按「尚未探测」展示 |
| 文件变更（大小/mtime 变化） | 签名不匹配 → `media_info.stale=true`，前端提示「建议重新探测」 |
| 未探测 | `MediaStreams` 为空数组：**不再用 media 行的 codec/宽高拼造轨道** |
| 布尔字段 | 未探测省略；false 是探测结论（例如内嵌字幕 `IsExternal=false`） |

## 6. 输出约束

- **字段集合固定**：轨道只允许 `MediaStream` 的 45 个字段；新增属性必须先改官方对齐口径。
- **单位固定**：码率 bit/s、时长秒、采样率 Hz、章节毫秒、帧率数值。
- **枚举固定**：`VideoRange` 仅 `HDR` / `SDR`；`Type` 仅 `Video | Audio | Subtitle`；
  `DeliveryMethod` 仅 `Embedded | External`。
- **大小写**：`Codec` / `Language` 一律小写；`Type` 与其余字段名 PascalCase。
- **顺序稳定**：轨道按 ffprobe `index` 升序；外挂字幕追加在末尾并顺延 `Index`。
- **不落原始 JSON**：只保存白名单结构（`mediaProbePayload`），避免 `format.filename`
  中的播放直链、签名、pickcode 外泄。
- **唯一结构**：`model.EmbyMediaStream` 是探测、原生接口与 Emby 兼容层共用的轨道结构，
  兼容层不再手写字段映射，避免再次漂移。

## 7. 重探入口

| 方式 | 入口 |
| --- | --- |
| 播放起播后自动 | STRM 起播 5 秒后 `EnsureAfterPlaybackStart` |
| 手动 | `POST /api/media/:id/probe`（管理员），详情页「高级操作 → 探测媒体轨」 |
| 批量 | 扫描入库后 `EnsureAsync` 兜底 |
