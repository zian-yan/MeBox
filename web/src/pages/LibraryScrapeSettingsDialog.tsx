import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, RotateCcw, X } from 'lucide-react'
import toast from 'react-hot-toast'

import type { Library, LibraryScrapeConfig } from '../types'

const METADATA_PROVIDERS = [
  { id: 'tmdb', label: 'TMDb', hint: '主源，海报/背景/演职员/单集详情' },
  { id: 'douban', label: 'Douban', hint: '中文标题与评分，无需 API Key' },
  { id: 'bangumi', label: 'Bangumi', hint: '动画/番剧元数据，无需 API Key' },
  { id: 'thetvdb', label: 'TheTVDB', hint: '仅剧集，需要 API Key' },
] as const

const LANGUAGE_OPTIONS = [
  { value: 'zh-CN', label: '简体中文 (zh-CN)' },
  { value: 'zh-TW', label: '繁体中文 (zh-TW)' },
  { value: 'en-US', label: 'English (en-US)' },
  { value: 'ja-JP', label: '日本語 (ja-JP)' },
  { value: 'ko-KR', label: '한국어 (ko-KR)' },
]

const COUNTRY_OPTIONS = [
  { value: 'CN', label: '中国 (CN)' },
  { value: 'HK', label: '中国香港 (HK)' },
  { value: 'TW', label: '中国台湾 (TW)' },
  { value: 'JP', label: '日本 (JP)' },
  { value: 'KR', label: '韩国 (KR)' },
  { value: 'US', label: '美国 (US)' },
  { value: 'GB', label: '英国 (GB)' },
]

type FormState = {
  preferred_language: string
  country_code: string
  metadata_fetchers: string[]
  image_fetchers: string[]
  refresh_mode: 'additive' | 'full'
  replace_all_images: boolean
  auto_refresh_days: number
}

const DEFAULT_FORM: FormState = {
  preferred_language: 'zh-CN',
  country_code: 'CN',
  metadata_fetchers: ['tmdb', 'douban', 'bangumi', 'thetvdb'],
  image_fetchers: ['fanart'],
  refresh_mode: 'additive',
  replace_all_images: false,
  auto_refresh_days: 0,
}

function formFromLibrary(library: Library | null): FormState {
  const cfg = library?.scrape_config
  if (!cfg) return { ...DEFAULT_FORM }
  return {
    preferred_language: cfg.preferred_language?.trim() || DEFAULT_FORM.preferred_language,
    country_code: cfg.country_code?.trim() || DEFAULT_FORM.country_code,
    metadata_fetchers:
      cfg.metadata_fetchers && cfg.metadata_fetchers.length > 0
        ? [...cfg.metadata_fetchers]
        : [...DEFAULT_FORM.metadata_fetchers],
    image_fetchers:
      cfg.image_fetchers && cfg.image_fetchers.length > 0 ? [...cfg.image_fetchers] : [...DEFAULT_FORM.image_fetchers],
    refresh_mode: cfg.refresh_mode === 'full' ? 'full' : 'additive',
    replace_all_images: Boolean(cfg.replace_all_images),
    auto_refresh_days:
      typeof cfg.auto_refresh_days === 'number' && Number.isFinite(cfg.auto_refresh_days)
        ? Math.max(0, cfg.auto_refresh_days)
        : 0,
  }
}

