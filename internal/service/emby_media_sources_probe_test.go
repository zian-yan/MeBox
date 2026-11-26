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
			{"index":0,"type":"video","codec":"hevc","width":3840,"height":2160,"hdr_format":"hdr10","bit_depth":10},
			{"index":1,"type":"audio","codec":"eac3","channels":6,"channel_layout":"5.1(side)","sample_rate":48000,"language":"jpn"},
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
	if audio == nil || audio["Language"] != "jpn" || audio["Channels"] != 6 || audio["SampleRate"] != 48000 {
		t.Fatalf("audio stream = %#v", audio)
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
