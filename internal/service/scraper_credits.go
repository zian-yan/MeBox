package service

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

// 演职员刮削规则：
//
//	数据源   TMDb /{movie|tv}/{id}/credits（剧集用 aggregate_credits）+ /person/{id}
//	归属键   movie → tmdb:movie:{id}，剧集 → tmdb:tv:{id}
//	         没有 TMDb 身份的条目（MetaTube / 本地 NFO）退化为 media:{media_id}
//	写入策略 以「归属键」为单位整体替换，一部剧只有一份演员表
//
// 剧集使用整剧级 aggregate_credits 而不是逐集 credits：Emby/Jellyfin 的
// Series/Season 详情页展示的本来就是整剧演员表，逐集存一份既放大数据库
// （80 人 × 100 集），也会让同一演员在不同分集里出现不同的排序。
const (
	creditSourceTMDb     = "tmdb"
	creditSourceMetaTube = "metatube"
	creditSourceProvider = "provider"

	// tmdbCreditTimeout 是单次演职员（含简介补全）抓取的总预算。
	tmdbCreditTimeout = 25 * time.Second
	// tmdbPersonBiographyMax 限制单份演员表补全简介的人数。简介是每人一次
	// 额外请求，按 cast 顺序取前 N 位即可覆盖详情页首屏；其余人物保留
	// 姓名/角色/头像，简介留待下次刮削或人物详情接口按需补全。
	tmdbPersonBiographyMax = 24
	tmdbPersonWorkers      = 4
	// tmdbCreditsRefreshWindow 是强制重刮时同一份整剧演员表的最小刷新间隔。
	tmdbCreditsRefreshWindow = 10 * time.Minute
)

// tmdbCreditsOwnerKey 返回 TMDb 演职员集合的归属键。
func tmdbCreditsOwnerKey(mediaType string, tmdbID int) string {
	mediaType = strings.ToLower(strings.TrimSpace(mediaType))
	if mediaType != "tv" {
		mediaType = "movie"
	}
	return creditSourceTMDb + ":" + mediaType + ":" + strconv.Itoa(tmdbID)
}

// mediaCreditsOwnerKey 返回按单条媒体隔离的归属键（无 TMDb 身份时使用）。
func mediaCreditsOwnerKey(mediaID string) string {
	return "media:" + strings.TrimSpace(mediaID)
}

// mediaCreditMediaType 判断媒体应按电影还是剧集抓取演职员。
func mediaCreditMediaType(m *model.Media) string {
	if m == nil {
		return "movie"
	}
	if m.SeasonNum > 0 || m.EpisodeNum > 0 {
		return "tv"
	}
	return "movie"
}

// creditOwnerKeysForMedia 返回读取演职员时依次尝试的归属键。
//
// 先按 TMDb 归属键（整剧共享），再退回按媒体行归属键（MetaTube 等）。顺序
// 固定，调用方取第一个非空结果。
func creditOwnerKeysForMedia(m *model.Media) []string {
	if m == nil {
		return nil
	}
	keys := make([]string, 0, 2)
	if m.TMDbID > 0 {
		keys = append(keys, tmdbCreditsOwnerKey(mediaCreditMediaType(m), m.TMDbID))
	}
	if strings.TrimSpace(m.ID) != "" {
		keys = append(keys, mediaCreditsOwnerKey(m.ID))
	}
	return keys
}

// persistTMDbCredits 抓取并落库一份 TMDb 演职员集合。
//
// force=false 时如果归属键下已有记录就直接跳过：整剧刮削会逐集调用本方法，
// 只有第一集真正请求 TMDb，其余集只做一次 COUNT 查询。
func (s *ScraperService) persistTMDbCredits(ctx context.Context, m *model.Media, tmdbID int, mediaType string, force bool) {
	if s == nil || s.repo == nil || s.repo.MediaCredit == nil || s.tmdb == nil || !s.tmdb.Enabled() || m == nil || tmdbID <= 0 {
		return
	}
	ownerKey := tmdbCreditsOwnerKey(mediaType, tmdbID)
	if !force {
		if count, err := s.repo.MediaCredit.CountByOwner(ctx, ownerKey); err == nil && count > 0 {
			return
		}
	} else if updated, ok, err := s.repo.MediaCredit.LastUpdatedAt(ctx, ownerKey); err == nil && ok && time.Since(updated) < tmdbCreditsRefreshWindow {
		// 整剧「强制重新刮削」会逐集调用本方法：同一份整剧演员表在短时间内
		// 只刷新一次，避免 N 集 × (80 演职员 + 24 人物详情) 的重复请求。
		return
	}
	// 并发刮削（队列 worker=2、整剧多集）折叠成一次上游请求。
	if _, err, _ := s.creditsFlight.Do(ownerKey, func() (any, error) {
		if !force {
			if count, err := s.repo.MediaCredit.CountByOwner(ctx, ownerKey); err == nil && count > 0 {
				return nil, nil
			}
		}
		return nil, s.fetchAndSaveTMDbCredits(ctx, m, tmdbID, mediaType, ownerKey)
	}); err != nil && s.log != nil {
		s.log.Warn("save tmdb credits failed",
			zap.String("media_id", m.ID),
			zap.Int("tmdb_id", tmdbID),
			zap.String("type", mediaType),
			zap.Error(err))
	}
}

