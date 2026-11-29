package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"sort"
	"strconv"
	"strings"

	"github.com/truewhile/MeBox/internal/model"
)

func (e *EmbyService) mediaSourcesForItem(ctx context.Context, m *model.Media, asEmbedded, directOnly bool) []map[string]any {
	siblings := e.mediaVersionSiblings(ctx, m)
	if len(siblings) == 0 {
		return []map[string]any{e.mediaSource(ctx, m, asEmbedded, directOnly)}
	}
	sources := make([]map[string]any, 0, len(siblings))
	for i := range siblings {
		media := siblings[i]
		sources = append(sources, e.mediaSource(ctx, &media, asEmbedded, directOnly))
	}
	return sources
}

func (e *EmbyService) mediaVersionSiblings(ctx context.Context, m *model.Media) []model.Media {
	if e == nil || e.repo == nil || e.repo.DB == nil || m == nil || strings.TrimSpace(m.ID) == "" {
		return nil
	}
	libraryIDs := e.mergedLibraryIDs(ctx, m.LibraryID)
	if len(libraryIDs) == 0 {
		libraryIDs = []string{m.LibraryID}
	}
	q := e.repo.DB.WithContext(ctx).Model(&model.Media{}).
		Where("library_id IN ?", libraryIDs).
		Where("season_num = ? AND episode_num = ? AND episode_fraction = ?", m.SeasonNum, m.EpisodeNum, m.EpisodeFraction)
	if m.TMDbID > 0 {
		q = q.Where("tm_db_id = ?", m.TMDbID)
	} else if m.BangumiID > 0 {
		q = q.Where("bangumi_id = ?", m.BangumiID)
	} else {
		title := strings.TrimSpace(m.Title)
		if title == "" {
			title = strings.TrimSpace(m.OriginalName)
		}
		if title == "" {
			return []model.Media{*m}
		}
		q = q.Where("LOWER(title) = ?", strings.ToLower(title))
		if m.Year > 0 {
			q = q.Where("year = ?", m.Year)
		}
	}
	var rows []model.Media
	if err := q.Find(&rows).Error; err != nil || len(rows) == 0 {
		return []model.Media{*m}
	}
	targetKey := e.mediaVersionKey(ctx, m)
	filtered := rows[:0]
	for i := range rows {
		if e.mediaVersionKey(ctx, &rows[i]) == targetKey {
			filtered = append(filtered, rows[i])
		}
	}
	rows = filtered
	if len(rows) == 0 {
		return []model.Media{*m}
	}
	rows = e.collapseExactPathRows(rows)
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].ID == m.ID {
			return true
		}
		if rows[j].ID == m.ID {
			return false
		}
		return preferMediaVersion(rows[i], rows[j])
	})
	return rows
}

func (e *EmbyService) collapseExactPathRows(rows []model.Media) []model.Media {
	if len(rows) < 2 {
		return rows
	}
	out := rows[:0]
	seen := map[string]struct{}{}
	for _, row := range rows {
		path := strings.TrimSpace(row.Path)
		if path != "" {
			if _, ok := seen[path]; ok {
				continue
			}
			seen[path] = struct{}{}
		}
		out = append(out, row)
	}
	return out
}

