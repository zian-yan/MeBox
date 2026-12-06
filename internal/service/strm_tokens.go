// 115 播放令牌持久化。
//
// 115 在换链/探测过程中会自动轮转 access_token 与 refresh_token，provider 通过
// OnTokenRefreshed 回调把新令牌交回这里加密写回账号配置；否则下次播放会用旧
// refresh_token，触发 115 的令牌失效。
package service

import (
	"context"
	"strconv"
	"time"

	"go.uber.org/zap"
)

// persist115Tokens 把自动刷新得到的新令牌加密写回账号配置，
// 并记录刷新时间供后续临期判断。
func (s *StrmService) persist115Tokens(accountID, accessToken, refreshToken string) {
	ctx := context.Background()
	acct, err := s.repo.StrmAccount.FindByID(ctx, accountID)
	if err != nil || acct == nil {
		return
	}
	cfg, err := s.strmAccountConfig(acct)
	if err != nil {
		return
	}
	cfg["access_token"] = s.crypto.Encrypt(accessToken)
	cfg["refresh_token"] = s.crypto.Encrypt(refreshToken)
	cfg["token_refreshed_at"] = strconv.FormatInt(time.Now().Unix(), 10)
	enc, err := s.strmAccountConfigJSON(cfg, false)
	if err != nil {
		return
	}
	acct.Config = enc
	now := time.Now()
	acct.LastTestAt = &now
	acct.LastTestResult = "ok"
	acct.LastTestOK = true
	if err := s.repo.StrmAccount.Update(ctx, acct); err != nil {
		s.log.Warn("persist refreshed 115 token failed", zap.Error(err), zap.String("account", acct.Name))
		return
	}
	s.log.Info("115 token refreshed and persisted", zap.String("account", acct.Name))
}
