package repository

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

// ─── StrmAccount ───────────────────────────────────────────────────────────────

// StrmAccountRepository persists model.StrmAccount.
type StrmAccountRepository struct{ db *gorm.DB }

func (r *StrmAccountRepository) Create(ctx context.Context, a *model.StrmAccount) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Create(a).Error
	})
}

func (r *StrmAccountRepository) FindByID(ctx context.Context, id string) (*model.StrmAccount, error) {
	var a model.StrmAccount
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&a).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (r *StrmAccountRepository) List(ctx context.Context) ([]model.StrmAccount, error) {
	var rows []model.StrmAccount
	err := r.db.WithContext(ctx).Order("created_at desc").Find(&rows).Error
	return rows, err
}

func (r *StrmAccountRepository) Update(ctx context.Context, a *model.StrmAccount) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Model(&model.StrmAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"name":             a.Name,
			"provider":         a.Provider,
			"config":           a.Config,
			"enabled":          a.Enabled,
			"last_test_at":     a.LastTestAt,
			"last_test_result": a.LastTestResult,
			"last_test_ok":     a.LastTestOK,
			"updated_at":       time.Now(),
		}).Error
	})
}

// UpdateTestResult updates only connectivity-test metadata. Callers that touch
// account credentials must not use Update with a snapshot read before Ping:
// a 115 token refresh can persist new tokens while Ping is running, and writing
// the stale snapshot back would revoke the freshly rotated credentials.
func (r *StrmAccountRepository) UpdateTestResult(ctx context.Context, id string, at time.Time, result string, ok bool) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Model(&model.StrmAccount{}).Where("id = ?", id).Updates(map[string]any{
			"last_test_at":     at,
			"last_test_result": result,
			"last_test_ok":     ok,
			"updated_at":       time.Now(),
		}).Error
	})
}

func (r *StrmAccountRepository) Delete(ctx context.Context, id string) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Unscoped().Where("id = ?", id).Delete(&model.StrmAccount{}).Error
	})
}

// ─── StrmSyncPath ──────────────────────────────────────────────────────────────

// StrmSyncPathRepository persists model.StrmSyncPath.
//
// 同步能力下线后仍保留完整读写：本地 .strm 播放需要 List 做路径映射白名单，
// 历史数据仍可能通过账号/挂载流程维护。
type StrmSyncPathRepository struct{ db *gorm.DB }

func (r *StrmSyncPathRepository) Create(ctx context.Context, p *model.StrmSyncPath) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Create(p).Error
	})
}

func (r *StrmSyncPathRepository) FindByID(ctx context.Context, id string) (*model.StrmSyncPath, error) {
	var p model.StrmSyncPath
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *StrmSyncPathRepository) List(ctx context.Context) ([]model.StrmSyncPath, error) {
	var rows []model.StrmSyncPath
	err := r.db.WithContext(ctx).Order("created_at desc").Find(&rows).Error
	return rows, err
}

func (r *StrmSyncPathRepository) Update(ctx context.Context, p *model.StrmSyncPath) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Model(&model.StrmSyncPath{}).Where("id = ?", p.ID).Updates(map[string]any{
			"name":                p.Name,
			"account_id":          p.AccountID,
			"provider":            p.Provider,
			"remote_path":         p.RemotePath,
			"remote_display_path": p.RemoteDisplayPath,
			"local_path":          p.LocalPath,
			"strm_base_url":       p.StrmBaseURL,
			"video_ext":           p.VideoExt,
			"meta_ext":            p.MetaExt,
			"exclude_name":        p.ExcludeName,
			"min_video_size_mb":   p.MinVideoSizeMB,
			"add_path":            p.AddPath,
			"download_meta":       p.DownloadMeta,
			"upload_meta":         p.UploadMeta,
			"delete_dir":          p.DeleteDir,
			"keep_ext":            p.KeepExt,
			"cron":                p.Cron,
			"enable_cron":         p.EnableCron,
			"sync_mode":           p.SyncMode,
			"enabled":             p.Enabled,
			"last_sync_at":        p.LastSyncAt,
			"last_sync_status":    p.LastSyncStatus,
			"last_sync_message":   p.LastSyncMessage,
			"updated_at":          time.Now(),
		}).Error
	})
}

func (r *StrmSyncPathRepository) Delete(ctx context.Context, id string) error {
	return withSQLiteBusyRetry(ctx, func() error {
		return r.db.WithContext(ctx).Unscoped().Where("id = ?", id).Delete(&model.StrmSyncPath{}).Error
	})
}
