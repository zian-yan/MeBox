package service

import (
	"net/url"
	"strings"
	"sync"
	"time"
)

// 115 直链约 30 分钟有效；缓存留出余量，过期后探测自然回落到重新换链。
const strmPlaybackLinkTTL = 20 * time.Minute

type strmLinkCacheEntry struct {
	source    string
	headers   map[string]string
	expiresAt time.Time
}

// StrmLinkCache 缓存播放器刚刚使用过的 STRM 直链（URL + 请求头）。
//
// 目的：播放开始 5 秒后的后台探测直接复用这条直链，不再调用网盘换链接口，
// 从而避免额外消耗 115/OpenList 的换链凭证，也不会因为 UA 不同拿到另一条地址。
type StrmLinkCache struct {
	mu      sync.Mutex
	entries map[string]strmLinkCacheEntry
}

// NewStrmLinkCache 构造一个空的直链缓存。
func NewStrmLinkCache() *StrmLinkCache {
	return &StrmLinkCache{entries: make(map[string]strmLinkCacheEntry)}
}

// Put 缓存一次播放解析结果。key 由 provider + pickcode/ref 组成，不含 UA：
// 探测复用的是「播放器已经拿到的那条链接」，请求头一并通过 Lookup 返回。
func (c *StrmLinkCache) Put(key string, result *StrmPlayResult) {
	if c == nil || result == nil || strings.TrimSpace(key) == "" {
		return
	}
	entry := strmLinkCacheEntry{
		source:    strings.TrimSpace(result.RedirectURL),
		expiresAt: time.Now().Add(strmPlaybackLinkTTL),
	}
	if result.LocalPath != "" {
		entry.source = result.LocalPath
	}
	if result.Link != nil {
		if entry.source == "" {
			entry.source = strings.TrimSpace(result.Link.URL)
		}
		entry.headers = cloneStrmLinkHeaders(result.Link.Headers)
	}
	if entry.source == "" {
		return
	}
	c.mu.Lock()
	if len(c.entries) > 512 {
		now := time.Now()
		for k, v := range c.entries {
			if now.After(v.expiresAt) {
				delete(c.entries, k)
			}
		}
	}
	c.entries[key] = entry
	c.mu.Unlock()
}

// Lookup 返回可直接喂给 ffprobe 的输入；命中后调用方不得再换链。
func (c *StrmLinkCache) Lookup(key string) (ProbeInput, bool) {
	if c == nil || strings.TrimSpace(key) == "" {
		return ProbeInput{}, false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[key]
	if !ok {
		return ProbeInput{}, false
	}
	if time.Now().After(entry.expiresAt) {
		delete(c.entries, key)
		return ProbeInput{}, false
	}
	return ProbeInput{Source: entry.source, Headers: cloneStrmLinkHeaders(entry.headers)}, true
}

func cloneStrmLinkHeaders(in map[string]string) map[string]string {
	if len(in) == 0 {
		return nil
	}
	out := make(map[string]string, len(in))
	for key, value := range in {
		out[key] = value
	}
	return out
}

// strmPlayLinkKey 是播放缓存的稳定键：provider + pickcode/ref。
func strmPlayLinkKey(provider string, q url.Values) string {
	ref := strings.TrimSpace(q.Get("pickcode"))
	if ref == "" {
		ref = strings.TrimSpace(q.Get("ref"))
	}
	if ref == "" {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(provider)) + "|" + ref
}

// strmPlayLinkKeyFromRaw 从媒体行固化的 STRMURL / .strm 内容解析同一个键。
func strmPlayLinkKeyFromRaw(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u == nil {
		return ""
	}
	path := strings.ToLower(u.Path)
	switch {
	case strings.HasPrefix(path, "/api/strm/play/"):
		provider := strings.Split(strings.TrimPrefix(u.Path, "/api/strm/play/"), "/")[0]
		return strmPlayLinkKey(provider, u.Query())
	case strings.HasPrefix(path, "/api/cloud/play/"):
		provider := strings.TrimSpace(strings.TrimPrefix(u.Path, "/api/cloud/play/"))
		return strmPlayLinkKey(provider, u.Query())
	default:
		return ""
	}
}
