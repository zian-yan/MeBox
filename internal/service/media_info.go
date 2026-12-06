package service

import (
	"encoding/json"
	"strconv"
	"strings"
	"time"

	"github.com/truewhile/MeBox/internal/model"
)

// MediaInfo 是媒体详情页/API 的技术信息快照。它把 media_probes 的完整
// payload、media 行的摘要与文件系统发现的外挂字幕合并成一个稳定结构。
//
// MediaStreams 直接使用 Emby 官方的 MediaStream 结构（PascalCase），与
// Emby 兼容层同源同形；外层容器/大小/时长等文件级字段仍是 MeBox 原生形态。
type MediaInfo struct {
	Container   string `json:"container,omitempty"`
	DurationSec int    `json:"duration_sec"`
	BitRate     int64  `json:"bit_rate,omitempty"`
	// BitRateKnown 为 false 时表示源文件没有提供码率，前端不应显示 0 kbps。
	BitRateKnown bool  `json:"bit_rate_known"`
	SizeBytes    int64 `json:"size_bytes,omitempty"`
	// SizeSource: local / strm-format / content-range / content-length /
	// strm-file / unknown。
	SizeSource string `json:"size_source,omitempty"`
	// HDRFormat 是主视频轨的动态范围细分（dolby_vision_p5 / dolby_vision_p7 /
	// dolby_vision_p8 / dolby_vision / hdr10_plus / hdr10 / hlg）。Emby 的
	// MediaStream.VideoRange 只有 HDR/SDR 两态，杜比视界各 Profile 的差异
	// 只能放在这个 MeBox 原生字段里，由详情页渲染成「杜比视界 P5」等标签。
	HDRFormat string `json:"hdr_format,omitempty"`

	// MediaStreams 只包含本次探测到的轨道（外加文件系统发现的外挂字幕），
	// 未探测时为空数组——不再用 media 行摘要拼造轨道。
	MediaStreams []model.EmbyMediaStream `json:"MediaStreams"`
	Chapters     []MediaInfoChapter      `json:"chapters,omitempty"`

	Source    string     `json:"source,omitempty"`
	Probed    bool       `json:"probed"`
	ProbedAt  *time.Time `json:"probed_at,omitempty"`
	Stale     bool       `json:"stale"`
	LastError string     `json:"last_error,omitempty"`
}

// MediaInfoChapter 是内嵌章节。
type MediaInfoChapter struct {
	Index   int    `json:"index"`
	StartMs int64  `json:"start_ms"`
	EndMs   int64  `json:"end_ms"`
	Title   string `json:"title,omitempty"`
}

// BuildMediaInfo 组装详情页技术信息。probe 可以为 nil（尚未探测），此时只剩
// 文件级信息与外挂字幕，不再推测轨道；external 是文件系统发现的外挂字幕。
func BuildMediaInfo(m *model.Media, probe *model.MediaProbe, external []SubtitleTrack) *MediaInfo {
	if m == nil {
		return nil
	}
	info := &MediaInfo{
		Container:    strings.TrimSpace(m.Container),
		DurationSec:  m.DurationSec,
		SizeBytes:    m.SizeBytes,
		MediaStreams: []model.EmbyMediaStream{},
	}
	if probe != nil && strings.TrimSpace(probe.Container) != "" &&
		(info.Container == "" || strings.EqualFold(info.Container, "strm")) {
		// STRM 行的 container 是占位值，详情页应展示探测到的真实容器。
		info.Container = strings.TrimSpace(probe.Container)
	}
	if info.DurationSec <= 0 && probe != nil {
		info.DurationSec = probe.DurationSec
	}
	if probe != nil && probe.SizeBytes > 0 {
		// 探测到的远端大小优先于 media 行里的 .strm 文本大小兜底值。
		info.SizeBytes = probe.SizeBytes
	}
	if probe != nil {
		info.Source = probe.Source
		info.BitRate = probe.BitRate
		info.BitRateKnown = probe.BitRate > 0
		if !probe.ProbedAt.IsZero() {
			at := probe.ProbedAt
			info.ProbedAt = &at
			info.Probed = true
		}
		info.LastError = probe.LastError
		info.Stale = probe.Signature != "" && probe.Signature != mediaProbeSignature(m)
		info.SizeSource = mediaInfoSizeSource(m, probe)
		if strings.TrimSpace(probe.Payload) != "" {
			var payload mediaProbePayload
			if err := json.Unmarshal([]byte(probe.Payload), &payload); err == nil {
				if info.Container == "" {
					info.Container = strings.TrimSpace(payload.Container)
				}
				if info.DurationSec <= 0 {
					info.DurationSec = payload.DurationSec
				}
				if info.SizeBytes <= 0 {
					info.SizeBytes = payload.SizeBytes
				}
				if info.BitRate <= 0 {
					info.BitRate = payload.BitRate
					info.BitRateKnown = payload.BitRate > 0
				}
				info.HDRFormat = strings.TrimSpace(payload.HDRFormat)
				for _, stream := range payload.Streams {
					if strings.TrimSpace(stream.Type) == "" {
						continue
					}
					info.MediaStreams = append(info.MediaStreams, stream)
				}
				for _, chapter := range payload.Chapters {
					info.Chapters = append(info.Chapters, MediaInfoChapter{
						Index: chapter.Index, StartMs: chapter.StartMs, EndMs: chapter.EndMs, Title: chapter.Title,
					})
				}
			}
		}
	}
	// 外挂字幕不是 ffprobe 的产物，但 Emby 同样把它作为 MediaStream 下发，
	// 因此并入同一个数组并顺延 Index。
	if len(external) > 0 {
		start := maxStreamIndex(info.MediaStreams) + 1
		info.MediaStreams = append(info.MediaStreams, externalSubtitleStreams(m.ID, external, start, false)...)
	}
	if info.SizeSource == "" {
		info.SizeSource = mediaInfoSizeSource(m, probe)
	}
	return info
}

