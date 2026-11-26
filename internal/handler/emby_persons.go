package handler

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/service"
)

// embyPersonsHandler 对应 Emby 的 GET /Persons。
//
// Emby/Jellyfin 客户端的人物库与「演职人员」页签会请求这个接口。返回的是
// 按人物聚合后的 BaseItemDto（Type=Person），带 Overview 与 PrimaryImageTag，
// 客户端点进某个人物时再请求 /Items/{personId} 或 /Persons/{name}。
func embyPersonsHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		if svc == nil || svc.Emby == nil {
			c.JSON(http.StatusOK, gin.H{"Items": []any{}, "TotalRecordCount": 0, "StartIndex": 0})
			return
		}
		searchTerm := firstQueryValue(c, "SearchTerm", "searchTerm", "searchterm")
		limit, _ := strconv.Atoi(firstQueryValue(c, "Limit", "limit"))
		out, err := svc.Emby.Persons(c.Request.Context(), searchTerm, limit)
		if err != nil || out == nil {
			c.JSON(http.StatusOK, gin.H{"Items": []any{}, "TotalRecordCount": 0, "StartIndex": 0})
			return
		}
		c.JSON(http.StatusOK, out)
	}
}

// embyPersonByIDHandler 对应 Emby 的 GET /Persons/{Name}。
//
// Emby 的路径参数是「人物名称」，Jellyfin 用人物 ID；两者都先按 person_id
// 精确匹配，再退回按姓名匹配，所以同时兼容两种客户端。
func embyPersonByIDHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		name := strings.TrimSpace(c.Param("name"))
		if name == "" || svc == nil || svc.Emby == nil {
			c.Status(http.StatusNotFound)
			return
		}
		out, err := svc.Emby.PersonItem(c.Request.Context(), name)
		if err != nil || out == nil {
			c.Status(http.StatusNotFound)
			return
		}
		c.JSON(http.StatusOK, out)
	}
}
