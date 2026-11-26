package service

import (
	"context"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/model"
)

// autoRefreshBudget caps how many items one library may enqueue per tick, so an
// opt-in interval on a huge library cannot flood the scrape queue.
const autoRefreshBudget = 50

// autoRefreshWorker implements Jellyfin's LibraryOptions.AutomaticRefreshIntervalDays:
// libraries with a positive interval periodically re-enqueue already-matched
// items whose metadata is older than the configured number of days.
func (s *ScraperService) autoRefreshWorker(ctx context.Context) {
	ticker := time.NewTicker(6 * time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.runAutoRefresh(ctx)
		}
	}
}

func (s *ScraperService) runAutoRefresh(ctx context.Context) {
	if s == nil || s.repo == nil || s.repo.Library == nil || s.repo.Media == nil {
		return
	}
	libs, err := s.repo.Library.List(ctx)
	if err != nil {
		return
	}
	for i := range libs {
		lib := &libs[i]
		if !lib.Enabled {
			continue
		}
		cfg := LoadLibraryScrapeConfig(ctx, s.repo, lib)
		if cfg.AutoRefreshDays <= 0 {
			continue
		}
		if !s.AnyProviderForLibrary(ctx, lib) {
			continue
		}
		cutoff := time.Now().Add(-time.Duration(cfg.AutoRefreshDays) * 24 * time.Hour)
		var rows []model.Media
		if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).
			Where("library_id = ?", lib.ID).
			Where("scrape_status = ?", "matched").
			Where("metadata_last_refreshed IS NULL OR metadata_last_refreshed < ?", cutoff).
			Order("metadata_last_refreshed ASC").
			Limit(autoRefreshBudget).
			Find(&rows).Error; err != nil {
			continue
		}
		for j := range rows {
			if _, err := s.EnqueueMedia(ctx, rows[j].ID, ScrapeOptions{
				IncludeMatched: true,
				RefreshMode:    scrapeRefreshAdditive,
			}); err != nil && s.log != nil {
				s.log.Debug("auto refresh enqueue failed", zap.String("media_id", rows[j].ID), zap.Error(err))
			}
		}
		if s.log != nil && len(rows) > 0 {
			s.log.Info("auto metadata refresh enqueued",
				zap.String("library_id", lib.ID),
				zap.Int("count", len(rows)),
				zap.Int("interval_days", cfg.AutoRefreshDays))
		}
	}
}
