// Package service — scraper orchestrator.
//
// ScraperService follows a Jellyfin-style model: local metadata readers run
// first, then the library's ordered metadata providers (default
// TMDb -> Douban -> Bangumi -> TheTVDB), then the library's image providers
// (Fanart.tv today). The first type-compatible provider result is accepted.
// Adult providers run only for libraries explicitly listed in
// "adult.library_ids" and never fall back to the general chain.
package service

import (
	"context"
	"errors"
	"strings"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/model"
)

// EnrichOne runs the provider chain for a single media row.
func (s *ScraperService) EnrichOne(ctx context.Context, m *model.Media) error {
	return s.EnrichOneWithOptions(ctx, m, ScrapeOptions{})
}

func (s *ScraperService) EnrichOneWithOptions(ctx context.Context, m *model.Media, options ScrapeOptions) error {
	lib, err := s.repo.Library.FindByID(ctx, m.LibraryID)
	if err != nil {
		return err
	}
	if lib == nil {
		return errors.New("library not found")
	}

	// Adult classification only ever *skips* the general chain. The adult
	// provider itself is gated by AdultLibrarySelected, i.e. the explicit
	// adult.library_ids list. Library name/path heuristics are never used here.
	adultSet := options.adultLibraryIDs
	adultEnabled := options.adultContentEnabled
	if adultSet == nil {
		adultSet = AdultLibrarySelection(ctx, s.repo)
		adultEnabled = AdultContentEnabled(ctx, s.repo)
	}
	adultSelected := adultLibrarySetContains(adultSet, lib.ID) && adultEnabled
	adultClassified := adultLibrarySetContains(adultSet, lib.ID) || normalizeOrganizeMediaType(lib.Type) == "adult"

	seriesLike := mediaIsEpisodic(m, lib)
	cloudMedia := isCloudMediaPath(m.Path) || isCloudMediaPath(lib.Path)
	var local *LocalMetadata
	if !cloudMedia {
		if found, err := ReadLocalMetadata(m.Path, lib.Path, seriesLike); err == nil && found != nil {
			local = found
		} else if err != nil {
			s.log.Warn("read local metadata before scrape failed", zap.String("media_id", m.ID), zap.Error(err))
		}
	}
	if hinted, _ := pathHintMetadata(m.Path, seriesLike); hinted != nil {
		local = mergeScrapePathHintMetadata(local, hinted)
	}
	if local != nil {
		applyLocalMetadata(m, local)
	}

	// Adult libraries never fall back to the general provider chain: no code or
	// no adult match is reported as no_match (product decision).
	if adultClassified {
		return s.enrichAdultLibrary(ctx, m, lib, local, adultSelected, options)
	}

	year := mediaYearHint(m)
	cfg, cached := options.libraryConfigs[lib.ID]
	if !cached {
		cfg = LoadLibraryScrapeConfig(ctx, s.repo, lib)
	}
	if len(options.ProviderOrder) > 0 {
		cfg.MetadataFetchers = append([]string(nil), options.ProviderOrder...)
	}
	if len(options.ImageProviderOrder) > 0 {
		cfg.ImageFetchers = append([]string(nil), options.ImageProviderOrder...)
	}
	if !s.anyProviderForLibraryConfig(ctx, lib, cfg) {
		// A local NFO alone is still a valid identification (Jellyfin's local
		// metadata reader runs before any remote provider).
		if local != nil && !local.PathHint {
			err := s.applyLocalMetadataMatch(ctx, m, local)
			if err == nil {
				options.recordProvider("local")
			}
			return err
		}
		return s.markScrapeNoMatch(ctx, m, "no metadata provider configured for library")
	}

	if !options.ForceRematch {
		if match := s.matchFromMediaExternalIDs(ctx, m, lib); match != nil {
			s.applyFanartArtworkForConfig(ctx, match, cfg)
			mergeLocalMetadataIntoMatch(match, local)
			return s.applyProviderMatchWithOptions(ctx, m, lib, match, options)
		}
	}

	// Same stale-negative problem as the library path: a single-item retry
	// (queue task / manual rescrape) must get a fresh provider round-trip.
	if options.RetryNoMatch && s != nil {
		s.lookupCache.clearNegatives()
	}
	candidates := scrapeQueryCandidatesWithRecognition(ctx, s.repo, m, lib)
	var query string
	match := (*Match)(nil)
	for _, candidate := range candidates {
		query = candidate
		candidateMatch := s.lookupWithConfig(ctx, lib, m, candidate, year, options.ForceRematch, cfg)
		if candidateMatch == nil {
			continue
		}
		// Jellyfin behaviour: provider order decides and the first
		// type-compatible result wins. No token-coverage/year trust gate.
		preferLocalizedSearchTitle(candidate, candidateMatch)
		match = candidateMatch
		break
	}
	if match == nil {
		if local != nil && !local.PathHint {
			err := s.applyLocalMetadataMatch(ctx, m, local)
			if err == nil {
				options.recordProvider("local")
			}
			return err
		}
		return s.markScrapeNoMatch(ctx, m, query)
	}
	s.applyFanartArtworkForConfig(ctx, match, cfg)
	mergeLocalMetadataIntoMatch(match, local)

	return s.applyProviderMatchWithOptions(ctx, m, lib, match, options)
}

