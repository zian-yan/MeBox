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
			{"index":0,"type":"video","codec":"hevc","width":3840,"height":2160,"hdr_format":"hdr10","bit_depth":10},
			{"index":1,"type":"audio","codec":"eac3","channels":6,"channel_layout":"5.1(side)","language":"jpn","title":"日语 5.1"},
			{"index":2,"type":"subtitle","codec":"ass","language":"chi","title":"简中"}
		]
	}`
	probe := &model.MediaProbe{
		MediaID:    m.ID,
		Signature:  mediaProbeSignature(m),
		Container:  "matroska,webm",
		DurationSec: 1451,
		BitRate:    8000000,
		SizeBytes:  123456789,
		SizeSource: "content-length",
		ProbedAt:   time.Now(),
		Payload:    payload,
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
	if len(info.VideoTracks) != 1 || info.VideoTracks[0].HDRFormat != "hdr10" || info.VideoTracks[0].BitDepth != 10 {
		t.Fatalf("video tracks = %#v", info.VideoTracks)
	}
	if len(info.AudioTracks) != 1 || info.AudioTracks[0].Language != "jpn" || info.AudioTracks[0].Channels != 6 {
		t.Fatalf("audio tracks = %#v", info.AudioTracks)
	}
	if len(info.SubtitleTracks) != 2 {
		t.Fatalf("subtitle tracks = %#v", info.SubtitleTracks)
	}
	if info.SubtitleTracks[0].External || info.SubtitleTracks[0].Title != "简中" {
		t.Fatalf("embedded subtitle = %#v", info.SubtitleTracks[0])
	}
	if !info.SubtitleTracks[1].External || info.SubtitleTracks[1].Path == "" {
		t.Fatalf("external subtitle = %#v", info.SubtitleTracks[1])
	}
	if info.SubtitleTracks[1].Index <= info.SubtitleTracks[0].Index {
		t.Fatalf("external subtitle index must follow embedded streams: %#v", info.SubtitleTracks)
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
