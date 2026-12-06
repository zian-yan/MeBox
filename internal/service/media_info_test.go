package service

import (
	"testing"
	"time"

	"github.com/truewhile/MeBox/internal/model"
)

func TestBuildMediaInfoMergesProbeAndExternalSubtitles(t *testing.T) {
	m := &model.Media{
		Base:        model.Base{ID: "m-info"},
		Path:        "/media/movie.mkv",
		Container:   "mkv",
		DurationSec: 100,
		SizeBytes:   24, // .strm 文本大小兜底
		VideoCodec:  "h264",
		AudioCodec:  "aac",
	}
	payload := `{
		"container":"matroska,webm",
		"duration_sec":1451,
		"bit_rate":8000000,
		"size_bytes":123456789,
		"size_source":"content-length",
		"streams":[
			{"Index":0,"Type":"Video","Codec":"hevc","Width":3840,"Height":2160,"VideoRange":"HDR","BitDepth":10},
			{"Index":1,"Type":"Audio","Codec":"eac3","Channels":6,"ChannelLayout":"5.1(side)","Language":"jpn","Title":"日语 5.1"},
			{"Index":2,"Type":"Subtitle","Codec":"ass","Language":"chi","Title":"简中"}
		]
	}`
	probe := &model.MediaProbe{
		MediaID:     m.ID,
		Signature:   mediaProbeSignature(m),
		Container:   "matroska,webm",
		DurationSec: 1451,
		BitRate:     8000000,
		SizeBytes:   123456789,
		SizeSource:  "content-length",
		ProbedAt:    time.Now(),
		Payload:     payload,
	}
	external := []SubtitleTrack{{
		Lang: "eng", Label: "English", Codec: "srt", Source: "external",
		Delivery: "webvtt", Path: "/media/movie.en.srt",
	}}

	info := BuildMediaInfo(m, probe, external)
	if info == nil {
		t.Fatal("media info is nil")
	}
	if info.SizeBytes != 123456789 || info.SizeSource != "content-length" {
		t.Fatalf("size = %d/%q, want probed remote size", info.SizeBytes, info.SizeSource)
	}
	if !info.BitRateKnown || info.BitRate != 8000000 {
		t.Fatalf("bitrate = %d known=%v", info.BitRate, info.BitRateKnown)
	}
	if len(info.MediaStreams) != 4 {
		t.Fatalf("media streams = %#v, want 3 probed + 1 external", info.MediaStreams)
	}

	video := info.MediaStreams[0]
	if video.Type != "Video" || video.Codec != "hevc" || video.Width != 3840 || video.BitDepth != 10 || video.VideoRange != "HDR" {
		t.Fatalf("video stream = %#v", video)
	}
	audio := info.MediaStreams[1]
	if audio.Type != "Audio" || audio.Language != "jpn" || audio.Channels != 6 {
		t.Fatalf("audio stream = %#v", audio)
	}
	embedded := info.MediaStreams[2]
	if probeBoolValue(embedded.IsExternal) || embedded.Title != "简中" {
		t.Fatalf("embedded subtitle = %#v", embedded)
	}
	externalSub := info.MediaStreams[3]
	if !probeBoolValue(externalSub.IsExternal) || externalSub.Path == "" || externalSub.DeliveryMethod != "External" {
		t.Fatalf("external subtitle = %#v", externalSub)
	}
	if externalSub.Index <= embedded.Index {
		t.Fatalf("external subtitle index must follow embedded streams: %#v", info.MediaStreams)
	}
	// 外挂字幕在原生接口里不带 Emby 兼容层的 DeliveryUrl。
	if externalSub.DeliveryUrl != "" {
		t.Fatalf("native media info must not expose an Emby delivery url: %#v", externalSub)
	}
}

// 未探测时不下发任何伪造轨道：只有 media 行摘要不再被当成探测结果。
func TestBuildMediaInfoDoesNotFabricateStreamsBeforeProbe(t *testing.T) {
	m := &model.Media{
		Base:       model.Base{ID: "m-unprobed"},
		Path:       "/media/movie.mkv",
		Container:  "mkv",
		VideoCodec: "h264",
		AudioCodec: "aac",
		Width:      1920,
		Height:     1080,
	}
	info := BuildMediaInfo(m, nil, nil)
	if len(info.MediaStreams) != 0 {
		t.Fatalf("media streams = %#v, want none before probing", info.MediaStreams)
	}
	if info.Probed {
		t.Fatal("unprobed media must not report probed=true")
	}
}

func TestBuildMediaInfoFallsBackToStrmSizeBeforeProbe(t *testing.T) {
	m := &model.Media{
		Base:      model.Base{ID: "m-strm-info"},
		Path:      "/media/movie.strm",
		Container: "strm",
		SizeBytes: 18,
	}
	info := BuildMediaInfo(m, nil, nil)
	if info.SizeBytes != 18 || info.SizeSource != "strm-file" {
		t.Fatalf("strm fallback size = %d/%q", info.SizeBytes, info.SizeSource)
	}
	if info.Probed {
		t.Fatal("unprobed media must not report probed=true")
	}
}
