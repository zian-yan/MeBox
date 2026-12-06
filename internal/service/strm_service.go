// STRM 服务：网盘账号读取与 .strm 播放解析。
//
// STRM 同步目录、元数据下载/上传队列、115 扫码授权等管理能力已下线；本文件
// 只保留播放链路需要的能力：按账号构建网盘驱动（115 / CloudDrive2 / OpenList，
// 复用 internal/service/cloud 包）、解密播放凭据、115 令牌轮转写回，以及网盘
// 账号的增删改查（远程 Emby 挂载仍依赖账号体系）。
package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/truewhile/MeBox/internal/config"
	"github.com/truewhile/MeBox/internal/model"
	"github.com/truewhile/MeBox/internal/repository"
	"github.com/truewhile/MeBox/internal/service/cloud"
	"github.com/truewhile/MeBox/internal/service/cloud115"
)

// StrmAccountSecretKeys 是账号配置中需要加密存储的字段。
var StrmAccountSecretKeys = []string{"cookie", "password", "token", "access_token", "refresh_token", "api_key"}

// StrmService 提供 .strm 播放解析与网盘账号读取能力。
//
// STRM 同步、元数据下载/上传队列、115 扫码授权等管理能力已下线；保留的方法只
// 服务播放链路：解析 .strm 目标为本地路径 / 反向代理 / 直链，并在 115 令牌轮转
// 时写回账号配置。
type StrmService struct {
	log        *zap.Logger
	repo       *repository.Container
	cfg        *config.Config
	crypto     *CryptoService
	http       *http.Client
	streamHTTP *http.Client // 视频流转发专用：无总超时（见 ProxyDirect）

	providerMu       sync.Mutex
	provider115Cache map[string]cloud.Provider // account ID -> shared provider/OpenClient

	// linkCache 记录最近一次播放解析出的直链，供播放 5 秒后的后台探测复用。
	linkCache *StrmLinkCache
}

// NewStrmService constructs the STRM service.
func NewStrmService(cfg *config.Config, log *zap.Logger, repos *repository.Container, crypto *CryptoService) *StrmService {
	return &StrmService{
		log:    log,
		repo:   repos,
		cfg:    cfg,
		crypto: crypto,
		http:   &http.Client{Timeout: 90 * time.Second},
		// 视频流转发不能用带总超时的 client：http.Client.Timeout 覆盖整个
		// 响应体读取，长视频必然超过 90s 被硬切。传输生命周期由请求 ctx
		// （客户端断开即取消）控制，这里只保留建连/响应头阶段的兜底超时。
		streamHTTP: &http.Client{
			Transport: &http.Transport{
				Proxy:                 http.ProxyFromEnvironment,
				DialContext:           (&net.Dialer{Timeout: 15 * time.Second, KeepAlive: 30 * time.Second}).DialContext,
				ForceAttemptHTTP2:     true,
				TLSHandshakeTimeout:   10 * time.Second,
				ResponseHeaderTimeout: 30 * time.Second,
				IdleConnTimeout:       90 * time.Second,
			},
		},
		provider115Cache: map[string]cloud.Provider{},
		linkCache:        NewStrmLinkCache(),
	}
}

// LinkCache 返回播放直链缓存，供 MediaProbeService 复用播放器已经解析出的链接。
func (s *StrmService) LinkCache() *StrmLinkCache {
	if s == nil {
		return nil
	}
	return s.linkCache
}

// ─── 网盘账号 ──────────────────────────────────────────────────────────────────

// strmAccountConfigJSON 序列化账号配置并加密敏感字段。
func (s *StrmService) strmAccountConfigJSON(values map[string]string, encrypt bool) (string, error) {
	cfg := make(map[string]string, len(values))
	for k, v := range values {
		if v == "" {
			continue
		}
		if encrypt && strmContains(StrmAccountSecretKeys, k) {
			cfg[k] = s.crypto.Encrypt(v)
		} else {
			cfg[k] = v
		}
	}
	data, err := json.Marshal(cfg)
	if err != nil {
		return "", err
	}
	return string(data), nil
}

