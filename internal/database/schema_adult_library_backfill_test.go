package database

import (
	"encoding/json"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

func TestBackfillAdultLibrarySelectionIsOneTime(t *testing.T) {
	db, err := gorm.Open(sqlite.Open("file:adult-backfill?mode=memory&cache=shared"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&model.Library{}, &model.Setting{}); err != nil {
		t.Fatal(err)
	}
	adult := model.Library{Name: "成人", Path: "/media/adult", Type: "adult", Enabled: true}
	normal := model.Library{Name: "电影", Path: "/media/movies", Type: "movie", Enabled: true}
	if err := db.Create(&adult).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&normal).Error; err != nil {
		t.Fatal(err)
	}

	if err := backfillAdultLibrarySelection(db); err != nil {
		t.Fatal(err)
	}
	var setting model.Setting
	if err := db.First(&setting, "key = ?", adultLibraryIDsSettingKey).Error; err != nil {
		t.Fatal(err)
	}
	var ids []string
	if err := json.Unmarshal([]byte(setting.Value), &ids); err != nil {
		t.Fatal(err)
	}
	if len(ids) != 1 || ids[0] != adult.ID {
		t.Fatalf("backfilled ids = %v, want [%s]", ids, adult.ID)
	}

	// Unchecking after the backfill must stick: the marker prevents a rerun.
	if err := db.Save(&model.Setting{Key: adultLibraryIDsSettingKey, Value: "[]"}).Error; err != nil {
		t.Fatal(err)
	}
	if err := backfillAdultLibrarySelection(db); err != nil {
		t.Fatal(err)
	}
	if err := db.First(&setting, "key = ?", adultLibraryIDsSettingKey).Error; err != nil {
		t.Fatal(err)
	}
	if setting.Value != "[]" {
		t.Fatalf("selection was re-backfilled: %q", setting.Value)
	}
}
