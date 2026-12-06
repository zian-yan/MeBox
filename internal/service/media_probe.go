package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/helper"
	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

// 探测结果的缓存与预算策略。
const (
	// mediaProbeTimeout 是一次后台探测的总预算（含把 strm 目标解析成直链）。
	mediaProbeTimeout = 90 * time.Second
	// mediaProbeFailureRetry 是探测失败后允许重新探测的间隔。失败的结果也会落库，
	// 否则每次播放都会为一个坏源重跑一次。
	mediaProbeFailureRetry = 6 * time.Hour
	// mediaProbeErrorLimit 限制落库的错误信息长度（列宽 512 字节，错误里可能
	// 带 URL，截断同时避免超长）。
	mediaProbeErrorLimit = 200
	// mediaProbePlaybackDelay 是 STRM 起播后的探测延迟：起播链路绝不探测，
	// 等播放稳定 5 秒后再补媒体信息与文件大小。
	mediaProbePlaybackDelay = 5 * time.Second
)

// mediaProber 是 MediaProbeService 需要的探测能力。抽成接口是为了在测试里注入
// 桩，避免依赖真实 ffprobe 二进制。
type mediaProber interface {
	ProbeFull(ctx context.Context, input ProbeInput) (*FullProbeResult, error)
}

// MediaProbeService 用 ffprobe 提取媒体的基础信息（容器、每路轨道、内嵌章节）
// 并落库缓存。
//
// 定位是「播放时顺带补齐媒体信息」：STRM / 云盘媒体在扫描阶段拿不到时长，而
// 播放链路要用缓存里的时长来换算「延续到片尾」这类区间，详情页将来也直接读这份
// 媒体信息。
//
// 它**不参与片头/片尾判定**：章节标题绝大多数没有语义（生产库实测抽样 64 个
// 文件，命中 0 个），拿它去猜跳过点只会给出错误的位置，时间轴数据仍然只信
// TheIntroDB。
//
// 核心约束：一次探测要 2～4.5 秒（远端直链要跨洋跑几次 HTTP 事务），所以只允许
// 异步跑，播放链路永远只读缓存。
type MediaProbeService struct {
	log   *zap.Logger
	repo  *repository.Container
	probe mediaProber
	// resolve 把 strm 播放目标解析成最终直链（含绑定 UA 的请求头）。与转码、
	// 内嵌字幕发现走同一条换链路径，否则会踩到网盘 CDN 的防盗链 403。
	resolve func(ctx context.Context, raw, userAgent string) (*StrmPlayResult, error)

	// linkCache 复用播放器刚解析出的直链，避免后台探测再换一次链。
	linkCache     *StrmLinkCache
	playbackDelay time.Duration
	// cache / events 用于探测补全后立即让 Web/Emby 读缓存失效，并通知
	// 已连接的第三方客户端刷新条目。
	cache  *RuntimeCacheService
	events *EmbyEventHub
	// probeSem 把探测并发固定为 1：换链与 ffprobe 串行执行，避免起播后
	// 多个探测同时抢带宽/触发网盘限流。
	probeSem chan struct{}
	client   *http.Client

	mu       sync.Mutex
	inFlight map[string]struct{}
}

// NewMediaProbeService is the constructor.
func NewMediaProbeService(log *zap.Logger, repo *repository.Container, probe *FFprobeService) *MediaProbeService {
	svc := &MediaProbeService{
		log:           log,
		repo:          repo,
		inFlight:      make(map[string]struct{}),
		playbackDelay: mediaProbePlaybackDelay,
		probeSem:      make(chan struct{}, 1),
		client:        NewExternalHTTPClient(15 * time.Second),
	}
	if probe != nil {
		svc.probe = probe
	}
	return svc
}

// SetPlayTargetResolver injects the strm → direct-link resolver.
func (s *MediaProbeService) SetPlayTargetResolver(resolve func(ctx context.Context, raw, userAgent string) (*StrmPlayResult, error)) *MediaProbeService {
	if s != nil {
		s.resolve = resolve
	}
	return s
}

// SetLinkCache 注入播放直链缓存：STRM 探测优先复用它，不再换链。
func (s *MediaProbeService) SetLinkCache(cache *StrmLinkCache) *MediaProbeService {
	if s != nil {
		s.linkCache = cache
	}
	return s
}

// SetRuntimeCache 注入运行时缓存：探测补全会更新 media 摘要，必须清掉
// media:/stats: 前缀，否则列表/详情/Emby 兼容层最多 90 秒仍返回旧条目。
func (s *MediaProbeService) SetRuntimeCache(cache *RuntimeCacheService) *MediaProbeService {
	if s != nil {
		s.cache = cache
	}
	return s
}