// strmAccountConfig 解密账号配置为驱动可直接消费的 map。
func (s *StrmService) strmAccountConfig(acct *model.StrmAccount) (map[string]string, error) {
	cfg := map[string]string{}
	if acct == nil || strings.TrimSpace(acct.Config) == "" {
		return cfg, nil
	}
	if err := json.Unmarshal([]byte(acct.Config), &cfg); err != nil {
		return nil, fmt.Errorf("decode account config: %w", err)
	}
	for _, k := range StrmAccountSecretKeys {
		if v, ok := cfg[k]; ok {
			cfg[k] = s.crypto.Decrypt(v)
		}
	}
	return cfg, nil
}

// mergeStrmAccountConfig 对账号配置做合并式更新：config 中出现的键覆盖写入（敏感键按明文
// 加密），未出现的键保留原密文；显式空字符串=清除。
func (s *StrmService) mergeStrmAccountConfig(existing string, config map[string]string) (string, error) {
	out := map[string]string{}
	if strings.TrimSpace(existing) != "" {
		if err := json.Unmarshal([]byte(existing), &out); err != nil {
			return "", fmt.Errorf("decode account config: %w", err)
		}
	}
	for k, v := range config {
		if v == "" {
			delete(out, k)
			continue
		}
		if strmContains(StrmAccountSecretKeys, k) {
			out[k] = s.crypto.Encrypt(v)
		} else {
			out[k] = v
		}
	}
	data, err := json.Marshal(out)
	if err != nil {
		return "", err
	}
	return string(data), nil
}

// StrmAccountConfigPreview 返回可安全回显给前端的非敏感配置字段。
type StrmAccountConfigPreview struct {
	URL         string `json:"url,omitempty"`
	Server      string `json:"server,omitempty"`
	Username    string `json:"username,omitempty"`
	HasPassword bool   `json:"has_password,omitempty"`
	HasToken    bool   `json:"has_token,omitempty"`
	HasAPIKey   bool   `json:"has_api_key,omitempty"`
}

// StrmAccountConfigPreviewOf 从账号配置提取可回显字段（不含密码/令牌明文）。
func (s *StrmService) StrmAccountConfigPreviewOf(acct *model.StrmAccount) StrmAccountConfigPreview {
	var out StrmAccountConfigPreview
	if acct == nil || strings.TrimSpace(acct.Config) == "" {
		return out
	}
	raw := map[string]string{}
	if err := json.Unmarshal([]byte(acct.Config), &raw); err != nil {
		return out
	}
	out.URL = strings.TrimSpace(raw["url"])
	out.Server = strings.TrimSpace(raw["server"])
	out.Username = strings.TrimSpace(raw["username"])
	for _, k := range []string{"password", "token", "api_key"} {
		if v, ok := raw[k]; ok && strings.TrimSpace(v) != "" {
			switch k {
			case "password":
				out.HasPassword = true
			case "token":
				out.HasToken = true
			case "api_key":
				out.HasAPIKey = true
			}
		}
	}
	return out
}

// HasStrmAccountCredential 报告账号是否已配置核心凭据（用于前端展示）。
func HasStrmAccountCredential(acct *model.StrmAccount) bool {
	switch acct.Provider {
	case model.StrmProvider115:
		// 115 开放平台：已授权（含 access_token）才算配置完成
		return strings.Contains(acct.Config, `"access_token"`)
	case model.StrmProviderOpenList:
		return strings.Contains(acct.Config, `"token"`) || strings.Contains(acct.Config, `"password"`)
	case model.StrmProviderEmbyRemote:
		// 远程 Emby：接入线路 + (自动认证凭据 或 手动 api_key) 即视为已配置。
		hasURL := strings.Contains(acct.Config, `"url"`) || strings.Contains(acct.Config, `"urls"`)
		return hasURL &&
			(strings.Contains(acct.Config, `"token"`) || strings.Contains(acct.Config, `"api_key"`) ||
				(strings.Contains(acct.Config, `"username"`) && strings.Contains(acct.Config, `"password"`)))
	default:
		return strings.Contains(acct.Config, `"password"`) || strings.Contains(acct.Config, `"token"`)
	}
}

