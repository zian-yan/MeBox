package service

import (
	"testing"
	"time"

	"go.uber.org/zap"
)

// 起播链路绝不探测：ListForPlayback 只返回片段，不触发任何 ffprobe。
func TestListForPlaybackDoesNotTriggerMediaProbe(t *testing.T) {
	probeSvc, repos, m := newProbeFixture(t)
	prober := &stubProber{result: chapterProbeResult()}
	probeSvc.probe = prober

	segments := NewMediaSegmentService(zap.NewNop(), repos).SetProbe(probeSvc)

	rows, err := segments.ListForPlayback(t.Context(), m)
	if err != nil {
		t.Fatalf("ListForPlayback: %v", err)
	}
	if len(rows) != 0 {
		t.Fatalf("rows = %#v, want none without a provider", rows)
	}

	time.Sleep(100 * time.Millisecond)
	if got := prober.callCount(); got != 0 {
		t.Fatalf("probe calls = %d, want 0 before playback progress", got)
	}
	if probeRow, err := repos.MediaProbe.Get(t.Context(), m.ID); err != nil {
		t.Fatal(err)
	} else if probeRow != nil {
		t.Fatal("playback segments must not persist a probe row")
	}
}

// 真正的触发点是播放进度：首次进度后补全媒体信息，完成后不再重复探测。
func TestPlaybackProgressTriggersMediaProbeOnce(t *testing.T) {
	probeSvc, repos, m := newProbeFixture(t)
	prober := &stubProber{result: chapterProbeResult()}
	probeSvc.probe = prober

	if !probeSvc.EnsureAfterPlaybackStartForMedia(t.Context(), m.ID) {
		t.Fatal("first playback progress should schedule a probe")
	}
	// 探测在后台协程里跑，CI 共享 runner 上偶发被调度/DB 锁挤占而超过 5s；
	// 放宽到 15s 只影响失败判定的等待上限，不改变被测行为。
	waitForCondition(t, 15*time.Second, func() bool {
		row, err := repos.MediaProbe.Get(t.Context(), m.ID)
		return err == nil && row != nil
	})

	if probeSvc.EnsureAfterPlaybackStartForMedia(t.Context(), m.ID) {
		t.Fatal("a settled probe must not be scheduled again")
	}
	time.Sleep(50 * time.Millisecond)
	if got := prober.callCount(); got != 1 {
		t.Fatalf("probe calls = %d, want 1", got)
	}
}

// 没注入探测服务时（ffprobe 不可用的精简部署）播放链路必须照常工作。
func TestListForPlaybackWithoutProbeStillWorks(t *testing.T) {
	_, repos, m := newProbeFixture(t)
	segments := NewMediaSegmentService(zap.NewNop(), repos)
	rows, err := segments.ListForPlayback(t.Context(), m)
	if err != nil {
		t.Fatalf("ListForPlayback: %v", err)
	}
	if len(rows) != 0 {
		t.Fatalf("rows = %#v, want none", rows)
	}
}
