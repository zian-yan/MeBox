package model

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"strings"
)

// LibraryScrapeConfig is the per-library metadata configuration, modelled on
// Jellyfin's LibraryOptions. Empty values mean "use the built-in default for
// this library type"; an empty struct therefore reproduces the legacy setup
// without any migration.
//
// The order of MetadataFetchers / ImageFetchers is significant: it is the
// provider priority used by the scraper (Jellyfin calls the same field
// MetadataFetcherOrder / ImageFetcherOrder).
type LibraryScrapeConfig struct {
	// PreferredLanguage is the metadata language sent to providers, e.g. "zh-CN".
	PreferredLanguage string `json:"preferred_language,omitempty"`
	// CountryCode is the metadata country used to disambiguate releases.
	CountryCode string `json:"country_code,omitempty"`
	// MetadataFetchers is the ordered provider list, e.g.
	// ["tmdb", "douban", "bangumi", "thetvdb"]. Adult libraries only accept
	// ["adult"].
	MetadataFetchers []string `json:"metadata_fetchers,omitempty"`
	// ImageFetchers is the ordered artwork provider list, e.g. ["fanart"].
	// TMDb artwork is attached by the metadata provider itself.
	ImageFetchers []string `json:"image_fetchers,omitempty"`
	// RefreshMode is the default for a manual refresh: "additive" (Jellyfin
	// default, only fill empty fields) or "full" (replace all unlocked fields).
	RefreshMode string `json:"refresh_mode,omitempty"`
	// ReplaceAllImages mirrors Jellyfin's ReplaceAllImages refresh option.
	ReplaceAllImages bool `json:"replace_all_images,omitempty"`
	// AutoRefreshDays schedules a background refresh every N days (0 = off).
	AutoRefreshDays int `json:"auto_refresh_days,omitempty"`
}

// Normalized returns a copy with whitespace and case cleaned up. Provider names
// and the refresh mode are lowercased; language/country keep their original
// case because BCP-47 tags are conventionally mixed case ("zh-CN").
func (c LibraryScrapeConfig) Normalized() LibraryScrapeConfig {
	out := c
	out.PreferredLanguage = strings.TrimSpace(c.PreferredLanguage)
	out.CountryCode = strings.ToUpper(strings.TrimSpace(c.CountryCode))
	out.RefreshMode = strings.ToLower(strings.TrimSpace(c.RefreshMode))
	out.MetadataFetchers = normalizeConfigList(c.MetadataFetchers)
	out.ImageFetchers = normalizeConfigList(c.ImageFetchers)
	return out
}

// Scan implements sql.Scanner so the config is stored as a JSON text column
// without relying on gorm's serializer (existing rows may be NULL/empty).
func (c *LibraryScrapeConfig) Scan(value any) error {
	if c == nil {
		return nil
	}
	switch raw := value.(type) {
	case nil:
		return nil
	case []byte:
		if len(strings.TrimSpace(string(raw))) == 0 || string(raw) == "null" {
			return nil
		}
		return json.Unmarshal(raw, c)
	case string:
		if strings.TrimSpace(raw) == "" || raw == "null" {
			return nil
		}
		return json.Unmarshal([]byte(raw), c)
	default:
		return fmt.Errorf("unsupported scrape config value %T", value)
	}
}

// Value implements driver.Valuer.
func (c LibraryScrapeConfig) Value() (driver.Value, error) {
	data, err := json.Marshal(c)
	if err != nil {
		return nil, err
	}
	return string(data), nil
}

// MetadataFieldList is stored as JSON text but marshals to/from a JSON array in
// API payloads. It is string-backed so GORM treats it as a plain scalar column
// (no slice relation), and old NULL/empty values decode to "no locks".
type MetadataFieldList string

// NewMetadataFieldList builds the stored representation from field names.
func NewMetadataFieldList(values ...string) MetadataFieldList {
	data, err := json.Marshal(values)
	if err != nil || len(values) == 0 {
		return MetadataFieldList("[]")
	}
	return MetadataFieldList(data)
}

// Slice decodes the stored JSON array. Invalid/empty data yields nil.
func (l MetadataFieldList) Slice() []string {
	raw := strings.TrimSpace(string(l))
	if raw == "" || raw == "null" {
		return nil
	}
	var values []string
	if err := json.Unmarshal([]byte(raw), &values); err != nil {
		return nil
	}
	return values
}

// MarshalJSON exposes the field as a JSON array to API clients.
func (l MetadataFieldList) MarshalJSON() ([]byte, error) {
	values := l.Slice()
	if values == nil {
		values = []string{}
	}
	return json.Marshal(values)
}

// UnmarshalJSON accepts a JSON array (the API shape).
func (l *MetadataFieldList) UnmarshalJSON(data []byte) error {
	var values []string
	if err := json.Unmarshal(data, &values); err != nil {
		return err
	}
	*l = NewMetadataFieldList(values...)
	return nil
}

func normalizeConfigList(values []string) []string {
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
