package model

// MediaCredit 是一条「作品 → 人物」的演职员记录，供 Web 详情页与
// Emby/Jellyfin 客户端的 People 字段使用。
//
// 设计要点：
//   - OwnerKey 决定这条记录属于哪一份「演职员集合」，而不是属于某一集。
//     电影用 tmdb:movie:{id}，剧集用 tmdb:tv:{id}（TMDb 的 aggregate_credits
//     是整剧级别的，同一部剧的所有分集共用同一份集合），没有 TMDb 身份的
//     条目退化为 media:{media_id}。
//     这样一部 100 集的剧只落一份演员表，而不是 100 份。
//   - MediaID 只是「最近一次写入时所在的媒体行」，用于 Web 端快速取用；
//     读取时优先按 OwnerKey 查，避免某集被删除后演员表整体消失。
//   - PersonID 与 Emby 输出的 People[].Id 完全一致（person~tmdb~N 或
//     person-<hash>），因此客户端可以用该 ID 直接请求 /Items/{Id}/Images。
type MediaCredit struct {
	Base
	// OwnerKey 是演职员集合的归属键，见上面的说明。
	OwnerKey string `gorm:"size:96;not null;uniqueIndex:idx_media_credit_identity,priority:1" json:"owner_key"`
	// PersonID 是 MeBox 内部人物 ID（与 Emby People[].Id 相同）。
	PersonID string `gorm:"size:64;not null;uniqueIndex:idx_media_credit_identity,priority:2;index" json:"person_id"`
	// Type 是 Emby BaseItemPerson.Type：Actor / Director / Writer / Producer / Composer。
	Type string `gorm:"size:32;not null;uniqueIndex:idx_media_credit_identity,priority:3" json:"type"`
	// MediaID 记录最近一次写入该集合的媒体行。
	MediaID string `gorm:"size:36;index" json:"media_id,omitempty"`
	// Source 标记数据来源：tmdb / metatube / nfo。
	Source string `gorm:"size:16;index" json:"source,omitempty"`
	// SourcePersonID 是来源站点的人物 ID（TMDb person id）。
	SourcePersonID int `gorm:"index" json:"source_person_id,omitempty"`
	// Name 是人物姓名（已按刮削语言本地化）。
	Name string `gorm:"size:255;not null" json:"name"`
	// Role 是角色名；同一个演员在同剧中扮演多个角色时用 " / " 连接。
	Role string `gorm:"size:512" json:"role,omitempty"`
	// ProfilePath 是来源站点的头像相对路径（TMDb 的 /xxxx.jpg）。
	ProfilePath string `gorm:"size:512" json:"profile_path,omitempty"`
	// ImageURL 是可直连的头像绝对地址，来源站点没有稳定路径时才写。
	ImageURL string `gorm:"size:1024" json:"image_url,omitempty"`
	// Biography 是人物简介（TMDb person.biography）。
	Biography string `gorm:"type:text" json:"biography,omitempty"`
	// Birthday / Deathday 使用 YYYY-MM-DD，供 Emby 的 PremiereDate / EndDate 映射。
	Birthday string `gorm:"size:32" json:"birthday,omitempty"`
	Deathday string `gorm:"size:32" json:"deathday,omitempty"`
	// PlaceOfBirth 是出生地。
	PlaceOfBirth string `gorm:"size:255" json:"place_of_birth,omitempty"`
	// SortOrder 保留演职员表的原始顺序（TMDb 的 cast order / crew 顺序）。
	SortOrder int `gorm:"default:0" json:"sort_order"`
}

// TableName 固定表名，避免不同方言下复数化规则差异。
func (MediaCredit) TableName() string { return "media_credits" }