// enrichAdultLibrary is the only entry point allowed to call the adult
// provider. It never falls back to TMDb/Douban/Bangumi/TheTVDB.
func (s *ScraperService) enrichAdultLibrary(ctx context.Context, m *model.Media, lib *model.Library, local *LocalMetadata, selected bool, options ScrapeOptions) error {
	if !selected {
		return s.markScrapeNoMatch(ctx, m, "adult library not selected or adult content disabled")
	}
	if s.adult == nil || !s.adult.Enabled() {
		return s.markScrapeNoMatch(ctx, m, "adult provider unavailable")
	}
	code := firstText(localAdultCode(local), AdultCodeFromMediaPath(m.Path), normalizeAdultCode(m.OriginalName), normalizeAdultCode(m.Title))
	if code == "" {
		return s.markScrapeNoMatch(ctx, m, "adult code not found")
	}
	adultMatch, err := s.adult.Search(ctx, code)
	if err != nil {
		s.log.Debug("adult metadata search failed", zap.String("media_id", m.ID), zap.String("code", code), zap.Error(err))
		return s.markScrapeNoMatch(ctx, m, "adult search failed")
	}
	if adultMatch == nil {
		return s.markScrapeNoMatch(ctx, m, "adult metadata not found")
	}
	mergeLocalMetadataIntoMatch(adultMatch, local)
	return s.applyProviderMatchWithOptions(ctx, m, lib, adultMatch, options)
}

// markScrapeNoMatch persists the Jellyfin-equivalent "unidentified" state.
func (s *ScraperService) markScrapeNoMatch(ctx context.Context, m *model.Media, reason string) error {
	if m == nil {
		return errors.New("media required")
	}
	if err := s.repo.DB.WithContext(ctx).Model(&model.Media{}).Where("id = ?", m.ID).
		Update("scrape_status", "no_match").Error; err != nil {
		return err
	}
	s.invalidateMediaCache(ctx)
	if s.log != nil {
		s.log.Info("metadata scrape no match",
			zap.String("media_id", m.ID),
			zap.String("reason", reason))
	}
	return nil
}

// applyProviderMatch is the test/utility entry point: it replaces artwork like
// an explicit refresh so callers can verify the image pipeline.
func (s *ScraperService) applyProviderMatch(ctx context.Context, m *model.Media, lib *model.Library, match *Match) error {
	return s.applyProviderMatchWithOptions(ctx, m, lib, match, ScrapeOptions{ReplaceAllImages: true})
}

