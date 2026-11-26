package service

import (
	"context"
	"strings"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/model"
)

func (s *ScraperService) fetchAndSaveTMDbExtendedMetadata(ctx context.Context, m *model.Media, tmdbID int, mediaType string, full bool) {
	if m == nil {
		return
	}
	detailCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), tmdbDetailsTimeout)
	details, err := s.tmdb.GetDetails(detailCtx, tmdbID, mediaType)
	cancel()
	if err != nil {
		s.log.Warn("failed to get details from tmdb",
			zap.Int("tmdb_id", tmdbID),
			zap.String("type", mediaType),
			zap.Error(err))
		return
	}
	if details == nil {
		return
	}
	updates := map[string]any{}
	// Extended details obey the same additive/full + field-lock rules as the
	// main match write.
	if len(details.Languages) > 0 && metadataFieldWritable(m, metadataFieldLanguages) && (full || metadataValueEmpty(m.Languages)) {
		updates["languages"] = strings.Join(details.Languages, ",")
	}
	if len(details.Countries) > 0 && metadataFieldWritable(m, metadataFieldCountries) && (full || metadataValueEmpty(m.Countries)) {
		updates["countries"] = strings.Join(details.Countries, ",")
	}
	if len(details.Genres) > 0 && metadataFieldWritable(m, metadataFieldGenres) && (full || metadataValueEmpty(m.Genres)) {
		updates["genres"] = strings.Join(details.Genres, ",")
	}
	if len(updates) > 0 {
		if err := s.repo.DB.Model(&model.Media{}).Where("id = ?", m.ID).
			Updates(updates).Error; err != nil {
			s.log.Warn("failed to save tmdb extended metadata",
				zap.String("media_id", m.ID),
				zap.Int("tmdb_id", tmdbID),
				zap.Error(err))
		}
	}
	s.log.Debug("enrich: saved extended metadata",
		zap.String("media_id", m.ID),
		zap.Strings("languages", details.Languages),
		zap.Strings("countries", details.Countries),
		zap.Strings("genres", details.Genres))
}

func (s *ScraperService) fetchAndSaveTMDbEpisodeDetails(ctx context.Context, m *model.Media, tmdbID int, matchYear int, options ScrapeOptions, full bool) bool {
	if s == nil || s.tmdb == nil || !s.tmdb.Enabled() || m == nil || tmdbID <= 0 || m.EpisodeNum <= 0 {
		return false
	}
	episodeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), tmdbDetailsTimeout)
	episode, err := s.tmdb.GetTVEpisodeDetails(episodeCtx, tmdbID, m.SeasonNum, m.EpisodeNum)
	cancel()
	if err != nil {
		s.log.Debug("failed to get tmdb episode details",
			zap.String("media_id", m.ID),
			zap.Int("tmdb_id", tmdbID),
			zap.Int("season", m.SeasonNum),
			zap.Int("episode", m.EpisodeNum),
			zap.Error(err))
		return false
	}
	if episode == nil {
		return false
	}
	updates := tmdbEpisodeMetadataUpdates(m, episode, matchYear, options, full)
	if len(updates) == 0 {
		return false
	}
	if err := s.repo.DB.Model(&model.Media{}).Where("id = ?", m.ID).
		Updates(updates).Error; err != nil {
		s.log.Warn("failed to save tmdb episode metadata",
			zap.String("media_id", m.ID),
			zap.Int("tmdb_id", tmdbID),
			zap.Int("season", m.SeasonNum),
			zap.Int("episode", m.EpisodeNum),
			zap.Error(err))
		return false
	}
	return true
}

