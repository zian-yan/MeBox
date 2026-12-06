import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Shuffle } from 'lucide-react'

import {
  SORT_OPTIONS,
  type SortField,
  type SortOption,
  type SortOrder,
} from '../utils/mediaSort'

type MediaSortDropdownProps = {
  value: SortField
  order: SortOrder
  onChange: (field: SortField, order: SortOrder) => void
  onReshuffle?: () => void
  className?: string
}

export function MediaSortDropdown({
  value,
  order,
  onChange,
  onReshuffle,
  className = '',
}: MediaSortDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentOption = SORT_OPTIONS.find((opt) => opt.id === value) ?? SORT_OPTIONS[0]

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

  const handleSelect = (option: SortOption) => {
    if (option.id === 'random') {
      if (value === 'random') {
        onReshuffle?.()
      } else {
        onChange('random', 'desc')
      }
      setIsOpen(false)
      return
    }

    if (value === option.id) {
      // 再次点击相同项：切换升降序
      const nextOrder: SortOrder = order === 'asc' ? 'desc' : 'asc'
      onChange(option.id, nextOrder)
    } else {
      // 点击新项：应用默认排序方向
      onChange(option.id, option.defaultOrder)
    }
    setIsOpen(false)
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-3 text-xs font-semibold text-[var(--app-text)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] active:scale-[0.97]"
        title="更改排序方式"
      >
        <ArrowUpDown size={14} className="text-[var(--app-muted)]" />
        <span className="whitespace-nowrap">排序: {currentOption.label}</span>
        {value === 'random' ? (
          <Shuffle size={12} className="text-[var(--app-brand-text)]" />
        ) : order === 'asc' ? (
          <ArrowUp size={13} className="text-[var(--app-brand-text)]" />
        ) : (
          <ArrowDown size={13} className="text-[var(--app-brand-text)]" />
        )}
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="排序方式"
          className="glass-3 animate-popover-in absolute left-0 z-50 mt-2 w-52 max-w-[calc(100vw-2rem)] origin-top-left rounded-glass-lg p-1.5 sm:left-auto sm:right-0 sm:origin-top-right"
        >
          <div className="border-b border-[var(--app-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--app-muted)]">
            排序方式
          </div>
          <div className="max-h-80 space-y-0.5 overflow-y-auto py-1">
            {SORT_OPTIONS.map((option) => {
              const isSelected = value === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(option)}
                  className={`flex w-full items-center justify-between rounded-glass-sm px-3 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-[var(--app-brand-soft)] font-semibold text-[var(--app-brand-text)]'
                      : 'text-[var(--app-subtle)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isSelected && <Check size={13} />}
                    <span className={isSelected ? '' : 'pl-5'}>{option.label}</span>
                  </div>
                  {isSelected && (
                    <div className="flex items-center">
                      {option.id === 'random' ? (
                        <Shuffle size={13} />
                      ) : order === 'asc' ? (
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