// SetEventHub 注入 Emby 事件广播：探测完成后通知客户端重新拉取条目。
func (s *MediaProbeService) SetEventHub(hub *EmbyEventHub) *MediaProbeService {
	if s != nil {
		s.events = hub
	}
	return s
}

// EnsureAsync 保证这部媒体的探测已排上队，并立刻返回。
//
// 已经有同一条媒体的探测在跑、或服务未配置好时返回 false；这次新排上一条返回
// true——调用方据此告诉客户端「稍后再拉一次」。
func (s *MediaProbeService) EnsureAsync(m *model.Media) bool {
	return s.ensureAfter(m, 0)
}

// EnsureAfterPlaybackStart 用于 STRM：只登记探测，不阻塞起播；默认 5 秒后
// 才真正执行，复用播放器刚解析出的同一条直链。
func (s *MediaProbeService) EnsureAfterPlaybackStart(ctx context.Context, m *model.Media) bool {
	if s == nil || m == nil || !isStrmMediaRow(m) || s.mediaProbeSettledFor(ctx, m) {
		return false
	}
	return s.ensureAfter(m, s.playbackDelay)
}

// EnsureAfterPlaybackStartForMedia 供播放进度回调使用：STRM 延迟 5 秒，
// 本地文件在首次播放进度到达后立即补齐全量信息。
// 远程 Emby 伪 ID 等拿不到本地媒体行的情况静默跳过。
func (s *MediaProbeService) EnsureAfterPlaybackStartForMedia(ctx context.Context, mediaID string) bool {
	if s == nil || s.repo == nil || s.repo.Media == nil || strings.TrimSpace(mediaID) == "" {
		return false
	}
	m, err := s.repo.Media.FindByID(ctx, mediaID)
	if err != nil || m == nil {
		return false
	}
	if isStrmMediaRow(m) {
		return s.EnsureAfterPlaybackStart(ctx, m)
	}
	if s.mediaProbeSettledFor(ctx, m) {
		return false
	}
	return s.EnsureAsync(m)
}

// mediaProbeSettledFor 判断这部媒体是否已有可用/冷却中的探测结论。
func (s *MediaProbeService) mediaProbeSettledFor(ctx context.Context, m *model.Media) bool {
	if s == nil || s.repo == nil || s.repo.MediaProbe == nil || m == nil {
		return false
	}
	cached, err := s.repo.MediaProbe.Get(ctx, m.ID)
	if err != nil {
		return false
	}
	if cached != nil && cached.Signature != "" && cached.Signature != mediaProbeSignature(m) {
		cached = nil
	}
	return mediaProbeSettled(cached)
}

func (s *MediaProbeService) ensureAfter(m *model.Media, delay time.Duration) bool {
	if s == nil || s.probe == nil || s.repo == nil || m == nil || strings.TrimSpace(m.ID) == "" {
		return false
	}
	if !s.reserve(m.ID) {
		return false
	}
	// 复制一份媒体行：调用方的对象可能属于请求作用域，后台协程不该继续引用它。
	snapshot := *m
	helper.Go(s.log, "service.mediaProbe", func() {
		defer s.release(snapshot.ID)
		if delay > 0 {
			time.Sleep(delay)
		}
		s.run(context.Background(), &snapshot)
	})
	return true
}

func (s *MediaProbeService) reserve(mediaID string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.inFlight == nil {
		s.inFlight = make(map[string]struct{})
	}
	if _, running := s.inFlight[mediaID]; running {
		return false
	}
	s.inFlight[mediaID] = struct{}{}
	return true
}

func (s *MediaProbeService) release(mediaID string) {
	s.mu.Lock()
	delete(s.inFlight, mediaID)
	s.mu.Unlock()
}

// run 执行一次探测并落库。它跑在后台，没有调用方能接收错误，所以任何失败都只
// 记录、不外抛。
func (s *MediaProbeService) run(ctx context.Context, m *model.Media) {
	if err := s.probeOnce(ctx, m); err != nil {
		s.markFailure(ctx, m.ID, err)
	}
}