func (s *ScraperService) fetchAndSaveTMDbCredits(ctx context.Context, m *model.Media, tmdbID int, mediaType, ownerKey string) error {
	fetchCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), tmdbCreditTimeout)
	defer cancel()

	people, err := s.tmdb.GetPeople(fetchCtx, tmdbID, mediaType)
	if err != nil {
		return err
	}
	if len(people) == 0 {
		return nil
	}
	credits := make([]model.MediaCredit, 0, len(people))
	for i, person := range people {
		credit := mediaCreditFromPersonMap(person, i, m.ID)
		if credit.Name == "" || credit.PersonID == "" {
			continue
		}
		credits = append(credits, credit)
	}
	if len(credits) == 0 {
		return nil
	}
	s.enrichCreditBiographies(fetchCtx, credits)
	// 头像直链在简介补全之后再生成：简介接口可能补上 credit 原本缺失的
	// profile_path。落库直链让 Web / NFO / /Persons 都不必再算一次 CDN 地址。
	for i := range credits {
		if strings.TrimSpace(credits[i].ImageURL) != "" {
			continue
		}
		if raw := s.tmdb.ProfileImageURL(credits[i].ProfilePath); raw != "" {
			credits[i].ImageURL = raw
		}
	}
	if err := s.repo.MediaCredit.ReplaceOwner(ctx, ownerKey, credits); err != nil {
		return err
	}
	// 演员头像与人物数据同样属于刮削产物，统一落到产物目录。异步执行：
	// 图片下载失败或缓慢不能拖住整剧刮削队列。
	go s.persistPersonArtifacts(ctx, credits)
	return nil
}

// loadMediaCredits 按归属键优先级读取一条媒体的演职员集合。
//
// 读取顺序与写入一致：TMDb 归属键（整剧共享）优先，其次按媒体行归属键。
func loadMediaCredits(ctx context.Context, repo *repository.Container, m *model.Media) []model.MediaCredit {
	if repo == nil || repo.MediaCredit == nil || m == nil {
		return nil
	}
	for _, key := range creditOwnerKeysForMedia(m) {
		rows, err := repo.MediaCredit.ListByOwner(ctx, key)
		if err != nil || len(rows) == 0 {
			continue
		}
		return rows
	}
	return nil
}

// loadMediaCreditsBatch 批量读取（列表/详情页一次请求只查一次数据库）。
func loadMediaCreditsBatch(ctx context.Context, repo *repository.Container, rows []model.Media) map[string][]model.MediaCredit {
	out := map[string][]model.MediaCredit{}
	if repo == nil || repo.MediaCredit == nil || len(rows) == 0 {
		return out
	}
	keys := make([]string, 0, len(rows))
	for i := range rows {
		keys = append(keys, creditOwnerKeysForMedia(&rows[i])...)
	}
	found, err := repo.MediaCredit.ListByOwners(ctx, keys)
	if err != nil {
		return out
	}
	for i := range rows {
		for _, key := range creditOwnerKeysForMedia(&rows[i]) {
			if credits := found[key]; len(credits) > 0 {
				out[rows[i].ID] = credits
				break
			}
		}
	}
	return out
}

// persistMatchPeople 落库 provider 自带的人员列表（MetaTube 等）。TMDb 路径
// 由 persistTMDbCredits 负责，这里只在没有 TMDb 身份时接管。
func (s *ScraperService) persistMatchPeople(ctx context.Context, m *model.Media, match *Match) {
	if s == nil || s.repo == nil || s.repo.MediaCredit == nil || m == nil || match == nil || match.TMDbID > 0 || len(match.People) == 0 {
		return
	}
	ownerKey := mediaCreditsOwnerKey(m.ID)
	if strings.TrimSpace(m.ID) == "" {
		return
	}
	source := creditSourceProvider
	if match.NSFW {
		source = creditSourceMetaTube
	}
	credits := make([]model.MediaCredit, 0, len(match.People))
	for i, person := range match.People {
		credit := mediaCreditFromPersonMap(person, i, m.ID)
		if credit.Name == "" || credit.PersonID == "" {
			continue
		}
		if credit.Source != creditSourceTMDb {
			credit.Source = source
		}
		credits = append(credits, credit)
	}
	if len(credits) == 0 {
		return
	}
	if err := s.repo.MediaCredit.ReplaceOwner(ctx, ownerKey, credits); err != nil && s.log != nil {
		s.log.Warn("save provider credits failed", zap.String("media_id", m.ID), zap.Error(err))
	}
}

