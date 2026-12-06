package service

import "testing"

// 杜比视界（任意 profile）在 Emby 语义里都只体现为 VideoRange=HDR；
// 细分等级不再作为探测字段下发。
func TestParseFullProbeJSONDetectsDolbyVisionAsHDR(t *testing.T) {
	data := []byte(`{
		"format": {"format_name":"matroska,webm","duration":"6120","bit_rate":"73067000","size":"56000000000"},
		"streams": [{
			"index": 0,
			"codec_type": "video",
			"codec_name": "hevc",
			"profile": "Main 10",
			"width": 3840,
			"height": 2160,
			"pix_fmt": "yuv420p10le",
			"avg_frame_rate": "24000/1001",
			"r_frame_rate": "24000/1001",
			"color_space": "bt2020nc",
			"color_transfer": "smpte2084",
			"color_primaries": "bt2020",
			"field_order": "tt",
			"bits_per_raw_sample": "10",
			"side_data_list": [
				{"side_data_type":"DOVI configuration record","dv_version_major":1,"dv_version_minor":0,"dv_profile":7,"dv_level":6,"rpu_present_flag":1,"el_present_flag":1,"bl_present_flag":1,"dv_bl_signal_compatibility_id":6},
				{"side_data_type":"Content light level metadata","max_content":1000,"max_average":400}
			]
		}]
	}`)

	result, err := parseFullProbeJSON(data)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Streams) != 1 {
		t.Fatalf("streams = %d", len(result.Streams))
	}
	video := result.Streams[0]
	if video.VideoRange != "HDR" {
		t.Fatalf("video range = %q, want HDR", video.VideoRange)
	}
	// tt 是上下隔行；Emby 侧只保留 IsInterlaced 的布尔结论。
	if !probeBoolValue(video.IsInterlaced) {
		t.Fatal("field_order=tt must be reported as interlaced")
	}
	// 帧率是数值（24000/1001 ≈ 23.976），不再下发字符串。
	if got := video.AverageFrameRate; got < 23.97 || got > 23.98 {
		t.Fatalf("average frame rate = %v", got)
	}
	if video.BitDepth != 10 {
		t.Fatalf("bit depth = %d", video.BitDepth)
	}
}

func TestDetectVideoRangeVariants(t *testing.T) {
	cases := []struct {
		name     string
		transfer string
		sideData []probeSideData
		want     string
	}{
		{name: "sdr", transfer: "bt709", want: "SDR"},
		{name: "hdr10", transfer: "smpte2084", want: "HDR"},
		{name: "hlg", transfer: "arib-std-b67", want: "HDR"},
		{
			name:     "hdr10plus",
			transfer: "smpte2084",
			sideData: []probeSideData{{SideDataType: "HDR Dynamic Metadata SMPTE2094-40 (HDR10+)"}},
			want:     "HDR",
		},
		{
			name:     "dovi",
			transfer: "bt709",
			sideData: []probeSideData{{SideDataType: "DOVI configuration record"}},
			want:     "HDR",
		},
		{name: "unknown transfer", transfer: "", want: "SDR"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := detectVideoRange(tc.transfer, tc.sideData); got != tc.want {
				t.Fatalf("detectVideoRange(%q) = %q, want %q", tc.transfer, got, tc.want)
			}
		})
	}
}

func TestSampleAspectChanged(t *testing.T) {
	cases := map[string]bool{
		"":      false,
		"1:1":   false,
		"0:1":   false,
		"N/A":   false,
		"4:3":   true,
		"64:45": true,
	}
	for raw, want := range cases {
		if got := sampleAspectChanged(raw); got != want {
			t.Fatalf("sampleAspectChanged(%q) = %v, want %v", raw, got, want)
		}
	}
}
