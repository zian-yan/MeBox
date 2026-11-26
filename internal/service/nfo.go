// Package service — NFO writer (Kodi / Jellyfin compatibility).
//
// Kodi and Jellyfin index media using sidecar XML files alongside the
// source video. We export a minimal subset that those scrapers consume
// happily:
//
//	movie.mkv    -> movie.nfo            (<movie>...</movie>)
//	tvshow/      -> tvshow.nfo           (<tvshow>...</tvshow>)  [future]
//
// Movie and episode sidecars are generated today; a library-level tvshow.nfo
// exporter can be added later when the UI exposes a series-level export action.
package service

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/config"
	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

// NFOService is the entry point used by the admin "导出 NFO" action.
type NFOService struct {
	cfg  *config.Config
	log  *zap.Logger
	repo *repository.Container
}

// NewNFOService is the constructor.
func NewNFOService(cfg *config.Config, log *zap.Logger, repo *repository.Container) *NFOService {
	return &NFOService{cfg: cfg, log: log, repo: repo}
}

// artifactStore 返回产物写入器；未配置产物目录时返回 nil（退回写媒体目录）。
func (s *NFOService) artifactStore(ctx context.Context) *ArtifactStore {
	if s == nil {
		return nil
	}
	return NewArtifactStore(LoadArtifactSettings(ctx, s.cfg, s.repo), s.log)
}

// movieNFO is the on-disk schema. Tag names match Kodi's expectations.
type movieNFO struct {
	XMLName  xml.Name `xml:"movie"`
	Title    string   `xml:"title"`
	Original string   `xml:"originaltitle,omitempty"`
	Year     int      `xml:"year,omitempty"`
	Plot     string   `xml:"plot,omitempty"`
	Rating   float32  `xml:"rating,omitempty"`
	Poster   string   `xml:"thumb,omitempty"`
	Fanart   string   `xml:"fanart,omitempty"`
	TMDb     int      `xml:"tmdbid,omitempty"`
	// UniqueIDs 让 sidecar 能把 MeBox 自己用的外部 ID 原样带回来。缺了它，
	// 「在线刮削 → 写 NFO → 重扫读 NFO」会丢掉 douban/thetvdb（成人条目借用
	// 这两个字段存番号/provider），同一部片的两条来源就会算出不同的版本键。
	UniqueIDs []nfoUniqueID `xml:"uniqueid,omitempty"`
	Genre     []string      `xml:"genre,omitempty"`
	Country   []string      `xml:"country,omitempty"`
	Language  []string      `xml:"language,omitempty"`
	// Director / Actor 让 Jellyfin、Kodi 直接读 sidecar 就能显示演职员；
	// 同时 MeBox 重新扫描时的 NFO 回退路径也能拿到这些名字。
	Director []string   `xml:"director,omitempty"`
	Actor    []nfoActor `xml:"actor,omitempty"`
}

type episodeNFO struct {
	XMLName   xml.Name `xml:"episodedetails"`
	Title     string   `xml:"title"`
	ShowTitle string   `xml:"showtitle,omitempty"`
	Season    int      `xml:"season"`
	Episode   int      `xml:"episode"`
	Year      int      `xml:"year,omitempty"`
	Plot      string   `xml:"plot,omitempty"`
	Rating    float32  `xml:"rating,omitempty"`
	Poster    string   `xml:"thumb,omitempty"`
	Fanart    string   `xml:"fanart,omitempty"`
	TMDb      int      `xml:"tmdbid,omitempty"`
	Genre     []string `xml:"genre,omitempty"`
	Country   []string `xml:"country,omitempty"`
	Language  []string `xml:"language,omitempty"`
	Director  []string   `xml:"director,omitempty"`
	Actor     []nfoActor `xml:"actor,omitempty"`
}

