package service

import "testing"

// 杜比视界 Profile 7（EL + BL，BL 兼容 HDR10+）是双层 DV 的典型形态：
// 客户端必须看到 VideoRangeType=DOVIWithEL 才能正确选择解码链路。
func TestParseFullProbeJSONDetectsDolbyVisionWithEL(t *testing.T) {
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
			"color_space": "bt2020nc",
			"color_transfer": "smpte2084",
			"color_primaries": "bt2020",
			"color_range": "tv",
			"field_order": "progressive",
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
	if video.VideoRange != "HDR" || video.VideoRangeType != "DOVIWithEL" {
		t.Fatalf("range = %q/%q", video.VideoRange, video.VideoRangeType)
	}
	if video.HDRFormat != "dolby_vision" {
		t.Fatalf("hdr format = %q", video.HDRFormat)
	}
	if video.DvProfile != 7 || video.DvLevel != 6 || video.DvBlCompatID != 6 {
		t.Fatalf("dv profile/level/compat = %d/%d/%d", video.DvProfile, video.DvLevel, video.DvBlCompatID)
	}
	if !video.RpuPresent || !video.ElPresent || !video.BlPresent {
		t.Fatalf("dv flags = rpu:%v el:%v bl:%v", video.RpuPresent, video.ElPresent, video.BlPresent)
	}
	if video.MaxCLL != 1000 || video.MaxFALL != 400 {
		t.Fatalf("content light = %d/%d", video.MaxCLL, video.MaxFALL)
	}
	if video.ColorRange != "tv" || video.FieldOrder != "progressive" {
		t.Fatalf("color range / field order = %q/%q", video.ColorRange, video.FieldOrder)
	}
	if video.FrameRate != "23.976" {
		t.Fatalf("frame rate = %q", video.FrameRate)
	}
}

func TestAnalyzeVideoColorVariants(t *testing.T) {
	cases := []struct {
		name       string
		transfer   string
		sideData   []probeSideData
		wantRange  string
		wantType   string
		wantFormat string
	}{
		{
			name:       "sdr",
			transfer:   "bt709",
			wantRange:  "SDR",
			wantType:   "SDR",
			wantFormat: "",
		},
		{
			name:       "hdr10",
			transfer:   "smpte2084",
			wantRange:  "HDR",
			wantType:   "HDR10",
			wantFormat: "hdr10",
		},
		{
			name:       "hlg",
			transfer:   "arib-std-b67",
			wantRange:  "HDR",
			wantType:   "HLG",
			wantFormat: "hlg",
		},
		{
			name:     "hdr10plus",
			transfer: "smpte2084",
			sideData: []probeSideData{
				{SideDataType: "HDR Dynamic Metadata SMPTE2094-40 (HDR10+)"},
			},
			wantRange:  "HDR",
			wantType:   "HDR10Plus",
			wantFormat: "hdr10+",
		},
		{
			name:     "dovi_profile8_hdr10",
			transfer: "smpte2084",
			sideData: []probeSideData{
				{
					SideDataType:       "DOVI configuration record",
					DvProfile:          probeNumber(8),
					DvLevel:            probeNumber(6),
					DvBlSignalCompatID: probeNumber(1),
					RpuPresentFlag:     probeNumber(1),
					BlPresentFlag:      probeNumber(1),
				},
			},
			wantRange:  "HDR",
			wantType:   "DOVIWithHDR10",
			wantFormat: "dolby_vision",
		},
		{
			name:     "dovi_profile8_sdr",
			transfer: "bt709",
			sideData: []probeSideData{
				{
					SideDataType:       "DOVI configuration record",
					DvProfile:          probeNumber(8),
					DvBlSignalCompatID: probeNumber(2),
					BlPresentFlag:      probeNumber(1),
				},
			},
			wantRange:  "HDR",
			wantType:   "DOVIWithSDR",
			wantFormat: "dolby_vision",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := analyzeVideoColor(tc.transfer, tc.sideData)
			if got.VideoRange != tc.wantRange || got.VideoRangeType != tc.wantType || got.HDRFormat != tc.wantFormat {
				t.Fatalf("analyze = %+v", got)
			}
		})
	}
}

func TestEmbyVideoRangeTypeAndColorRange(t *testing.T) {
	if got := embyVideoRangeType(ProbeStream{VideoRangeType: "DOVIWithEL"}); got != "DOVIWithEL" {
		t.Fatalf("range type = %q", got)
	}
	// 老 payload 没有 video_range_type 时按 hdr_format 兜底。
	if got := embyVideoRangeType(ProbeStream{HDRFormat: "hdr10+"}); got != "HDR10Plus" {
		t.Fatalf("legacy range type = %q", got)
	}
	if got := embyColorRange("tv"); got != "Limited" {
		t.Fatalf("color range tv = %q", got)
	}
	if got := embyColorRange("pc"); got != "Full" {
		t.Fatalf("color range pc = %q", got)
	}
	if interlaced, order := embyFieldOrder("tt"); !interlaced || order != "TopToBottom" {
		t.Fatalf("field order tt = %v/%q", interlaced, order)
	}
	if interlaced, order := embyFieldOrder("progressive"); interlaced || order != "Progressive" {
		t.Fatalf("field order progressive = %v/%q", interlaced, order)
	}
}
