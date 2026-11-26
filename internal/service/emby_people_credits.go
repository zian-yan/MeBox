package service

import (
	"context"
	"strings"

	"github.com/truewhile/MeBox/internal/model"
)

// Emby / Jellyfin 的演职员兼容层。
//
// BaseItemPerson（People 数组元素）只有 Id/Name/Role/Type/PrimaryImageTag 是
// 双方共有的字段，MeBox 额外下发 Overview（人物简介）——标准客户端会忽略
// 未知字段，而需要的客户端可以直接用。人物详情页（/Persons/{Name} 或
// /Items/{personId}）则按 BaseItemDto 的形状返回，把简介、生日、头像放进去。

// creditsToPeople 把持久化的演职员转换为 Emby 的 People 数组元素。
func (e *EmbyService) creditsToPeople(credits []model.MediaCredit) []map[string]any {
	if len(credits) == 0 {
		return []map[string]any{}
	}
	people := make([]map[string]any, 0, len(credits))
	for _, credit := range credits {
		personID := strings.TrimSpace(credit.PersonID)
		name := strings.TrimSpace(credit.Name)
		if personID == "" || name == "" {
			continue
		}
		person := map[string]any{
			"Id":   personID,
			"Name": name,
			"Type": firstNonEmptyString(credit.Type, "Actor"),
			"Role": strings.TrimSpace(credit.Role),
		}
		if tag := tmdbProfileTag(credit.ProfilePath); tag != "" {
			person["PrimaryImageTag"] = tag
		}
		if biography := strings.TrimSpace(credit.Biography); biography != "" {
			person["Overview"] = biography
		}
		people = append(people, person)
	}
	return people
}

// resolvePersistedPeople 读取已刮削落库的演职员（优先 TMDb 整剧级归属键）。
func (e *EmbyService) resolvePersistedPeople(ctx context.Context, m *model.Media) []map[string]any {
	if e == nil || e.repo == nil || e.repo.MediaCredit == nil || m == nil {
		return nil
	}
	credits := loadMediaCredits(ctx, e.repo, m)
	if len(credits) == 0 {
		return nil
	}
	people := e.creditsToPeople(credits)
	e.rememberPersonImages(people)
	return people
}

// Persons 对应 Emby 的 GET /Persons：按人物聚合后分页返回。
// SearchTerm（name）过滤与 Emby 语义一致，匹配姓名片段。
func (e *EmbyService) Persons(ctx context.Context, searchTerm string, limit int) (map[string]any, error) {
	if e == nil || e.repo == nil || e.repo.MediaCredit == nil {
		return emptyItemsEnvelope(0), nil
	}
	rows, err := e.repo.MediaCredit.ListPersons(ctx, searchTerm, limit)
	if err != nil {
		return nil, err
	}
	items := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		credit := model.MediaCredit{
			PersonID:    row.PersonID,
			Name:        row.Name,
			Type:        row.Type,
			ProfilePath: row.ProfilePath,
			ImageURL:    row.ImageURL,
			Biography:   row.Biography,
		}
		item := e.personDetailPayload(credit)
		item["ItemCount"] = row.ItemCount
		items = append(items, item)
	}
	return map[string]any{
		"Items":            items,
		"TotalRecordCount": int64(len(items)),
		"StartIndex":       0,
	}, nil
}

// PersonItem 对应 Emby 的 GET /Items/{Id}（人物）与 GET /Persons/{Name}。
// 找不到返回 nil，调用方继续走媒体条目流程。
func (e *EmbyService) PersonItem(ctx context.Context, idOrName string) (map[string]any, error) {
	if e == nil || e.repo == nil || e.repo.MediaCredit == nil {
		return nil, nil
	}
	idOrName = strings.TrimSpace(idOrName)
	if idOrName == "" {
		return nil, nil
	}
	credit, err := e.repo.MediaCredit.FindPerson(ctx, idOrName)
	if err != nil || credit == nil {
		return nil, err
	}
	return e.personDetailPayload(*credit), nil
}

// LooksLikePersonID 判断一个 ID 是否只可能是人物（用于 /Items/{id} 的分派）。
func LooksLikePersonID(id string) bool {
	id = strings.TrimSpace(id)
	if id == "" {
		return false
	}
	if _, ok := parseTMDbPersonID(id); ok {
		return true
	}
	return strings.HasPrefix(id, "person-")
}

// personDetailPayload 构造人物 BaseItemDto。
//
// 字段映射（Emby/Jellyfin 约定）：
//
//	Overview       ← biography
//	PremiereDate   ← birthday
//	EndDate        ← deathday
//	ProductionYear ← birthday 的年份
//	ImageTags.Primary / PrimaryImageTag ← 头像标签（客户端据此请求图片）
func (e *EmbyService) personDetailPayload(credit model.MediaCredit) map[string]any {
	item := map[string]any{
		"Id":               credit.PersonID,
		"Name":             credit.Name,
		"ServerId":         embyServerID,
		"Type":             "Person",
		"IsFolder":         false,
		"CanDelete":        false,
		"CanDownload":      false,
		"ImageTags":        map[string]string{},
		"BackdropImageTags": []string{},
	}
	if credit.Biography != "" {
		item["Overview"] = credit.Biography
	}
	if credit.PlaceOfBirth != "" {
		item["ProductionLocations"] = []string{credit.PlaceOfBirth}
	}
	if birth, ok := embyPremiereDate(credit.Birthday); ok {
		item["PremiereDate"] = birth
		item["ProductionYear"] = birth.Year()
	}
	if death, ok := embyPremiereDate(credit.Deathday); ok {
		item["EndDate"] = death
	}
	tag := tmdbProfileTag(credit.ProfilePath)
	if tag == "" && strings.TrimSpace(credit.ImageURL) != "" {
		// 非 TMDb 来源（MetaTube 等）没有 profile 路径，用 ID 当稳定标签。
		tag = credit.PersonID
	}
	if tag != "" {
		item["PrimaryImageTag"] = tag
		item["ImageTags"] = map[string]string{"Primary": tag}
	}
	return item
}