// maxStreamIndex 返回当前轨道里最大的 Index（没有任何轨道时为 -1）。
//
// Type 为空的条目是反序列化不出形状的脏数据，下发时会被丢弃，这里也必须跳过：
// 否则外挂字幕的起始 Index 会被抬高，出现「广告了字幕却拉不到」。
func maxStreamIndex(streams []model.EmbyMediaStream) int {
	index := -1
	for _, stream := range streams {
		if strings.TrimSpace(stream.Type) == "" {
			continue
		}
		if stream.Index > index {
			index = stream.Index
		}
	}
	return index
}

// externalSubtitleStreams 把文件系统发现的外挂字幕转成 Emby MediaStream。
//
// withDeliveryURL 只在 Emby 兼容层为 true：原生详情接口不暴露
// /Videos/... 这类 Emby 路由，避免前端把兼容层地址当成可播放资源。
func externalSubtitleStreams(mediaID string, tracks []SubtitleTrack, startIndex int, withDeliveryURL bool) []model.EmbyMediaStream {
	streams := make([]model.EmbyMediaStream, 0, len(tracks))
	index := startIndex
	for _, track := range tracks {
		codec := subtitleCodecFromExt(track.Codec)
		lang := strings.ToLower(strings.TrimSpace(track.Lang))
		path := strings.TrimSpace(track.Path)
		stream := model.EmbyMediaStream{
			Codec:         codec,
			Type:          "Subtitle",
			Index:         index,
			Language:      lang,
			DisplayLanguage: subtitleLanguageName(lang),
			DisplayTitle:  subtitleDisplayTitle(track),
			IsExternal:    probeBool(true),
			IsForced:      probeBool(false),
			IsDefault:     probeBool(false),
			// 外挂字幕文件都是文本字幕，且支持客户端直接拉取。
			IsTextSubtitleStream:   probeBool(true),
			SupportsExternalStream: probeBool(true),
			DeliveryMethod:         "External",
			Path:                   path,
		}
		if withDeliveryURL && path != "" {
			stream.DeliveryUrl = subtitleDeliveryURL(mediaID, index, codec)
			stream.IsExternalUrl = probeBool(false)
		}
		streams = append(streams, stream)
		index++
	}
	return streams
}

// subtitleDeliveryURL 是 Emby 客户端拉取外挂字幕的官方路由
// （/Videos/{Id}/{MediaSourceId}/Subtitles/{Index}/Stream.{Format}）。
func subtitleDeliveryURL(mediaID string, index int, codec string) string {
	mediaID = strings.TrimSpace(mediaID)
	if mediaID == "" {
		return ""
	}
	return "/Videos/" + mediaID + "/" + mediaID + "/Subtitles/" + strconv.Itoa(index) + "/Stream." + codec
}

func mediaInfoSizeSource(m *model.Media, probe *model.MediaProbe) string {
	if probe != nil {
		source := strings.TrimSpace(probe.SizeSource)
		if source != "" && source != "unknown" {
			return source
		}
	}
	if m != nil && isStrmMediaRow(m) {
		// 探测未拿到远端大小时，页面展示的是 .strm 文本文件大小。
		return "strm-file"
	}
	if m != nil && m.SizeBytes > 0 {
		return "local"
	}
	return "unknown"
}
