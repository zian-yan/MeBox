package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/config"
	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

// 刮削产物（artifact）统一存储。
//
// 背景：早期实现把 NFO / 海报 / 剧照写进媒体文件所在目录。对 STRM 目录、
// 网盘挂载、只读媒体库来说，这些写入要么失败，要么把无意义的 sidecar 同步
// 回云端。现在所有刮削产物集中到一个独立目录，媒体库目录只读。
//
// 目录结构（<root> 由 scrape.artifact_dir 指定）：
//
//	<root>/
//	  movies/<标题 (年份)> [<id8>]/
//	    movie.nfo
//	    poster.jpg
//	    backdrop.jpg
//	  tv/<剧名 (年份)> [<seriesKey8>]/
//	    tvshow.nfo              整剧元数据（含 series_overview）
//	    poster.jpg
//	    backdrop.jpg
//	    S01E01.nfo              单集元数据（含该集简介）
//	    S01E01-thumb.jpg        单集剧照
//	  people/<person_id>/
//	    profile.jpg             演员头像
//	    person.json             演员姓名/简介/生日/出生地等
//
// 媒体库目录默认完全不被写入；scrape.mirror_media_sidecars=true 时才额外
// 镜像一份 sidecar，供 Jellyfin / Kodi 直接扫描目录的场景使用。
const (
	// ArtifactDirSettingKey 是产物根目录的运行时设置键。
	ArtifactDirSettingKey = "scrape.artifact_dir"
	// MirrorMediaSidecarsSettingKey 控制是否额外把 sidecar 镜像进媒体目录。
	MirrorMediaSidecarsSettingKey = "scrape.mirror_media_sidecars"

	artifactMoviesDir = "movies"
	artifactTVsDir    = "tv"
	artifactPeopleDir = "people"
	artifactMaxSlug   = 72
)

// ArtifactSettings 是当前生效的产物目录配置。
type ArtifactSettings struct {
	Root   string
	Mirror bool
}

// LoadArtifactSettings 解析产物目录。优先级：运行配置（已由设置项热更新）
// → 设置表兜底 → 空（表示不启用产物目录，调用方退回旧行为）。
func LoadArtifactSettings(ctx context.Context, cfg *config.Config, repos *repository.Container) ArtifactSettings {
	out := ArtifactSettings{}
	dataDir := ""
	if cfg != nil {
		config.RuntimeMu.RLock()
		out.Root = strings.TrimSpace(cfg.Scrape.ArtifactDir)
		out.Mirror = cfg.Scrape.MirrorMediaSidecars
		dataDir = strings.TrimSpace(cfg.App.DataDir)
		config.RuntimeMu.RUnlock()
	}
	if repos != nil && repos.Setting != nil {
		if strings.TrimSpace(out.Root) == "" {
			if value, err := repos.Setting.Get(ctx, ArtifactDirSettingKey); err == nil {
				out.Root = strings.TrimSpace(value)
			}
		}
		if value, err := repos.Setting.Get(ctx, MirrorMediaSidecarsSettingKey); err == nil && strings.TrimSpace(value) != "" {
			out.Mirror = parseBoolSetting(value, out.Mirror)
		}
	}
	if strings.TrimSpace(out.Root) == "" && dataDir != "" {
		// 配置未显式指定时落在数据目录下；DataDir 为空（单元测试常直接构造
		// config.Config）则不启用，避免向进程工作目录写文件。
		out.Root = filepath.Join(dataDir, "artifacts")
	}
	if root := strings.TrimSpace(out.Root); root != "" {
		out.Root = sanitizeLocalPath(root)
	}
	return out
}

// ArtifactStore 提供产物路径计算与写入。所有路径都在 Root 之内。
type ArtifactStore struct {
	Root   string
	Mirror bool
	log    *zap.Logger
}

