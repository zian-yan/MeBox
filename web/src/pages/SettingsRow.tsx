import type { Library } from '../types'
import { Switch } from '../components/ui/Switch'

export interface SettingDef {
  key: string
  label: string
  type: 'text' | 'select' | 'toggle' | 'number' | 'textarea' | 'library-multiselect'
  hint?: string
  defaultValue?: string
  options?: { value: string; label: string }[]
  placeholder?: string
}

type SettingsRowProps = {
  def: SettingDef
  value: string
  onChange: (value: string) => void
  libraries?: Library[]
}

export function SettingRow({ def, value, onChange, libraries = [] }: SettingsRowProps) {
  const toggleOn = value === 'true' || value === '1' || value === 'on'
  const selectedLibraryIDs = parseLibraryIDs(value)
  const toggleLibrary = (id: string, checked: boolean) => {
    const next = checked
      ? Array.from(new Set([...selectedLibraryIDs, id]))
      : selectedLibraryIDs.filter((item) => item !== id)
    onChange(JSON.stringify(next))
  }
  const fieldId = `setting-${def.key}`
  return (
    <div className="grid items-start gap-2 md:grid-cols-[280px_1fr] md:gap-4">
      <label htmlFor={fieldId} className="text-sm text-[var(--app-subtle)]">
        <div className="font-medium text-[var(--app-text)]">{def.label}</div>
        {def.hint && <div className="mt-0.5 text-xs text-[var(--app-muted)]">{def.hint}</div>}
        <div className="mt-0.5 font-mono text-[10px] text-[var(--app-muted)]">{def.key}</div>
      </label>
      <div>
        {def.type === 'text' && (
          <input
            id={fieldId}
            className="glass-input"
            value={value}
            placeholder={def.placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {def.type === 'number' && (
          <input
            id={fieldId}
            type="number"
            className="glass-input"
            value={value}
            placeholder={def.placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {def.type === 'textarea' && (
          <textarea
            id={fieldId}
            rows={3}
            className="glass-input min-h-[84px] resize-y font-mono text-xs"
            value={value}
            placeholder={def.placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {def.type === 'select' && (
          <select id={fieldId} className="glass-input" value={value} onChange={(event) => onChange(event.target.value)}>
            <option value="">(未设置)</option>
            {def.options?.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
        {def.type === 'toggle' && (
          <div className="flex items-center gap-2.5">
            <Switch
              id={fieldId}
              checked={toggleOn}
              onChange={(checked) => onChange(checked ? 'true' : 'false')}
              ariaLabel={def.label}
            />
            <span className="text-sm text-[var(--app-subtle)]">{toggleOn ? '已启用' : '已关闭'}</span>
          </div>
        )}
        {def.type === 'library-multiselect' && (
          <LibraryMultiSelect
            libraries={libraries}
            selectedLibraryIDs={selectedLibraryIDs}
            onToggle={toggleLibrary}
          />
        )}
      </div>
    </div>
  )
}

function LibraryMultiSelect({
  libraries,
  selectedLibraryIDs,
  onToggle,
}: {
  libraries: Library[]
  selectedLibraryIDs: string[]
  onToggle: (id: string, checked: boolean) => void
}) {
  return (
    <div className="glass-flat space-y-2 rounded-glass-lg p-3">
      {libraries.length === 0 && (
        <div className="text-sm text-[var(--app-muted)]">暂无媒体库，请先到「媒体与用户 → 媒体库」添加。</div>
      )}
      {libraries.map((lib) => (
        <div
          key={lib.id}
          className="flex items-start gap-3 rounded-glass-sm px-2 py-2 transition-colors hover:bg-[var(--app-hover)]"
        >
          <Switch
            checked={selectedLibraryIDs.includes(lib.id)}
            onChange={(checked) => onToggle(lib.id, checked)}
            ariaLabel={lib.name}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-[var(--app-text)]">{lib.name}</span>
            <span className="block truncate font-mono text-xs text-[var(--app-muted)]">{lib.path}</span>
          </span>
        </div>
      ))}
      <div className="text-xs text-[var(--app-muted)]">
        已选择 {selectedLibraryIDs.length} 个成人媒体库；新用户默认隐藏，用户可在个人资料或 Bot 中显示/隐藏。
      </div>
    </div>
  )
}

function parseLibraryIDs(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]')
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean)
    }
  } catch {
    return raw
      .split(/[,\n;，]/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}
