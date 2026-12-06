package service

import (
	"testing"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/config"
	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

func TestEmbyMediaStreamsUseProbeTracksAndEmbeddedSubtitles(t *testing.T) {
	repos := repository.New(newServiceTestDB(t))
	m := &model.Media{
		Base:       model.Base{ID: "emby-probe"},
		Path:       "/media/movie.mkv",
		VideoCodec: "h264",
		AudioCodec: "aac",
	}
	if err := repos.DB.Create(m).Error; err != nil {
		t.Fatal(err)
	}
	if err := repos.MediaProbe.Upsert(t.Context(), &model.MediaProbe{
		MediaID: m.ID,
		Payload: `{"container":"matroska","duration_sec":1451,"streams":[
			{"Index":0,"Type":"Video","Codec":"hevc","Profile":"Main 10","Level":153,"Width":3840,"Height":2160,"PixelFormat":"yuv420p10le","AspectRatio":"16:9","AverageFrameRate":60,"RealFrameRate":60,"BitDepth":10,"RefFrames":1,"BitRate":2263000,"CodecTag":"hvc1","TimeBase":"1/1000","NalLengthSize":"4","ColorSpace":"bt2020nc","ColorPrimaries":"bt2020","ColorTransfer":"smpte2084","VideoRange":"HDR","VideoRangeType":"DOVI","ExtendedVideoType":"DolbyVision","IsAVC":false,"IsInterlaced":false,"IsAnamorphic":false,"Title":"4K HEVC","Language":"chi","DisplayTitle":"4K HEVC DV P5"},
			{"Index":1,"Type":"Audio","Codec":"eac3","Profile":"LC","Channels":6,"ChannelLayout":"5.1(side)","SampleRate":48000,"BitRate":192000,"BitDepth":24,"Language":"jpn","Title":"日语 5.1","IsDefault":true},
			{"Index":2,"Type":"Subtitle","Codec":"ass","Language":"chi","Title":"简中","IsDefault":true,"IsForced":false,"IsExternal":false,"IsTextSubtitleStream":true,"SupportsExternalStream":false,"DeliveryMethod":"Embedded"}
		]}`,
	}); err != nil {
		t.Fatal(err)
	}

	svc := NewEmbyService(&config.Config{}, zap.NewNop(), repos)
	streams := svc.mediaStreams(t.Context(), m)

	var video, audio, subtitle map[string]any
	for _, stream := range streams {
		switch stream["Type"] {
		case "Video":
			video = stream
		case "Audio":
			audio = stream
		case "Subtitle":
			subtitle = stream
		}
	}
	if video == nil || video["VideoRange"] != "HDR" || video["BitDepth"] != 10 {
		t.Fatalf("video stream = %#v", video)
	}
	// 第三方客户端靠 VideoRangeType（Jellyfin）与 ExtendedVideoType（Emby）
	// 区分杜比视界，两者必须同时下发。
	if video["VideoRangeType"] != "DOVI" {
		t.Fatalf("video range type = %#v", video["VideoRangeType"])
	}
	if video["ExtendedVideoType"] != "DolbyVision" {
		t.Fatalf("extended video type = %#v", video["ExtendedVideoType"])
	}
	if video["Level"] != 153 || video["RefFrames"] != 1 || video["PixelFormat"] != "yuv420p10le" ||
		video["AspectRatio"] != "16:9" || video["ColorSpace"] != "bt2020nc" || video["Profile"] != "Main 10" {
		t.Fatalf("video detail fields = %#v", video)
	}
	if video["CodecTag"] != "hvc1" || video["TimeBase"] != "1/1000" || video["NalLengthSize"] != "4" {
		t.Fatalf("video container fields = %#v", video)
	}
	if video["AverageFrameRate"] != 60.0 || video["IsAVC"] != false || video["IsInterlaced"] != false {
		t.Fatalf("video derived fields = %#v", video)
	}
	// openapi 快照（4.7 口径）之外的字段一律不得下发；VideoRangeType 是
	// Emby 4.8 / Jellyfin 的既定字段，已在上方单独断言，不再列入黑名单。
	for _, key := range []string{"DvProfile", "DvLevel", "DvBlSignalCompatibilityId", "ColorRange", "FieldOrder", "IsHearingImpaired", "MaxCLL", "MaxFALL", "HdrFormat"} {
		if _, ok := video[key]; ok {
			t.Fatalf("non-official field %q must not be advertised: %#v", key, video)
		}
	}
	if audio == nil || audio["Language"] != "jpn" || audio["Channels"] != 6 || audio["SampleRate"] != 48000 {
		t.Fatalf("audio stream = %#v", audio)
	}
	if audio["Profile"] != "LC" || audio["Title"] != "日语 5.1" || audio["BitDepth"] != 24 {
		t.Fatalf("audio detail fields = %#v", audio)
	}
	if subtitle == nil {
		t.Fatal("embedded subtitle stream missing")
	}
	if subtitle["IsExternal"] != false || subtitle["IsDefault"] != true || subtitle["IsForced"] != false {
		t.Fatalf("embedded subtitle flags = %#v", subtitle)
	}
	if subtitle["DeliveryMethod"] != "Embedded" || subtitle["IsTextSubtitleStream"] != true {
		t.Fatalf("embedded subtitle delivery = %#v", subtitle)
	}
	if subtitle["SupportsExternalStream"] != false {
		t.Fatalf("embedded subtitle must not claim external stream support: %#v", subtitle)
	}
}
