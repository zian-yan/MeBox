// 网盘账号 HTTP 层：账号的增删改查与连通性测试。
//
// STRM 同步/下载/上传等管理能力已下线，这里只剩账号维度：远程 Emby 挂载
// （provider=emby_remote）仍依赖账号 CRUD 完成配置，115/OpenList/CloudDrive2
// 的已存账号只用于播放换链，不再提供前端管理入口。
package handler

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/service"
)

type strmAccountReq struct {
	Name     string            `json:"name"`
	Provider string            `json:"provider" binding:"required"`
	Config   map[string]string `json:"config"`
	Enabled  *bool             `json:"enabled"`
}

type strmAccountView struct {
	model.StrmAccount
	HasCredential bool   `json:"has_credential"`
	ProviderLabel string `json:"provider_label"`
	// ConfigPreview 非敏感配置字段，供编辑表单回显。
	ConfigPreview service.StrmAccountConfigPreview `json:"config_preview,omitempty"`
	// ProxyPlay 仅远程 Emby 挂载账号返回：播放流量是否经过 MeBox 代理（编辑回显用）。
	ProxyPlay *bool `json:"proxy_play,omitempty"`
	// EmbyLines 仅远程 Emby 挂载账号返回：多线路配置（不含凭据）。
	EmbyLines      []service.EmbyRemoteLine `json:"emby_lines,omitempty"`
	EmbyActiveLine int                      `json:"emby_active_line,omitempty"`
}

func strmAccountViews(svc *service.Container, accounts []model.StrmAccount) []strmAccountView {
	out := make([]strmAccountView, 0, len(accounts))
	for i := range accounts {
		a := accounts[i]
		view := strmAccountView{
			StrmAccount:   a,
			HasCredential: service.HasStrmAccountCredential(&a),
			ProviderLabel: providerLabelOf(a.Provider),
		}
		if svc != nil && svc.Strm != nil {
			view.ConfigPreview = svc.Strm.StrmAccountConfigPreviewOf(&a)
		}
		if a.Provider == model.StrmProviderEmbyRemote && svc != nil && svc.EmbyRemote != nil {
			if proxyPlay, err := svc.EmbyRemote.ProxyPlayOf(&a); err == nil {
				view.ProxyPlay = &proxyPlay
			}
			if lines, activeLine, err := svc.EmbyRemote.LinesOf(&a); err == nil {
				view.EmbyLines = lines
				view.EmbyActiveLine = activeLine
			}
		}
		out = append(out, view)
	}
	return out
}

func providerLabelOf(provider string) string {
	label, ok := service.StrmProviderLabels[provider]
	if !ok {
		return provider
	}
	return label
}

func listStrmAccountsHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		accounts, err := svc.Strm.ListAccounts(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, strmAccountViews(svc, accounts))
	}
}

func createStrmAccountHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req strmAccountReq
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		acct, err := svc.Strm.CreateStrmAccount(c.Request.Context(), req.Name, req.Provider, req.Config)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		views := strmAccountViews(svc, []model.StrmAccount{*acct})
		c.JSON(http.StatusOK, views[0])
	}
}

func updateStrmAccountHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var req strmAccountReq
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		acct, err := svc.Strm.UpdateStrmAccount(c.Request.Context(), id, req.Name, req.Enabled, req.Config)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		views := strmAccountViews(svc, []model.StrmAccount{*acct})
		c.JSON(http.StatusOK, views[0])
	}
}

func deleteStrmAccountHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		if err := svc.Strm.DeleteStrmAccount(c.Request.Context(), c.Param("id")); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"ok": true})
	}
}

func testStrmAccountHandler(svc *service.Container) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		acct, err := svc.Repo.StrmAccount.FindByID(c.Request.Context(), id)
		if err != nil || acct == nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "网盘账号不存在"})
			return
		}
		now := time.Now()
		if acct.Provider == model.StrmProviderEmbyRemote && svc.EmbyRemote != nil {
			result := ""
			ok := false
			if err := svc.EmbyRemote.TestConnection(c.Request.Context(), acct); err != nil {
				result = err.Error()
			} else {
				result = "ok"
				ok = true
			}
			acct.LastTestAt = &now
			acct.LastTestResult = result
			acct.LastTestOK = ok
			if err := svc.Repo.StrmAccount.UpdateTestResult(c.Request.Context(), acct.ID, now, result, ok); err != nil {
				// 写库失败时仍返回本地测试结果；不要回退到整行 Update，
				// 那会覆盖 TestConnection 期间可能刷新的账号配置。
				c.JSON(http.StatusOK, strmAccountViews(svc, []model.StrmAccount{*acct})[0])
				return
			}
			if fresh, err := svc.Repo.StrmAccount.FindByID(c.Request.Context(), acct.ID); err == nil && fresh != nil {
				acct = fresh
			}
			c.JSON(http.StatusOK, strmAccountViews(svc, []model.StrmAccount{*acct})[0])
			return
		}
		acct = svc.Strm.TestStrmAccount(c.Request.Context(), id)
		if acct == nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "网盘账号不存在"})
			return
		}
		c.JSON(http.StatusOK, strmAccountViews(svc, []model.StrmAccount{*acct})[0])
	}
}
