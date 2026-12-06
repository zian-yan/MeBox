package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/truewhile/MeBox/internal/model"
)

// ffprobeFullTimeout 是一次全量探测（含章节）的超时。远端直链实测 3～4 秒，
// 留足余量的同时不能让一个坏源把工作协程永久占住。
const ffprobeFullTimeout = 60 * time.Second

// ProbeInput 是喂给 ffprobe 的输入：本地文件给路径，STRM / 云盘给已解析的最终
// 直链加绑定请求头。解析由调用方负责（复用播放链路的换链逻辑），否则会踩到
// 115 CDN 的防盗链 403。
type ProbeInput struct {
	Source  string
	Headers map[string]string
}

// ProbeChapter 是一个内嵌章节区间。
type ProbeChapter struct {
	Index   int    `json:"index"`
	StartMs int64  `json:"start_ms"`
	EndMs   int64  `json:"end_ms"`
	Title   string `json:"title,omitempty"`
}

// FullProbeResult 是一次全量探测的裁剪结果。
//
// Streams 直接使用 Emby 官方的 MediaStream 结构（model.EmbyMediaStream）：
// 它同时是落库 payload、原生详情接口与 Emby 兼容层的对外契约，只保留
// emby_openapi.json 里定义的字段。
type FullProbeResult struct {
	Container   string
	DurationSec int
	BitRate     int64
	// SizeBytes 是 ffprobe 的 format.size；部分 HTTP 源不提供，调用方可用
	// Range 请求的 Content-Range 兜底。
	SizeBytes int64
	// SizeSource 标记大小来源：local / strm-format / content-range /
	// content-length / strm-file / unknown，供详情页区分精确值。
	SizeSource string
	// HDRFormat 是主视频轨的动态范围细分（dolby_vision_p5 / dolby_vision_p7 /
	// dolby_vision_p8 / dolby_vision / hdr10_plus / hdr10 / hlg / 空）。
	//
	// 它只出现在 MeBox 原生 media_info 的顶层：Emby 的 MediaStream 只有
	// SDR/HDR 两态 VideoRange，杜比视界必须归入 HDR 才与官方语义一致，
	// 因此细分信息不进入轨道结构，避免污染 Emby 兼容契约。
	HDRFormat string
	Streams   []model.EmbyMediaStream
	Chapters  []ProbeChapter
}

// mediaProbePayload 是落库的媒体信息结构。它只包含白名单字段——刻意不接受
// ffprobe 的原始 JSON，因为其中的 format.filename 是播放直链（含签名与
// pickcode），原样保存会外泄。
//
// 文件级字段保持 snake_case（属于 MeBox 原生接口的既有形态），轨道则是
// Emby MediaStream 的 PascalCase 结构。
type mediaProbePayload struct {
	Container   string                  `json:"container,omitempty"`
	DurationSec int                     `json:"duration_sec"`
	BitRate     int64                   `json:"bit_rate,omitempty"`
	SizeBytes   int64                   `json:"size_bytes,omitempty"`
	SizeSource  string                  `json:"size_source,omitempty"`
	HDRFormat   string                  `json:"hdr_format,omitempty"`
	Streams     []model.EmbyMediaStream `json:"streams"`
	Chapters    []ProbeChapter          `json:"chapters,omitempty"`
}

// StreamsOfType 返回指定类型（video/audio/subtitle，大小写无关）的轨道。
func (r *FullProbeResult) StreamsOfType(kind string) []model.EmbyMediaStream {
	if r == nil {
		return nil
	}
	out := make([]model.EmbyMediaStream, 0, len(r.Streams))
	for _, s := range r.Streams {
		if strings.EqualFold(s.Type, kind) {
			out = append(out, s)
		}
	}
	return out
}

// PayloadJSON 序列化落库用的媒体信息。
func (r *FullProbeResult) PayloadJSON() (string, error) {
	if r == nil {
		return "", nil
	}
	streams := r.Streams
	if streams == nil {
		streams = []model.EmbyMediaStream{}
	}
	body, err := json.Marshal(mediaProbePayload{
		Container:   r.Container,
		DurationSec: r.DurationSec,
		BitRate:     r.BitRate,
		SizeBytes:   r.SizeBytes,
		SizeSource:  r.SizeSource,
		HDRFormat:   r.HDRFormat,
		Streams:     streams,
		Chapters:    r.Chapters,
	})
	if err != nil {
		return "", err
	}
	return string(body), nil
}