// ProbeNow 是「手动探测媒体轨」入口：同步执行一次全量探测并返回错误。
// STRM 会复用播放缓存或走换链逻辑，而不是把 .strm 文本文件交给 ffprobe。
func (s *MediaProbeService) ProbeNow(ctx context.Context, mediaID string) error {
	if s == nil || s.probe == nil || s.repo == nil || s.repo.Media == nil || s.repo.MediaProbe == nil {
		return errors.New("media probe unavailable")
	}
	m, err := s.repo.Media.FindByID(ctx, strings.TrimSpace(mediaID))
	if err != nil {
		return err
	}
	if m == nil {
		return ErrMediaNotFound
	}
	return s.probeOnce(ctx, m)
}

func (s *MediaProbeService) probeOnce(ctx context.Context, m *model.Media) error {
	if s == nil || s.probe == nil || s.repo == nil || m == nil {
		return errors.New("media probe unavailable")
	}
	ctx, cancel := context.WithTimeout(ctx, mediaProbeTimeout)
	defer cancel()

	// 全局串行：同一时间只允许一个探测进入「换链 + ffprobe」。
	if s.probeSem != nil {
		select {
		case s.probeSem <- struct{}{}:
			defer func() { <-s.probeSem }()
		case <-ctx.Done():
			return ctx.Err()
		}
	}

	input, err := s.probeInput(ctx, m)
	if err != nil {
		return err
	}
	result, err := s.probe.ProbeFull(ctx, input)
	if err != nil {
		return err
	}
	if result == nil {
		return errors.New("empty probe result")
	}
	if result.SizeBytes <= 0 {
		if size, source := s.remoteMediaSize(ctx, input); size > 0 {
			result.SizeBytes = size
			result.SizeSource = source
		}
	}
	if result.SizeSource == "" {
		switch {
		case result.SizeBytes <= 0:
			result.SizeSource = "unknown"
		case isStrmMediaRow(m):
			result.SizeSource = "strm-format"
		default:
			result.SizeSource = "local"
		}
	}
	return s.persistProbe(ctx, m, result)
}

// probeInput 把媒体行解析成 ffprobe 能直接打开的输入。
//
// 本地文件给路径；STRM / 云盘先解析成最终直链并带上绑定的请求头——直链与 UA
// 必须配套，用错会被 CDN 拒绝。
func (s *MediaProbeService) probeInput(ctx context.Context, m *model.Media) (ProbeInput, error) {
	if m == nil {
		return ProbeInput{}, ErrMediaNotFound
	}
	if !isStrmMediaRow(m) {
		if _, err := os.Stat(m.Path); err != nil {
			return ProbeInput{}, ErrMediaNotFound
		}
		return ProbeInput{Source: m.Path}, nil
	}
	raw := strings.TrimSpace(m.STRMURL)
	if raw == "" && strings.HasSuffix(strings.ToLower(strings.TrimSpace(m.Path)), ".strm") {
		parsed, err := readLocalSTRMTarget(m.Path)
		if err == nil {
			raw = strings.TrimSpace(parsed)
		}
	}
	if raw == "" {
		return ProbeInput{}, errors.New("strm play target missing")
	}
	// 关键：复用播放器刚刚使用的那条直链，避免二次换链产生额外 302 凭证。
	if s.linkCache != nil {
		if key := strmPlayLinkKeyFromRaw(raw); key != "" {
			if input, ok := s.linkCache.Lookup(key); ok {
				return input, nil
			}
		}
	}
	if s.resolve != nil {
		resolved, err := s.resolve(ctx, raw, "")
		if err != nil {
			return ProbeInput{}, err
		}
		in, err := transcodeInputFromPlayResult(resolved)
		if err != nil {
			return ProbeInput{}, err
		}
		return ProbeInput{Source: in.Source, Headers: in.Headers}, nil
	}
	if isHTTPPlaybackTarget(raw) {
		return ProbeInput{Source: raw}, nil
	}
	return ProbeInput{}, errors.New("strm probe source unavailable")
}

