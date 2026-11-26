package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/truewhile/MeBox/internal/model"
)

type MediaMetadataUpdate struct {
	Title        *string `json:"title"`
	OriginalName *string `json:"original_name"`
	Overview     *string `json:"overview"`
	// SeriesOverview 是整剧简介。剧集批量编辑只写它，不碰逐集 overview，
	// 否则整剧编辑会把每一集的独立简介覆盖掉。
	SeriesOverview *string `json:"series_overview"`
	PosterURL    *string  `json:"poster_url"`
	BackdropURL  *string  `json:"backdrop_url"`
	Year         *int     `json:"year"`
	ReleaseDate  *string  `json:"release_date"`
	Rating       *float32 `json:"rating"`
	SeasonNum    *int     `json:"season_num"`
	EpisodeNum   *int     `json:"episode_num"`
	// EpisodeFraction 是集号的小数部分（11.5 的 0.5）。单独提供是为了让编辑
	// 「集」时不会把半集写成整数集号，也不会把整集写成小数。
	EpisodeFraction *float64 `json:"episode_fraction"`
	TMDbID          *int     `json:"tmdb_id"`
	BangumiID    *int     `json:"bangumi_id"`
	DoubanID     *string  `json:"douban_id"`
	TheTVDBID    *string  `json:"thetvdb_id"`
	Languages    *string  `json:"languages"`
	Countries    *string  `json:"countries"`
	Genres       *string  `json:"genres"`
	NSFW         *bool    `json:"nsfw"`
	// MetadataLocked replaces the locked-field list when present; LockData
	// mirrors Jellyfin's LockData. Fields edited by this request are locked
	// automatically so a later additive refresh cannot undo manual edits.
	MetadataLocked *[]string `json:"metadata_locked"`
	LockData       *bool     `json:"lock_data"`
}

