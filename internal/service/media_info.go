package service

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/truewhile/MeBox/internal/model"
)

// MediaInfo 是媒体详情页/API 的技术信息快照。它把 media_probes 的完整
// payload、media 行的摘要与文件系统发现的外挂字幕合并成一个稳定结构。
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

	VideoTracks    []MediaInfoTrack `json:"video_tracks"`
	AudioTracks    []MediaInfoTrack `json:"audio_tracks"`
	SubtitleTracks []MediaInfoTrack `json:"subtitle_tracks"`
	Chapters       []MediaInfoChapter `json:"chapters,omitempty"`

	Source    string     `json:"source,omitempty"`
	Probed    bool       `json:"probed"`
	ProbedAt  *time.Time `json:"probed_at,omitempty"`
	Stale     bool       `json:"stale"`
	LastError string     `json:"last_error,omitempty"`
}

// MediaInfoTrack 统一表示视频/音频/字幕轨道。
type MediaInfoTrack struct {
	Index int    `json:"index"`
	Type  string `json:"type"`
	Codec string `json:"codec,omitempty"`
	// Profile / PixFmt / FrameRate / HDRFormat 主要用于视频轨。
	Profile       string `json:"profile,omitempty"`
	PixFmt        string `json:"pix_fmt,omitempty"`
	FrameRate     string `json:"frame_rate,omitempty"`
	HDRFormat     string `json:"hdr_format,omitempty"`
	VideoRange    string `json:"video_range,omitempty"`
	BitDepth      int    `json:"bit_depth,omitempty"`
	Level         int    `json:"level,omitempty"`
	RefFrames     int    `json:"ref_frames,omitempty"`
	AspectRatio   string `json:"aspect_ratio,omitempty"`
	SampleAspectRatio string `json:"sample_aspect_ratio,omitempty"`
	ColorSpace    string `json:"color_space,omitempty"`
	ColorPrimaries string `json:"color_primaries,omitempty"`
	ColorTransfer string `json:"color_transfer,omitempty"`
	// ColorRange 是 ffprobe 原值 tv/pc；前端展示为有限/完整。
	ColorRange string `json:"color_range,omitempty"`
	FieldOrder string `json:"field_order,omitempty"`
	// VideoRangeType 与 Emby VideoRangeType 枚举一致。
	VideoRangeType string `json:"video_range_type,omitempty"`
	HDR10Plus      bool   `json:"hdr10_plus,omitempty"`
	DvProfile      int    `json:"dv_profile,omitempty"`
	DvLevel        int    `json:"dv_level,omitempty"`
	DvVersionMajor int    `json:"dv_version_major,omitempty"`
	DvVersionMinor int    `json:"dv_version_minor,omitempty"`
	DvBlCompatID   int    `json:"dv_bl_compat_id,omitempty"`
	RpuPresent     bool   `json:"rpu_present,omitempty"`
	ElPresent      bool   `json:"el_present,omitempty"`
	BlPresent      bool   `json:"bl_present,omitempty"`
	MaxCLL         int    `json:"max_cll,omitempty"`
	MaxFALL        int    `json:"max_fall,omitempty"`
	BitsPerSample  int    `json:"bits_per_sample,omitempty"`
	CodecTag       string `json:"codec_tag,omitempty"`
	HearingImpaired bool  `json:"hearing_impaired,omitempty"`
	Comment        string `json:"comment,omitempty"`
	Width         int    `json:"width,omitempty"`
	Height        int    `json:"height,omitempty"`
	BitRate       int64  `json:"bit_rate,omitempty"`
	Channels      int    `json:"channels,omitempty"`
	ChannelLayout string `json:"channel_layout,omitempty"`
	SampleRate    int    `json:"sample_rate,omitempty"`
	Language      string `json:"language,omitempty"`
	Title         string `json:"title,omitempty"`
	Default       bool   `json:"default"`
	Forced        bool   `json:"forced"`
	// External 仅字幕有意义：true=外挂文件，false=内嵌流。
	External bool   `json:"external"`
	Delivery string `json:"delivery,omitempty"`
	Path     string `json:"path,omitempty"`
}

// MediaInfoChapter 是内嵌章节。
type MediaInfoChapter struct {
	Index   int    `json:"index"`
	StartMs int64  `json:"start_ms"`
	EndMs   int64  `json:"end_ms"`
	Title   string `json:"title,omitempty"`
}

