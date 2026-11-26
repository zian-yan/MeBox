// Package handler — server-side directory browsing used by the React
// "select library path" dialog and the reader's server-file picker.
//
// 独立的文件管理器（新建目录 / 重命名 / 删除 / 移动）已移除，这里只保留
// 管理员可用的只读目录浏览能力。
package handler

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/service"
)

func browseFilesHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		path := c.Query("path")
		max, _ := strconv.Atoi(c.DefaultQuery("max", "1000"))
		recursive := strings.EqualFold(c.DefaultQuery("recursive", "false"), "true")
		listing, err := svc.FileManager.List(path, max, recursive)
		writeFileManagerResponse(c, listing, err)
	}
}

func writeFileManagerResponse(c *gin.Context, payload any, err error) {
	if err != nil {
		if errors.Is(err, service.ErrPathOutOfBounds) || errors.Is(err, service.ErrRootMutation) {
			c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, payload)
}
