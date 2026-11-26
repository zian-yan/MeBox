package repository

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/truewhile/MeBox/internal/model"
)

// MediaCreditRepository persists media_credits rows (cast & crew per title).
type MediaCreditRepository struct{ db *gorm.DB }

// CreditPerson 是按人物聚合后的摘要，供 Emby 的 /Persons 列表使用。
type CreditPerson struct {
	PersonID    string `json:"person_id"`
	Name        string `json:"name"`
	Type        string `json:"type"`
	ProfilePath string `json:"profile_path"`
	ImageURL    string `json:"image_url"`
	Biography   string `json:"biography"`
	ItemCount   int    `json:"item_count"`
}

// ReplaceOwner 用新的演职员集合整体替换某个归属键下的记录。
//
// 整体替换（而不是逐条 upsert）让「重新刮削」可以清掉已经被 TMDb 删除的
// 演职员，同时保持写入是幂等的。整个操作在一个事务里完成，避免读到一半
// 的空集合。
func (r *MediaCreditRepository) ReplaceOwner(ctx context.Context, ownerKey string, credits []model.MediaCredit) error {
	ownerKey = strings.TrimSpace(ownerKey)
	if r == nil || ownerKey == "" {
		return nil
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// 硬删除：唯一索引 (owner_key, person_id, type) 不包含 deleted_at，
		// 软删除的旧行会与重新插入的同名记录冲突。演职员是派生数据，直接清除。
		if err := tx.Unscoped().Where("owner_key = ?", ownerKey).Delete(&model.MediaCredit{}).Error; err != nil {
			return err
		}
		if len(credits) == 0 {
			return nil
		}
		rows := make([]model.MediaCredit, len(credits))
		copy(rows, credits)
		for i := range rows {
			rows[i].OwnerKey = ownerKey
		}
		return tx.CreateInBatches(rows, 100).Error
	})
}

// ListByOwner 返回某个归属键下的演职员，按原始顺序排列。
func (r *MediaCreditRepository) ListByOwner(ctx context.Context, ownerKey string) ([]model.MediaCredit, error) {
	ownerKey = strings.TrimSpace(ownerKey)
	if r == nil || ownerKey == "" {
		return nil, nil
	}
	var rows []model.MediaCredit
	err := r.db.WithContext(ctx).
		Where("owner_key = ?", ownerKey).
		Order("CASE WHEN type = 'Actor' THEN 0 ELSE 1 END, sort_order asc, name asc").
		Find(&rows).Error
	return rows, err
}

// ListByOwners 批量返回多个归属键下的演职员（列表页一次请求只查一次）。
func (r *MediaCreditRepository) ListByOwners(ctx context.Context, ownerKeys []string) (map[string][]model.MediaCredit, error) {
	out := map[string][]model.MediaCredit{}
	if r == nil || len(ownerKeys) == 0 {
		return out, nil
	}
	keys := make([]string, 0, len(ownerKeys))
	seen := map[string]struct{}{}
	for _, key := range ownerKeys {
		key = strings.TrimSpace(key)
		if key == "" {
			continue
		}
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		keys = append(keys, key)
	}
	if len(keys) == 0 {
		return out, nil
	}
	var rows []model.MediaCredit
	if err := r.db.WithContext(ctx).
		Where("owner_key IN ?", keys).
		Order("CASE WHEN type = 'Actor' THEN 0 ELSE 1 END, sort_order asc, name asc").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	for i := range rows {
		out[rows[i].OwnerKey] = append(out[rows[i].OwnerKey], rows[i])
	}
	return out, nil
}

// LastUpdatedAt 返回归属键下最近一次写入时间，用于避免整剧刮削逐集重复刷新。
func (r *MediaCreditRepository) LastUpdatedAt(ctx context.Context, ownerKey string) (time.Time, bool, error) {
	ownerKey = strings.TrimSpace(ownerKey)
	if r == nil || ownerKey == "" {
		return time.Time{}, false, nil
	}
	var value sql.NullTime
	err := r.db.WithContext(ctx).Model(&model.MediaCredit{}).
		Where("owner_key = ?", ownerKey).
		Select("MAX(updated_at)").
		Scan(&value).Error
	if err != nil || !value.Valid {
		return time.Time{}, false, err
	}
	return value.Time, true, nil
}

