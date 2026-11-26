package service

import (
	"strings"

	"github.com/truewhile/MeBox/internal/model"
)

// Field names used by MetadataLocked. They intentionally mirror the database
// column names so API consumers can map them 1:1 (Jellyfin exposes a similar
// MetadataField enum on each item).
const (
	metadataFieldTitle        = "title"
	metadataFieldOriginalName = "original_name"
	metadataFieldOverview     = "overview"
	metadataFieldSeriesPlot   = "series_overview"
	metadataFieldPoster       = "poster_url"
	metadataFieldBackdrop     = "backdrop_url"
	metadataFieldRating       = "rating"
	metadataFieldYear         = "year"
	metadataFieldReleaseDate  = "release_date"
	metadataFieldTMDbID       = "tmdb_id"
	metadataFieldBangumiID    = "bangumi_id"
	metadataFieldDoubanID     = "douban_id"
	metadataFieldTheTVDBID    = "thetvdb_id"
	metadataFieldGenres       = "genres"
	metadataFieldCountries    = "countries"
	metadataFieldLanguages    = "languages"
	metadataFieldNSFW         = "nsfw"
	metadataFieldSeasonNum    = "season_num"
	metadataFieldEpisodeNum   = "episode_num"
	metadataFieldEpisodeTitle = "episode_title"
)

func metadataLockSet(m *model.Media) map[string]struct{} {
	out := make(map[string]struct{}, len(metadataLockFields(m)))
	for _, field := range metadataLockFields(m) {
		out[strings.ToLower(strings.TrimSpace(field))] = struct{}{}
	}
	return out
}

func metadataLockFields(m *model.Media) []string {
	if m == nil {
		return nil
	}
	return m.MetadataLocked.Slice()
}

// metadataFieldWritable implements Jellyfin's LockedFields/LockData semantics:
// LockData locks every field, otherwise only the listed fields are skipped.
func metadataFieldWritable(m *model.Media, field string) bool {
	if m == nil {
		return true
	}
	if m.LockData {
		return false
	}
	for _, locked := range m.MetadataLocked.Slice() {
		if strings.EqualFold(strings.TrimSpace(locked), strings.TrimSpace(field)) {
			return false
		}
	}
	return true
}

func metadataValueEmpty(value string) bool {
	return strings.TrimSpace(value) == ""
}

func normalizeMetadataLockFields(values []string) []string {
	out := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, value := range values {
		key := strings.ToLower(strings.TrimSpace(value))
		if key == "" {
			continue
		}
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, key)
	}
	return out
}

func appendMetadataLocks(existing []string, additions ...string) []string {
	return normalizeMetadataLockFields(append(append([]string(nil), existing...), additions...))
}