// NewArtifactStore 在未配置产物目录时返回 nil。
func NewArtifactStore(settings ArtifactSettings, log *zap.Logger) *ArtifactStore {
	root := strings.TrimSpace(settings.Root)
	if root == "" {
		return nil
	}
	return &ArtifactStore{Root: root, Mirror: settings.Mirror, log: log}
}

func (s *ScraperService) artifactStore(ctx context.Context) *ArtifactStore {
	if s == nil {
		return nil
	}
	return NewArtifactStore(LoadArtifactSettings(ctx, s.cfg, s.repo), s.log)
}

// MediaDir 返回一条媒体（电影或单集）的产物目录。
func (a *ArtifactStore) MediaDir(m *model.Media) string {
	if a == nil || m == nil {
		return ""
	}
	if m.SeasonNum > 0 || m.EpisodeNum > 0 {
		slug := artifactSlug(m.Title, m.Year, artifactSeriesKey(m))
		return sanitizeLocalPath(filepath.Join(a.Root, artifactTVsDir, slug))
	}
	slug := artifactSlug(m.Title, m.Year, m.ID)
	return sanitizeLocalPath(filepath.Join(a.Root, artifactMoviesDir, slug))
}

// NFOPath 返回该媒体 NFO 的目标路径（电影 movie.nfo，单集 SxxEyy.nfo）。
func (a *ArtifactStore) NFOPath(m *model.Media) string {
	dir := a.MediaDir(m)
	if dir == "" {
		return ""
	}
	if m.SeasonNum > 0 || m.EpisodeNum > 0 {
		return filepath.Join(dir, episodeArtifactStem(m)+".nfo")
	}
	return filepath.Join(dir, "movie.nfo")
}

// SeriesNFOPath 返回剧集整剧 NFO 的路径（单集才有意义）。
func (a *ArtifactStore) SeriesNFOPath(m *model.Media) string {
	dir := a.MediaDir(m)
	if dir == "" {
		return ""
	}
	return filepath.Join(dir, "tvshow.nfo")
}

// PersonDir 返回演员产物目录。
func (a *ArtifactStore) PersonDir(personID string) string {
	if a == nil {
		return ""
	}
	personID = strings.TrimSpace(personID)
	if personID == "" {
		return ""
	}
	return sanitizeLocalPath(filepath.Join(a.Root, artifactPeopleDir, sanitizeArtifactSegment(personID)))
}

// WriteNFO 把元数据写到产物目录：电影写 movie.nfo，单集写 SxxEyy.nfo 并
// 同步刷新整剧 tvshow.nfo。
func (a *ArtifactStore) WriteNFO(m *model.Media, credits []model.MediaCredit) (string, error) {
	if a == nil || m == nil {
		return "", errors.New("artifact store unavailable")
	}
	dst := a.NFOPath(m)
	if dst == "" {
		return "", errors.New("artifact nfo path unavailable")
	}
	if (m.SeasonNum > 0 || m.EpisodeNum > 0) && strings.TrimSpace(m.Title) != "" {
		if data, err := buildSeriesNFOXML(m, credits); err == nil {
			seriesPath := a.SeriesNFOPath(m)
			if err := writeArtifactFile(seriesPath, data); err != nil && a.log != nil {
				a.log.Debug("write series nfo artifact failed", zap.String("path", seriesPath), zap.Error(err))
			}
		}
	}
	data, err := buildMediaNFOXML(m, credits)
	if err != nil {
		return "", err
	}
	if err := writeArtifactFile(dst, data); err != nil {
		return "", err
	}
	return dst, nil
}

