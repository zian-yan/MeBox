package service

import (
	"context"
	"strings"

	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
)

const (
	scrapeProviderTMDb    = "tmdb"
	scrapeProviderDouban  = "douban"
	scrapeProviderBangumi = "bangumi"
	scrapeProviderTheTVDB = "thetvdb"
	scrapeProviderFanart  = "fanart"
	scrapeProviderAdult   = "adult"

	scrapeRefreshAdditive = "additive"
	scrapeRefreshFull     = "full"
)

// defaultMetadataFetchers mirrors the historical provider chain. It is only
// used when a library has no explicit configuration (or for libraries created
// before per-library settings existed).
func defaultMetadataFetchers() []string {
	return []string{scrapeProviderTMDb, scrapeProviderDouban, scrapeProviderBangumi, scrapeProviderTheTVDB}
}

func defaultImageFetchers() []string {
	return []string{scrapeProviderFanart}
}

// LoadLibraryScrapeConfig resolves the effective scrape configuration for a
// library. Precedence: explicit library config -> type defaults. Adult
// libraries are forced to the adult provider only: per product decision there
// is no fallback to the general metadata chain.
func LoadLibraryScrapeConfig(ctx context.Context, repo *repository.Container, lib *model.Library) model.LibraryScrapeConfig {
	cfg := model.LibraryScrapeConfig{}
	if lib != nil {
		cfg = lib.ScrapeConfig
	}
	cfg = cfg.Normalized()
	if cfg.PreferredLanguage == "" {
		cfg.PreferredLanguage = "zh-CN"
	}
	if cfg.CountryCode == "" {
		cfg.CountryCode = "CN"
	}
	if cfg.RefreshMode != scrapeRefreshFull {
		cfg.RefreshMode = scrapeRefreshAdditive
	}
	if len(cfg.MetadataFetchers) == 0 {
		cfg.MetadataFetchers = defaultMetadataFetchers()
	}
	if len(cfg.ImageFetchers) == 0 {
		cfg.ImageFetchers = defaultImageFetchers()
	}
	if AdultLibrarySelected(ctx, repo, lib) {
		cfg.MetadataFetchers = []string{scrapeProviderAdult}
	}
	return cfg
}

// LibraryUsesProvider reports whether the effective config asks for provider.
func LibraryUsesProvider(cfg model.LibraryScrapeConfig, provider string) bool {
	provider = strings.ToLower(strings.TrimSpace(provider))
	for _, item := range cfg.MetadataFetchers {
		if strings.ToLower(strings.TrimSpace(item)) == provider {
			return true
		}
	}
	return false
}

// LibraryUsesImageProvider reports whether the effective config asks for an
// artwork provider (Fanart.tv today).
func LibraryUsesImageProvider(cfg model.LibraryScrapeConfig, provider string) bool {
	provider = strings.ToLower(strings.TrimSpace(provider))
	for _, item := range cfg.ImageFetchers {
		if strings.ToLower(strings.TrimSpace(item)) == provider {
			return true
		}
	}
	return false
}

// AdultLibrarySelected is the single source of truth for adult scraping:
// the global adult switch must be on AND the library ID must be explicitly
// listed in "adult.library_ids". Name/path heuristics and library.Type are
// deliberately not consulted here.
func AdultLibrarySelected(ctx context.Context, repo *repository.Container, lib *model.Library) bool {
	if lib == nil || strings.TrimSpace(lib.ID) == "" {
		return false
	}
	if !AdultContentEnabled(ctx, repo) {
		return false
	}
	return adultLibrarySetContains(AdultLibrarySelection(ctx, repo), lib.ID)
}

// AdultLibrarySelection loads the explicit adult library ID set once, for batch
// scrapes that must not query the settings table per media row. It returns the
// raw selection regardless of the global adult switch so callers can still
// classify those libraries as adult and skip them when adult content is off.
func AdultLibrarySelection(ctx context.Context, repo *repository.Container) map[string]struct{} {
	out := map[string]struct{}{}
	for _, id := range AdultLibraryIDs(ctx, repo) {
		id = strings.TrimSpace(id)
		if id != "" {
			out[id] = struct{}{}
		}
	}
	return out
}

func adultLibrarySetContains(set map[string]struct{}, libraryID string) bool {
	if len(set) == 0 {
		return false
	}
	_, ok := set[strings.TrimSpace(libraryID)]
	return ok
}

// AnyProviderForLibrary reports whether at least one provider configured for
// this library can actually run. It prevents queuing work for libraries whose
// only configured provider (e.g. adult) is disabled or unselected.
func (s *ScraperService) AnyProviderForLibrary(ctx context.Context, lib *model.Library) bool {
	if s == nil {
		return false
	}
	return s.anyProviderForLibraryConfig(ctx, lib, LoadLibraryScrapeConfig(ctx, s.repo, lib))
}

func (s *ScraperService) anyProviderForLibraryConfig(ctx context.Context, lib *model.Library, cfg model.LibraryScrapeConfig) bool {
	if s == nil {
		return false
	}
	// An adult-classified library that is not explicitly selected is skipped
	// entirely; it must never fall back to the general providers.
	if lib != nil && normalizeOrganizeMediaType(lib.Type) == "adult" && !LibraryUsesProvider(cfg, scrapeProviderAdult) {
		return false
	}
	for _, provider := range cfg.MetadataFetchers {
		switch strings.ToLower(strings.TrimSpace(provider)) {
		case scrapeProviderTMDb:
			if s.tmdb != nil && s.tmdb.Enabled() {
				return true
			}
		case scrapeProviderDouban:
			if s.douban != nil && s.douban.Enabled() {
				return true
			}
		case scrapeProviderBangumi:
			if s.bangumi != nil && s.bangumi.Enabled() {
				return true
			}
		case scrapeProviderTheTVDB:
			if s.thetvdb != nil && s.thetvdb.Enabled() {
				return true
			}
		case scrapeProviderAdult:
			if s.adult != nil && s.adult.Enabled() && AdultLibrarySelected(ctx, s.repo, lib) {
				return true
			}
		}
	}
	return false
}