// CreateStrmAccount 创建网盘账号（校验提供方 + 凭据）。
func (s *StrmService) CreateStrmAccount(ctx context.Context, name, provider string, config map[string]string) (*model.StrmAccount, error) {
	provider = strings.TrimSpace(provider)
	if provider == "" || provider == model.StrmProviderLocal {
		return nil, errors.New("请选择网盘类型")
	}
	if strings.TrimSpace(name) == "" {
		name = providerLabel(provider)
	}
	enc, err := s.strmAccountConfigJSON(config, true)
	if err != nil {
		return nil, err
	}
	acct := &model.StrmAccount{
		Name:     strings.TrimSpace(name),
		Provider: provider,
		Config:   enc,
		Enabled:  true,
	}
	if err := s.repo.StrmAccount.Create(ctx, acct); err != nil {
		return nil, err
	}
	return acct, nil
}

// UpdateStrmAccount 更新账号；config 为空表示保留原凭据。
func (s *StrmService) UpdateStrmAccount(ctx context.Context, id, name string, enabled *bool, config map[string]string) (*model.StrmAccount, error) {
	acct, err := s.repo.StrmAccount.FindByID(ctx, id)
	if err != nil || acct == nil {
		return nil, errNotFoundOr(err, "网盘账号不存在")
	}
	if strings.TrimSpace(name) != "" {
		acct.Name = strings.TrimSpace(name)
	}
	if enabled != nil {
		acct.Enabled = *enabled
	}
	if len(config) > 0 {
		enc, err := s.mergeStrmAccountConfig(acct.Config, config)
		if err != nil {
			return nil, err
		}
		acct.Config = enc
	}
	if err := s.repo.StrmAccount.Update(ctx, acct); err != nil {
		return nil, err
	}
	if acct.Provider == model.StrmProvider115 && len(config) > 0 {
		s.invalidate115Provider(acct.ID)
	}
	return acct, nil
}

// DeleteStrmAccount 删除账号；仍被同步目录引用时拒绝。
func (s *StrmService) DeleteStrmAccount(ctx context.Context, id string) error {
	paths, err := s.repo.StrmSyncPath.List(ctx)
	if err != nil {
		return err
	}
	for _, p := range paths {
		if p.AccountID == id {
			return fmt.Errorf("该账号仍被同步目录「%s」引用，请先删除对应同步目录", p.Name)
		}
	}
	if err := s.repo.StrmAccount.Delete(ctx, id); err != nil {
		return err
	}
	s.invalidate115Provider(id)
	// 级联清理远程 Emby 挂载：否则留下孤儿挂载，挂载计数/列表仍会显示。
	// 账号已删，挂载清理失败只记日志，不让删除请求报错。
	if _, err := s.repo.EmbyMount.DeleteByAccountID(ctx, id); err != nil && s.log != nil {
		s.log.Warn("delete emby mounts for account failed", zap.String("account", id), zap.Error(err))
	}
	return nil
}

// TestStrmAccount 连通性测试（Ping），结果写回账号。
func (s *StrmService) TestStrmAccount(ctx context.Context, id string) *model.StrmAccount {
	acct, err := s.repo.StrmAccount.FindByID(ctx, id)
	if err != nil || acct == nil {
		return nil
	}
	now := time.Now()
	result := ""
	ok := false
	provider, err := s.providerFor(ctx, acct)
	if err != nil {
		result = err.Error()
	} else if err := provider.Ping(ctx); err != nil {
		result = err.Error()
	} else {
		result = "ok"
		ok = true
	}
	// Ping 期间 115 客户端可能刷新 access/refresh token，并通过
	// OnTokenRefreshed 持久化新配置。这里只写测试结果字段，不能把请求开始时
	// 读取的旧 acct.Config 整包写回，否则会把刚轮转的 token 覆盖失效。
	updateErr := s.repo.StrmAccount.UpdateTestResult(ctx, id, now, result, ok)
	if updateErr != nil && s.log != nil {
		s.log.Warn("update strm account test result failed", zap.String("account_id", id), zap.Error(updateErr))
	}
	// 重新读取，确保返回给前端的账号配置已经是 Ping 期间刷新后的版本。
	if fresh, err := s.repo.StrmAccount.FindByID(ctx, id); err == nil && fresh != nil {
		if updateErr != nil {
			// 写库失败时仍让本次响应展示刚完成测试的结果。
			fresh.LastTestAt = &now
			fresh.LastTestResult = result
			fresh.LastTestOK = ok
		}
		return fresh
	}
	acct.LastTestAt = &now
	acct.LastTestResult = result
	acct.LastTestOK = ok
	return acct
}