// persistProbe 把一次成功的探测落库。
func (s *MediaProbeService) persistProbe(ctx context.Context, m *model.Media, result *FullProbeResult) error {
	if s.repo == nil || s.repo.MediaProbe == nil {
		return errors.New("media probe repository not wired")
	}
	payload, err := result.PayloadJSON()
	if err != nil {
		return err
	}
	row := &model.MediaProbe{
		MediaID:         m.ID,
		Signature:       mediaProbeSignature(m),
		Source:          mediaProbeInputKind(m),
		Container:       result.Container,
		DurationSec:     result.DurationSec,
		BitRate:         result.BitRate,
		SizeBytes:       result.SizeBytes,
		SizeSource:      result.SizeSource,
		Width:           firstStreamDimension(result, "video", true),
		Height:          firstStreamDimension(result, "video", false),
		VideoCodec:      firstStreamCodec(result, "video"),
		AudioCodec:      firstStreamCodec(result, "audio"),
		VideoStreams:    len(result.StreamsOfType("video")),
		AudioStreams:    len(result.StreamsOfType("audio")),
		SubtitleStreams: len(result.StreamsOfType("subtitle")),
		ChapterCount:    len(result.Chapters),
		Payload:         payload,
		ProbedAt:        time.Now(),
	}
	if err := s.repo.MediaProbe.Upsert(ctx, row); err != nil {
		return err
	}
	s.backfillDuration(ctx, m, result.DurationSec)
	s.backfillMediaSize(ctx, m, result.SizeBytes)
	s.backfillMediaSummary(ctx, m, result)
	// 摘要/大小/轨道都变了：先让服务端读缓存失效，再通知客户端刷新。
	s.invalidateMediaCaches(ctx)
	if s.events != nil {
		s.events.PublishMediaUpdated(m.ID)
	}
	return nil
}

// invalidateMediaCaches 清掉媒体列表、详情、统计与 Emby 兼容层缓存。
// media: 前缀同时覆盖 media:emby: / media:obj: / media:list: 等。
func (s *MediaProbeService) invalidateMediaCaches(ctx context.Context) {
	if s == nil || s.cache == nil {
		return
	}
	s.cache.DeletePrefix(ctx, "media:")
	s.cache.DeletePrefix(ctx, "stats:")
}

// backfillMediaSummary 把探测到的技术摘要补进 media 行，供列表/卡片/Emby
// MediaSource 在没有 payload 的场景直接读取。只填空值，不覆盖已有结果。
func (s *MediaProbeService) backfillMediaSummary(ctx context.Context, m *model.Media, result *FullProbeResult) {
	if s == nil || s.repo == nil || s.repo.DB == nil || m == nil || result == nil {
		return
	}
	updates := map[string]any{}
	if m.Width <= 0 && firstStreamDimension(result, "video", true) > 0 {
		updates["width"] = firstStreamDimension(result, "video", true)
	}
	if m.Height <= 0 && firstStreamDimension(result, "video", false) > 0 {
		updates["height"] = firstStreamDimension(result, "video", false)
	}
	if strings.TrimSpace(m.VideoCodec) == "" && firstStreamCodec(result, "video") != "" {
		updates["video_codec"] = firstStreamCodec(result, "video")
	}
	if strings.TrimSpace(m.AudioCodec) == "" && firstStreamCodec(result, "audio") != "" {
		updates["audio_codec"] = firstStreamCodec(result, "audio")
	}
	container := strings.TrimSpace(result.Container)
	if container != "" && (strings.TrimSpace(m.Container) == "" || strings.EqualFold(strings.TrimSpace(m.Container), "strm")) {
		updates["container"] = container
	}
	if len(updates) == 0 {
		return
	}
	if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).
		Where("id = ?", m.ID).Updates(updates).Error; err != nil && s.log != nil {
		s.log.Debug("backfill probed summary failed", zap.String("media_id", m.ID), zap.Error(err))
	}
}

// backfillMediaSize 把探测到的近端文件大小补进 media.size_bytes。只处理 STRM：
// 本地文件的大小以扫描为准，探测结果可能缺失或只是近似值。
func (s *MediaProbeService) backfillMediaSize(ctx context.Context, m *model.Media, size int64) {
	if s == nil || s.repo == nil || s.repo.DB == nil || m == nil || size <= 0 || !isStrmMediaRow(m) {
		return
	}
	if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).
		Where("id = ?", m.ID).Update("size_bytes", size).Error; err != nil && s.log != nil {
		s.log.Debug("backfill probed size failed", zap.String("media_id", m.ID), zap.Error(err))
	}
}

// remoteMediaSize 在 ffprobe 未返回 format.size 时，用一次 Range 请求读取
// Content-Range / Content-Length 得到远端文件总大小。
func (s *MediaProbeService) remoteMediaSize(ctx context.Context, input ProbeInput) (int64, string) {
	if s == nil || s.client == nil || !isHTTPPlaybackTarget(input.Source) {
		return 0, ""
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, input.Source, nil)
	if err != nil {
		return 0, ""
	}
	req.Header.Set("Range", "bytes=0-0")
	for key, value := range input.Headers {
		if strings.TrimSpace(key) != "" {
			req.Header.Set(key, value)
		}
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return 0, ""
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1))
	if total := contentRangeTotal(resp.Header.Get("Content-Range")); total > 0 {
		return total, "content-range"
	}
	if resp.StatusCode == http.StatusOK && resp.ContentLength > 0 {
		return resp.ContentLength, "content-length"
	}
	return 0, ""
}

