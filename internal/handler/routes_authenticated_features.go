package handler

import (
	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/middleware"
	"github.com/truewhile/MeBox/internal/service"
)

func registerAuthedFileRoutes(authed *gin.RouterGroup, svc *service.Container) {
	// 只读目录浏览：媒体库路径选择与阅读器的「从服务器选书」都依赖它。
	// 文件管理页面（新建/重命名/删除/移动）已移除，对应的写接口不再暴露。
	authed.GET("/files", middleware.AdminRequired(), browseFilesHandler(svc))
}

func registerAuthedDLNARoutes(authed *gin.RouterGroup, svc *service.Container) {
	authed.GET("/dlna/devices", dlnaListHandler(svc))
	authed.POST("/dlna/cast", dlnaCastHandler(svc))
}

func registerAuthedRealtimeRoutes(authed *gin.RouterGroup, svc *service.Container) {
	// These streams carry operator tasks, including filesystem paths and scan
	// errors. Their payloads are not scoped to an individual user's libraries.
	authed.GET("/ws", middleware.AdminRequired(), wsHandler(svc))
	authed.GET("/events", middleware.AdminRequired(), sseHandler(svc))
}
