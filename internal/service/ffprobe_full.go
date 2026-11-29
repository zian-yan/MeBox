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

// ProbeStream 是一路轨道的关键字段，供详情页展示。
type ProbeStream struct {
	Index         int    `json:"index"`
	Type          string `json:"type"`
	Codec         string `json:"codec,omitempty"`
	Profile       string `json:"profile,omitempty"`
	Language      string `json:"language,omitempty"`
	Title         string `json:"title,omitempty"`
	Width         int    `json:"width,omitempty"`
	Height        int    `json:"height,omitempty"`
	PixFmt        string `json:"pix_fmt,omitempty"`
	FrameRate     string `json:"frame_rate,omitempty"`
	Channels      int    `json:"channels,omitempty"`
	ChannelLayout string `json:"channel_layout,omitempty"`
	SampleRate    int    `json:"sample_rate,omitempty"`
	BitRate       int64  `json:"bit_rate,omitempty"`
	Default       bool   `json:"default,omitempty"`
	Forced        bool   `json:"forced,omitempty"`
	// 视频增强信息：用于详情页展示与转码直通判断。
	BitDepth       int    `json:"bit_depth,omitempty"`
	ColorTransfer  string `json:"color_transfer,omitempty"`
	ColorPrimaries string `json:"color_primaries,omitempty"`
	ColorSpace     string `json:"color_space,omitempty"`
	HDRFormat      string `json:"hdr_format,omitempty"`
	VideoRange     string `json:"video_range,omitempty"`
	Level          int    `json:"level,omitempty"`
	RefFrames      int    `json:"ref_frames,omitempty"`
	AspectRatio    string `json:"aspect_ratio,omitempty"`
	SampleAspectRatio string `json:"sample_aspect_ratio,omitempty"`
	// ColorRange 保存 ffprobe 原值：tv（limited）/ pc（full）/ unknown。
	ColorRange string `json:"color_range,omitempty"`
	// FieldOrder 保存 ffprobe 原值：progressive / tt / bb / tb / bt。
	FieldOrder string `json:"field_order,omitempty"`
	// VideoRangeType 是 Emby/Jellyfin 的色彩范围枚举（SDR/HDR10/HDR10Plus/
	// HLG/DOVI/DOVIWithHDR10/DOVIWithSDR/DOVIWithHLG/DOVIWithEL/DOVIWithHDR10Plus）。
	VideoRangeType string `json:"video_range_type,omitempty"`
	// HDR10Plus 标记流内是否存在 SMPTE 2094-40 动态元数据。
	HDR10Plus bool `json:"hdr10_plus,omitempty"`
	// 杜比视界配置（来自 DOVI configuration record side data）。
	DvProfile      int  `json:"dv_profile,omitempty"`
	DvLevel        int  `json:"dv_level,omitempty"`
	DvVersionMajor int  `json:"dv_version_major,omitempty"`
	DvVersionMinor int  `json:"dv_version_minor,omitempty"`
	DvBlCompatID   int  `json:"dv_bl_compat_id,omitempty"`
	RpuPresent     bool `json:"rpu_present,omitempty"`
	ElPresent      bool `json:"el_present,omitempty"`
	BlPresent      bool `json:"bl_present,omitempty"`
	// HDR 内容亮度元数据（Content light level side data）。
	MaxCLL  int `json:"max_cll,omitempty"`
	MaxFALL int `json:"max_fall,omitempty"`
	// BitsPerSample 主要给无损音频（FLAC/ALAC/TrueHD）的位深。
	BitsPerSample int `json:"bits_per_sample,omitempty"`
	// CodecTag 保留容器内的四字符编码标签，便于识别非常规封装。
	CodecTag string `json:"codec_tag,omitempty"`
	// HearingImpaired / Comment 来自流 disposition 与 tags，Emby 有同名字段。
	HearingImpaired bool   `json:"hearing_impaired,omitempty"`
	Comment         string `json:"comment,omitempty"`
}

