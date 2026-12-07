package database

import (
	"strings"

	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

// retiredScrapeProviders are the scrapers MeBox no longer ships. Their API
// credentials rows and any per-library fetcher references must disappear so an
// upgraded database matches a fresh installation.
var retiredScrapeProviders = []string{"douban", "bangumi", "thetvdb", "fanart"}

func retiredScrapeProviderSet() map[string]struct{} {
	out := make(map[string]struct{}, len(retiredScrapeProviders))
	for _, provider := range retiredScrapeProviders {
		out[provider] = struct{}{}
	}
	return out
}

// removeRetiredScrapers deletes api_configs rows seeded by earlier versions for
// the dropped providers and prunes their names from every library's stored
// scrape configuration. It is idempotent: once cleaned, later runs find nothing
// to change.
func removeRetiredScrapers(db *gorm.DB) error {
	if db == nil {
		return nil
	}
	if db.Migrator().HasTable(&model.APIConfig{}) {
		// Unscoped: a soft-deleted row would keep occupying the unique provider
		// index and the credential ciphertext would linger in the database.
		if err := db.Unscoped().
			Where("provider IN ?", retiredScrapeProviders).
			Delete(&model.APIConfig{}).Error; err != nil {
			return err
		}
	}
	if !db.Migrator().HasTable(&model.Library{}) {
		return nil
	}
	var libraries []model.Library
	if err := db.Select("id", "scrape_config").Find(&libraries).Error; err != nil {
		return err
	}
	retired := retiredScrapeProviderSet()
	for i := range libraries {
		cfg := libraries[i].ScrapeConfig
		metadata := pruneRetiredProviderList(cfg.MetadataFetchers, retired)
		images := pruneRetiredProviderList(cfg.ImageFetchers, retired)
		if sameProviderList(metadata, cfg.MetadataFetchers) &&
			sameProviderList(images, cfg.ImageFetchers) {
			continue
		}
		cfg.MetadataFetchers = metadata
		cfg.ImageFetchers = images
		row := model.Library{ScrapeConfig: cfg}
		row.ID = libraries[i].ID
		// Typed assignment keeps GORM's json/text handling on the column.
		if err := db.Model(&model.Library{}).
			Where("id = ?", libraries[i].ID).
			Select("scrape_config").
			Updates(&row).Error; err != nil {
			return err
		}
	}
	return nil
}

func pruneRetiredProviderList(values []string, retired map[string]struct{}) []string {
	if len(values) == 0 {
		return values
	}
	out := make([]string, 0, len(values))
	for _, value := range values {
		if _, drop := retired[strings.ToLower(strings.TrimSpace(value))]; drop {
			continue
		}
		out = append(out, value)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func sameProviderList(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