// ExportOne 导出单条媒体的 NFO。
//
// 默认写入统一产物目录（movies/<标题>/movie.nfo、tv/<剧名>/SxxEyy.nfo），
// 不触碰媒体库目录；只有 scrape.mirror_media_sidecars=true 时才额外镜像到
// 媒体目录（镜像时沿用「更新已有 sidecar 而不是新增」的规则）。
func (s *NFOService) ExportOne(ctx context.Context, mediaID string) (string, error) {
	m, err := s.repo.Media.FindByID(ctx, mediaID)
	if err != nil {
		return "", err
	}
	if m == nil {
		return "", errors.New("media not found")
	}
	if m.Path == "" {
		return "", errors.New("media has empty path")
	}

	credits := loadMediaCredits(ctx, s.repo, m)
	if store := s.artifactStore(ctx); store != nil {
		dst, err := store.WriteNFO(m, credits)
		if err != nil {
			return "", err
		}
		// 默认只写产物目录，媒体库目录保持只读。
		if store.Mirror {
			if mirrorPath, mirrorErr := WriteMediaNFOWithCredits(m, credits); mirrorErr == nil {
				dst = mirrorPath
			}
		}
		s.log.Info("nfo exported", zap.String("media_id", m.ID), zap.String("path", dst))
		return dst, nil
	}
	dst, err := WriteMediaNFOWithCredits(m, credits)
	if err != nil {
		return "", err
	}
	s.log.Info("nfo exported", zap.String("media_id", m.ID), zap.String("path", dst))
	return dst, nil
}

// ExportLibrary loops through every matched movie in a library and writes
// an .nfo for each. Returns (written, error).
func (s *NFOService) ExportLibrary(ctx context.Context, libraryID string) (int, error) {
	type row struct{ ID string }
	var ids []row
	q := s.repo.DB.Table("media").Select("id").Where("scrape_status = ?", "matched")
	if libraryID != "" {
		q = q.Where("library_id = ?", libraryID)
	}
	if err := q.Scan(&ids).Error; err != nil {
		return 0, err
	}
	written := 0
	for _, r := range ids {
		if _, err := s.ExportOne(ctx, r.ID); err == nil {
			written++
		}
	}
	return written, nil
}

func nfoPath(media string) string {
	dir := filepath.Dir(media)
	base := mediaSidecarBase(media)
	if base == "" {
		base = strings.TrimSuffix(filepath.Base(media), filepath.Ext(media))
	}
	return filepath.Join(dir, fmt.Sprintf("%s.nfo", base))
}

func WriteMediaNFO(m *model.Media) (string, error) {
	return WriteMediaNFOWithCredits(m, nil)
}

// WriteMediaNFOWithCredits 与 WriteMediaNFO 相同，但同时把演职员写进 sidecar。
//
// 演职员不是 Emby/Jellyfin 的必需字段，缺省传 nil 即可；刮削流程会传入
// media_credits 里的记录，让「MeBox 刮削 → 第三方媒体库扫描」也能拿到演员。
func WriteMediaNFOWithCredits(m *model.Media, credits []model.MediaCredit) (string, error) {
	if m == nil {
		return "", errors.New("media not found")
	}
	if m.Path == "" {
		return "", errors.New("media has empty path")
	}
	data, err := buildMediaNFOXML(m, credits)
	if err != nil {
		return "", err
	}
	dst := nfoPath(resolveMappedDestinationPath(m.Path))
	if m.SeasonNum <= 0 && m.EpisodeNum <= 0 {
		dst = nfoExportTarget(dst)
	}
	if err := os.WriteFile(dst, data, 0o644); err != nil { // #nosec G306 -- NFO sidecars must remain readable by media players.
		return "", err
	}
	return dst, nil
}