// ProbeChapter 是一个内嵌章节区间。
type ProbeChapter struct {
	Index   int    `json:"index"`
	StartMs int64  `json:"start_ms"`
	EndMs   int64  `json:"end_ms"`
	Title   string `json:"title,omitempty"`
}

// FullProbeResult 是一次全量探测的裁剪结果。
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
	Streams    []ProbeStream
	Chapters   []ProbeChapter
}

// mediaProbePayload 是落库的媒体信息结构。它只包含白名单字段——刻意不接受
// ffprobe 的原始 JSON，因为其中的 format.filename 是播放直链（含签名与
// pickcode），原样保存会外泄。
type mediaProbePayload struct {
	Container   string         `json:"container,omitempty"`
	DurationSec int            `json:"duration_sec"`
	BitRate     int64          `json:"bit_rate,omitempty"`
	SizeBytes   int64          `json:"size_bytes,omitempty"`
	SizeSource  string         `json:"size_source,omitempty"`
	Streams     []ProbeStream  `json:"streams"`
	Chapters    []ProbeChapter `json:"chapters,omitempty"`
}

// StreamsOfType 返回指定类型的轨道，供详情页分组展示。
func (r *FullProbeResult) StreamsOfType(kind string) []ProbeStream {
	if r == nil {
		return nil
	}
	out := make([]ProbeStream, 0, len(r.Streams))
	for _, s := range r.Streams {
		if s.Type == kind {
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
		streams = []ProbeStream{}
	}
	body, err := json.Marshal(mediaProbePayload{
		Container:   r.Container,
		DurationSec: r.DurationSec,
		BitRate:     r.BitRate,
		SizeBytes:   r.SizeBytes,
		SizeSource:  r.SizeSource,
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
		ColorTransfer    string      `json:"color_transfer"`
		ColorPrimaries   string      `json:"color_primaries"`
		ColorSpace       string      `json:"color_space"`
		ColorRange       string      `json:"color_range"`
		FieldOrder       string      `json:"field_order"`
		CodecTag         string      `json:"codec_tag_string"`
		Level            probeNumber `json:"level"`
		Refs             probeNumber `json:"refs"`
		SampleAspectRatio string     `json:"sample_aspect_ratio"`
		DisplayAspectRatio string    `json:"display_aspect_ratio"`
		SideDataList     []probeSideData `json:"side_data_list"`
		Tags          struct {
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
		Streams:     make([]ProbeStream, 0, len(raw.Streams)),
		Chapters:    make([]ProbeChapter, 0, len(raw.Chapters)),
	}
	for _, s := range raw.Streams {
		stream := ProbeStream{
			Index:         s.Index,
			Type:          s.CodecType,
			Codec:         s.CodecName,
			Profile:       s.Profile,
			Language:      strings.TrimSpace(s.Tags.Language),
			Title:         strings.TrimSpace(s.Tags.Title),
			Width:         s.Width,
			Height:        s.Height,
			PixFmt:        s.PixFmt,
			FrameRate:     normalizeFrameRate(firstNonEmpty(s.AvgFrameRate, s.RFrameRate)),
			Channels:      s.Channels,
			ChannelLayout: s.ChannelLayout,
			SampleRate:        s.SampleRate.int(),
			BitRate:           s.BitRate.int64(),
			Default:           s.Disposition.Default != 0,
			Forced:            s.Disposition.Forced != 0,
			Level:             s.Level.int(),
			RefFrames:         s.Refs.int(),
			SampleAspectRatio: strings.TrimSpace(s.SampleAspectRatio),
			AspectRatio:       firstNonEmpty(strings.TrimSpace(s.DisplayAspectRatio), aspectRatio(s.Width, s.Height)),
			CodecTag:          strings.TrimSpace(s.CodecTag),
			HearingImpaired:   s.Disposition.HearingImpaired != 0,
			Comment:           strings.TrimSpace(s.Tags.Comment),
		}
		switch stream.Type {
		case "video":
			stream.BitDepth = s.BitsPerRawSample.int()
			if stream.BitDepth <= 0 {
				stream.BitDepth = s.BitsPerSample.int()
			}
			stream.ColorTransfer = strings.TrimSpace(s.ColorTransfer)
			stream.ColorPrimaries = strings.TrimSpace(s.ColorPrimaries)
			stream.ColorSpace = strings.TrimSpace(s.ColorSpace)
			stream.ColorRange = strings.ToLower(strings.TrimSpace(s.ColorRange))
			stream.FieldOrder = strings.ToLower(strings.TrimSpace(s.FieldOrder))
			analysis := analyzeVideoColor(stream.ColorTransfer, s.SideDataList)
			stream.HDRFormat = analysis.HDRFormat
			stream.VideoRange = analysis.VideoRange
			stream.VideoRangeType = analysis.VideoRangeType
			stream.HDR10Plus = analysis.HDR10Plus
			stream.MaxCLL = analysis.MaxCLL
			stream.MaxFALL = analysis.MaxFALL
			if analysis.HasDolbyVision {
				dv := analysis.DolbyVision
				stream.DvProfile = dv.Profile
				stream.DvLevel = dv.Level
				stream.DvVersionMajor = dv.VersionMajor
				stream.DvVersionMinor = dv.VersionMinor
				stream.DvBlCompatID = dv.BlCompatID
				stream.RpuPresent = dv.Rpu
				stream.ElPresent = dv.El
				stream.BlPresent = dv.Bl
			}
		case "audio":
			stream.BitsPerSample = s.BitsPerRawSample.int()
			if stream.BitsPerSample <= 0 {
				stream.BitsPerSample = s.BitsPerSample.int()
			}
		}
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

// probeSideData 是 ffprobe stream.side_data_list 的一项。不同 side_data_type
// 带不同字段，这里统一声明超集：解析失败/缺省时保持零值，不影响其它字段。
type probeSideData struct {
	SideDataType string `json:"side_data_type"`

	// DOVI configuration record（杜比视界）。
	DvVersionMajor     probeNumber `json:"dv_version_major"`
	DvVersionMinor     probeNumber `json:"dv_version_minor"`
	DvProfile          probeNumber `json:"dv_profile"`
	DvLevel            probeNumber `json:"dv_level"`
	RpuPresentFlag     probeNumber `json:"rpu_present_flag"`
	ElPresentFlag      probeNumber `json:"el_present_flag"`
	BlPresentFlag      probeNumber `json:"bl_present_flag"`
	DvBlSignalCompatID probeNumber `json:"dv_bl_signal_compatibility_id"`

	// Content light level metadata。
	MaxContent probeNumber `json:"max_content"`
	MaxAverage probeNumber `json:"max_average"`
}

// dvRecord 是杜比视界 configuration record 的关键参数。
type dvRecord struct {
	VersionMajor int
	VersionMinor int
	Profile      int
	Level        int
	BlCompatID   int
	Rpu          bool
	El           bool
	Bl           bool
}

// videoColorAnalysis 是一路视频轨的色彩/HDR 判定结果。
type videoColorAnalysis struct {
	HDRFormat      string
	VideoRange     string
	VideoRangeType string
	HDR10Plus      bool
	HasDolbyVision bool
	DolbyVision    dvRecord
	MaxCLL         int
	MaxFALL        int
}

// analyzeVideoColor 汇总 side_data 与 transfer 特性，产出与 Emby/Jellyfin
// 一致的 VideoRange（SDR/HDR）与 VideoRangeType 枚举。
//
// 判定优先级（从强到弱）：
//  1. DOVI configuration record → DOVI*（EL 优先，其次按 BL 兼容层分组）；
//  2. SMPTE 2094-40 动态元数据 → HDR10Plus；
//  3. color_transfer=smpte2084 → HDR10，arib-std-b67 → HLG；
//  4. 其余 → SDR。
//
// 没有 transfer 也没有 side_data 的条目仍归 SDR：ffprobe 对 MPEG-2/H.264
// 老片通常不写 transfer，把它们标成 SDR 比留空更贴近客户端预期。
func analyzeVideoColor(transfer string, sideData []probeSideData) videoColorAnalysis {
	result := videoColorAnalysis{VideoRange: "SDR", VideoRangeType: "SDR"}
	result.MaxCLL, result.MaxFALL = parseContentLight(sideData)

	if dv, ok := parseDolbyVision(sideData); ok {
		result.HasDolbyVision = true
		result.DolbyVision = dv
		result.HDRFormat = "dolby_vision"
		result.VideoRange = "HDR"
		result.VideoRangeType = dolbyVisionRangeType(dv)
		return result
	}

	if hasHDR10PlusMetadata(sideData) {
		result.HDR10Plus = true
		result.HDRFormat = "hdr10+"
		result.VideoRange = "HDR"
		result.VideoRangeType = "HDR10Plus"
		return result
	}

	switch strings.ToLower(strings.TrimSpace(transfer)) {
	case "smpte2084", "smpte-st-2084":
		result.HDRFormat = "hdr10"
		result.VideoRange = "HDR"
		result.VideoRangeType = "HDR10"
	case "arib-std-b67":
		result.HDRFormat = "hlg"
		result.VideoRange = "HDR"
		result.VideoRangeType = "HLG"
	}
	return result
}

// dolbyVisionRangeType 把 DOVI 参数映射为 Emby VideoRangeType 枚举。
// EL（增强层）存在时优先报 DOVIWithEL —— 客户端据此判断需要双层解码。
func dolbyVisionRangeType(dv dvRecord) string {
	if dv.El {
		return "DOVIWithEL"
	}
	switch dv.BlCompatID {
	case 1:
		return "DOVIWithHDR10"
	case 2:
		return "DOVIWithSDR"
	case 4:
		return "DOVIWithHLG"
	case 6:
		return "DOVIWithHDR10Plus"
	}
	return "DOVI"
}

func parseDolbyVision(sideData []probeSideData) (dvRecord, bool) {
	for _, item := range sideData {
		name := strings.ToLower(strings.TrimSpace(item.SideDataType))
		if !strings.Contains(name, "dovi") && !strings.Contains(name, "dolby vision") {
			continue
		}
		return dvRecord{
			VersionMajor: item.DvVersionMajor.int(),
			VersionMinor: item.DvVersionMinor.int(),
			Profile:      item.DvProfile.int(),
			Level:        item.DvLevel.int(),
			BlCompatID:   item.DvBlSignalCompatID.int(),
			Rpu:          item.RpuPresentFlag.int() != 0,
			El:           item.ElPresentFlag.int() != 0,
			Bl:           item.BlPresentFlag.int() != 0,
		}, true
	}
	return dvRecord{}, false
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

// parseContentLight 读取 HDR10 的 MaxCLL / MaxFALL（单位 nit）。
func parseContentLight(sideData []probeSideData) (int, int) {
	for _, item := range sideData {
		name := strings.ToLower(strings.TrimSpace(item.SideDataType))
		if !strings.Contains(name, "content light") {
			continue
		}
		return item.MaxContent.int(), item.MaxAverage.int()
	}
	return 0, 0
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

// normalizeFrameRate 把 "24000/1001" 这类分数帧率换算成可读形式；"0/0"
// （未知）返回空串。
func normalizeFrameRate(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	parts := strings.SplitN(raw, "/", 2)
	if len(parts) != 2 {
		return raw
	}
	num, errNum := strconv.ParseFloat(parts[0], 64)
	den, errDen := strconv.ParseFloat(parts[1], 64)
	if errNum != nil || errDen != nil || den == 0 || num <= 0 {
		return ""
	}
	return strconv.FormatFloat(num/den, 'f', 3, 64)
}