func (s *ScraperService) applyProviderMatchWithOptions(ctx context.Context, m *model.Media, lib *model.Library, match *Match, options ScrapeOptions) error {
	if m == nil || match == nil {
		return errors.New("media match required")
	}

	// Jellyfin semantics: the first identification (status != matched) and an
	// explicit full refresh replace all unlocked fields; a normal re-scrape is
	// additive and only fills what is missing.
	full := options.fullRefresh() || strings.TrimSpace(m.ScrapeStatus) != "matched"
	replaceArtwork := full || options.ReplaceAllImages
	if lib != nil {
		if cfg := LoadLibraryScrapeConfig(ctx, s.repo, lib); cfg.ReplaceAllImages {
			replaceArtwork = true
		}
	}

	updates := map[string]any{
		"scrape_status":           "matched",
		"metadata_last_refreshed": time.Now(),
	}

	// Title is also refreshed when the stored value still looks like a release
	// filename, otherwise an additive refresh would keep "Movie.2024.1080p".
	titleReplace := full || metadataValueEmpty(m.Title) || mediaTitleLooksLikeRelease(m.Title)
	if metadataFieldWritable(m, metadataFieldTitle) && titleReplace && strings.TrimSpace(match.Title) != "" {
		updates["title"] = strings.TrimSpace(match.Title)
	}
	if metadataFieldWritable(m, metadataFieldOverview) && (full || metadataValueEmpty(m.Overview)) && strings.TrimSpace(match.Overview) != "" {
		updates["overview"] = strings.TrimSpace(match.Overview)
	}
	if metadataFieldWritable(m, metadataFieldRating) && (full || m.Rating <= 0) {
		updates["rating"] = match.Rating
	}
	if metadataFieldWritable(m, metadataFieldYear) && (full || m.Year <= 0) {
		updates["year"] = match.Year
	}

	posterURL, removePoster := m.PosterURL, ""
	backdropURL, removeBackdrop := m.BackdropURL, ""
	if metadataFieldWritable(m, metadataFieldPoster) && (replaceArtwork || metadataValueEmpty(m.PosterURL)) && strings.TrimSpace(match.PosterURL) != "" {
		posterURL, removePoster = s.prepareScrapedArtworkURL(ctx, m.ID, "poster_url", m.PosterURL, match.PosterURL)
		updates["poster_url"] = posterURL
	}
	if metadataFieldWritable(m, metadataFieldBackdrop) && (replaceArtwork || metadataValueEmpty(m.BackdropURL)) && strings.TrimSpace(match.BackdropURL) != "" {
		backdropURL, removeBackdrop = s.prepareScrapedArtworkURL(ctx, m.ID, "backdrop_url", m.BackdropURL, match.BackdropURL)
		updates["backdrop_url"] = backdropURL
	}
	if options.RebuildIdentity {
		if metadataFieldWritable(m, metadataFieldPoster) && strings.TrimSpace(match.PosterURL) == "" {
			updates["poster_url"] = ""
			removePoster = m.PosterURL
		}
		if metadataFieldWritable(m, metadataFieldBackdrop) && strings.TrimSpace(match.BackdropURL) == "" {
			updates["backdrop_url"] = ""
			removeBackdrop = m.BackdropURL
		}
	}

	if metadataFieldWritable(m, metadataFieldOriginalName) {
		if full {
			updates["original_name"] = strings.TrimSpace(match.OriginalName)
		} else if metadataValueEmpty(m.OriginalName) && strings.TrimSpace(match.OriginalName) != "" {
			updates["original_name"] = strings.TrimSpace(match.OriginalName)
		}
	}
	if metadataFieldWritable(m, metadataFieldReleaseDate) {
		if full {
			updates["release_date"] = strings.TrimSpace(match.ReleaseDate)
		} else if metadataValueEmpty(m.ReleaseDate) && strings.TrimSpace(match.ReleaseDate) != "" {
			updates["release_date"] = strings.TrimSpace(match.ReleaseDate)
		}
	}

	// Provider IDs follow ReplaceAllMetadata: a full refresh clears IDs the new
	// match does not provide (the historical ForceRematch behaviour).
	if metadataFieldWritable(m, metadataFieldTMDbID) {
		if match.TMDbID > 0 {
			if full || m.TMDbID <= 0 {
				updates["tm_db_id"] = match.TMDbID
			}
		} else if full {
			updates["tm_db_id"] = 0
		}
	}
	if metadataFieldWritable(m, metadataFieldBangumiID) {
		if match.BangumiID > 0 {
			if full || m.BangumiID <= 0 {
				updates["bangumi_id"] = match.BangumiID
			}
		} else if full {
			updates["bangumi_id"] = 0
		}
	}
	if metadataFieldWritable(m, metadataFieldDoubanID) {
		value := strings.TrimSpace(match.DoubanID)
		if full || metadataValueEmpty(m.DoubanID) {
			updates["douban_id"] = value
		}
	}
	if metadataFieldWritable(m, metadataFieldTheTVDBID) {
		value := strings.TrimSpace(match.TheTVDBID)
		if full || metadataValueEmpty(m.TheTVDBID) {
			updates["thetvdb_id"] = value
		}
	}

	if len(match.Genres) > 0 && metadataFieldWritable(m, metadataFieldGenres) && (full || metadataValueEmpty(m.Genres)) {
		updates["genres"] = strings.Join(match.Genres, ",")
	}
	if len(match.Countries) > 0 && metadataFieldWritable(m, metadataFieldCountries) && (full || metadataValueEmpty(m.Countries)) {
		updates["countries"] = strings.Join(match.Countries, ",")
	}
	if len(match.Languages) > 0 && metadataFieldWritable(m, metadataFieldLanguages) && (full || metadataValueEmpty(m.Languages)) {
		updates["languages"] = strings.Join(match.Languages, ",")
	}
	if match.NSFW && metadataFieldWritable(m, metadataFieldNSFW) {
		updates["nsfw"] = true
	}

	if options.RebuildIdentity {
		if metadataFieldWritable(m, metadataFieldSeasonNum) {
			updates["season_num"] = m.SeasonNum
		}
		if metadataFieldWritable(m, metadataFieldEpisodeNum) {
			updates["episode_num"] = m.EpisodeNum
		}
		if metadataFieldWritable(m, metadataFieldEpisodeTitle) {
			updates["episode_title"] = ""
		}
		updates["series_id"] = ""
	} else if metadataFieldWritable(m, metadataFieldEpisodeTitle) && strings.TrimSpace(m.EpisodeTitle) != "" {
		updates["episode_title"] = strings.TrimSpace(m.EpisodeTitle)
	}

	mediaType := s.determineMediaTypeForMedia(lib, m, match)
	// 剧集简介必须与单集简介分开存：剧集条目的 overview 随后会被单集简介覆盖，
	// 若不单独记录剧集简介，剧集合集页与 Emby 的 Series 条目会退化成第一集简介。
	if mediaType == "tv" && metadataFieldWritable(m, metadataFieldSeriesPlot) {
		if overview := strings.TrimSpace(match.Overview); overview != "" && (full || metadataValueEmpty(m.SeriesOverview)) {
			updates["series_overview"] = overview
		}
	}

	// A movie match repairs stale episode identity; otherwise leave it alone.
	if full || (normalizeOrganizeMediaType(match.MediaType) == "movie" || normalizeOrganizeMediaType(match.MediaType) == "adult") &&
		(m.SeasonNum > 0 || m.EpisodeNum > 0) {
		applyScrapeMediaTypeResets(updates, match, m)
	}

	if err := s.repo.DB.Model(&model.Media{}).Where("id = ?", m.ID).
		Updates(updates).Error; err != nil {
		return err
	}
	s.removeCachedScrapedArtwork(removePoster, removeBackdrop)

	// Fetch extended metadata after the selected match is already saved.
	// Manual cloud/batch applies must not fail just because an optional provider
	// details request is slow or unavailable.
	if match.TMDbID > 0 && s.tmdb != nil && s.tmdb.Enabled() {
		s.fetchAndSaveTMDbExtendedMetadata(ctx, m, match.TMDbID, mediaType, full)
		// 演职员以归属键（tmdb:tv:{id}）为单位整体落库，整剧只写一份；
		// 强制重匹配时重抓，避免沿用旧的演员表。
		s.persistTMDbCredits(ctx, m, match.TMDbID, mediaType, options.ForceRematch || options.RebuildIdentity)
		if mediaType == "tv" && !options.DeferEpisodeDetails {
			s.fetchAndSaveTMDbEpisodeDetails(ctx, m, match.TMDbID, match.Year, options, full)
		}
	} else {
		s.persistMatchPeople(ctx, m, match)
	}
	if !(options.DeferEpisodeDetails && m != nil && m.EpisodeNum > 0) {
		s.writeMediaNFOAfterScrape(ctx, m, lib)
		s.writeMediaArtworkFilesAfterScrape(ctx, m, lib)
	}
	s.invalidateMediaCache(ctx)
	s.hub.Publish("scrape", map[string]any{
		"media_id":   m.ID,
		"title":      match.Title,
		"tmdb_id":    match.TMDbID,
		"bangumi_id": match.BangumiID,
		"douban_id":  match.DoubanID,
		"thetvdb_id": match.TheTVDBID,
		"source":     map[bool]string{true: "adult"}[match.NSFW],
	})
	provider := strings.ToLower(strings.TrimSpace(match.Provider))
	if provider == "" {
		provider = "unknown"
	}
	options.recordProvider(provider)
	return nil
}

