import { FormEvent, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Save, SettingsIcon } from 'lucide-react'
import toast from 'react-hot-toast'

import { adminAPI } from '../api/admin'
import { libraryAPI } from '../api/library'
import type { Library, Setting } from '../types'
import { APIConfigsPanel } from '../components/APIConfigsPanel'
import { FFToolsPanel } from '../components/FFToolsPanel'
import { Button } from '../components/ui/Button'
import { Skeleton } from '../components/ui/Skeleton'
import { Tabs } from '../components/ui/Tabs'
import { AboutSettingsPanel } from './AboutSettingsPanel'
import { AdultSettingsPanel } from './AdultSettingsPanel'
import { DatabaseSettingsPanel } from './DatabaseSettingsPanel'
import { BackupSettingsPanel } from './BackupSettingsPanel'
import { RecognitionWordsPanel } from './RecognitionWordsPanel'
import { SettingRow } from './SettingsRow'
import { TelegramNotifyPanel } from './TelegramNotifyPanel'
import { ALL_KEYS, GROUPS } from './settingsGroups'

export function SettingsPage() {
  const [searchParams] = useSearchParams()
  const [activeGroup, setActiveGroup] = useState(() => {
    const fromQuery = searchParams.get('group')
    return GROUPS.some((g) => g.key === fromQuery) ? (fromQuery as string) : GROUPS[0].key
  })
  const [values, setValues] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [libraries, setLibraries] = useState<Library[]>([])

  useEffect(() => {
    const fromQuery = searchParams.get('group')
    if (fromQuery && GROUPS.some((g) => g.key === fromQuery)) {
      setActiveGroup(fromQuery)
    }
  }, [searchParams])

  // refresh 只等真正需要的设置项返回。媒体库列表仅供「成人库」等下拉选项
  // 使用，晚到不影响设置项渲染；此前用 Promise.all 一并等待，远程 Emby
  // 挂载枚举偶尔要 10–17 秒，整页就一直空转。
  const refresh = async () => {
    setLoading(true)
    try {
      const all = await adminAPI.listSettings()
      const idx: Record<string, string> = {}
      for (const s of all as Setting[]) {
        if (ALL_KEYS.has(s.key)) idx[s.key] = s.value
      }
      setValues(idx)
      setDirty(new Set())
    } finally {
      setLoading(false)
    }
  }

  const refreshLibraries = () => {
    libraryAPI
      .list({ includeHidden: true })
      .then((libs) => setLibraries(libs as Library[]))
      .catch(() => undefined)
  }

  useEffect(() => {
    refresh().catch(() => undefined)
    refreshLibraries()
  }, [])

  const onChange = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    setDirty((d) => new Set(d).add(key))
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    if (dirty.size === 0) return

    const wantHTTPS = values['https.enabled'] === 'true' || values['https.enabled'] === '1'
    // 证书/私钥任一来源可用即可：路径优先，其次粘贴的内容。
    const materialOK = (content?: string, path?: string) =>
      Boolean((path ?? '').trim() || (content ?? '').trim())
    if (wantHTTPS && !(materialOK(values['https.cert'], values['https.cert_path']) &&
                       materialOK(values['https.key'], values['https.key_path']))) {
      toast.error('启用 HTTPS 前请先填写 SSL 证书和私钥（内容或路径任选其一）')
      return
    }

    setSaving(true)
    try {
      // 证书/私钥（内容与路径）先保存、启用开关最后保存，后端校验开关时才能读到最新的配置。
      const rank = (k: string) =>
        k === 'https.cert' ||
        k === 'https.key' ||
        k === 'https.cert_path' ||
        k === 'https.key_path'
          ? 0
          : k === 'https.enabled'
            ? 2
            : 1
      const orderedKeys = [...dirty].sort((a, b) => rank(a) - rank(b))

      const failures: string[] = []
      for (const key of orderedKeys) {
        try {
          await adminAPI.updateSetting(key, values[key] ?? '')
        } catch (err) {
          failures.push(
            (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
              `保存 ${key} 失败`,
          )
        }
      }
      if (failures.length > 0) {
        toast.error(failures[0])
        return
      }

      toast.success(`已保存 ${dirty.size} 项配置`)
      setDirty(new Set())

      // 切换 HTTPS 后（或关闭 HTTPS 后）连接会短暂中断，自动跳转到对应协议地址。
      const currentIsHTTPS = window.location.protocol === 'https:'
      const targetProto = wantHTTPS ? 'https:' : 'http:'
      if (wantHTTPS !== currentIsHTTPS) {
        toast(wantHTTPS ? '正在切换到 HTTPS 访问…' : '正在切换回 HTTP 访问…')
        window.setTimeout(() => {
          const url =
            targetProto +
            '//' +
            window.location.host +
            window.location.pathname +
            window.location.search
          window.location.replace(url)
        }, 800)
      }
    } finally {
      setSaving(false)
    }
  }

  const group = GROUPS.find((g) => g.key === activeGroup)!

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-glass-md bg-[var(--app-brand-soft)] text-[var(--app-brand-text)]">
          <SettingsIcon size={22} />
        </div>
        <div className="min-w-0">
          <h1 className="page-heading">系统设置</h1>
          <p className="page-subtitle">按分组编辑转码 / 网盘转存 / Adult 等关键配置</p>
        </div>
      </div>

      <Tabs
        items={GROUPS.map((g) => ({ id: g.key, label: g.label }))}
        value={activeGroup}
        onChange={setActiveGroup}
        ariaLabel="设置分组"
      />

      {loading && (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-glass-xl" />
          <Skeleton className="h-40 w-full rounded-glass-xl" />
        </div>
      )}

      {!loading && (
        <div className="space-y-4">
          {group.key === 'database' && <DatabaseSettingsPanel />}
          {group.key === 'backup' && <BackupSettingsPanel />}
          {group.key === 'api-configs' && <APIConfigsPanel />}
          {group.key === 'recognition-words' && <RecognitionWordsPanel />}
          {group.key === 'adult' && <AdultSettingsPanel />}
          {group.key === 'general' && <FFToolsPanel onInstalled={() => refresh().catch(() => undefined)} />}
          {group.key === 'about' && <AboutSettingsPanel />}
          {group.key === 'device-notify' && <TelegramNotifyPanel />}
          {group.key !== 'adult' && group.key !== 'library' && group.items.length > 0 && (
            <form onSubmit={onSave} className="glass-2 space-y-4 rounded-glass-xl p-4 sm:p-6">
              {group.description && <p className="text-xs text-[var(--app-muted)]">{group.description}</p>}
              {group.items.map((it) => (
                <SettingRow
                  key={it.key}
                  def={it}
                  value={values[it.key] ?? it.defaultValue ?? ''}
                  onChange={(v) => onChange(it.key, v)}
                  libraries={libraries}
                />
              ))}
              <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-4">
                <span className="text-xs text-[var(--app-muted)]">
                  {dirty.size > 0 ? `有 ${dirty.size} 项未保存` : '所有更改已保存'}
                </span>
                <Button type="submit" variant="primary" loading={saving} disabled={dirty.size === 0} icon={<Save size={16} />}>
                  保存
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