// ListAccounts 返回全部网盘账号。
func (s *StrmService) ListAccounts(ctx context.Context) ([]model.StrmAccount, error) {
	return s.repo.StrmAccount.List(ctx)
}

// providerFor 依据账号配置构建网盘驱动。
func (s *StrmService) providerFor(ctx context.Context, acct *model.StrmAccount) (cloud.Provider, error) {
	if acct != nil && acct.Provider == model.StrmProvider115 {
		s.providerMu.Lock()
		defer s.providerMu.Unlock()
		if provider := s.provider115Cache[acct.ID]; provider != nil {
			return provider, nil
		}
		provider, err := s.newProvider(ctx, acct)
		if err != nil {
			return nil, err
		}
		s.provider115Cache[acct.ID] = provider
		return provider, nil
	}
	return s.newProvider(ctx, acct)
}

func (s *StrmService) newProvider(ctx context.Context, acct *model.StrmAccount) (cloud.Provider, error) {
	cfg, err := s.strmAccountConfig(acct)
	if err != nil {
		return nil, err
	}
	anyCfg := make(map[string]any, len(cfg)+1)
	for k, v := range cfg {
		anyCfg[k] = v
	}
	anyCfg["ua"] = defaultStrmUA
	provider, err := cloud.New(acct.Provider, anyCfg, s.http)
	if err != nil {
		return nil, err
	}
	// 115 开放平台：运行中自动刷新得到的新令牌必须落库。否则长任务
	// 里的新 token 只存在于内存，定时刷新线程又用 DB 里的旧
	// refresh_token 再刷（一次性轮转），两者互相作废，最终把有效账号
	// 标成“授权已失效”。
	if oc, ok := provider.(interface{ OpenClient() *cloud115.OpenClient }); ok {
		client := oc.OpenClient()
		client.OnTokenRefreshed = func(accessToken, refreshToken string) {
			// 账号重新授权/修改凭据后，旧客户端可能仍有在途请求。旧请求
			// 刷新的令牌不能覆盖新授权写入的凭据。
			if !s.isCurrent115Client(acct.ID, client) {
				return
			}
			s.persist115Tokens(acct.ID, accessToken, refreshToken)
		}
	}
	return provider, nil
}

func (s *StrmService) invalidate115Provider(accountID string) {
	s.providerMu.Lock()
	delete(s.provider115Cache, accountID)
	s.providerMu.Unlock()
}

func (s *StrmService) isCurrent115Client(accountID string, client *cloud115.OpenClient) bool {
	s.providerMu.Lock()
	defer s.providerMu.Unlock()
	provider := s.provider115Cache[accountID]
	openProvider, ok := provider.(interface{ OpenClient() *cloud115.OpenClient })
	return ok && openProvider.OpenClient() == client
}

// ─── 工具 ──────────────────────────────────────────────────────────────────────

func strmContains(list []string, target string) bool {
	for _, item := range list {
		if item == target {
			return true
		}
	}
	return false
}

func errNotFoundOr(err error, msg string) error {
	if err != nil {
		return err
	}
	return errors.New(msg)
}

// providerLabel 提供方中文名（前端同名映射）。
func providerLabel(provider string) string {
	switch provider {
	case model.StrmProvider115:
		return "115 网盘"
	case model.StrmProviderCloudDrive:
		return "CloudDrive2"
	case model.StrmProviderOpenList:
		return "OpenList"
	case model.StrmProviderLocal:
		return "本地目录"
	case model.StrmProviderEmbyRemote:
		return "Emby 远程挂载"
	default:
		return provider
	}
}

// StrmProviderLabels 提供给方的展示标签。
var StrmProviderLabels = map[string]string{
	model.StrmProvider115:        "115 网盘",
	model.StrmProviderCloudDrive: "CloudDrive2",
	model.StrmProviderOpenList:   "OpenList",
	model.StrmProviderLocal:      "本地目录",
	model.StrmProviderEmbyRemote: "Emby 远程挂载",
}

const defaultStrmUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 MeBox-Strm/1.0"