// mediaCreditFromPersonMap 把 provider 的 map 形式人物转换为持久化结构。
// 字段映射与 Emby BaseItemPerson 对齐：Id→person_id、Name、Role、Type、
// PrimaryImageTag→profile_path。
func mediaCreditFromPersonMap(person map[string]any, order int, mediaID string) model.MediaCredit {
	personID := personMapString(person, "Id")
	credit := model.MediaCredit{
		PersonID:    personID,
		Name:        personMapString(person, "Name"),
		Type:        personMapString(person, "Type"),
		Role:        personMapString(person, "Role"),
		ProfilePath: tmdbProfilePathFromTag(personMapString(person, "PrimaryImageTag")),
		MediaID:     mediaID,
		Source:      creditSourceTMDb,
		SortOrder:   order,
	}
	if credit.Type == "" {
		credit.Type = "Actor"
	}
	if pid, ok := parseTMDbPersonID(personID); ok {
		credit.SourcePersonID = pid
	}
	if strings.TrimSpace(credit.ProfilePath) == "" && credit.SourcePersonID <= 0 {
		// 非 TMDb 人物（MetaTube/NFO 的哈希 ID），只能依赖直连地址。
		credit.Source = creditSourceProvider
	}
	return credit
}

func personMapString(person map[string]any, key string) string {
	if person == nil {
		return ""
	}
	value, ok := person[key]
	if !ok || value == nil {
		return ""
	}
	return strings.TrimSpace(fmt.Sprint(value))
}

// enrichCreditBiographies 补全人物简介。
//
// 先查数据库里已有的全局简介（同一演员在多部作品间复用），只对缺失的人
// 请求 /person/{id}；请求本身有并发上限与整体预算，超时后保留已有字段，
// 不阻塞本次刮削落库。
func (s *ScraperService) enrichCreditBiographies(ctx context.Context, credits []model.MediaCredit) {
	if len(credits) == 0 {
		return
	}
	personIDs := make([]string, 0, len(credits))
	for i := range credits {
		if credits[i].SourcePersonID > 0 {
			personIDs = append(personIDs, credits[i].PersonID)
		}
	}
	if len(personIDs) > 0 {
		if existing, err := s.repo.MediaCredit.PersonProfiles(ctx, personIDs); err == nil {
			for i := range credits {
				profile, ok := existing[credits[i].PersonID]
				if !ok {
					continue
				}
				applyCreditProfile(&credits[i], profile.Biography, profile.Birthday, profile.Deathday, profile.PlaceOfBirth, profile.ProfilePath)
			}
		} else if s.log != nil {
			s.log.Debug("load cached person profiles failed", zap.Error(err))
		}
	}

	pending := make([]int, 0, len(credits))
	for i := range credits {
		if credits[i].SourcePersonID <= 0 || credits[i].Biography != "" {
			continue
		}
		pending = append(pending, i)
	}
	if len(pending) == 0 {
		return
	}
	if len(pending) > tmdbPersonBiographyMax {
		pending = pending[:tmdbPersonBiographyMax]
	}

	var wg sync.WaitGroup
	indexCh := make(chan int)
	for worker := 0; worker < tmdbPersonWorkers; worker++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range indexCh {
				profile, err := s.tmdb.GetPersonDetails(ctx, credits[idx].SourcePersonID)
				if err != nil || profile == nil {
					continue
				}
				applyCreditProfile(&credits[idx], profile.Biography, profile.Birthday, profile.Deathday, profile.PlaceOfBirth, profile.ProfilePath)
			}
		}()
	}
sendLoop:
	for _, idx := range pending {
		select {
		case <-ctx.Done():
			break sendLoop
		case indexCh <- idx:
		}
	}
	close(indexCh)
	wg.Wait()
}

func applyCreditProfile(credit *model.MediaCredit, biography, birthday, deathday, placeOfBirth, profilePath string) {
	if credit == nil {
		return
	}
	if strings.TrimSpace(credit.Biography) == "" {
		credit.Biography = strings.TrimSpace(biography)
	}
	if strings.TrimSpace(credit.Birthday) == "" {
		credit.Birthday = strings.TrimSpace(birthday)
	}
	if strings.TrimSpace(credit.Deathday) == "" {
		credit.Deathday = strings.TrimSpace(deathday)
	}
	if strings.TrimSpace(credit.PlaceOfBirth) == "" {
		credit.PlaceOfBirth = strings.TrimSpace(placeOfBirth)
	}
	if strings.TrimSpace(credit.ProfilePath) == "" {
		credit.ProfilePath = strings.TrimSpace(profilePath)
	}
}