// ProbeFull 跑一次全量探测：容器信息 + 全部轨道 + 内嵌章节。
//
// 与 Probe 的区别：Probe 只取扫描需要的几个字段、对着媒体行的本地路径跑；
// ProbeFull 接受调用方解析好的输入（远端直链 + 绑定请求头），并额外抓章节。
func (f *FFprobeService) ProbeFull(ctx context.Context, input ProbeInput) (*FullProbeResult, error) {
	if f == nil || f.cfg == nil {
		return nil, errors.New("ffprobe service nil")
	}
	source := strings.TrimSpace(input.Source)
	if source == "" {
		return nil, errors.New("empty probe source")
	}
	token, err := f.acquire(ctx)
	if err != nil {
		return nil, err
	}
	defer f.release(token)

	bin, err := resolveLocalExecutable(f.cfg.App.FFprobePath, "ffprobe")
	if err != nil {
		return nil, fmt.Errorf("ffprobe unavailable: %w", err)
	}
	probeCtx, cancel := context.WithTimeout(ctx, ffprobeFullTimeout)
	defer cancel()

	args := []string{"-v", "error"}
	if headerText := ffmpegHeaderText(input.Headers); headerText != "" {
		args = append(args, "-headers", headerText)
	}
	args = append(args,
		"-print_format", "json",
		"-show_format",
		"-show_streams",
		"-show_chapters",
		source,
	)
	out, err := exec.CommandContext(probeCtx, bin, args...).Output() // #nosec G204 -- bin is resolved by resolveLocalExecutable before execution.
	if err != nil {
		return nil, fmt.Errorf("ffprobe full: %w", err)
	}
	return parseFullProbeJSON(out)
}

// probeNumber 兼容 ffprobe 把数值输出成字符串或裸数字两种形态
// （duration 是字符串，chapter 的 start_time 也可能是数字）。解析不出来就保持
// 零值：这些字段都只是展示用，不该因为一个格式差异让整次探测失败。
type probeNumber float64

func (p *probeNumber) UnmarshalJSON(data []byte) error {
	text := strings.TrimSpace(strings.Trim(string(data), `"`))
	if text == "" || text == "null" {
		return nil
	}
	value, err := strconv.ParseFloat(text, 64)
	if err != nil {
		return nil
	}
	*p = probeNumber(value)
	return nil
}

func (p probeNumber) float() float64 { return float64(p) }
func (p probeNumber) int() int       { return int(float64(p)) }
func (p probeNumber) int64() int64   { return int64(float64(p)) }

// rawFullProbe 镜像 ffprobe -show_format -show_streams -show_chapters 的输出。
// 只声明用得到的字段；format.filename 刻意不声明，避免它进入任何落库路径。
type rawFullProbe struct {
	Format struct {
		FormatName string      `json:"format_name"`
		Duration   probeNumber `json:"duration"`
		BitRate    probeNumber `json:"bit_rate"`
		Size       probeNumber `json:"size"`
	} `json:"format"`
	Streams []struct {
		Index         int         `json:"index"`
		CodecType     string      `json:"codec_type"`
		CodecName     string      `json:"codec_name"`
		Profile       string      `json:"profile"`
		Width         int         `json:"width"`
		Height        int         `json:"height"`
		PixFmt        string      `json:"pix_fmt"`
		AvgFrameRate  string      `json:"avg_frame_rate"`
		RFrameRate    string      `json:"r_frame_rate"`
		Channels      int         `json:"channels"`
		ChannelLayout string      `json:"channel_layout"`
		SampleRate    probeNumber `json:"sample_rate"`
		BitRate       probeNumber `json:"bit_rate"`
		// bits_per_raw_sample 在部分容器/编码下才有；bits_per_sample 兜底。
		BitsPerRawSample probeNumber `json:"bits_per_raw_sample"`
		BitsPerSample    probeNumber `json:"bits_per_sample"`
		TimeBase         string      `json:"time_base"`
		CodecTimeBase    string      `json:"codec_time_base"`
		NalLengthSize    string      `json:"nal_length_size"`
		ColorTransfer    string      `json:"color_transfer"`
		ColorPrimaries   string      `json:"color_primaries"`
		ColorSpace       string      `json:"color_space"`
		FieldOrder       string      `json:"field_order"`
		CodecTag         string      `json:"codec_tag_string"`
		Level            probeNumber `json:"level"`
		Refs             probeNumber `json:"refs"`
		SampleAspectRatio  string     `json:"sample_aspect_ratio"`
		DisplayAspectRatio string     `json:"display_aspect_ratio"`
		SideDataList       []probeSideData `json:"side_data_list"`
		Tags               struct {
			Language string `json:"language"`
			Title    string `json:"title"`
			Comment  string `json:"comment"`
		} `json:"tags"`
		Disposition struct {
			Default         int `json:"default"`
			Forced          int `json:"forced"`
			HearingImpaired int `json:"hearing_impaired"`
			Comment         int `json:"comment"`
			AttachedPic     int `json:"attached_pic"`
		} `json:"disposition"`
	} `json:"streams"`
	Chapters []struct {
		StartTime probeNumber `json:"start_time"`
		EndTime   probeNumber `json:"end_time"`
		Tags      struct {
			Title string `json:"title"`
		} `json:"tags"`
	} `json:"chapters"`
}