// WritePersonMeta 把演员数据写成 person.json（姓名、简介、生日、出生地等）。
func (a *ArtifactStore) WritePersonMeta(credit model.MediaCredit) (string, error) {
	dir := a.PersonDir(credit.PersonID)
	if dir == "" {
		return "", errors.New("artifact person dir unavailable")
	}
	meta := artifactPersonMeta{
		PersonID:     credit.PersonID,
		Name:         credit.Name,
		Type:         credit.Type,
		Role:         credit.Role,
		Biography:    credit.Biography,
		Birthday:     credit.Birthday,
		Deathday:     credit.Deathday,
		PlaceOfBirth: credit.PlaceOfBirth,
		ProfilePath:  credit.ProfilePath,
		SourceImageURL: credit.ImageURL,
		Source:       credit.Source,
		UpdatedAt:    time.Now().UTC().Format(time.RFC3339),
	}
	data, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return "", err
	}
	dst := filepath.Join(dir, "person.json")
	if err := writeArtifactFile(dst, append(data, '\n')); err != nil {
		return "", err
	}
	return dst, nil
}

type artifactPersonMeta struct {
	PersonID       string `json:"person_id"`
	Name           string `json:"name"`
	Type           string `json:"type,omitempty"`
	Role           string `json:"role,omitempty"`
	Biography      string `json:"biography,omitempty"`
	Birthday       string `json:"birthday,omitempty"`
	Deathday       string `json:"deathday,omitempty"`
	PlaceOfBirth   string `json:"place_of_birth,omitempty"`
	ProfilePath    string `json:"profile_path,omitempty"`
	SourceImageURL string `json:"source_image_url,omitempty"`
	Source         string `json:"source,omitempty"`
	UpdatedAt      string `json:"updated_at"`
}

// persistPersonArtifacts 落盘演员数据与头像。
//
// 只处理演员表前 tmdbPersonBiographyMax 位（与简介补全同批），避免一次刮削
// 下载上百张图片拖慢队列。头像走图片代理，已有相同字节时不会重写。
func (s *ScraperService) persistPersonArtifacts(ctx context.Context, credits []model.MediaCredit) {
	if s == nil || s.images == nil || len(credits) == 0 {
		return
	}
	// 该方法由刮削流程以 goroutine 触发，父 context 可能已结束：产物落盘
	// 不应因此被取消，用独立超时控制。
	base := context.WithoutCancel(ctx)
	store := s.artifactStore(base)
	if store == nil {
		return
	}
	limit := len(credits)
	if limit > tmdbPersonBiographyMax {
		limit = tmdbPersonBiographyMax
	}
	personCtx, cancel := context.WithTimeout(base, 15*time.Second)
	defer cancel()

	var wg sync.WaitGroup
	sem := make(chan struct{}, 4)
	for i := 0; i < limit; i++ {
		credit := credits[i]
		if strings.TrimSpace(credit.PersonID) == "" {
			continue
		}
		if _, err := store.WritePersonMeta(credit); err != nil && s.log != nil {
			s.log.Debug("write person meta failed", zap.String("person_id", credit.PersonID), zap.Error(err))
		}
		imageURL := strings.TrimSpace(credit.ImageURL)
		if imageURL == "" && strings.TrimSpace(credit.ProfilePath) != "" && s.tmdb != nil {
			imageURL = s.tmdb.ProfileImageURL(credit.ProfilePath)
		}
		if imageURL == "" {
			continue
		}
		dir := store.PersonDir(credit.PersonID)
		if dir == "" {
			continue
		}
		wg.Add(1)
		sem <- struct{}{}
		go func(dir, imageURL string) {
			defer wg.Done()
			defer func() { <-sem }()
			s.downloadArtworkToPathWithOptions(personCtx, dir, "profile", imageURL, false, "")
		}(dir, imageURL)
	}
	wg.Wait()
}

// ArtifactPersonImageFile 返回已落盘的演员头像绝对路径。
func ArtifactPersonImageFile(root, personID string) (string, bool) {
	root = strings.TrimSpace(root)
	personID = strings.TrimSpace(personID)
	if root == "" || personID == "" {
		return "", false
	}
	dir := sanitizeLocalPath(filepath.Join(root, artifactPeopleDir, sanitizeArtifactSegment(personID)))
	for _, ext := range []string{".jpg", ".jpeg", ".png", ".webp", ".img"} {
		path := filepath.Join(dir, "profile"+ext)
		if info, err := os.Stat(path); err == nil && !info.IsDir() && info.Size() > 0 {
			return path, true
		}
	}
	return "", false
}