func (e *EmbyService) mediaVersionKey(ctx context.Context, m *model.Media) string {
	if e == nil || m == nil {
		return ""
	}
	ids := e.mergedLibraryIDs(ctx, m.LibraryID)
	sort.Strings(ids)
	libraryGroup := strings.Join(ids, ",")
	if libraryGroup == "" {
		libraryGroup = strings.TrimSpace(m.LibraryID)
	}
	kind := mediaSpecialKind(m.Path)
	season, episode := m.SeasonNum, m.EpisodeNum
	fraction := m.EpisodeFraction
	if kind != "" && kind != mediaSpecialTheatrical && episode <= 0 {
		if parsedSeason, parsedEpisode, parsedFraction := ParseEpisodeParts(m.Path); parsedEpisode > 0 {
			season, episode, fraction = parsedSeason, parsedEpisode, parsedFraction
		}
	}
	// 集号后缀让 S01E11.5 与 S01E11 属于不同版本组；没有小数时后缀为空，
	// 键与历史完全一致。
	fractionSuffix := episodeFractionSuffix(fraction)
	kindKey := ""
	if kind != "" {
		kindKey = "|kind:" + kind
	}
	if kind != "" && kind != mediaSpecialTheatrical && episode <= 0 {
		if stemKey := mediaVersionStemGroupKey(*m, libraryGroup); stemKey != "" {
			return stemKey + kindKey
		}
		return libraryGroup + "|special-item:" + kind + "|id:" + m.ID
	}
	if m.TMDbID > 0 {
		return fmt.Sprintf("%s|tmdb:%d|s:%d|e:%d%s%s", libraryGroup, m.TMDbID, season, episode, fractionSuffix, kindKey)
	}
	if m.BangumiID > 0 {
		return fmt.Sprintf("%s|bangumi:%d|s:%d|e:%d%s%s", libraryGroup, m.BangumiID, season, episode, fractionSuffix, kindKey)
	}
	title := strings.ToLower(strings.TrimSpace(m.Title))
	if title == "" {
		title = strings.ToLower(strings.TrimSpace(m.OriginalName))
	}
	if title == "" {
		return ""
	}
	return fmt.Sprintf("%s|title:%s|y:%d|s:%d|e:%d%s%s", libraryGroup, title, m.Year, season, episode, fractionSuffix, kindKey)
}

func preferMediaVersion(candidate, current model.Media) bool {
	candidateCloud := strings.TrimSpace(candidate.STRMURL) != "" || strings.HasPrefix(strings.ToLower(strings.TrimSpace(candidate.Path)), "cloud://")
	currentCloud := strings.TrimSpace(current.STRMURL) != "" || strings.HasPrefix(strings.ToLower(strings.TrimSpace(current.Path)), "cloud://")
	if candidateCloud != currentCloud {
		return !candidateCloud
	}
	if candidate.Width != current.Width {
		return candidate.Width > current.Width
	}
	if candidate.SizeBytes != current.SizeBytes {
		return candidate.SizeBytes > current.SizeBytes
	}
	return candidate.CreatedAt.After(current.CreatedAt)
}

func embySTRMStreamURL(mediaID string) string {
	return "/api/stream/" + url.PathEscape(strings.TrimSpace(mediaID))
}

func embyDirectStreamURL(mediaID, container string) string {
	mediaID = strings.TrimSpace(mediaID)
	container = strings.Trim(strings.ToLower(container), ". ")
	if container == "" || container == "strm" {
		return "/Videos/" + mediaID + "/stream"
	}
	return "/Videos/" + mediaID + "/stream." + container
}

func (e *EmbyService) mediaStreams(ctx context.Context, m *model.Media) []map[string]any {
	return e.mediaStreamsWithProbe(ctx, m, e.loadMediaProbe(ctx, m))
}

// mediaStreamsWithProbe 复用调用方已经读到的 probe 记录，避免 MediaSource 与
// MediaStreams 各查一次库。
func (e *EmbyService) mediaStreamsWithProbe(ctx context.Context, m *model.Media, probe *model.MediaProbe) []map[string]any {
	if probe != nil && strings.TrimSpace(probe.Payload) != "" {
		var payload mediaProbePayload
		if err := json.Unmarshal([]byte(probe.Payload), &payload); err == nil && len(payload.Streams) > 0 {
			streams := make([]map[string]any, 0, len(payload.Streams)+2)
			for _, stream := range payload.Streams {
				if mapped := embyStreamFromProbe(stream); mapped != nil {
					streams = append(streams, mapped)
				}
			}
			if len(streams) > 0 {
				return e.appendSubtitleStreams(ctx, streams, m)
			}
		}
	}
	streams := []map[string]any{}
	if m.VideoCodec != "" || m.Width > 0 {
		streams = append(streams, map[string]any{
			"Codec":        m.VideoCodec,
			"Type":         "Video",
			"Index":        0,
			"Width":        m.Width,
			"Height":       m.Height,
			"AspectRatio":  "",
			"IsDefault":    true,
			"IsForced":     false,
			"IsExternal":   false,
			"DisplayTitle": fmt.Sprintf("%dx%d %s", m.Width, m.Height, m.VideoCodec),
		})
	}
	if m.AudioCodec != "" {
		streams = append(streams, map[string]any{
			"Codec":      m.AudioCodec,
			"Type":       "Audio",
			"Index":      1,
			"IsDefault":  true,
			"IsForced":   false,
			"IsExternal": false,
		})
	}
	if len(streams) == 0 {
		streams = append(streams, map[string]any{
			"Codec":        "unknown",
			"Type":         "Video",
			"Index":        0,
			"IsDefault":    true,
			"IsForced":     false,
			"IsExternal":   false,
			"DisplayTitle": "Video",
		})
	}
	streams = e.appendSubtitleStreams(ctx, streams, m)
	return streams
}