func parseFullProbeJSON(data []byte) (*FullProbeResult, error) {
	var raw rawFullProbe
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, fmt.Errorf("parse ffprobe json: %w", err)
	}
	result := &FullProbeResult{
		Container:   strings.TrimSpace(raw.Format.FormatName),
		DurationSec: raw.Format.Duration.int(),
		BitRate:     raw.Format.BitRate.int64(),
		SizeBytes:   raw.Format.Size.int64(),
		Streams:     make([]model.EmbyMediaStream, 0, len(raw.Streams)),
		Chapters:    make([]ProbeChapter, 0, len(raw.Chapters)),
	}
	for _, s := range raw.Streams {
		streamType := embyStreamType(s.CodecType)
		if streamType == "" {
			// 数据流 / 附件等轨道 Emby 不建模，直接丢弃。
			continue
		}
		stream := model.EmbyMediaStream{
			Codec:       strings.ToLower(strings.TrimSpace(s.CodecName)),
			CodecTag:    strings.TrimSpace(s.CodecTag),
			Language:    strings.ToLower(strings.TrimSpace(s.Tags.Language)),
			Title:       strings.TrimSpace(s.Tags.Title),
			Comment:     strings.TrimSpace(s.Tags.Comment),
			TimeBase:    strings.TrimSpace(s.TimeBase),
			CodecTimeBase: strings.TrimSpace(s.CodecTimeBase),
			NalLengthSize: strings.TrimSpace(s.NalLengthSize),

			Width:         s.Width,
			Height:        s.Height,
			PixelFormat:   strings.TrimSpace(s.PixFmt),
			BitRate:       s.BitRate.int64(),
			BitDepth:      firstPositiveInt(s.BitsPerRawSample.int(), s.BitsPerSample.int()),
			RefFrames:     s.Refs.int(),
			Channels:      s.Channels,
			ChannelLayout: strings.TrimSpace(s.ChannelLayout),
			SampleRate:    s.SampleRate.int(),

			IsDefault: probeBool(s.Disposition.Default != 0),
			IsForced:  probeBool(s.Disposition.Forced != 0),
			// 内嵌轨道一律 IsExternal=false：外挂字幕由字幕发现逻辑另行追加。
			IsExternal: probeBool(false),

			AverageFrameRate: parseFrameRate(firstNonEmpty(s.AvgFrameRate, s.RFrameRate)),
			RealFrameRate:    parseFrameRate(firstNonEmpty(s.RFrameRate, s.AvgFrameRate)),

			Profile:     strings.TrimSpace(s.Profile),
			Type:        streamType,
			AspectRatio: firstNonEmpty(strings.TrimSpace(s.DisplayAspectRatio), aspectRatio(s.Width, s.Height)),
			Index:       s.Index,
			Level:       s.Level.int(),

			ColorTransfer:  strings.TrimSpace(s.ColorTransfer),
			ColorPrimaries: strings.TrimSpace(s.ColorPrimaries),
			ColorSpace:     strings.TrimSpace(s.ColorSpace),
			IsAnamorphic:   probeBool(sampleAspectChanged(s.SampleAspectRatio)),
		}
		hdrFormat := ""
		switch stream.Type {
		case "Video":
			rng := classifyDynamicRange(stream.ColorTransfer, s.SideDataList)
			stream.VideoRange = rng.VideoRange
			stream.VideoRangeType = rng.VideoRangeType
			stream.ExtendedVideoType = rng.ExtendedVideoType
			hdrFormat = rng.HDRFormat
			// hdr_format 是文件级结论，取第一条视频轨（多版本文件里主轨在最前）。
			if result.HDRFormat == "" {
				result.HDRFormat = hdrFormat
			}
			stream.IsInterlaced = probeBool(isInterlacedFieldOrder(s.FieldOrder))
			stream.IsAVC = probeBool(stream.Codec == "h264" || stream.Codec == "avc")
		case "Subtitle":
			stream.DeliveryMethod = "Embedded"
			stream.IsTextSubtitleStream = probeBool(!imageSubtitleCodecs[stream.Codec])
			stream.SupportsExternalStream = probeBool(false)
		}
		stream.DisplayTitle = embyStreamDisplayTitle(stream, hdrFormat)
		stream.DisplayLanguage = subtitleLanguageName(stream.Language)
		result.Streams = append(result.Streams, stream)
	}
	for index, chapter := range raw.Chapters {
		result.Chapters = append(result.Chapters, ProbeChapter{
			Index:   index,
			StartMs: secondsToMillis(chapter.StartTime.float()),
			EndMs:   secondsToMillis(chapter.EndTime.float()),
			Title:   strings.TrimSpace(chapter.Tags.Title),
		})
	}
	return result, nil
}