// artifactPersonImageFor 解析演员 ID / 姓名对应的本地头像。
func artifactPersonImageFor(ctx context.Context, cfg *config.Config, repos *repository.Container, idOrName string) (string, bool) {
	root := LoadArtifactSettings(ctx, cfg, repos).Root
	if root == "" || strings.TrimSpace(idOrName) == "" {
		return "", false
	}
	if path, ok := ArtifactPersonImageFile(root, idOrName); ok {
		return path, true
	}
	if repos == nil || repos.MediaCredit == nil {
		return "", false
	}
	credit, err := repos.MediaCredit.FindPerson(ctx, idOrName)
	if err != nil || credit == nil || credit.PersonID == idOrName {
		return "", false
	}
	return ArtifactPersonImageFile(root, credit.PersonID)
}

// mediaArtifactRoot 供 MediaService / EmbyService 计算产物根目录。
func mediaArtifactRoot(ctx context.Context, cfg *config.Config, repos *repository.Container) string {
	return LoadArtifactSettings(ctx, cfg, repos).Root
}

func artifactSeriesKey(m *model.Media) string {
	if m == nil {
		return ""
	}
	// TMDb ID 优先：同一部剧的所有分集（含多季）共用同一个产物目录，
	// 不受虚拟分组的 series_id 差异影响。
	if m.TMDbID > 0 {
		return fmt.Sprintf("tmdb-%d", m.TMDbID)
	}
	if key := strings.TrimSpace(m.SeriesID); key != "" {
		return key
	}
	return strings.TrimSpace(m.LibraryID)
}

func episodeArtifactStem(m *model.Media) string {
	if m == nil {
		return "S00E00"
	}
	season := m.SeasonNum
	if season < 0 {
		season = 0
	}
	episode := FormatEpisodeNumber(m.EpisodeNum, m.EpisodeFraction)
	if strings.TrimSpace(episode) == "" {
		episode = "0"
	}
	if len(episode) == 1 {
		episode = "0" + episode
	}
	return fmt.Sprintf("S%02dE%s", season, episode)
}

// artifactSlug 生成可读且唯一的目录名：<标题> (<年份>) [<key 摘要>]。
func artifactSlug(title string, year int, key string) string {
	slug := sanitizeArtifactSegment(title)
	if slug == "" {
		slug = "untitled"
	}
	if year > 0 {
		slug = fmt.Sprintf("%s (%d)", slug, year)
	}
	if suffix := artifactKeySuffix(key); suffix != "" {
		slug = slug + " [" + suffix + "]"
	}
	return slug
}

func sanitizeArtifactSegment(value string) string {
	value = sanitizeFilename(strings.TrimSpace(value))
	value = strings.TrimSpace(value)
	if value == "" || value == "." || value == ".." {
		return ""
	}
	runes := []rune(value)
	if len(runes) > artifactMaxSlug {
		value = strings.TrimRight(string(runes[:artifactMaxSlug]), ". ")
	}
	if isWindowsReservedName(value) {
		value = "_" + value
	}
	return value
}

func artifactKeySuffix(key string) string {
	key = strings.TrimSpace(key)
	if key == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(key))
	return hex.EncodeToString(sum[:4])
}

// writeArtifactFile 原子写产物文件：先写临时文件再替换，避免读到半截 NFO。
func writeArtifactFile(path string, data []byte) error {
	if strings.TrimSpace(path) == "" || len(data) == 0 {
		return errors.New("empty artifact file")
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(dir, ".art-*.tmp")
	if err != nil {
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmp.Name())
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmp.Name())
		return err
	}
	_ = os.Remove(path)
	if err := os.Rename(tmp.Name(), path); err != nil {
		_ = os.Remove(tmp.Name())
		return err
	}
	return nil
}