// windowsReservedNames 包含 Windows 系统底层保留的设备名称（大小写不敏感）。
var windowsReservedNames = map[string]bool{
	"CON": true, "PRN": true, "AUX": true, "NUL": true,
	"COM1": true, "COM2": true, "COM3": true, "COM4": true, "COM5": true,
	"COM6": true, "COM7": true, "COM8": true, "COM9": true,
	"LPT1": true, "LPT2": true, "LPT3": true, "LPT4": true, "LPT5": true,
	"LPT6": true, "LPT7": true, "LPT8": true, "LPT9": true,
}

func isWindowsReservedName(name string) bool {
	return windowsReservedNames[strings.ToUpper(name)]
}

// truncateStringRuneSafe 安全截断 UTF-8 字符串至指定字节长度，不切断中文字符或多字节 rune。
func truncateStringRuneSafe(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	b := []byte(s)
	if len(b) <= maxBytes {
		return s
	}
	for maxBytes > 0 && (b[maxBytes]&0xC0 == 0x80) {
		maxBytes--
	}
	return strings.TrimRight(string(b[:maxBytes]), ". ")
}

// cleanEntryName 清理单个目录名或文件名中的非法字符、控制字符、尾部点空格及 Windows 保留字，
// 确保在 Windows (NTFS/FAT)、Linux (ext4/btrfs/xfs) 及 NAS/SMB 挂载环境下均安全可用。
//
// 只裁剪**尾部**的点与空格：那是 Windows 明确禁止的部分。前导点是合法且常见的
// （隐藏目录/文件、.staging 之类），早先按 ". " 双向裁剪会把 `.media` 静默改写成
// `media`，导致刮削海报边车被写到去掉点后的平行目录、媒体目录反而拿不到图。
func cleanEntryName(name string, isDir bool) string {
	name = strings.TrimSpace(name)
	if name == "" {
		return "unnamed"
	}

	if isDir {
		clean := sanitizeFilename(name)
		clean = strings.TrimRight(clean, ". ")
		if clean == "" {
			return "unnamed"
		}
		if isWindowsReservedName(clean) {
			clean = "_" + clean
		}
		return truncateStringRuneSafe(clean, 255)
	}

	ext := filepath.Ext(name)
	base := strings.TrimSuffix(name, ext)

	// 清洗扩展名中的非法字符
	cleanExt := sanitizeFilename(ext)
	cleanExt = strings.TrimSpace(cleanExt)
	if cleanExt != "" && !strings.HasPrefix(cleanExt, ".") {
		cleanExt = "." + cleanExt
	}

	cleanBase := sanitizeFilename(base)
	cleanBase = strings.TrimRight(cleanBase, ". ")
	if cleanBase == "" {
		cleanBase = "unnamed"
	}
	if isWindowsReservedName(cleanBase) {
		cleanBase = "_" + cleanBase
	}

	maxBaseBytes := 255 - len(cleanExt)
	if maxBaseBytes < 10 {
		maxBaseBytes = 255
		cleanExt = ""
	}
	cleanBase = truncateStringRuneSafe(cleanBase, maxBaseBytes)
	return cleanBase + cleanExt
}

// sanitizeLocalPath 对本地全路径中除根目录/盘符/UNC之外的各级目录及文件名进行跨平台非法字符清洗。
func sanitizeLocalPath(p string) string {
	p = strings.TrimSpace(p)
	if p == "" || p == "." {
		return p
	}
	vol := filepath.VolumeName(p)
	rest := p[len(vol):]
	hasRootSlash := len(rest) > 0 && (rest[0] == '/' || rest[0] == '\\')

	parts := strings.FieldsFunc(rest, func(r rune) bool {
		return r == '/' || r == '\\'
	})
	cleanedParts := make([]string, 0, len(parts))
	for i, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" || part == "." || part == ".." {
			continue
		}
		isDir := i < len(parts)-1
		clean := cleanEntryName(part, isDir)
		if clean == "" || clean == "." || clean == ".." {
			continue
		}
		cleanedParts = append(cleanedParts, clean)
	}
	prefix := vol
	if hasRootSlash {
		prefix += string(filepath.Separator)
	}
	if len(cleanedParts) == 0 {
		return filepath.Clean(prefix)
	}
	if prefix == "" {
		return filepath.Clean(filepath.Join(cleanedParts...))
	}
	return filepath.Clean(filepath.Join(prefix, filepath.Join(cleanedParts...)))
}

func isWindows() bool {
	return runtime.GOOS == "windows"
}
