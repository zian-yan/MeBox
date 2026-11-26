package database

import (
	"encoding/json"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

const (
	// Keep these in sync with service.AdultLibraryIDsSettingKey. The database
	// package must not import service (service already imports database).
	adultLibraryIDsSettingKey   = "adult.library_ids"
	adultLibraryBackfillKey     = "adult.library_ids.backfilled"
	adultLibraryBackfillVersion = "v1"
)

// backfillAdultLibrarySelection performs a one-time migration of libraries whose
// type was inferred as "adult" into the explicit adult.library_ids selection.
//
// Product rule: adult scraping only runs for libraries the user explicitly
// selected. Existing installations may never have touched that setting, so
// without this backfill their adult libraries would silently stop scraping
// after the upgrade. The marker makes the backfill idempotent: after the first
// run, unchecking a library is final and is never undone automatically.
func backfillAdultLibrarySelection(db *gorm.DB) error {
	if db == nil || !db.Migrator().HasTable(&model.Setting{}) {
		return nil
	}
	var marker model.Setting
	err := db.First(&marker, "key = ?", adultLibraryBackfillKey).Error
	if err == nil && strings.TrimSpace(marker.Value) == adultLibraryBackfillVersion {
		return nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	// A user-configured selection wins; only the empty case is backfilled.
	var current model.Setting
	currentErr := db.First(&current, "key = ?", adultLibraryIDsSettingKey).Error
	switch {
	case currentErr == nil:
		value := strings.TrimSpace(current.Value)
		if value != "" && value != "[]" && value != "null" {
			return writeAdultLibraryBackfillMarker(db)
		}
	case errors.Is(currentErr, gorm.ErrRecordNotFound):
	default:
		return currentErr
	}

	var ids []string
	if err := db.Model(&model.Library{}).Where("type = ?", "adult").Pluck("id", &ids).Error; err != nil {
		return err
	}
	if ids == nil {
		ids = []string{}
	}
	raw, err := json.Marshal(ids)
	if err != nil {
		return err
	}
	now := time.Now()
	if err := db.Save(&model.Setting{
		Key:       adultLibraryIDsSettingKey,
		Value:     string(raw),
		UpdatedAt: now,
	}).Error; err != nil {
		return err
	}
	return writeAdultLibraryBackfillMarker(db)
}

func writeAdultLibraryBackfillMarker(db *gorm.DB) error {
	return db.Save(&model.Setting{
		Key:       adultLibraryBackfillKey,
		Value:     adultLibraryBackfillVersion,
		UpdatedAt: time.Now(),
	}).Error
}