// probeSideData 是 ffprobe stream.side_data_list 的一项。
//
// DOVI configuration record 除了「存在」之外还带 dv_profile / el_present_flag：
// 杜比视界 Profile 5 没有 HDR10 兼容层，普通 HDR 链路播放会偏色，与带兼容层的
// P7/P8 属于完全不同的播放条件，因此这里必须解析出细分参数。
type probeSideData struct {
	SideDataType  string `json:"side_data_type"`
	DvProfile     int    `json:"dv_profile"`
	ElPresentFlag int    `json:"el_present_flag"`
	// BlCompatID 表示基础层兼容的 HDR 格式：1=HDR10、2=HLG、0=无兼容层（P5）。
	BlCompatID int `json:"dv_bl_signal_compatibility_id"`
}

// detectVideoRange 汇总 side_data 与 transfer 特性，产出与 Emby
// MediaStream.VideoRange 一致的 SDR/HDR 两态。
//
// 判定优先级（从强到弱）：
//  1. DOVI configuration record → HDR；
//  2. SMPTE 2094-40 动态元数据 → HDR；
//  3. color_transfer=smpte2084（HDR10）/ arib-std-b67（HLG）→ HDR；
//  4. 其余 → SDR。
//
// 没有 transfer 也没有 side_data 的条目仍归 SDR：ffprobe 对 MPEG-2/H.264
// 老片通常不写 transfer，把它们标成 SDR 比留空更贴近客户端预期。
func detectVideoRange(transfer string, sideData []probeSideData) string {
	return classifyDynamicRange(transfer, sideData).VideoRange
}

// dynamicRange 是一次动态范围判定的完整结论：
//   - VideoRange：Emby 老口径，只有 HDR / SDR（纯文本，客户端映射不稳定）；
//   - VideoRangeType：Jellyfin 的细化枚举，Jellyfin 系客户端据此显示杜比视界；
//   - ExtendedVideoType：Emby 官方推荐字段（None/Hdr10/Hdr10Plus/HyperLogGamma/
//     DolbyVision），Emby 客户端据此显示杜比视界；
//   - HDRFormat：MeBox 原生 media_info 的片级标签（含 P5/P7/P8 区分）。
type dynamicRange struct {
	VideoRange        string
	VideoRangeType    string
	ExtendedVideoType string
	HDRFormat         string
}

func classifyDynamicRange(transfer string, sideData []probeSideData) dynamicRange {
	if dovi, ok := dolbyVisionRange(sideData); ok {
		return dovi
	}
	if hasHDR10PlusMetadata(sideData) {
		return dynamicRange{
			VideoRange: "HDR", VideoRangeType: "HDR10Plus",
			ExtendedVideoType: "Hdr10Plus", HDRFormat: "hdr10_plus",
		}
	}
	switch strings.ToLower(strings.TrimSpace(transfer)) {
	case "smpte2084", "smpte-st-2084":
		return dynamicRange{
			VideoRange: "HDR", VideoRangeType: "HDR10",
			ExtendedVideoType: "Hdr10", HDRFormat: "hdr10",
		}
	case "arib-std-b67":
		return dynamicRange{
			VideoRange: "HDR", VideoRangeType: "HLG",
			ExtendedVideoType: "HyperLogGamma", HDRFormat: "hlg",
		}
	}
	return dynamicRange{VideoRange: "SDR"}
}