func (s *MediaService) UpdateMetadata(ctx context.Context, id string, req MediaMetadataUpdate) (*model.Media, error) {
	if s == nil || s.repo == nil || s.repo.DB == nil {
		return nil, errors.New("media service unavailable")
	}
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, errors.New("media id required")
	}
	existing, err := s.repo.Media.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, errors.New("media not found")
	}
	updates := map[string]any{"scrape_status": "matched"}
	changed := make([]string, 0, 8)
	if req.Title != nil {
		title := strings.TrimSpace(*req.Title)
		if title == "" {
			return nil, errors.New("title required")
		}
		updates["title"] = title
		changed = append(changed, metadataFieldTitle)
	}
	if req.OriginalName != nil {
		updates["original_name"] = strings.TrimSpace(*req.OriginalName)
		changed = append(changed, metadataFieldOriginalName)
	}
	if req.Overview != nil {
		updates["overview"] = strings.TrimSpace(*req.Overview)
		changed = append(changed, metadataFieldOverview)
	}
	if req.SeriesOverview != nil {
		updates["series_overview"] = strings.TrimSpace(*req.SeriesOverview)
		changed = append(changed, metadataFieldSeriesPlot)
	}
	if req.PosterURL != nil {
		updates["poster_url"] = strings.TrimSpace(*req.PosterURL)
		changed = append(changed, metadataFieldPoster)
	}
	if req.BackdropURL != nil {
		updates["backdrop_url"] = strings.TrimSpace(*req.BackdropURL)
		changed = append(changed, metadataFieldBackdrop)
	}
	if req.Year != nil {
		updates["year"] = clampNonNegativeInt(*req.Year)
		changed = append(changed, metadataFieldYear)
	}
	if req.ReleaseDate != nil {
		updates["release_date"] = normalizeReleaseDate(*req.ReleaseDate)
		changed = append(changed, metadataFieldReleaseDate)
	}
	if req.Rating != nil {
		updates["rating"] = clampRating(*req.Rating)
		changed = append(changed, metadataFieldRating)
	}
	if req.SeasonNum != nil {
		updates["season_num"] = clampNonNegativeInt(*req.SeasonNum)
		changed = append(changed, metadataFieldSeasonNum)
	}
	if req.EpisodeNum != nil {
		updates["episode_num"] = clampNonNegativeInt(*req.EpisodeNum)
		changed = append(changed, metadataFieldEpisodeNum)
	}
	if req.EpisodeFraction != nil {
		updates["episode_fraction"] = clampEpisodeFraction(*req.EpisodeFraction)
	}
	if req.TMDbID != nil {
		updates["tm_db_id"] = clampNonNegativeInt(*req.TMDbID)
		changed = append(changed, metadataFieldTMDbID)
	}
	if req.BangumiID != nil {
		updates["bangumi_id"] = clampNonNegativeInt(*req.BangumiID)
		changed = append(changed, metadataFieldBangumiID)
	}
	if req.DoubanID != nil {
		updates["douban_id"] = strings.TrimSpace(*req.DoubanID)
		changed = append(changed, metadataFieldDoubanID)
	}
	if req.TheTVDBID != nil {
		updates["thetvdb_id"] = strings.TrimSpace(*req.TheTVDBID)
		changed = append(changed, metadataFieldTheTVDBID)
	}
	if req.Languages != nil {
		updates["languages"] = normalizeMetadataCSV(*req.Languages)
		changed = append(changed, metadataFieldLanguages)
	}
	if req.Countries != nil {
		updates["countries"] = normalizeMetadataCSV(*req.Countries)
		changed = append(changed, metadataFieldCountries)
	}
	if req.Genres != nil {
		updates["genres"] = normalizeMetadataCSV(*req.Genres)
		changed = append(changed, metadataFieldGenres)
	}
	if req.NSFW != nil {
		updates["nsfw"] = *req.NSFW
		changed = append(changed, metadataFieldNSFW)
	}

	// Jellyfin locks a field as soon as the user edits it, so a later refresh
	// cannot silently undo the manual correction.
	locked := metadataLockFields(existing)
	if req.MetadataLocked != nil {
		locked = normalizeMetadataLockFields(*req.MetadataLocked)
	}
	if len(changed) > 0 {
		locked = appendMetadataLocks(locked, changed...)
		if raw, err := json.Marshal(locked); err == nil {
			// MetadataFieldList is stored as JSON text; map updates need the raw
			// string rather than the custom type's MarshalJSON array form.
			updates["metadata_locked"] = string(raw)
		}
	} else if req.MetadataLocked != nil {
		if raw, err := json.Marshal(locked); err == nil {
			updates["metadata_locked"] = string(raw)
		}
	}
	if req.LockData != nil {
		updates["lock_data"] = *req.LockData
	}
	if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).Where("id = ?", id).Updates(updates).Error; err != nil {
		return nil, err
	}
	s.invalidateMediaCache(ctx)
	return s.repo.Media.FindByID(ctx, id)
}

func normalizeMetadataCSV(value string) string {
	parts := strings.FieldsFunc(value, func(r rune) bool {
		switch r {
		case ',', '，', ';', '；', '\n', '\r', '\t':
			return true
		default:
			return false
		}
	})
	out := make([]string, 0, len(parts))
	seen := map[string]struct{}{}
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		key := strings.ToLower(part)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, part)
	}
	return strings.Join(out, ",")
}

func clampNonNegativeInt(value int) int {
	if value < 0 {
		return 0
	}
	return value
}

// clampEpisodeFraction 把集号小数部分夹到 [0,1)：小于 0 或大于等于 1 都视为
// 「没有小数」，避免把非法值写进库。
func clampEpisodeFraction(value float64) float64 {
	if value <= 0 || value >= 1 {
		return 0
	}
	return value
}

func clampRating(value float32) float32 {
	if value < 0 {
		return 0
	}
	if value > 10 {
		return 10
	}
	return value
}
