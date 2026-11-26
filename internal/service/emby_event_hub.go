package service

import (
	"sync"
	"time"
)

// EmbyEventHub 把服务端事件广播给所有已连接的 Emby WebSocket 客户端。
// 客户端（Emby/Jellyfin/Infuse 等）收到 LibraryChanged 后会重新拉取受影响
// 条目的元数据，避免探测补全后仍显示旧的空条目。
type EmbyEventHub struct {
	mu   sync.Mutex
	subs map[string]chan map[string]any
}

func NewEmbyEventHub() *EmbyEventHub {
	return &EmbyEventHub{subs: make(map[string]chan map[string]any)}
}

// Subscribe 为一条 WebSocket 连接注册事件通道。通道有缓冲，慢客户端只会
// 丢事件，不会阻塞探测流程。
func (h *EmbyEventHub) Subscribe(id string) chan map[string]any {
	if h == nil || id == "" {
		return nil
	}
	ch := make(chan map[string]any, 8)
	h.mu.Lock()
	h.subs[id] = ch
	h.mu.Unlock()
	return ch
}

func (h *EmbyEventHub) Unsubscribe(id string) {
	if h == nil || id == "" {
		return
	}
	h.mu.Lock()
	delete(h.subs, id)
	h.mu.Unlock()
}

func (h *EmbyEventHub) Publish(event map[string]any) {
	if h == nil || event == nil {
		return
	}
	h.mu.Lock()
	subs := make([]chan map[string]any, 0, len(h.subs))
	for _, ch := range h.subs {
		subs = append(subs, ch)
	}
	h.mu.Unlock()
	for _, ch := range subs {
		select {
		case ch <- event:
		default:
		}
	}
}

// PublishMediaUpdated 通知客户端某个条目元数据已变化（探测补全、手动探测）。
func (h *EmbyEventHub) PublishMediaUpdated(mediaID string) {
	if h == nil || mediaID == "" {
		return
	}
	h.Publish(map[string]any{
		"MessageType": "LibraryChanged",
		"Data": map[string]any{
			"ItemsAdded":         []string{},
			"ItemsRemoved":       []string{},
			"ItemsUpdated":       []string{mediaID},
			"FoldersAddedTo":     []string{},
			"FoldersRemovedFrom": []string{},
			"IsEmpty":            false,
		},
		"Timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}
