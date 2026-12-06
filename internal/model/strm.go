// STRM 播放链路数据模型。
//
// STRM 同步/下载/上传等管理能力已下线，只保留播放与远程 Emby 挂载需要的数据：
// 网盘账号（凭据 + 远端 Emby 线路）与同步目录（作为本地 .strm 播放的白名单）。
// 历史同步记录、下载/上传队列、目录缓存表保留在数据库中但不再建模读写。
package model

import "time"

// Strm 提供方类型。cloud.Local 常量保持一致。
const (
	StrmProvider115        = "cloud115"    // 115 网盘（Cookie + 二维码登录）
	StrmProviderCloudDrive = "clouddrive2" // CloudDrive2（WebDAV 桥接）
	StrmProviderOpenList   = "openlist"    // OpenList / AList 兼容桥接
	StrmProviderLocal      = "local"       // 本地目录（无账号）
	StrmProviderEmbyRemote = "emby_remote" // 远程 Emby 服务器（API 网关聚合挂载，不走 STRM 同步）
)

// StrmAccount 是一个网盘账号（播放换链凭据；provider=emby_remote 时是远程 Emby 挂载）。
type StrmAccount struct {
	Base
	Name           string     `gorm:"size:128" json:"name"`             // 展示名
	Provider       string     `gorm:"size:32;index" json:"provider"`    // StrmProvider*
	Config         string     `gorm:"type:text" json:"-"`               // JSON：cookie / url / username / password / token
	Enabled        bool       `gorm:"default:true" json:"enabled"`      // 是否启用（禁用后同步跳过）
	LastTestAt     *time.Time `json:"last_test_at"`                     // 最近一次连通性测试
	LastTestResult string     `gorm:"size:512" json:"last_test_result"` // ok 或错误信息
	LastTestOK     bool       `json:"last_test_ok"`
}

// StrmSyncPath 是一条 STRM 目录配置。同步能力下线后它只作为本地 .strm 播放的
// 路径映射白名单（Provider/RemotePath/Enabled），其余同步参数保留以兼容既有数据。
type StrmSyncPath struct {
	Base
	Name       string `gorm:"size:128" json:"name"`            // 展示名
	AccountID  string `gorm:"size:36;index" json:"account_id"` // StrmAccount.ID；local 为空
	Provider   string `gorm:"size:32" json:"provider"`         // StrmProvider*（冗余，便于列表展示）
	RemotePath string `gorm:"size:1024" json:"remote_path"`    // 远端目录：115=目录ID，OpenList/CD2=路径，local=源目录
	// RemoteDisplayPath 是远端目录的完整展示路径（如 /电影/剧集）。115 的
	// RemotePath 是目录 ID，用户无法辨认，浏览选择或按 ID 反查时把人类可读
	// 路径存到这里；路径型网盘（CD2/OpenList）与 local 留空（RemotePath 即路径）。
	RemoteDisplayPath string `gorm:"size:1024" json:"remote_display_path"`
	LocalPath         string `gorm:"size:1024" json:"local_path"` // STRM/元数据本地输出目录
	// STRM 链接配置（空值继承全局 strm.* 设置）
	StrmBaseURL     string     `gorm:"size:512" json:"strm_base_url"`                  // 覆盖 strm.base_url
	VideoExt        string     `gorm:"size:512" json:"video_ext"`                      // 逗号分隔，覆盖 strm.video_ext
	MetaExt         string     `gorm:"size:512" json:"meta_ext"`                       // 逗号分隔，覆盖 strm.meta_ext
	ExcludeName     string     `gorm:"size:512" json:"exclude_name"`                   // 逗号分隔，文件名包含即跳过
	MinVideoSizeMB  int64      `json:"min_video_size_mb"`                              // 小于该大小（MB）的视频不生成 STRM
	AddPath         int        `json:"add_path"`                                       // STRM 链接 path 参数：1=完整远端路径 2=仅文件名 3=不带
	DownloadMeta    bool       `gorm:"default:true" json:"download_meta"`              // 同步时下载元数据文件（nfo/图片/字幕）
	UploadMeta      bool       `json:"upload_meta"`                                    // 同步时把本地元数据上传到远端
	DeleteDir       bool       `json:"delete_dir"`                                     // 清理多余文件时删除空目录
	// KeepExt=true 时为每个视频生成 name.mkv.strm / name.mp4.strm（保留全部版本）；
	// false（默认）时同名不同扩展只择优生成一条 name.strm，避免互相覆盖与来回抖动。
	KeepExt bool `json:"keep_ext"`
	Cron            string     `gorm:"size:128" json:"cron"`                           // 5 段 cron 表达式（可选）
	EnableCron      bool       `json:"enable_cron"`                                    // 是否按 Cron 定时同步
	SyncMode        string     `gorm:"size:32;default:'incremental'" json:"sync_mode"` // 默认同步模式：incremental / full
	Enabled         bool       `gorm:"default:true" json:"enabled"`
	LastSyncAt      *time.Time `json:"last_sync_at"`
	LastSyncStatus  string     `gorm:"size:16" json:"last_sync_status"` // idle/running/ok/error/canceled
	LastSyncMessage string     `gorm:"size:1024" json:"last_sync_message"`
}