export function LibraryScrapeSettingsDialog({
  library,
  open,
  saving,
  onSave,
  onClose,
}: {
  library: Library | null
  open: boolean
  saving: boolean
  onSave: (config: LibraryScrapeConfig) => void | Promise<void>
  onClose: () => void
}) {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)

  useEffect(() => {
    if (open) setForm(formFromLibrary(library))
  }, [open, library])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, saving, onClose])

  const providerLabel = useMemo(() => {
    const map = new Map<string, string>(METADATA_PROVIDERS.map((item) => [item.id, item.label]))
    return (id: string) => map.get(id) ?? id
  }, [])

  if (!open || !library || typeof document === 'undefined') return null

  const patch = (next: Partial<FormState>) => setForm((prev) => ({ ...prev, ...next }))

  const toggleFetcher = (id: string) => {
    setForm((prev) => {
      const active = prev.metadata_fetchers.includes(id)
      return {
        ...prev,
        metadata_fetchers: active
          ? prev.metadata_fetchers.filter((item) => item !== id)
          : [...prev.metadata_fetchers, id],
      }
    })
  }

  const moveFetcher = (index: number, delta: number) => {
    setForm((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.metadata_fetchers.length) return prev
      const next = [...prev.metadata_fetchers]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return { ...prev, metadata_fetchers: next }
    })
  }

  const submit = async () => {
    if (form.metadata_fetchers.length === 0) {
      toast.error('至少保留一个元数据源')
      return
    }
    await onSave({
      preferred_language: form.preferred_language,
      country_code: form.country_code,
      metadata_fetchers: [...form.metadata_fetchers],
      image_fetchers: [...form.image_fetchers],
      refresh_mode: form.refresh_mode,
      replace_all_images: form.replace_all_images,
      auto_refresh_days: form.auto_refresh_days,
    })
  }

  const isAdultLibrary = library.type === 'adult'

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/35 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!saving) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`「${library.name}」刮削设置`}
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-bold text-ink-600">刮削设置</h3>
            <p className="mt-0.5 truncate text-xs text-sand-500">
              {library.name} · {library.path}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl p-1.5 text-ink-50 transition hover:bg-gray-100 hover:text-ink-600 disabled:opacity-40"
            title="关闭"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {isAdultLibrary && (
            <div className="rounded-2xl border border-pink-500/30 bg-pink-500/5 px-4 py-3 text-xs text-ink-100">
              这是一个成人媒体库。刮削源固定为成人番号源（JavDB / JavBus / MetaTube），不会回落到通用元数据源；
              下面的元数据源顺序仅对该库的分类/展示保留，不参与实际匹配。
            </div>
          )}

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-ink-600">语言与国家</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-sand-500">元数据语言</span>
                <select
                  className="input-base mt-1 text-sm"
                  value={form.preferred_language}
                  onChange={(event) => patch({ preferred_language: event.target.value })}
                >
                  {LANGUAGE_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-sand-500">国家/地区</span>
                <select
                  className="input-base mt-1 text-sm"
                  value={form.country_code}
                  onChange={(event) => patch({ country_code: event.target.value })}
                >
                  {COUNTRY_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-ink-600">元数据源优先级</h4>
              <span className="text-[11px] text-sand-500">从上到下依次尝试，命中即停止</span>
            </div>

            <div className="space-y-2">
              {form.metadata_fetchers.map((id, index) => (
                <div
                  key={id}
                  className="flex items-center gap-3 rounded-xl border border-gray-200/80 bg-gray-50/60 px-3 py-2"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-[11px] font-semibold text-sand-500">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-600">{providerLabel(id)}</p>
                    <p className="truncate text-[11px] text-sand-500">
                      {METADATA_PROVIDERS.find((item) => item.id === id)?.hint ?? id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => moveFetcher(index, -1)}
                    disabled={index === 0}
                    className="rounded-lg p-1.5 text-sand-500 transition hover:bg-white hover:text-ink-600 disabled:opacity-30"
                    title="上移"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveFetcher(index, 1)}
                    disabled={index === form.metadata_fetchers.length - 1}
                    className="rounded-lg p-1.5 text-sand-500 transition hover:bg-white hover:text-ink-600 disabled:opacity-30"
                    title="下移"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFetcher(id)}
                    className="rounded-lg px-2 py-1 text-[11px] text-rose-500 transition hover:bg-rose-50"
                  >
                    移除
                  </button>
                </div>
              ))}
              {form.metadata_fetchers.length === 0 && (
                <p className="rounded-xl border border-dashed border-gray-200 px-3 py-4 text-center text-xs text-sand-500">
                  尚未选择任何元数据源
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {METADATA_PROVIDERS.filter((item) => !form.metadata_fetchers.includes(item.id)).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleFetcher(item.id)}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-ink-100 transition hover:border-brand-400 hover:text-brand-500"
                >
                  + {item.label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-ink-600">图片与更新策略</h4>
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200/80 bg-gray-50/60 px-3 py-2.5">
              <div>
                <span className="block text-sm text-ink-600">使用 Fanart.tv 补充高清海报/背景</span>
                <span className="mt-0.5 block text-[11px] text-sand-500">
                  需要配置 Fanart API Key；关闭后只使用元数据源自带图片
                </span>
              </div>
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-brand-500"
                checked={form.image_fetchers.includes('fanart')}
                onChange={(event) =>
                  patch({
                    image_fetchers: event.target.checked
                      ? Array.from(new Set([...form.image_fetchers, 'fanart']))
                      : form.image_fetchers.filter((item) => item !== 'fanart'),
                  })
                }
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-sand-500">手动刷新默认模式</span>
                <select
                  className="input-base mt-1 text-sm"
                  value={form.refresh_mode}
                  onChange={(event) => patch({ refresh_mode: event.target.value === 'full' ? 'full' : 'additive' })}
                >
                  <option value="additive">补充缺失字段（推荐）</option>
                  <option value="full">覆盖全部字段</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-sand-500">自动刷新间隔（天，0 = 关闭）</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  className="input-base mt-1 text-sm"
                  value={form.auto_refresh_days}
                  onChange={(event) =>
                    patch({ auto_refresh_days: Math.min(365, Math.max(0, Number(event.target.value) || 0)) })
                  }
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200/80 bg-gray-50/60 px-3 py-2.5">
              <div>
                <span className="block text-sm text-ink-600">刷新时替换已有图片</span>
                <span className="mt-0.5 block text-[11px] text-sand-500">
                  关闭时只补齐缺失的海报/背景；开启后用命中的新图片覆盖旧图
                </span>
              </div>
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-brand-500"
                checked={form.replace_all_images}
                onChange={(event) => patch({ replace_all_images: event.target.checked })}
              />
            </label>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            onClick={() => setForm({ ...DEFAULT_FORM })}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs text-ink-100 transition hover:bg-gray-50 disabled:opacity-40"
          >
            <RotateCcw size={14} />
            恢复默认
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs text-ink-100 transition hover:bg-gray-50 disabled:opacity-40"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                submit().catch(() => undefined)
              }}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
