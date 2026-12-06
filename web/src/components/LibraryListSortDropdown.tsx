import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from 'lucide-react'

import {
  LIBRARY_LIST_SORT_OPTIONS,
  type LibraryListSortField,
  type LibraryListSortOption,
  type LibraryListSortOrder,
} from '../utils/libraryListSort'

type LibraryListSortDropdownProps = {
  value: LibraryListSortField
  order: LibraryListSortOrder
  onChange: (field: LibraryListSortField, order: LibraryListSortOrder) => void
  className?: string
  /** 只显示图标（海报墙行工具栏形态），完整文案走 title / aria-label。 */
  iconOnly?: boolean
}

export function LibraryListSortDropdown({
  value,
  order,
  onChange,
  className = '',
  iconOnly = false,
}: LibraryListSortDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const currentOption = LIBRARY_LIST_SORT_OPTIONS.find((opt) => opt.id === value) ?? LIBRARY_LIST_SORT_OPTIONS[0]

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handleSelect = (option: LibraryListSortOption) => {
    if (value === option.id) {
      onChange(option.id, order === 'asc' ? 'desc' : 'asc')
    } else {
      onChange(option.id, option.defaultOrder)
    }
    setIsOpen(false)
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={iconOnly ? `排序方式：${currentOption.label}` : undefined}
        title={iconOnly ? `排序方式：${currentOption.label}（点击切换）` : '更改媒体库列表排序'}
        className={
          iconOnly
            ? `inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 ease-apple ${
                isOpen
                  ? 'bg-[var(--app-hover)] text-[var(--app-text)]'
                  : 'text-[var(--app-muted)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
              }`
            : `inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold shadow-sm transition-all duration-200 ease-apple sm:h-10 sm:text-[13px] ${
                isOpen
                  ? 'border-[var(--app-border-strong)] bg-[var(--app-control-bg)] text-[var(--app-text)]'
                  : 'border-[var(--app-border)] bg-[var(--app-panel)] text-[var(--app-subtle)] hover:border-[var(--app-border-strong)] hover:text-[var(--app-text)]'
              }`
        }
      >
        {iconOnly ? (
          <ArrowUpDown size={16} className="shrink-0" />
        ) : (
          <>
            <ArrowUpDown size={14} className="text-[var(--app-muted)]" />
            <span>排序: {currentOption.label}</span>
            {order === 'asc' ? (
              <ArrowUp size={13} className="text-[var(--app-brand-text)]" />
            ) : (
              <ArrowDown size={13} className="text-[var(--app-brand-text)]" />
            )}
          </>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          className="glass-3 animate-popover-in absolute right-0 z-50 mt-2 w-44 max-w-[calc(100vw-2rem)] origin-top-right rounded-glass-lg p-1.5"
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
            排序方式
          </p>
          <div className="space-y-0.5 py-0.5">
            {LIBRARY_LIST_SORT_OPTIONS.map((option) => {
              const isSelected = value === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => handleSelect(option)}
                  className={`flex w-full items-center justify-between rounded-glass-sm px-2.5 py-2 text-[13px] font-medium transition-colors duration-150 ${
                    isSelected
                      ? 'bg-[var(--app-control-bg)] font-semibold text-[var(--app-text)]'
                      : 'text-[var(--app-subtle)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isSelected && <Check size={13} className="text-[var(--app-brand-text)]" />}
                    <span className={isSelected ? '' : 'pl-5'}>{option.label}</span>
                  </div>
                  {isSelected && (
                    <div className="flex items-center text-[var(--app-brand-text)]">
                      {order === 'asc' ? (
                        <ArrowUp size={14} className="stroke-[2.5]" />
                      ) : (
                        <ArrowDown size={14} className="stroke-[2.5]" />
                      )}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
