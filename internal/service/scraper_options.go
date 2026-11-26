package service

import "github.com/truewhile/MeBox/internal/model"

// ScrapeOptions mirrors Jellyfin's MetadataRefreshOptions. The legacy fields
// (ForceRematch / RebuildIdentity / RefreshWeakMatched) are kept and mapped onto
// the new semantics so existing callers and API clients keep working.
type ScrapeOptions struct {
	RetryNoMatch        bool
	IncludeMatched      bool
	RefreshWeakMatched  bool
	EpisodeArtwork      *bool
	DeferEpisodeDetails bool
	ForceRematch        bool
	RebuildIdentity     bool

	// RefreshMode is "additive" (Jellyfin default: only fill empty fields) or
	// "full" (replace all unlocked fields). Empty means additive unless
	// ForceRematch/RebuildIdentity is set.
	RefreshMode string
	// ReplaceAllMetadata is Jellyfin's ReplaceAllMetadata.
	ReplaceAllMetadata bool
	// ReplaceAllImages is Jellyfin's ReplaceAllImages.
	ReplaceAllImages bool
	// ProviderOrder overrides the library's metadata provider order.
	ProviderOrder []string
	// ImageProviderOrder overrides the library's artwork provider order.
	ImageProviderOrder []string

	// adultLibraryIDs is a pre-loaded adult-library selection for batch runs so
	// the settings table is not queried once per media row.
	adultLibraryIDs map[string]struct{}
	// adultContentEnabled caches the global adult switch for batch runs.
	adultContentEnabled bool
	// libraryConfigs is a pre-loaded per-library scrape config cache for batch
	// runs (keyed by library ID).
	libraryConfigs map[string]model.LibraryScrapeConfig

	resultProvider *string
}

func (o ScrapeOptions) episodeArtworkEnabled() bool {
	return o.EpisodeArtwork == nil || *o.EpisodeArtwork
}

// fullRefresh reports whether unlocked fields should be replaced.
func (o ScrapeOptions) fullRefresh() bool {
	return o.ForceRematch ||
		o.RebuildIdentity ||
		o.ReplaceAllMetadata ||
		o.RefreshMode == scrapeRefreshFull
}

func skipEpisodeArtworkOptions(retryNoMatch bool) ScrapeOptions {
	episodeArtwork := false
	return ScrapeOptions{RetryNoMatch: retryNoMatch, EpisodeArtwork: &episodeArtwork}
}

func (o ScrapeOptions) recordProvider(provider string) {
	if o.resultProvider != nil {
		*o.resultProvider = provider
	}
}
