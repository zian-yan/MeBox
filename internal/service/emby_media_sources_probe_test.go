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
		Payload: `{"streams":[
			{"index":0,"type":"video","codec":"hevc","profile":"Main 10","width":3840,"height":2160,"pix_fmt":"yuv420p10le","frame_rate":"60.0","hdr_format":"hdr10","video_range":"HDR","bit_depth":10,"level":153,"ref_frames":1,"aspect_ratio":"16:9","color_space":"bt2020nc","color_primaries":"bt2020","color_transfer":"smpte2084","title":"4K HEVC","language":"chi"},
			{"index":1,"type":"audio","codec":"eac3","profile":"LC","channels":6,"channel_layout":"5.1(side)","sample_rate":48000,"bit_rate":192000,"language":"jpn","title":"日语 5.1"},
			{"index":2,"type":"subtitle","codec":"ass","language":"chi","title":"简中","default":true,"forced":false}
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
	if video["Level"] != 153 || video["RefFrames"] != 1 || video["PixelFormat"] != "yuv420p10le" ||
		video["AspectRatio"] != "16:9" || video["ColorSpace"] != "bt2020nc" || video["Profile"] != "Main 10" {
		t.Fatalf("video detail fields = %#v", video)
	}
	if audio == nil || audio["Language"] != "jpn" || audio["Channels"] != 6 || audio["SampleRate"] != 48000 {
		t.Fatalf("audio stream = %#v", audio)
	}
	if audio["Profile"] != "LC" || audio["Title"] != "日语 5.1" {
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
}
