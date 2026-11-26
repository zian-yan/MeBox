package service

import (
	"context"
	"strings"

	"github.com/truewhile/MeBox/internal/model"
)

// tmdbDefaultImageCDN 是 TMDb 官方图片 CDN，仅用于补全历史记录的直链。
// 刮削写入时已经按配置（可能被镜像代理替换）存过 ImageURL。
const tmdbDefaultImageCDN = "https://image.tmdb.org/t/p/w300"

// MediaCreditView 是 Web 详情页消费的演职员视图。
//
// 与 Emby 的 BaseItemPerson 保持一致的部分是 name/role/type/image_url；
// biography 是 Web 独有的补充字段。
type MediaCreditView struct {
	ID           string `json:"id"`
	PersonID     string `json:"person_id"`
	Name         string `json:"name"`
	Role         string `json:"role,omitempty"`
	Type         string `json:"type"`
	ImageURL     string `json:"image_url,omitempty"`
	Biography    string `json:"biography,omitempty"`
	Birthday     string `json:"birthday,omitempty"`
	PlaceOfBirth string `json:"place_of_birth,omitempty"`
	SortOrder    int    `json:"sort_order"`
}

// mediaCreditViews 把持久化记录转换为前端视图，并补全头像地址。
//
// 头像优先使用统一产物目录里已落盘的文件（artifactRoot 非空时），这样图片
// 不依赖上游 CDN 的可用性；没有本地文件才退回远程直链。
func mediaCreditViews(credits []model.MediaCredit, artifactRoot string) []MediaCreditView {
	if len(credits) == 0 {
		return nil
	}
	out := make([]MediaCreditView, 0, len(credits))
	for _, credit := range credits {
		imageURL := strings.TrimSpace(credit.ImageURL)
		profilePath := strings.TrimSpace(credit.ProfilePath)
		if path, ok := ArtifactPersonImageFile(artifactRoot, credit.PersonID); ok {
			imageURL = path
		} else if imageURL == "" && profilePath != "" && tmdbProfilePathRE.MatchString(profilePath) {
			imageURL = tmdbDefaultImageCDN + profilePath
		}
		out = append(out, MediaCreditView{
			ID:           credit.ID,
			PersonID:     credit.PersonID,
			Name:         credit.Name,
			Role:         credit.Role,
			Type:         firstNonEmptyString(credit.Type, "Actor"),
			ImageURL:     imageURL,
			Biography:    credit.Biography,
			Birthday:     credit.Birthday,
			PlaceOfBirth: credit.PlaceOfBirth,
			SortOrder:    credit.SortOrder,
		})
	}
	return out
}

// MediaCredits 返回一条媒体（或它所属剧集）的演职员，供 Web 详情页与
// 剧集详情页调用。剧集条目按整剧级归属键读取，因此每一集看到的是同一份
// 演员表。
func (s *MediaService) MediaCredits(ctx context.Context, mediaID string) ([]MediaCreditView, error) {
	if s == nil || s.repo == nil {
		return nil, nil
	}
	m, err := s.repo.Media.FindByID(ctx, mediaID)
	if err != nil || m == nil {
		return nil, err
	}
	return mediaCreditViews(loadMediaCredits(ctx, s.repo, m), mediaArtifactRoot(ctx, s.cfg, s.repo)), nil
}
