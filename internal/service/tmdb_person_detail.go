package service

import (
	"context"
	"net/url"
	"strconv"
	"strings"
)

// TMDbPersonProfile 是 /person/{id} 的简化结果，只保留刮削与客户端展示需要的字段。
type TMDbPersonProfile struct {
	ID           int
	Name         string
	Biography    string
	Birthday     string
	Deathday     string
	PlaceOfBirth string
	ProfilePath  string
}

// GetPersonDetails 拉取人物详情（简介 / 生日 / 出生地 / 头像路径）。
//
// 语言固定 zh-CN，与搜索、演职员列表保持一致：Emby/Jellyfin 客户端展示的
// 演职员姓名、角色名与简介因此同属一种语言，不会出现姓名中文而简介英文的混排。
func (t *TMDbProvider) GetPersonDetails(ctx context.Context, personID int) (*TMDbPersonProfile, error) {
	if t == nil || t.cfg == nil || personID <= 0 {
		return nil, nil
	}
	apiKey := t.resolveAPIKey(ctx)
	if strings.TrimSpace(apiKey) == "" {
		return nil, nil
	}
	q := url.Values{}
	q.Set("api_key", apiKey)
	q.Set("language", "zh-CN")
	endpoint := t.resolveBaseURL(ctx) + "/person/" + strconv.Itoa(personID) + "?" + q.Encode()

	var r struct {
		ID           int    `json:"id"`
		Name         string `json:"name"`
		Biography    string `json:"biography"`
		Birthday     string `json:"birthday"`
		Deathday     string `json:"deathday"`
		PlaceOfBirth string `json:"place_of_birth"`
		ProfilePath  string `json:"profile_path"`
	}
	if err := t.getJSON(ctx, endpoint, &r); err != nil {
		return nil, err
	}
	return &TMDbPersonProfile{
		ID:           r.ID,
		Name:         strings.TrimSpace(r.Name),
		Biography:    strings.TrimSpace(r.Biography),
		Birthday:     strings.TrimSpace(r.Birthday),
		Deathday:     strings.TrimSpace(r.Deathday),
		PlaceOfBirth: strings.TrimSpace(r.PlaceOfBirth),
		ProfilePath:  strings.TrimSpace(r.ProfilePath),
	}, nil
}