// dolbyVisionRange 从 DOVI configuration record 读出杜比视界 Profile：
//   - P5：无 HDR10/HLG 兼容层，只认杜比视界解码链路（普通 HDR 播放会偏色）；
//   - P7：带增强层（el_present_flag=1）；
//   - P8 / P10：带 HDR10 或 HLG 兼容层，可被普通 HDR 设备正常播放。
//
// side_data 缺 dv_profile 时只能确认「是杜比视界」，退回通用标记。
func dolbyVisionRange(sideData []probeSideData) (dynamicRange, bool) {
	for _, item := range sideData {
		name := strings.ToLower(strings.TrimSpace(item.SideDataType))
		if !strings.Contains(name, "dovi") && !strings.Contains(name, "dolby vision") {
			continue
		}
		// Emby 的 ExtendedVideoType 只有 DolbyVision 一档，Profile 细分靠
		// VideoRangeType（Jellyfin）与 DisplayTitle 里的 DV P5 后缀体现。
		switch {
		case item.DvProfile == 5:
			return dynamicRange{
				VideoRange: "HDR", VideoRangeType: "DOVI",
				ExtendedVideoType: "DolbyVision", HDRFormat: "dolby_vision_p5",
			}, true
		case item.DvProfile == 7 || item.ElPresentFlag == 1:
			return dynamicRange{
				VideoRange: "HDR", VideoRangeType: "DOVIWithEL",
				ExtendedVideoType: "DolbyVision", HDRFormat: "dolby_vision_p7",
			}, true
		case item.DvProfile == 8 || item.DvProfile == 10:
			videoRangeType := "DOVIWithHDR10"
			if item.BlCompatID == 2 {
				videoRangeType = "DOVIWithHLG"
			}
			return dynamicRange{
				VideoRange: "HDR", VideoRangeType: videoRangeType,
				ExtendedVideoType: "DolbyVision", HDRFormat: "dolby_vision_p8",
			}, true
		default:
			return dynamicRange{
				VideoRange: "HDR", VideoRangeType: "DOVI",
				ExtendedVideoType: "DolbyVision", HDRFormat: "dolby_vision",
			}, true
		}
	}
	return dynamicRange{}, false
}

func hasHDR10PlusMetadata(sideData []probeSideData) bool {
	for _, item := range sideData {
		name := strings.ToLower(strings.TrimSpace(item.SideDataType))
		if strings.Contains(name, "hdr10+") || strings.Contains(name, "2094-40") || strings.Contains(name, "smpte2094-40") {
			return true
		}
	}
	return false
}

// embyStreamType 把 ffprobe 的 codec_type 转成 Emby 的 Video/Audio/Subtitle。
// 数据流（data）、附件（attachment）等轨道 Emby 不建模，返回空串由调用方丢弃。
func embyStreamType(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "video":
		return "Video"
	case "audio":
		return "Audio"
	case "subtitle":
		return "Subtitle"
	}
	return ""
}

// embyStreamDisplayTitle 生成 Emby 风格的 DisplayTitle：
// 视频 "1080p H.264"、音频 "AAC 5.1"、字幕 "字幕 (ASS)"。
// 容器自带标题时优先用原标题。
//
// 动态范围后缀用 DV / DV P5 而不是 HDR：这是第三方客户端在不认识
// VideoRangeType 时唯一能看到杜比视界的途径（Emby 客户端会直接展示该标题）。
func embyStreamDisplayTitle(stream model.EmbyMediaStream, hdrFormat string) string {
	if title := strings.TrimSpace(stream.Title); title != "" {
		return title
	}
	switch stream.Type {
	case "Video":
		parts := make([]string, 0, 3)
		if label := resolutionLabel(stream.Width, stream.Height); label != "" {
			parts = append(parts, label)
		}
		if codec := displayCodecName(stream.Codec); codec != "" {
			parts = append(parts, codec)
		}
		if badge := dynamicRangeBadge(hdrFormat, stream.VideoRange); badge != "" {
			parts = append(parts, badge)
		}
		return strings.Join(parts, " ")
	case "Audio":
		codec := displayCodecName(stream.Codec)
		layout := strings.TrimSpace(stream.ChannelLayout)
		if layout != "" {
			return strings.TrimSpace(codec + " " + layout)
		}
		if stream.Channels > 0 {
			return fmt.Sprintf("%s %dch", codec, stream.Channels)
		}
		return codec
	case "Subtitle":
		return subtitleDisplayTitle(SubtitleTrack{Label: stream.Title, Codec: stream.Codec})
	}
	return ""
}

