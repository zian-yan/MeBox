import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'

import type { Library, LibraryScrapeConfig } from '../types'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'

// MeBox ships exactly two scrapers. General libraries use TMDb; adult
// libraries are pinned to the adult provider by the backend and never fall
// back to TMDb.
const GENERAL_PROVIDER = { id: 'tmdb', label: 'TMDb', hint: '主源，海报/背景/演职员/单集详情' }
const ALLOWED_METADATA_PROVIDERS = ['tmdb'] as const
const ALLOWED_IMAGE_PROVIDERS = ['tmdb'] as const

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
  metadata_fetchers: [...ALLOWED_METADATA_PROVIDERS],
  image_fetchers: [...ALLOWED_IMAGE_PROVIDERS],
  refresh_mode: 'additive',
  replace_all_images: false,
  auto_refresh_days: 0,
}

// Older rows may still name removed scrapers; keep only supported providers so
// saving never writes a configuration the backend would reject.
function keepSupportedProviders(values: string[] | undefined, allowed: readonly string[]): string[] {
  const filtered = (values ?? []).filter((value) => allowed.includes(value))
  return filtered.length > 0 ? filtered : [...allowed]
}

function formFromLibrary(library: Library | null): FormState {
  const cfg = library?.scrape_config
  if (!cfg) return { ...DEFAULT_FORM }
  return {
    preferred_language: cfg.preferred_language?.trim() || DEFAULT_FORM.preferred_language,
    country_code: cfg.country_code?.trim() || DEFAULT_FORM.country_code,
    metadata_fetchers: keepSupportedProviders(cfg.metadata_fetchers, ALLOWED_METADATA_PROVIDERS),
    image_fetchers: keepSupportedProviders(cfg.image_fetchers, ALLOWED_IMAGE_PROVIDERS),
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

  if (!open || !library || typeof document === 'undefined') return null

  const patch = (next: Partial<FormState>) => setForm((prev) => ({ ...prev, ...next }))

  const submit = async () => {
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
    <Modal
      open={open && Boolean(library)}
      onClose={() => {
        if (!saving) onClose()
      }}
      closeOnOverlay={!saving}
      size="lg"
      title={
        <span className="block min-w-0">
          <span className="block truncate">刮削设置</span>
          <span className="mt-0.5 block truncate text-xs font-normal text-[var(--app-muted)]">
            {library?.name} · {library?.path}
          </span>
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setForm({ ...DEFAULT_FORM })}
            disabled={saving}
            icon={<RotateCcw size={14} />}
          >
            恢复默认
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={saving}
              onClick={() => {
                submit().catch(() => undefined)
              }}
            >
              保存设置
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
          {isAdultLibrary && (
            <div className="rounded-glass-md border border-[#ff2d55]/30 bg-[#ff2d55]/8 px-4 py-3 text-xs text-[var(--app-subtle)]">
              这是一个成人媒体库。刮削源固定为成人番号源（JavDB / JavBus / MetaTube），
              不会回落到 TMDb 通用元数据源。
            </div>
          )}

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-[var(--app-text)]">语言与国家</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-[var(--app-muted)]">元数据语言</span>
                <select
                  className="glass-input mt-1 text-sm"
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
                <span className="text-xs text-[var(--app-muted)]">国家/地区</span>
                <select
                  className="glass-input mt-1 text-sm"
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
            <h4 className="text-sm font-semibold text-[var(--app-text)]">刮削源</h4>
            <div className="rounded-xl border border-[var(--app-border)]/80 bg-[var(--app-panel-soft)]/60 px-3 py-2.5">
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--app-text)]">
                {isAdultLibrary ? 'Adult / 番号源' : GENERAL_PROVIDER.label}
                <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-normal text-[var(--app-muted)]">
                  固定
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                {isAdultLibrary
                  ? 'JavDB / JavBus / MetaTube，仅对显式勾选的成人库生效'
                  : GENERAL_PROVIDER.hint}
              </p>
            </div>
            <p className="text-[11px] text-[var(--app-muted)]">
              当前版本仅内置 TMDb 与成人番号刮削器，海报/背景图随元数据源一同获取。
            </p>
          </section>

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-[var(--app-text)]">更新策略</h4>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-[var(--app-muted)]">手动刷新默认模式</span>
                <select
                  className="glass-input mt-1 text-sm"
                  value={form.refresh_mode}
                  onChange={(event) => patch({ refresh_mode: event.target.value === 'full' ? 'full' : 'additive' })}
                >
                  <option value="additive">补充缺失字段（推荐）</option>
                  <option value="full">覆盖全部字段</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[var(--app-muted)]">自动刷新间隔（天，0 = 关闭）</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  className="glass-input mt-1 text-sm"
                  value={form.auto_refresh_days}
                  onChange={(event) =>
                    patch({ auto_refresh_days: Math.min(365, Math.max(0, Number(event.target.value) || 0)) })
                  }
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[var(--app-border)]/80 bg-[var(--app-panel-soft)]/60 px-3 py-2.5">
              <div>
                <span className="block text-sm text-[var(--app-text)]">刷新时替换已有图片</span>
                <span className="mt-0.5 block text-[11px] text-[var(--app-muted)]">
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
    </Modal>
  )
}