// CountByOwner 报告归属键下已有多少条记录，用于跳过重复刮削。
func (r *MediaCreditRepository) CountByOwner(ctx context.Context, ownerKey string) (int64, error) {
	ownerKey = strings.TrimSpace(ownerKey)
	if r == nil || ownerKey == "" {
		return 0, nil
	}
	var count int64
	err := r.db.WithContext(ctx).Model(&model.MediaCredit{}).
		Where("owner_key = ?", ownerKey).Count(&count).Error
	return count, err
}

// PersonProfiles 批量取人物简介。人物简介是全局信息（同一演员在多部作品里
// 完全一样），所以这里按 PersonID 去重读取，刮削时据此跳过重复的详情请求。
func (r *MediaCreditRepository) PersonProfiles(ctx context.Context, personIDs []string) (map[string]model.MediaCredit, error) {
	out := map[string]model.MediaCredit{}
	if r == nil || len(personIDs) == 0 {
		return out, nil
	}
	ids := make([]string, 0, len(personIDs))
	seen := map[string]struct{}{}
	for _, id := range personIDs {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	if len(ids) == 0 {
		return out, nil
	}
	var rows []model.MediaCredit
	err := r.db.WithContext(ctx).
		Select("person_id, name, profile_path, image_url, biography, birthday, deathday, place_of_birth, type").
		Where("person_id IN ? AND (biography <> '' OR birthday <> '' OR place_of_birth <> '')", ids).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	for i := range rows {
		if _, ok := out[rows[i].PersonID]; ok {
			continue
		}
		out[rows[i].PersonID] = rows[i]
	}
	return out, nil
}

// FindPerson 按人物 ID 或姓名解析一个演职员记录（取任意一条）。
func (r *MediaCreditRepository) FindPerson(ctx context.Context, idOrName string) (*model.MediaCredit, error) {
	idOrName = strings.TrimSpace(idOrName)
	if r == nil || idOrName == "" {
		return nil, nil
	}
	var row model.MediaCredit
	q := r.db.WithContext(ctx).Model(&model.MediaCredit{}).
		Where("person_id = ?", idOrName)
	err := q.Order("biography desc").First(&row).Error
	if err == nil {
		return &row, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	err = r.db.WithContext(ctx).Model(&model.MediaCredit{}).
		Where("LOWER(name) = LOWER(?)", idOrName).
		Order("biography desc").First(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &row, nil
}

// ListPersons 聚合全部演职员，按参演作品数倒序返回，供 Emby /Persons 使用。
func (r *MediaCreditRepository) ListPersons(ctx context.Context, search string, limit int) ([]CreditPerson, error) {
	if r == nil {
		return nil, nil
	}
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	q := r.db.WithContext(ctx).Model(&model.MediaCredit{}).
		Select("person_id AS person_id, MAX(name) AS name, MIN(type) AS type, " +
			"MAX(profile_path) AS profile_path, MAX(image_url) AS image_url, " +
			"MAX(biography) AS biography, COUNT(DISTINCT owner_key) AS item_count").
		Group("person_id")
	if term := strings.TrimSpace(search); term != "" {
		like := "%" + strings.ToLower(term) + "%"
		q = q.Where("LOWER(name) LIKE ?", like)
	}
	var rows []CreditPerson
	if err := q.Order("item_count desc, name asc").Limit(limit).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// DeleteByMediaID 在媒体行被删除时清掉它作为「最近写入者」的记录。
func (r *MediaCreditRepository) DeleteByMediaID(ctx context.Context, mediaID string) error {
	mediaID = strings.TrimSpace(mediaID)
	if r == nil || mediaID == "" {
		return nil
	}
	return r.db.WithContext(ctx).Unscoped().Where("media_id = ?", mediaID).Delete(&model.MediaCredit{}).Error
}