// dynamicRangeBadge 是 DisplayTitle 的动态范围短标签。
// P5 没有兼容层，单独标成 DV P5；其余杜比视界统一 DV。
func dynamicRangeBadge(hdrFormat, videoRange string) string {
	switch hdrFormat {
	case "dolby_vision_p5":
		return "DV P5"
	case "dolby_vision_p7", "dolby_vision_p8", "dolby_vision":
		return "DV"
	case "hdr10_plus", "hdr10":
		return "HDR"
	case "hlg":
		return "HLG"
	}
	if videoRange == "HDR" {
		return "HDR"
	}
	return ""
}

func resolutionLabel(width, height int) string {
	switch {
	case height >= 2000:
		return "4K"
	case height >= 1000:
		return "1080p"
	case height >= 700:
		return "720p"
	case height >= 500:
		return "576p"
	case height > 0:
		return "480p"
	case width > 0:
		return fmt.Sprintf("%dx%d", width, height)
	}
	return ""
}

func displayCodecName(codec string) string {
	switch strings.ToLower(strings.TrimSpace(codec)) {
	case "":
		return ""
	case "h264":
		return "H.264"
	case "hevc", "h265":
		return "HEVC"
	case "av1":
		return "AV1"
	case "vp9":
		return "VP9"
	case "mpeg2video":
		return "MPEG2"
	case "subrip":
		return "SRT"
	default:
		return strings.ToUpper(strings.TrimSpace(codec))
	}
}

// isInterlacedFieldOrder 报告 field_order 是否表示隔行扫描
// （tt/tb/bt/bb），progressive 与未知值都不是。
func isInterlacedFieldOrder(raw string) bool {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "tt", "tb", "bt", "bb":
		return true
	}
	return false
}

// sampleAspectChanged 报告像素宽高比是否非 1:1（Emby 的 IsAnamorphic）。
// "0:1" / "N/A" 是 ffprobe 的「未知」写法，不能当成变形。
func sampleAspectChanged(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return false
	}
	switch strings.ToLower(raw) {
	case "1:1", "0:1", "n/a", "unknown":
		return false
	}
	return true
}

// aspectRatio 用最大公约数得到 480:181 这类显示比例。
func aspectRatio(width, height int) string {
	if width <= 0 || height <= 0 {
		return ""
	}
	g := gcdInt(width, height)
	return fmt.Sprintf("%d:%d", width/g, height/g)
}

func gcdInt(a, b int) int {
	for b != 0 {
		a, b = b, a%b
	}
	if a < 0 {
		return -a
	}
	return a
}

// secondsToMillis 把 ffprobe 的秒（浮点）转成毫秒整数。
func secondsToMillis(seconds float64) int64 {
	if seconds <= 0 {
		return 0
	}
	return int64(seconds*1000 + 0.5)
}

// parseFrameRate 把 "24000/1001" 这类分数帧率换算成数值；"0/0"（未知）返回 0。
func parseFrameRate(raw string) float64 {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0
	}
	parts := strings.SplitN(raw, "/", 2)
	if len(parts) != 2 {
		parsed, err := strconv.ParseFloat(raw, 64)
		if err != nil || parsed <= 0 {
			return 0
		}
		return parsed
	}
	num, errNum := strconv.ParseFloat(parts[0], 64)
	den, errDen := strconv.ParseFloat(parts[1], 64)
	if errNum != nil || errDen != nil || den == 0 || num <= 0 {
		return 0
	}
	return num / den
}

// probeBool 把探测结论转成 *bool：探测到就一定下发（false 也是有意义的结论）。
func probeBool(value bool) *bool {
	v := value
	return &v
}

// probeBoolValue 读取 *bool 的布尔值，未探测（nil）按 false 处理。
func probeBoolValue(value *bool) bool {
	return value != nil && *value
}

// firstPositiveInt 返回第一个大于 0 的值，用于 bits_per_raw_sample →
// bits_per_sample 这类回退。
func firstPositiveInt(values ...int) int {
	for _, value := range values {
		if value > 0 {
			return value
		}
	}
	return 0
}
