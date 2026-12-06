package service

import "testing"

// 杜比视界（任意 profile）在 Emby 语义里都只体现为 VideoRange=HDR；
// Profile 细分放在片级 hdr_format 上，不进 MediaStream。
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
	// dv_profile=7 带增强层，片级细分应落到 p7 而不是笼统的 HDR。
	if result.HDRFormat != "dolby_vision_p7" {
		t.Fatalf("hdr format = %q, want dolby_vision_p7", result.HDRFormat)
	}
	// 轨道上的 VideoRangeType（Jellyfin）与 ExtendedVideoType（Emby）是第三方
	// 客户端识别杜比视界的依据。
	if video.VideoRangeType != "DOVIWithEL" {
		t.Fatalf("video range type = %q, want DOVIWithEL", video.VideoRangeType)
	}
	if video.ExtendedVideoType != "DolbyVision" {
		t.Fatalf("extended video type = %q, want DolbyVision", video.ExtendedVideoType)
	}
	// DisplayTitle 兜底：不认识 VideoRangeType 的客户端也能看到 DV。
	if video.DisplayTitle != "4K HEVC DV" {
		t.Fatalf("display title = %q", video.DisplayTitle)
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

func TestDolbyVisionProfileFormat(t *testing.T) {
	cases := []struct {
		name         string
		sideData     []probeSideData
		wantFormat   string
		wantRangeTyp string
	}{
		{
			// P5 没有 HDR10/HLG 兼容层，是「普通 HDR 播放会偏色」的那一类。
			name:         "profile 5",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record", DvProfile: 5}},
			wantFormat:   "dolby_vision_p5",
			wantRangeTyp: "DOVI",
		},
		{
			name:         "profile 7",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record", DvProfile: 7, ElPresentFlag: 1}},
			wantFormat:   "dolby_vision_p7",
			wantRangeTyp: "DOVIWithEL",
		},
		{
			name:         "profile 8 hdr10 base",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record", DvProfile: 8, BlCompatID: 1}},
			wantFormat:   "dolby_vision_p8",
			wantRangeTyp: "DOVIWithHDR10",
		},
		{
			name:         "profile 8 hlg base",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record", DvProfile: 8, BlCompatID: 2}},
			wantFormat:   "dolby_vision_p8",
			wantRangeTyp: "DOVIWithHLG",
		},
		{
			name:         "profile 10",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record", DvProfile: 10}},
			wantFormat:   "dolby_vision_p8",
			wantRangeTyp: "DOVIWithHDR10",
		},
		{
			// ffprobe 老版本只给 side_data_type，不带 dv_profile。
			name:         "profile unknown",
			sideData:     []probeSideData{{SideDataType: "DOVI configuration record"}},
			wantFormat:   "dolby_vision",
			wantRangeTyp: "DOVI",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rng := classifyDynamicRange("smpte2084", tc.sideData)
			if rng.VideoRange != "HDR" {
				t.Fatalf("video range = %q, want HDR", rng.VideoRange)
			}
			if rng.HDRFormat != tc.wantFormat {
				t.Fatalf("hdr format = %q, want %q", rng.HDRFormat, tc.wantFormat)
			}
			if rng.VideoRangeType != tc.wantRangeTyp {
				t.Fatalf("video range type = %q, want %q", rng.VideoRangeType, tc.wantRangeTyp)
			}
			// Emby 侧只有 DolbyVision 一档，Profile 差异不体现在这里。
			if rng.ExtendedVideoType != "DolbyVision" {
				t.Fatalf("extended video type = %q, want DolbyVision", rng.ExtendedVideoType)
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
