// .strm 播放端点：公开路由 /api/strm/play/:provider/*filepath（无 JWT）。
//
// Emby / Infuse 等客户端直接请求该端点，服务端把 STRM 目标解析成本地文件、
// 反向代理或 302 直链。该链路与已下线的 STRM 管理模块无关，必须保持可用。
package handler

import (
	"errors"
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/service"
)

// strmPlayHandler 处理 strm 文件指向的播放请求（Emby/Infuse 直接请求，无 JWT）。
func strmPlayHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		provider := strings.TrimSpace(c.Param("provider"))
		q := url.Values(c.Request.URL.Query())
		if userAgent := c.GetHeader("User-Agent"); userAgent != "" {
			q.Set("__ua", userAgent)
		}
		result, err := svc.Strm.ResolvePlay(c.Request.Context(), provider, q)
		if err != nil {
			if errors.Is(err, service.ErrStrmPlayNotFound) {
				c.Status(http.StatusNotFound)
				return
			}
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		switch {
		case result.LocalPath != "":
			c.Header("Accept-Ranges", "bytes")
			c.File(result.LocalPath)
		case result.Proxy && result.Link != nil:
			if err := svc.Strm.ProxyDirect(c.Request.Context(), c.Writer, c.Request, result.Link); err != nil {
				c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
			}
		case result.RedirectURL != "":
			c.Redirect(http.StatusFound, result.RedirectURL)
		default:
			c.Status(http.StatusNotFound)
		}
	}
}