// buildMediaNFOXML 生成电影 / 单集的 NFO 字节（含 XML header）。
// 产物目录与媒体目录两条写入路径共用同一份序列化结果。
func buildMediaNFOXML(m *model.Media, credits []model.MediaCredit) ([]byte, error) {
	if m == nil {
		return nil, errors.New("media not found")
	}

	directors, actors := nfoPeopleFromCredits(credits)
	var doc any
	if m.SeasonNum > 0 || m.EpisodeNum > 0 {
		title := strings.TrimSpace(m.EpisodeTitle)
		if title == "" && m.EpisodeNum > 0 {
			// 兜底标题也要带上小数：S01E11.5 导出成「第 11.5 集」，
			// 否则回写 NFO 后重新入库会把半集写成普通的第 11 集。
			title = fmt.Sprintf("第 %s 集", FormatEpisodeNumber(m.EpisodeNum, m.EpisodeFraction))
		}
		if title == "" {
			title = strings.TrimSpace(m.Title)
		}
		doc = episodeNFO{
			Title:     title,
			ShowTitle: m.Title,
			Season:    m.SeasonNum,
			Episode:   m.EpisodeNum,
			Year:      m.Year,
			Plot:      m.Overview,
			Rating:    m.Rating,
			Poster:    m.PosterURL,
			Fanart:    m.BackdropURL,
			TMDb:      m.TMDbID,
			Genre:     splitNFOList(m.Genres),
			Country:   splitNFOList(m.Countries),
			Language:  splitNFOList(m.Languages),
			Director:  directors,
			Actor:     actors,
		}
	} else {
		title := m.Title
		original := m.OriginalName
		adultCode := normalizeAdultCode(firstText(m.OriginalName, AdultCodeFromMediaPath(m.Path), m.Title))
		if adultCode != "" || m.NSFW {
			if adultCode != "" {
				title = FormatAdultTitle(adultCode, m.Title)
				if original == "" || strings.EqualFold(original, m.Title) {
					original = adultCode
				}
			}
		}
		doc = movieNFO{
			Title:     title,
			Original:  original,
			Year:      m.Year,
			Plot:      m.Overview,
			Rating:    m.Rating,
			Poster:    m.PosterURL,
			Fanart:    m.BackdropURL,
			TMDb:      m.TMDbID,
			UniqueIDs: nfoExternalUniqueIDs(m),
			Genre:     splitNFOList(m.Genres),
			Country:   splitNFOList(m.Countries),
			Language:  splitNFOList(m.Languages),
			Director:  directors,
			Actor:     actors,
		}
	}
	out, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		return nil, err
	}
	return []byte(xml.Header + string(out) + "\n"), nil
}

// tvShowNFO 是剧集级 tvshow.nfo 的结构。Kodi / Jellyfin 都用它承载整剧
// 元数据；单集 NFO 里的 plot 是该集简介，不能拿来当整剧简介。
type tvShowNFO struct {
	XMLName  xml.Name   `xml:"tvshow"`
	Title    string     `xml:"title"`
	Year     int        `xml:"year,omitempty"`
	Plot     string     `xml:"plot,omitempty"`
	Rating   float32    `xml:"rating,omitempty"`
	Poster   string     `xml:"thumb,omitempty"`
	Fanart   string     `xml:"fanart,omitempty"`
	TMDb     int        `xml:"tmdbid,omitempty"`
	Genre    []string   `xml:"genre,omitempty"`
	Country  []string   `xml:"country,omitempty"`
	Language []string   `xml:"language,omitempty"`
	Director []string   `xml:"director,omitempty"`
	Actor    []nfoActor `xml:"actor,omitempty"`
}

// buildSeriesNFOXML 生成整剧 tvshow.nfo：简介取 series_overview（缺失时才
// 退回条目 overview），演职员取整剧级演员表。
func buildSeriesNFOXML(m *model.Media, credits []model.MediaCredit) ([]byte, error) {
	if m == nil {
		return nil, errors.New("media not found")
	}
	directors, actors := nfoPeopleFromCredits(credits)
	plot := strings.TrimSpace(m.SeriesOverview)
	if plot == "" {
		plot = strings.TrimSpace(m.Overview)
	}
	doc := tvShowNFO{
		Title:    m.Title,
		Year:     m.Year,
		Plot:     plot,
		Rating:   m.Rating,
		Poster:   m.PosterURL,
		Fanart:   m.BackdropURL,
		TMDb:     m.TMDbID,
		Genre:    splitNFOList(m.Genres),
		Country:  splitNFOList(m.Countries),
		Language: splitNFOList(m.Languages),
		Director: directors,
		Actor:    actors,
	}
	out, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		return nil, err
	}
	return []byte(xml.Header + string(out) + "\n"), nil
}

