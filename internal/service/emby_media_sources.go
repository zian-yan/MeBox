package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"sort"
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
//
// 只下发探测到的轨道：没有 payload（未探测 / 旧版本 payload 反序列化为空）时
// 不再用 media 行摘要拼造 Video/Audio，客户端看到的轨道集合与探测结果严格一致。
func (e *EmbyService) mediaStreamsWithProbe(ctx context.Context, m *model.Media, probe *model.MediaProbe) []map[string]any {
	streams := make([]map[string]any, 0, 6)
	if probe != nil && strings.TrimSpace(probe.Payload) != "" {
		var payload mediaProbePayload
		if err := json.Unmarshal([]byte(probe.Payload), &payload); err == nil {
			for _, stream := range payload.Streams {
				if strings.TrimSpace(stream.Type) == "" {
					continue
				}
				streams = append(streams, embyMediaStreamToMap(stream))
			}
		}
	}
	return e.appendSubtitleStreams(ctx, streams, m)
}

// embyMediaStreamToMap 把规范的 Emby MediaStream 转成 Emby 响应用的 map。
//
// 兼容层历史上手写 map（字段名靠人工对齐），与探测结构不可避免会漂移；现在
// 统一从 model.EmbyMediaStream 转换，字段集合只由该结构决定。零值不下发，
// 与 Emby 服务端「未探测的属性为 null」的表现一致。
func embyMediaStreamToMap(stream model.EmbyMediaStream) map[string]any {
	out := map[string]any{
		"Codec": stream.Codec,
		"Type":  stream.Type,
		"Index": stream.Index,
	}
	setString := func(key, value string) {
		if trimmed := strings.TrimSpace(value); trimmed != "" {
			out[key] = trimmed
		}
	}
	setInt := func(key string, value int) {
		if value > 0 {
			out[key] = value
		}
	}
	setBool := func(key string, value *bool) {
		if value != nil {
			out[key] = *value
		}
	}
	setString("CodecTag", stream.CodecTag)
	setString("Language", strings.ToLower(strings.TrimSpace(stream.Language)))
	setString("ColorTransfer", stream.ColorTransfer)
	setString("ColorPrimaries", stream.ColorPrimaries)
	setString("ColorSpace", stream.ColorSpace)
	setString("Comment", stream.Comment)
	setString("TimeBase", stream.TimeBase)
	setString("CodecTimeBase", stream.CodecTimeBase)
	setString("Title", stream.Title)
	setString("Extradata", stream.Extradata)
	setString("VideoRange", stream.VideoRange)
	// 杜比视界的两个可见字段，各管一半第三方客户端：
	//   - ExtendedVideoType：Emby 官方推荐枚举，Emby 客户端显示「Dolby Vision」；
	//   - VideoRangeType：Jellyfin 枚举，Jellyfin 系客户端显示「Dolby Vision」。
	// 两者都只是字符串，不认识的客户端按自身模型忽略，不影响 VideoRange 回退。
	setString("ExtendedVideoType", stream.ExtendedVideoType)
	setString("VideoRangeType", stream.VideoRangeType)
	setString("DisplayTitle", stream.DisplayTitle)
	setString("DisplayLanguage", stream.DisplayLanguage)
	setString("NalLengthSize", stream.NalLengthSize)
	setString("ChannelLayout", stream.ChannelLayout)
	setString("Profile", stream.Profile)
	setString("AspectRatio", stream.AspectRatio)
	setString("DeliveryMethod", stream.DeliveryMethod)
	setString("DeliveryUrl", stream.DeliveryUrl)
	setString("Path", stream.Path)
	setString("PixelFormat", stream.PixelFormat)

	setBool("IsInterlaced", stream.IsInterlaced)
	setBool("IsAVC", stream.IsAVC)
	setBool("IsDefault", stream.IsDefault)
	setBool("IsForced", stream.IsForced)
	setBool("IsExternal", stream.IsExternal)
	setBool("IsExternalUrl", stream.IsExternalUrl)
	setBool("IsTextSubtitleStream", stream.IsTextSubtitleStream)
	setBool("SupportsExternalStream", stream.SupportsExternalStream)
	setBool("IsAnamorphic", stream.IsAnamorphic)

	if stream.BitRate > 0 {
		out["BitRate"] = stream.BitRate
	}
	setInt("BitDepth", stream.BitDepth)
	setInt("RefFrames", stream.RefFrames)
	setInt("PacketLength", stream.PacketLength)
	setInt("Channels", stream.Channels)
	setInt("SampleRate", stream.SampleRate)
	setInt("Height", stream.Height)
	setInt("Width", stream.Width)
	setInt("Score", stream.Score)
	setInt("Level", stream.Level)
	if stream.AverageFrameRate > 0 {
		out["AverageFrameRate"] = stream.AverageFrameRate
	}
	if stream.RealFrameRate > 0 {
		out["RealFrameRate"] = stream.RealFrameRate
	}
	return out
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

// appendSubtitleStreams discovers sideloaded external subtitle tracks next to
// the video and advertises them as Emby Subtitle MediaStreams so third-party
// clients can request them via /Videos/:id/Subtitles/:index/Stream. When no
// service is wired, discovery fails, or there are no tracks, the existing
// stream list is returned unchanged.
//
// The streams follow the official Emby external-subtitle contract:
//   - Codec reports the source codec (ass/ssa/subrip/vtt), matching the RAW
//     bytes served at the DeliveryUrl (see ServeSubtitleStream / ServeRaw).
//   - Index continues after the probed streams (Video 0 / Audio 1 / Subtitle 2...),
//     and starts at 0 when nothing has been probed yet. It always matches the
//     Index advertised here: ServeSubtitleStream resolves it the same way.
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
	next := maxEmbyStreamIndex(streams) + 1
	for _, stream := range externalSubtitleStreams(m.ID, tracks, next, true) {
		streams = append(streams, embyMediaStreamToMap(stream))
	}
	return streams
}

// maxEmbyStreamIndex 返回已下发轨道里最大的 Index（没有轨道时为 -1）。
func maxEmbyStreamIndex(streams []map[string]any) int {
	index := -1
	for _, stream := range streams {
		if value, ok := stream["Index"].(int); ok && value > index {
			index = value
		}
	}
	return index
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
