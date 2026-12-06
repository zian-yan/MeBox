// Package handler — admin-only routes.
package handler

import (
	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/config"
	"github.com/truewhile/MeBox/internal/middleware"
	"github.com/truewhile/MeBox/internal/service"
)

func registerAdminRoutes(api *gin.RouterGroup, cfg *config.Config, svc *service.Container) {
	admin := api.Group("/admin")
	admin.Use(middleware.AuthRequired(cfg.Secrets.JWTSecret), middleware.AdminRequired())
	registerAdminUserRoutes(admin, svc)
	admin.GET("/tasks", backgroundTasksHandler(svc))
	admin.GET("/quality", mediaQualityHandler(svc))
	registerAdminPermissionRoutes(admin, svc)
	registerAdminSystemRoutes(admin, svc)
	registerAdminBackupRoutes(admin, svc)
	registerAdminAPIConfigRoutes(admin, svc)
	registerAdminRecognitionWordRoutes(admin, svc)
	registerAdminStrmRoutes(admin, svc)
	registerAdminScraperRoutes(admin, svc)
	registerAdminDatabaseRoutes(admin, svc)

	// FFmpeg/FFprobe 工具：状态查询 + 一键下载安装（自动匹配当前平台）。
	admin.GET("/tools/ffmpeg/status", ffToolsStatusHandler(svc))
	admin.POST("/tools/ffmpeg/install", ffToolsInstallHandler(svc))
}

func registerAdminScraperRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/scraper/queue", listScrapeQueueHandler(svc))
	admin.POST("/scraper/queue/:id/cancel", cancelScrapeTaskHandler(svc))
	admin.POST("/scraper/queue/:id/retry", retryScrapeTaskHandler(svc))
	admin.DELETE("/scraper/queue/:id", deleteScrapeTaskHandler(svc))
	admin.POST("/scraper/queue/batch", batchActionScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/clear-done", clearDoneScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/clear-finished", clearFinishedScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/clear-canceled", clearCanceledScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/clear-failed", clearFailedScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/retry-failed", retryAllFailedScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/cancel-pending", cancelPendingScrapeTasksHandler(svc))
	admin.POST("/scraper/queue/enqueue-library/:id", enqueueLibraryScrapeHandler(svc))
	admin.POST("/scraper/queue/enqueue-all", enqueueAllScrapeHandler(svc))
	admin.POST("/media/repair-rescrape", enqueueAllScrapeHandler(svc))
	admin.POST("/libraries/:id/repair-rescrape", enqueueLibraryScrapeHandler(svc))
}

// registerAdminStrmRoutes 只保留账号维度：远程 Emby 挂载（provider=emby_remote）
// 仍需要账号 CRUD 与连通性测试。STRM 同步目录、同步记录、下载/上传队列、
// 全局设置、115 扫码授权、远端目录浏览与本地目录选择端点已随管理模块下线。
func registerAdminStrmRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/strm/accounts", listStrmAccountsHandler(svc))
	admin.POST("/strm/accounts", createStrmAccountHandler(svc))
	admin.PUT("/strm/accounts/:id", updateStrmAccountHandler(svc))
	admin.DELETE("/strm/accounts/:id", deleteStrmAccountHandler(svc))
	admin.POST("/strm/accounts/:id/test", testStrmAccountHandler(svc))
}

func registerAdminUserRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/users/limit", getUserLimitHandler(svc))
	admin.PUT("/users/limit", updateUserLimitHandler(svc))
	admin.GET("/users", listUsersHandler(svc))
	admin.POST("/users", createUserHandler(svc))
	admin.PATCH("/users/:id", updateUserHandler(svc))
	admin.PATCH("/users/:id/password", resetUserPasswordHandler(svc))
	admin.PATCH("/users/:id/status", updateUserStatusHandler(svc))
	admin.PATCH("/users/:id/role", adminUpdateRoleHandler(svc))
	admin.PATCH("/users/:id/libraries", updateUserLibrariesHandler(svc))
	admin.DELETE("/users/:id", deleteUserHandler(svc))
	// 设备代管：管理员可查看并踢掉任意用户的设备。
	admin.GET("/users/:id/devices", adminUserDevicesHandler(svc))
	admin.POST("/users/:id/devices/kick-all", adminKickAllUserDevicesHandler(svc))
	admin.POST("/users/:id/devices/:deviceID/kick", adminKickUserDeviceHandler(svc))
	admin.GET("/settings", listSettingsHandler(svc))
	admin.PUT("/settings", updateSettingHandler(svc))
	admin.POST("/telegram/test", testTelegramHandler(svc))
	admin.POST("/adult/test-scraper", testAdultScraperHandler(svc))
	admin.GET("/logs", recentLogsHandler(svc))
}

func registerAdminPermissionRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/users/:id/permissions", getUserPermissionsHandler(svc))
	admin.PUT("/users/:id/permissions", updateUserPermissionsHandler(svc))
	admin.POST("/users/:id/permissions/reset", resetUserPermissionsHandler(svc))
}

func registerAdminSystemRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/system/update", systemUpdateStatusHandler(svc))
	admin.POST("/system/update/check", systemUpdateCheckHandler(svc))
	admin.POST("/system/update/apply", systemUpdateApplyHandler(svc))
}

func registerAdminBackupRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/backups", listBackupsHandler(svc))
	admin.POST("/backups", createBackupHandler(svc))
	admin.GET("/backups/download", downloadBackupHandler(svc))
	admin.DELETE("/backups", deleteBackupHandler(svc))
	admin.POST("/backups/restore", restoreBackupHandler(svc))
}

func registerAdminAPIConfigRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/api-configs", listAPIConfigsHandler(svc))
	admin.GET("/api-configs/:provider", getAPIConfigHandler(svc))
	admin.PUT("/api-configs/:provider", updateAPIConfigHandler(svc))
	admin.DELETE("/api-configs/:provider", deleteAPIConfigHandler(svc))
	admin.POST("/api-configs/:provider/test", testAPIConfigHandler(svc))
}

func registerAdminRecognitionWordRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/recognition-words", getRecognitionWordsHandler(svc))
	admin.PUT("/recognition-words", saveRecognitionWordsHandler(svc))
	admin.POST("/recognition-words/sync", syncRecognitionWordsHandler(svc))
	admin.POST("/recognition-words/test", testRecognitionWordsHandler(svc))
}

func registerAdminDatabaseRoutes(admin *gin.RouterGroup, svc *service.Container) {
	admin.GET("/database/status", getDatabaseStatusHandler(svc))
	admin.POST("/database/test", testDatabaseHandler(svc))
	admin.POST("/database/migrate", migrateDatabaseHandler(svc))
	admin.POST("/database/save-config", saveDatabaseConfigHandler(svc))
}