// nfoExportTarget picks the file an export should write for a movie.
//
// Besides the canonical "<base>.nfo", the reader (findMovieNFO) also accepts
// movie.nfo and "<dirname>.nfo". Writing the canonical name into a folder that
// already carries one of those left two divergent NFOs for the same movie, and
// because the reader prefers the canonical one the pre-existing file quietly went
// stale. Reuse whichever file the reader would already have picked, in the same
// precedence order, so an export updates the existing sidecar in place.
//
// Episodes are deliberately excluded by the caller: for an episode the
// alternatives are series-level files, and writing episode metadata there would
// corrupt the series identity.
func nfoExportTarget(canonical string) string {
	dir := filepath.Dir(canonical)
	candidates := []string{
		filepath.Base(canonical),
		"movie.nfo",
		filepath.Base(dir) + ".nfo",
	}
	for _, name := range candidates {
		if name == "" || name == "." {
			continue
		}
		candidate := filepath.Join(dir, name)
		if candidate == canonical {
			continue
		}
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			return candidate
		}
	}
	return canonical
}

// nfoMaxActors 限制写入 sidecar 的演员数量。整剧演员表会随每一集的 NFO
// 重复写一次，只保留前 N 位（Kodi/Jellyfin 详情页首屏展示的量级）。
const nfoMaxActors = 40

// nfoPeopleFromCredits 把持久化的演职员转换为 NFO 的 director/actor 标签。
func nfoPeopleFromCredits(credits []model.MediaCredit) ([]string, []nfoActor) {
	if len(credits) == 0 {
		return nil, nil
	}
	directors := make([]string, 0, 4)
	directorSeen := map[string]struct{}{}
	actorSeen := map[string]struct{}{}
	actors := make([]nfoActor, 0, len(credits))
	for _, credit := range credits {
		name := strings.TrimSpace(credit.Name)
		if name == "" {
			continue
		}
		switch strings.ToLower(strings.TrimSpace(credit.Type)) {
		case "director":
			key := strings.ToLower(name)
			if _, ok := directorSeen[key]; ok {
				continue
			}
			directorSeen[key] = struct{}{}
			directors = append(directors, name)
		case "actor":
			if len(actors) >= nfoMaxActors {
				continue
			}
			role := strings.TrimSpace(credit.Role)
			key := strings.ToLower(name) + "\x00" + strings.ToLower(role)
			if _, ok := actorSeen[key]; ok {
				continue
			}
			actorSeen[key] = struct{}{}
			actors = append(actors, nfoActor{
				Name:  name,
				Role:  role,
				Thumb: strings.TrimSpace(credit.ImageURL),
			})
		}
	}
	return directors, actors
}

func splitNFOList(value string) []string {
	parts := strings.Split(value, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

// nfoExternalUniqueIDs 把 MeBox 使用的外部 ID 写进 sidecar，供自己重扫时读回
// （metadataFromDoc 会按 type 还原成 bangumi/douban/thetvdb 字段）。
// TMDb 走 <tmdbid>，单集 NFO 不写唯一 ID：单集 ID 属于单集，写进整剧身份会把
// 同一部剧拆成多张卡（见 mergeEpisodeMetadata 的约束说明）。
func nfoExternalUniqueIDs(m *model.Media) []nfoUniqueID {
	if m == nil {
		return nil
	}
	out := make([]nfoUniqueID, 0, 3)
	if m.BangumiID > 0 {
		out = append(out, nfoUniqueID{Type: "bangumi", Value: strconv.Itoa(m.BangumiID)})
	}
	if id := strings.TrimSpace(m.DoubanID); id != "" {
		out = append(out, nfoUniqueID{Type: "douban", Value: id})
	}
	if id := strings.TrimSpace(m.TheTVDBID); id != "" {
		out = append(out, nfoUniqueID{Type: "thetvdb", Value: id})
	}
	if len(out) == 0 {
		return nil
	}
	return out
}