// BuildMediaInfo 组装详情页技术信息。probe 可以为 nil（尚未探测），此时用
// media 行摘要兜底；external 是文件系统发现的外挂字幕。
func BuildMediaInfo(m *model.Media, probe *model.MediaProbe, external []SubtitleTrack) *MediaInfo {
	if m == nil {
		return nil
	}
	info := &MediaInfo{
		Container:      strings.TrimSpace(m.Container),
		DurationSec:    m.DurationSec,
		SizeBytes:      m.SizeBytes,
		VideoTracks:    []MediaInfoTrack{},
		AudioTracks:    []MediaInfoTrack{},
		SubtitleTracks: []MediaInfoTrack{},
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
				for _, stream := range payload.Streams {
					track := mediaInfoTrackFromProbe(stream)
					switch strings.ToLower(stream.Type) {
					case "video":
						info.VideoTracks = append(info.VideoTracks, track)
					case "audio":
						info.AudioTracks = append(info.AudioTracks, track)
					case "subtitle":
						info.SubtitleTracks = append(info.SubtitleTracks, track)
					}
				}
				for _, chapter := range payload.Chapters {
					info.Chapters = append(info.Chapters, MediaInfoChapter{
						Index: chapter.Index, StartMs: chapter.StartMs, EndMs: chapter.EndMs, Title: chapter.Title,
					})
				}
			}
		}
	}
	if len(info.VideoTracks) == 0 && (m.VideoCodec != "" || m.Width > 0 || m.Height > 0) {
		info.VideoTracks = append(info.VideoTracks, MediaInfoTrack{
			Index: 0, Type: "video", Codec: m.VideoCodec, Width: m.Width, Height: m.Height,
		})
	}
	if len(info.AudioTracks) == 0 && m.AudioCodec != "" {
		info.AudioTracks = append(info.AudioTracks, MediaInfoTrack{
			Index: 1, Type: "audio", Codec: m.AudioCodec,
		})
	}
	nextIndex := 1
	for _, stream := range info.VideoTracks {
		if stream.Index >= nextIndex {
			nextIndex = stream.Index + 1
		}
	}
	for _, stream := range info.AudioTracks {
		if stream.Index >= nextIndex {
			nextIndex = stream.Index + 1
		}
	}
	for _, stream := range info.SubtitleTracks {
		if stream.Index >= nextIndex {
			nextIndex = stream.Index + 1
		}
	}
	for _, track := range external {
		info.SubtitleTracks = append(info.SubtitleTracks, MediaInfoTrack{
			Index:    nextIndex,
			Type:     "subtitle",
			Codec:    strings.ToLower(strings.TrimSpace(track.Codec)),
			Language: strings.ToLower(strings.TrimSpace(track.Lang)),
			Title:    strings.TrimSpace(track.Label),
			External: true,
			Delivery: strings.TrimSpace(track.Delivery),
			Path:     strings.TrimSpace(track.Path),
		})
		nextIndex++
	}
	if info.SizeSource == "" {
		info.SizeSource = mediaInfoSizeSource(m, probe)
	}
	return info
}

func mediaInfoTrackFromProbe(stream ProbeStream) MediaInfoTrack {
	track := MediaInfoTrack{
		Index:         stream.Index,
		Type:          strings.ToLower(strings.TrimSpace(stream.Type)),
		Codec:         strings.ToLower(strings.TrimSpace(stream.Codec)),
		Profile:       stream.Profile,
		PixFmt:        stream.PixFmt,
		FrameRate:     stream.FrameRate,
		HDRFormat:     stream.HDRFormat,
		VideoRange:    stream.VideoRange,
		BitDepth:      stream.BitDepth,
		Level:         stream.Level,
		RefFrames:     stream.RefFrames,
		AspectRatio:   stream.AspectRatio,
		SampleAspectRatio: stream.SampleAspectRatio,
		ColorSpace:    stream.ColorSpace,
		ColorPrimaries: stream.ColorPrimaries,
		ColorTransfer: stream.ColorTransfer,
		ColorRange:    stream.ColorRange,
		FieldOrder:    stream.FieldOrder,
		VideoRangeType: stream.VideoRangeType,
		HDR10Plus:     stream.HDR10Plus,
		DvProfile:     stream.DvProfile,
		DvLevel:       stream.DvLevel,
		DvVersionMajor: stream.DvVersionMajor,
		DvVersionMinor: stream.DvVersionMinor,
		DvBlCompatID:  stream.DvBlCompatID,
		RpuPresent:    stream.RpuPresent,
		ElPresent:     stream.ElPresent,
		BlPresent:     stream.BlPresent,
		MaxCLL:        stream.MaxCLL,
		MaxFALL:       stream.MaxFALL,
		BitsPerSample: stream.BitsPerSample,
		CodecTag:      stream.CodecTag,
		HearingImpaired: stream.HearingImpaired,
		Comment:       stream.Comment,
		Width:         stream.Width,
		Height:        stream.Height,
		BitRate:       stream.BitRate,
		Channels:      stream.Channels,
		ChannelLayout: stream.ChannelLayout,
		SampleRate:    stream.SampleRate,
		Language:      strings.ToLower(strings.TrimSpace(stream.Language)),
		Title:         stream.Title,
		Default:       stream.Default,
		Forced:        stream.Forced,
		External:      false,
	}
	if track.Type == "subtitle" {
		track.Delivery = subtitleDeliveryForCodec(track.Codec)
		if imageSubtitleCodecs[track.Codec] {
			track.Delivery = "burn"
		}
	}
	return track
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