func contentRangeTotal(raw string) int64 {
	parts := strings.Split(strings.TrimSpace(raw), "/")
	if len(parts) != 2 {
		return 0
	}
	total, _ := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
	return total
}

// backfillDuration 把探测到的时长补进 media.duration_sec。STRM / 云盘媒体在扫描
// 阶段拿不到时长，而末段区间（end_ms = 0）要靠它才能换算出真实结束时间。
func (s *MediaProbeService) backfillDuration(ctx context.Context, m *model.Media, durationSec int) {
	if s.repo == nil || s.repo.DB == nil || m == nil || durationSec <= 0 || m.DurationSec > 0 {
		return
	}
	err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).
		Where("id = ? AND duration_sec <= 0", m.ID).
		Update("duration_sec", durationSec).Error
	if err != nil && s.log != nil {
		s.log.Debug("backfill probed duration failed", zap.String("media_id", m.ID), zap.Error(err))
	}
}

func (s *MediaProbeService) markFailure(ctx context.Context, mediaID string, probeErr error) {
	if s == nil || s.repo == nil || probeErr == nil {
		return
	}
	message := truncateProbeError(probeErr)
	if err := s.repo.MediaProbe.MarkFailure(ctx, mediaID, message, time.Now()); err != nil && s.log != nil {
		s.log.Debug("record media probe failure failed", zap.String("media_id", mediaID), zap.Error(err))
	}
	if s.log != nil {
		s.log.Debug("media probe failed", zap.String("media_id", mediaID), zap.Error(probeErr))
	}
}

// truncateProbeError 限制错误信息长度。错误里可能带被拒绝的直链，落库时截断，
// 避免超长并减少敏感内容。
func truncateProbeError(err error) string {
	message := strings.TrimSpace(err.Error())
	runes := []rune(message)
	if len(runes) > mediaProbeErrorLimit {
		return string(runes[:mediaProbeErrorLimit])
	}
	return message
}

// mediaProbeInputKind 记录输入形态，供详情页判断「这个时长是本地读的还是远端读的」。
func mediaProbeInputKind(m *model.Media) string {
	if m == nil {
		return ""
	}
	if isStrmMediaRow(m) {
		return "strm"
	}
	return "local"
}

// mediaProbeSignature 是「探的是哪个文件」的指纹。
//
// 本地文件用路径 + 大小 + 修改时间；STRM / 云盘没有本地文件，用固化的播放目标，
// 且绝不能用解析后的直链（每次签名都不同，缓存会永远失效）。整体做哈希：
// 既固定长度，也不把路径或 pickcode 再抄一份进数据库。
// mediaProbeSchemaVersion 参与签名：新增探测字段后 bump 一次，旧 payload
// 会在下一次播放时自动重探，而不是一直显示“—”。
const mediaProbeSchemaVersion = "v4"

func mediaProbeSignature(m *model.Media) string {
	if m == nil {
		return ""
	}
	var base string
	if isStrmMediaRow(m) {
		target := strings.TrimSpace(m.STRMURL)
		if target == "" {
			target = strings.TrimSpace(m.Path)
		}
		base = mediaProbeSchemaVersion + "|strm|" + target
	} else if info, err := os.Stat(m.Path); err == nil {
		base = fmt.Sprintf("%s|local|%s|%d|%d", mediaProbeSchemaVersion, m.Path, info.Size(), info.ModTime().Unix())
	} else {
		base = mediaProbeSchemaVersion + "|local|" + m.Path
	}
	sum := sha256.Sum256([]byte(base))
	return hex.EncodeToString(sum[:16])
}

func firstStreamCodec(result *FullProbeResult, kind string) string {
	if result == nil {
		return ""
	}
	for _, stream := range result.Streams {
		if strings.EqualFold(stream.Type, kind) && stream.Codec != "" {
			return stream.Codec
		}
	}
	return ""
}

// firstStreamDimension 取第一路指定类型轨道的宽（width=true）或高。
func firstStreamDimension(result *FullProbeResult, kind string, width bool) int {
	if result == nil {
		return 0
	}
	for _, stream := range result.Streams {
		if !strings.EqualFold(stream.Type, kind) {
			continue
		}
		if width {
			return stream.Width
		}
		return stream.Height
	}
	return 0
}