func applyScrapeMediaTypeResets(updates map[string]any, match *Match, m *model.Media) {
	if updates == nil || match == nil {
		return
	}
	switch normalizeOrganizeMediaType(match.MediaType) {
	case "movie", "adult":
		if metadataFieldWritable(m, metadataFieldSeasonNum) {
			updates["season_num"] = 0
		}
		if metadataFieldWritable(m, metadataFieldEpisodeNum) {
			updates["episode_num"] = 0
		}
		if metadataFieldWritable(m, metadataFieldEpisodeTitle) {
			updates["episode_title"] = ""
		}
		updates["series_id"] = ""
		// 由剧集纠正为电影时清掉残留的整剧简介。
		if metadataFieldWritable(m, metadataFieldSeriesPlot) {
			updates["series_overview"] = ""
		}
		if match.TMDbID <= 0 && metadataFieldWritable(m, metadataFieldTMDbID) {
			updates["tm_db_id"] = 0
		}
		if match.BangumiID <= 0 && metadataFieldWritable(m, metadataFieldBangumiID) {
			updates["bangumi_id"] = 0
		}
		if strings.TrimSpace(match.DoubanID) == "" && metadataFieldWritable(m, metadataFieldDoubanID) {
			updates["douban_id"] = ""
		}
		if strings.TrimSpace(match.TheTVDBID) == "" && metadataFieldWritable(m, metadataFieldTheTVDBID) {
			updates["thetvdb_id"] = ""
		}
	}
}
