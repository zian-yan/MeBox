package service

import "testing"

func TestParseFullProbeJSONIncludesEmbyLevelVideoFields(t *testing.T) {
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
				"bit_rate": "2263000",
				"level": 153,
				"refs": 1,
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
	if video.Level != 153 || video.RefFrames != 1 || video.BitDepth != 10 {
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
	if video.Title != "4K HEVC" || video.Language != "chi" {
		t.Fatalf("video title/language = %#v", video)
	}

	audio := result.Streams[1]
	if audio.Profile != "LC" || audio.Channels != 2 || audio.ChannelLayout != "stereo" || audio.SampleRate != 44100 {
		t.Fatalf("audio detail = %#v", audio)
	}
}