func (e *EmbyService) loadMediaProbe(ctx context.Context, m *model.Media) *model.MediaProbe {
	if e == nil || e.repo == nil || e.repo.MediaProbe == nil || m == nil {
		return nil
	}
	probe, err := e.repo.MediaProbe.Get(ctx, m.ID)
	if err != nil {
		return nil
	}
	return probe
}

// embyStreamFromProbe 把探测到的轨道映射为 Emby MediaStreams，补齐语言、
// 声道、采样率、位深、HDR 与内嵌字幕标记。
func embyStreamFromProbe(stream ProbeStream) map[string]any {
	codec := strings.ToLower(strings.TrimSpace(stream.Codec))
	switch strings.ToLower(strings.TrimSpace(stream.Type)) {
	case "video":
		title := strings.TrimSpace(stream.Title)
		if title == "" {
			title = fmt.Sprintf("%dx%d %s", stream.Width, stream.Height, codec)
			if stream.HDRFormat != "" {
				title += " " + strings.ToUpper(stream.HDRFormat)
			}
		}
		videoRange := strings.TrimSpace(stream.VideoRange)
		if videoRange == "" {
			videoRange = videoRangeForHDR(stream.HDRFormat)
		}
		isInterlaced, fieldOrder := embyFieldOrder(stream.FieldOrder)
		return map[string]any{
			"Codec":             codec,
			"Type":              "Video",
			"Index":             stream.Index,
			"Title":             stream.Title,
			"Language":          strings.ToLower(strings.TrimSpace(stream.Language)),
			"Width":             stream.Width,
			"Height":            stream.Height,
			"AspectRatio":       stream.AspectRatio,
			"BitRate":           stream.BitRate,
			"Profile":           stream.Profile,
			"Level":             stream.Level,
			"BitDepth":          stream.BitDepth,
			"PixelFormat":       stream.PixFmt,
			"RefFrames":         stream.RefFrames,
			"ColorSpace":        stream.ColorSpace,
			"ColorTransfer":     stream.ColorTransfer,
			"ColorPrimaries":    stream.ColorPrimaries,
			"ColorRange":        embyColorRange(stream.ColorRange),
			"VideoRange":        videoRange,
			"VideoRangeType":    embyVideoRangeType(stream),
			"DvVersionMajor":    stream.DvVersionMajor,
			"DvVersionMinor":    stream.DvVersionMinor,
			"DvProfile":         stream.DvProfile,
			"DvLevel":           stream.DvLevel,
			"RpuPresentFlag":    stream.RpuPresent,
			"ElPresentFlag":     stream.ElPresent,
			"BlPresentFlag":     stream.BlPresent,
			"DvBlSignalCompatibilityId": stream.DvBlCompatID,
			"IsInterlaced":      isInterlaced,
			"FieldOrder":        fieldOrder,
			"AverageFrameRate":  frameRateFloat(stream.FrameRate),
			"RealFrameRate":     frameRateFloat(stream.FrameRate),
			"IsDefault":         stream.Default,
			"IsForced":          stream.Forced,
			"IsExternal":        false,
			"IsHearingImpaired": stream.HearingImpaired,
			"DisplayTitle":      title,
		}
	case "audio":
		title := strings.TrimSpace(stream.Title)
		if title == "" {
			title = strings.ToUpper(codec)
			if stream.Channels > 0 {
				title = fmt.Sprintf("%s %dch", title, stream.Channels)
			}
			if layout := strings.TrimSpace(stream.ChannelLayout); layout != "" {
				title += " " + layout
			}
		}
		return map[string]any{
			"Codec":             codec,
			"Type":              "Audio",
			"Index":             stream.Index,
			"Title":             stream.Title,
			"Language":          strings.ToLower(strings.TrimSpace(stream.Language)),
			"Channels":          stream.Channels,
			"ChannelLayout":     stream.ChannelLayout,
			"SampleRate":        stream.SampleRate,
			"BitRate":           stream.BitRate,
			"BitDepth":          stream.BitsPerSample,
			"Profile":           stream.Profile,
			"IsDefault":         stream.Default,
			"IsForced":          stream.Forced,
			"IsExternal":        false,
			"IsHearingImpaired": stream.HearingImpaired,
			"DisplayTitle":      title,
		}
	case "subtitle":
		isImage := imageSubtitleCodecs[codec]
		return map[string]any{
			"Codec":                  subtitleCodecFromExt(codec),
			"Type":                   "Subtitle",
			"Index":                  stream.Index,
			"Language":               strings.ToLower(strings.TrimSpace(stream.Language)),
			"IsDefault":              stream.Default,
			"IsForced":               stream.Forced,
			"IsExternal":             false,
			"IsTextSubtitleStream":   !isImage,
			"SupportsExternalStream": false,
			"IsHearingImpaired":      stream.HearingImpaired,
			"DeliveryMethod":         "Embedded",
			"DisplayTitle":           subtitleDisplayTitle(SubtitleTrack{Label: stream.Title, Codec: codec}),
		}
	default:
		return nil
	}
}

