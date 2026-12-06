package service

import (
	"context"
	"time"
)

// sleepContext 等待 d 或 ctx 结束，供后台循环在退出时及时收尾。
func sleepContext(ctx context.Context, d time.Duration) {
	select {
	case <-ctx.Done():
	case <-time.After(d):
	}
}
