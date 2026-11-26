package repository

import (
	"testing"

	"github.com/truewhile/MeBox/internal/model"
)

func TestAddMediaFileScanUpdatesKeepsProbedSTRMFields(t *testing.T) {
	existing := model.Media{
		Path:       "/media/a.strm",
		Container:  "strm",
		SizeBytes:  123456789,
		DurationSec: 1400,
		Width:      1920,
		Height:     1080,
		VideoCodec: "h264",
	}
	incoming := model.Media{Path: "/media/a.strm", Container: "strm", SizeBytes: 18}
	updates := map[string]any{}
	addMediaFileScanUpdates(updates, existing, incoming)
	for _, key := range []string{"size_bytes", "duration_sec", "width", "height", "video_codec", "container"} {
		if _, ok := updates[key]; ok {
			t.Fatalf("scan must not overwrite probed STRM field %q", key)
		}
	}
}

func TestAddMediaFileScanUpdatesFillsZeroSTRMSize(t *testing.T) {
	// 历史行（或探测前被写成 0 的行）用 .strm 文本大小兜底展示。
	existing := model.Media{Path: "/media/a.strm", Container: "strm", SizeBytes: 0}
	incoming := model.Media{Path: "/media/a.strm", Container: "strm", SizeBytes: 18}
	updates := map[string]any{}
	addMediaFileScanUpdates(updates, existing, incoming)
	if got, ok := updates["size_bytes"]; !ok || got != int64(18) {
		t.Fatalf("zero strm size should fall back to file size, got %#v", updates["size_bytes"])
	}
}

func TestAddMediaFileScanUpdatesStillRefreshesLocalFiles(t *testing.T) {
	existing := model.Media{Path: "/media/a.mkv", Container: "mkv", SizeBytes: 10}
	incoming := model.Media{Path: "/media/a.mkv", Container: "mkv", SizeBytes: 20}
	updates := map[string]any{}
	addMediaFileScanUpdates(updates, existing, incoming)
	if got, ok := updates["size_bytes"]; !ok || got != int64(20) {
		t.Fatalf("local file size update = %#v, want 20", updates["size_bytes"])
	}
}
