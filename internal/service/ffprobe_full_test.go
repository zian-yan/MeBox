package service

import "testing"

func TestParseFullProbeJSONIncludesEmbyMediaStreamFields(t *testing.T) {
	data := []byte(`{
		"format": {"format_name":"matroska,webm","duration":"1451.2","bit_rate":"2263000","size":"123456789"},
		"streams": [
			{
				"index": 0,
				"codec_type": "video",
				"codec_name": "hevc",
				"profile": "Main 10",
				"width": 3840,
				"height": 1448,
				"pix_fmt": "yuv420p10le",
				"avg_frame_rate": "60/1",
				"r_frame_rate": "60/1",
				"bit_rate": "2263000",
				"level": 153,
				"refs": 1,
				"time_base": "1/1000",
				"codec_time_base": "1/60",
				"codec_tag_string": "hvc1",
				"field_order": "progressive",
				"sample_aspect_ratio": "1:1",
				"color_space": "bt709",
				"color_transfer": "bt709",
				"color_primaries": "bt709",
				"bits_per_raw_sample": "10",
				"tags": {"language": "chi", "title": "4K HEVC"}
			},
			{
				"index": 1,
				"codec_type": "audio",
				"codec_name": "aac",
				"profile": "LC",
				"channels": 2,
				"channel_layout": "stereo",
				"sample_rate": "44100",
				"bit_rate": "192000",
				"tags": {"language": "chi"}
			}
		]
	}`)

	result, err := parseFullProbeJSON(data)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Streams) != 2 {
		t.Fatalf("streams = %d", len(result.Streams))
	}
	video := result.Streams[0]
	if video.Type != "Video" || video.Level != 153 || video.RefFrames != 1 || video.BitDepth != 10 {
		t.Fatalf("video detail = %#v", video)
	}
	if video.AspectRatio != "480:181" {
		t.Fatalf("aspect ratio = %q, want 480:181", video.AspectRatio)
	}
	if video.ColorSpace != "bt709" || video.ColorPrimaries != "bt709" || video.ColorTransfer != "bt709" {
		t.Fatalf("color fields = %#v", video)
	}
	if video.VideoRange != "SDR" {
		t.Fatalf("video range = %q", video.VideoRange)
	}
	if video.Title != "4K HEVC" || video.Language != "chi" || video.DisplayLanguage != "中文" {
		t.Fatalf("video title/language = %#v", video)
	}
	if video.CodecTag != "hvc1" || video.TimeBase != "1/1000" || video.CodecTimeBase != "1/60" {
		t.Fatalf("codec/time base = %#v", video)
	}
	if video.AverageFrameRate != 60 || video.RealFrameRate != 60 {
		t.Fatalf("frame rates = %v/%v", video.AverageFrameRate, video.RealFrameRate)
	}
	// 1:1 像素比不是变形；hevc 不是 AVC；progressive 不是隔行。
	if probeBoolValue(video.IsAnamorphic) || probeBoolValue(video.IsAVC) || probeBoolValue(video.IsInterlaced) {
		t.Fatalf("derived flags = %#v", video)
	}

	audio := result.Streams[1]
	if audio.Type != "Audio" || audio.Profile != "LC" || audio.Channels != 2 ||
		audio.ChannelLayout != "stereo" || audio.SampleRate != 44100 {
		t.Fatalf("audio detail = %#v", audio)
	}
	if audio.DisplayTitle != "AAC stereo" {
		t.Fatalf("audio display title = %q", audio.DisplayTitle)
	}
}

// 数据流/附件等 Emby 不建模的轨道不能进入 MediaStreams。
func TestParseFullProbeJSONSkipsUnmodeledStreamTypes(t *testing.T) {
	data := []byte(`{
		"format": {"format_name":"matroska","duration":"10"},
		"streams": [
			{"index": 0, "codec_type": "video", "codec_name": "h264", "width": 1920, "height": 1080},
			{"index": 1, "codec_type": "data", "codec_name": "bin_data"},
			{"index": 2, "codec_type": "attachment", "codec_name": "ttf"}
		]
	}`)
	result, err := parseFullProbeJSON(data)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Streams) != 1 || result.Streams[0].Type != "Video" {
		t.Fatalf("streams = %#v, want only the video stream", result.Streams)
	}
	if result.Streams[0].DisplayTitle != "1080p H.264" {
		t.Fatalf("display title = %q", result.Streams[0].DisplayTitle)
	}
	if !probeBoolValue(result.Streams[0].IsAVC) {
		t.Fatal("h264 must be flagged as AVC")
	}
}