func tmdbEpisodeMetadataUpdates(m *model.Media, episode *TMDbEpisodeDetails, matchYear int, options ScrapeOptions, full bool) map[string]any {
	updates := map[string]any{}
	if episode == nil || m == nil {
		return updates
	}
	// Keep original_name at series level. Per-episode names can split one show
	// into multiple cards because original_name participates in grouping.
	if strings.TrimSpace(episode.Name) != "" &&
		metadataFieldWritable(m, metadataFieldEpisodeTitle) &&
		(full || metadataValueEmpty(m.EpisodeTitle)) {
		updates["episode_title"] = strings.TrimSpace(episode.Name)
	}
	if strings.TrimSpace(episode.Overview) != "" &&
		metadataFieldWritable(m, metadataFieldOverview) &&
		(full || metadataValueEmpty(m.Overview)) {
		updates["overview"] = strings.TrimSpace(episode.Overview)
	}
	if strings.TrimSpace(episode.StillURL) != "" &&
		options.episodeArtworkEnabled() &&
		metadataFieldWritable(m, metadataFieldBackdrop) &&
		(full || options.ReplaceAllImages || metadataValueEmpty(m.BackdropURL)) {
		updates["backdrop_url"] = strings.TrimSpace(episode.StillURL)
	}
	if episode.Rating > 0 && metadataFieldWritable(m, metadataFieldRating) && (full || m.Rating <= 0) {
		updates["rating"] = episode.Rating
	}
	if episode.AirYear > 0 && matchYear <= 0 && metadataFieldWritable(m, metadataFieldYear) && m.Year <= 0 {
		updates["year"] = episode.AirYear
	}
	if episode.Runtime > 0 && m.DurationSec <= 0 {
		updates["duration_sec"] = episode.Runtime * 60
	}
	return updates
}

func (s *ScraperService) enrichDeferredEpisodeDetails(ctx context.Context, rows []model.Media, options ScrapeOptions) error {
	if s == nil || s.tmdb == nil || !s.tmdb.Enabled() {
		return nil
	}
	for i := range rows {
		if rows[i].EpisodeNum <= 0 {
			continue
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}
		media, err := s.repo.Media.FindByID(ctx, rows[i].ID)
		if err != nil || media == nil {
			s.log.Debug("deferred episode metadata media missing", zap.String("media_id", rows[i].ID), zap.Error(err))
			continue
		}
		if media.TMDbID <= 0 || media.EpisodeNum <= 0 {
			continue
		}
		lib, _ := s.repo.Library.FindByID(ctx, media.LibraryID)
		if !mediaIsEpisodic(media, lib) {
			continue
		}
		// The deferred pass runs after the series-level write; a row that was
		// unidentified before this batch still gets a full per-episode write.
		full := options.fullRefresh() || strings.TrimSpace(rows[i].ScrapeStatus) != "matched"
		if s.fetchAndSaveTMDbEpisodeDetails(ctx, media, media.TMDbID, media.Year, options, full) {
			s.writeMediaNFOAfterScrape(ctx, media, lib)
			s.writeMediaArtworkFilesAfterScrape(ctx, media, lib)
			s.invalidateMediaCache(ctx)
		}
		if i < len(rows)-1 {
			if delay := s.scrapeDelay(ctx); delay > 0 {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(delay):
				}
			}
		}
	}
	return nil
}

func (s *ScraperService) writeMediaNFOAfterScrape(ctx context.Context, m *model.Media, lib *model.Library) {
	if s == nil || m == nil || s.repo == nil || s.repo.Media == nil {
		return
	}
	refreshed, err := s.repo.Media.FindByID(ctx, m.ID)
	if err != nil || refreshed == nil {
		return
	}
	credits := loadMediaCredits(ctx, s.repo, refreshed)

	// 统一产物目录：NFO 只写这里，媒体库（含 STRM 目录、云盘挂载、只读库）
	// 默认不再产生任何文件。
	if store := s.artifactStore(ctx); store != nil {
		if path, err := store.WriteNFO(refreshed, credits); err != nil {
			s.log.Warn("write artifact nfo failed", zap.String("media_id", m.ID), zap.Error(err))
		} else {
			s.log.Debug("write artifact nfo", zap.String("media_id", m.ID), zap.String("path", path))
		}
		if !store.Mirror {
			return
		}
	}

	// 显式开启镜像（或未配置产物目录）时才写媒体目录。
	cloudMedia := isCloudMediaPath(m.Path) || (lib != nil && isCloudMediaPath(lib.Path))
	if cloudMedia {
		return
	}
	if path, err := WriteMediaNFOWithCredits(refreshed, credits); err != nil {
		s.log.Warn("write nfo after scrape failed", zap.String("media_id", m.ID), zap.Error(err))
	} else {
		s.log.Debug("write nfo after scrape", zap.String("media_id", m.ID), zap.String("path", path))
	}
}
