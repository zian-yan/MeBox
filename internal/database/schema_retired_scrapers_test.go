package database

import (
	"errors"
	"path/filepath"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/truewhile/MeBox/internal/model"
)

// TestAutoMigrateRemovesRetiredScrapers 守住「刮削器只剩 TMDb + 成人源」的升级路径：
// 老库里的豆瓣/Bangumi/TheTVDB/Fanart 凭证行必须被物理删除，库级 provider 引用
// 也必须被裁掉，否则前端会继续展示已移除的刮削源、后端还会尝试读取它们的密钥。
func TestAutoMigrateRemovesRetiredScrapers(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "mebox.db")), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatal(err)
	}
	// 先注册关闭，后进先出保证它在 TempDir 清理之前执行（Windows 会锁文件）。
	if sqlDB, err := db.DB(); err == nil {
		t.Cleanup(func() { _ = sqlDB.Close() })
	}
	if err := db.AutoMigrate(&model.APIConfig{}, &model.Library{}); err != nil {
		t.Fatal(err)
	}

	seeded := []model.APIConfig{
		{Provider: "tmdb", Enabled: true},
		{Provider: "adult", Enabled: true},
		{Provider: "metatube", Enabled: true},
		{Provider: "douban", Enabled: true},
		{Provider: "bangumi", Enabled: true},
		{Provider: "thetvdb", Enabled: true},
		{Provider: "fanart", Enabled: true},
	}
	if err := db.Create(&seeded).Error; err != nil {
		t.Fatal(err)
	}
	lib := model.Library{
		Name: "电视剧", Path: filepath.Join(t.TempDir(), "tv"), Type: "tv", Enabled: true,
		ScrapeConfig: model.LibraryScrapeConfig{
			MetadataFetchers: []string{"tmdb", "douban", "bangumi", "thetvdb"},
			ImageFetchers:    []string{"fanart"},
		},
	}
	if err := db.Create(&lib).Error; err != nil {
		t.Fatal(err)
	}

	if err := AutoMigrate(db); err != nil {
		t.Fatalf("AutoMigrate: %v", err)
	}

	var providers []string
	if err := db.Model(&model.APIConfig{}).Order("provider asc").Pluck("provider", &providers).Error; err != nil {
		t.Fatal(err)
	}
	wantProviders := []string{"adult", "metatube", "tmdb"}
	if len(providers) != len(wantProviders) {
		t.Fatalf("providers = %v, want %v", providers, wantProviders)
	}
	for i := range wantProviders {
		if providers[i] != wantProviders[i] {
			t.Fatalf("providers = %v, want %v", providers, wantProviders)
		}
	}
	// 软删会留下占用 provider 唯一索引的旧行，所以必须是物理删除。
	for _, retired := range []string{"douban", "bangumi", "thetvdb", "fanart"} {
		var row model.APIConfig
		err := db.Unscoped().First(&row, "provider = ?", retired).Error
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			t.Fatalf("retired provider %s still present (err=%v)", retired, err)
		}
	}

	var got model.Library
	if err := db.First(&got, "id = ?", lib.ID).Error; err != nil {
		t.Fatal(err)
	}
	if len(got.ScrapeConfig.MetadataFetchers) != 1 || got.ScrapeConfig.MetadataFetchers[0] != "tmdb" {
		t.Fatalf("metadata_fetchers = %v, want [tmdb]", got.ScrapeConfig.MetadataFetchers)
	}
	if len(got.ScrapeConfig.ImageFetchers) != 0 {
		t.Fatalf("image_fetchers = %v, want empty (falls back to tmdb)", got.ScrapeConfig.ImageFetchers)
	}
}
