import { api } from './client'

export type EmbyRemoteLine = {
  name: string
  url: string
}

export type RemoteAccountConfigPreview = {
  url?: string
  username?: string
  has_password?: boolean
  has_token?: boolean
  has_api_key?: boolean
}

/** 远程 Emby 挂载账号（provider=emby_remote）。 */
export type RemoteEmbyAccount = {
  id: string
  name: string
  provider: string
  enabled: boolean
  has_credential?: boolean
  provider_label?: string
  last_test_at?: string
  last_test_result?: string
  last_test_ok?: boolean
  config_preview?: RemoteAccountConfigPreview
  /** 播放流量是否经过 MeBox 代理 */
  proxy_play?: boolean
  /** 多线路配置（不含凭据） */
  emby_lines?: EmbyRemoteLine[]
  emby_active_line?: number
}

export type RemoteAccountPayload = {
  name: string
  provider: string
  config: Record<string, string>
  enabled?: boolean
}

/**
 * 远程 Emby 挂载账号的 CRUD。
 *
 * 后端沿用 STRM 账号体系（provider=emby_remote）：STRM 同步/网盘账号管理已下线，
 * 但远程 Emby 库仍需账号维度来保存线路与凭据，因此这个端点被保留。
 */
export const remoteAccountsAPI = {
  list: () => api.get<RemoteEmbyAccount[]>('/admin/strm/accounts').then((r) => r.data),
  create: (payload: RemoteAccountPayload) =>
    api.post<RemoteEmbyAccount>('/admin/strm/accounts', payload).then((r) => r.data),
  update: (id: string, payload: RemoteAccountPayload) =>
    api.put<RemoteEmbyAccount>(`/admin/strm/accounts/${id}`, payload).then((r) => r.data),
  remove: (id: string) => api.delete(`/admin/strm/accounts/${id}`).then((r) => r.data),
  test: (id: string) => api.post<RemoteEmbyAccount>(`/admin/strm/accounts/${id}/test`).then((r) => r.data),
}