func videoRangeForHDR(hdr string) string {
	if strings.TrimSpace(hdr) != "" {
		return "HDR"
	}
	return "SDR"
}

// embyColorRange 把 ffprobe 的 tv/pc 映射为 Emby 的 Limited/Full。
func embyColorRange(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "tv", "limited", "mpeg":
		return "Limited"
	case "pc", "full", "jpeg":
		return "Full"
	}
	return ""
}

// embyFieldOrder 返回 (是否隔行, Emby FieldOrder 枚举值)。
func embyFieldOrder(raw string) (bool, string) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "progressive":
		return false, "Progressive"
	case "tt", "tb":
		return true, "TopToBottom"
	case "bb", "bt":
		return true, "BottomToTop"
	}
	return false, ""
}

// embyVideoRangeType 输出 Emby VideoRangeType 枚举。老 payload（v2 及以前）
// 没有该字段时按 HDRFormat 兜底，避免客户端拿到空值。
func embyVideoRangeType(stream ProbeStream) string {
	if value := strings.TrimSpace(stream.VideoRangeType); value != "" {
		return value
	}
	switch strings.ToLower(strings.TrimSpace(stream.HDRFormat)) {
	case "dolby_vision":
		return "DOVI"
	case "hdr10+":
		return "HDR10Plus"
	case "hdr10":
		return "HDR10"
	case "hlg":
		return "HLG"
	}
	return "SDR"
}

func frameRateFloat(value string) float64 {
	parsed, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
	if err != nil || parsed <= 0 {
		return 0
	}
	return parsed
}

// appendSubtitleStreams discovers sideloaded external subtitle tracks next to
// the video and advertises them as Emby Subtitle MediaStreams so third-party
// clients can request them via /Videos/:id/Subtitles/:index/Stream. When no
// service is wired, discovery fails, or there are no tracks, the existing
// stream list is returned unchanged.
//
// The streams follow the official Emby external-subtitle contract:
//   - Codec reports the source codec (ass/ssa/subrip/vtt), matching the RAW
//     bytes served at the DeliveryUrl (see ServeSubtitleStream / ServeRaw).
//   - Index is stable and global across the MediaSource (Video 0, Audio 1,
//     subtitles 2, 3, ...). It never shifts to 1 when audio is absent.
//   - IsDefault is false (external subtitles are never auto-selected).
//   - Path and DeliveryMethod identify the sidecar file.
func (e *EmbyService) appendSubtitleStreams(ctx context.Context, streams []map[string]any, m *model.Media) []map[string]any {
	if e == nil || e.subtitle == nil || m == nil {
		return streams
	}
	// Emby 字幕只列表外挂字幕文件：云盘/strm 媒体的容器内嵌字幕不做服务端
	// 提取，客户端直连播放直链时自行解析。
	tracks, err := e.subtitle.DiscoverExternalOnly(ctx, m.ID)
	if err != nil || len(tracks) == 0 {
		return streams
	}
	// Subtitle indexes continue after every existing stream, including embedded
	// subtitle tracks from the probe payload, so Index stays stable per source.
	next := 1
	for _, stream := range streams {
		if index, ok := stream["Index"].(int); ok && index >= next {
			next = index + 1
		}
	}
	mediaID := strings.TrimSpace(m.ID)
	for _, t := range tracks {
		index := next
		next++
		codec := subtitleCodecFromExt(t.Codec)
		streams = append(streams, map[string]any{
			"Codec":          codec,
			"DeliveryFormat": codec,
			"Container":      codec,
			"Type":           "Subtitle",
			"Index":          index,
			"IsExternal":     true,
			"IsForced":       false,
			"IsDefault":      false,
			"Language":       t.Lang,
			"DisplayTitle":   subtitleDisplayTitle(t),
			"Path":           strings.TrimSpace(t.Path),
			"DeliveryMethod": "External",
			// Official Emby / Swagger shape:
			//   /Videos/{Id}/{MediaSourceId}/Subtitles/{Index}/Stream.{Format}
			// MediaSourceId is a bare path parameter whose value is the
			// MediaSource.Id (== m.ID here). No "mediasource_" prefix: that
			// prefix only appears in real servers because their MediaSource.Id
			// value itself starts with it, not because the route template says so.
			"IsTextSubtitleStream":   true, // external sidecar files are always text subtitles
			"SupportsExternalStream": true,
			"DeliveryUrl":            "/Videos/" + mediaID + "/" + mediaID + "/Subtitles/" + fmt.Sprint(index) + "/Stream." + codec,
		})
	}
	return streams
}

// subtitleCodecFromExt maps a subtitle source codec identifier (which is the
// track's extension-derived codec, e.g. "srt"/"ass"/"ssa"/"vtt") to the codec
// name Emby clients expect in MediaStreams. SRT is advertised as "subrip" (the
// official Emby/Jellyfin naming) while ASS/SSA/VTT keep their names.
func subtitleCodecFromExt(codec string) string {
	switch strings.ToLower(strings.TrimSpace(codec)) {
	case "srt":
		return "subrip"
	default:
		return strings.ToLower(strings.TrimSpace(codec))
	}
}

// SubtitleContentType returns a Content-Type for a subtitle codec name.
func SubtitleContentType(codec string) string {
	switch strings.ToLower(strings.TrimSpace(codec)) {
	case "srt", "subrip":
		return "application/x-subrip; charset=utf-8"
	case "vtt":
		return "text/vtt; charset=utf-8"
	default: // ass, ssa
		return "text/plain; charset=utf-8"
	}
}

// SubtitleCodecFromFormat maps a subtitle format suffix from a delivery URL
// (e.g. "ass", "srt", "subrip", "vtt", "ssa") to the codec name used for the
// Content-Type header. Unknown formats are returned lowercase unchanged.
func SubtitleCodecFromFormat(format string) string {
	switch strings.ToLower(strings.TrimSpace(format)) {
	case "srt", "subrip":
		return "subrip"
	case "vtt":
		return "vtt"
	case "ass":
		return "ass"
	case "ssa":
		return "ssa"
	default:
		return strings.ToLower(strings.TrimSpace(format))
	}
}

func subtitleDisplayTitle(t SubtitleTrack) string {
	// Prefer an explicit language label (e.g. "中文", "en"), otherwise fall back
	// to a friendly "字幕 (ASS)"-style label matching official Emby instead of a
	// bare "und" or a raw filename.
	if label := strings.TrimSpace(t.Label); label != "" && !strings.EqualFold(label, "und") {
		return label
	}
	codec := subtitleCodecFromExt(t.Codec)
	codecDisplay := strings.ToUpper(strings.TrimSpace(codec))
	if codecDisplay == "" {
		codecDisplay = "Subtitle"
	}
	return "字幕 (" + codecDisplay + ")"
}
