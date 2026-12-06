import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, User, X } from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import type { MediaPerson } from '../types'

type MediaDetailPeopleProps = {
  people?: MediaPerson[]
}

/**
 * 演职人员区块。数据来自刮削落库的 media_credits（TMDb / MetaTube / 本地 NFO）：
 * 姓名、角色、头像与人物简介。
 *
 * 排版遵循 Emby 详情页：演员横向头像条（圆形头像在上、姓名与角色在下），
 * 横向可滚 + 左右滚动按钮；点击头像仍在原地展开人物简介面板。
 * 头像为重复内容，**不开 backdrop-filter**。
 */
export function MediaDetailPeople({ people }: MediaDetailPeopleProps) {
  const [activeID, setActiveID] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  if (!people || people.length === 0) return null

  const actors = people.filter((person) => (person.type || 'Actor').toLowerCase() === 'actor')
  const crew = people.filter((person) => (person.type || '').toLowerCase() !== 'actor')
  if (actors.length === 0 && crew.length === 0) return null
  const active = people.find((person) => person.person_id === activeID) ?? null

  const scroll = (direction: 'left' | 'right') => {
    const node = scrollRef.current
    if (!node) return
    node.scrollBy({ left: direction === 'left' ? -node.clientWidth * 0.8 : node.clientWidth * 0.8, behavior: 'smooth' })
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
            演职人员
          </h2>
          <span className="text-[11px] text-[var(--app-muted)]">{actors.length} 位演员</span>
        </div>
        {actors.length > 2 && (
          <div className="hidden shrink-0 items-center sm:flex">
            <button
              type="button"
              onClick={() => scroll('left')}
              aria-label="向左滚动"
              title="向左滚动"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-muted)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.94]"
            >
              <ChevronLeft size={18} strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              aria-label="向右滚动"
              title="向右滚动"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-muted)] transition-all duration-200 ease-apple hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] active:scale-[0.94]"
            >
              <ChevronRight size={18} strokeWidth={2.2} />
            </button>
          </div>
        )}
      </div>

      {actors.length > 0 && (
        <div
          ref={scrollRef}
          className="no-scrollbar -mx-1 flex snap-x scroll-smooth gap-3 overflow-x-auto px-1 pb-1"
        >
          {actors.map((person) => {
            const selected = activeID === person.person_id
            return (
              <button
                key={person.person_id || person.name}
                type="button"
                onClick={() => setActiveID((current) => (current === person.person_id ? null : person.person_id))}
                aria-pressed={selected}
                title={person.biography ? '点击查看简介' : person.name}
                className="group flex w-[104px] shrink-0 snap-start flex-col items-center gap-2 text-center sm:w-[116px]"
              >
                <PersonAvatar person={person} selected={selected} />
                <span className="min-w-0 max-w-full">
                  <span className="block truncate text-[13px] font-medium text-[var(--app-text)] transition-colors group-hover:text-[var(--app-brand-text)]">
                    {person.name}
                  </span>
                  <span className="block truncate text-[11px] text-[var(--app-muted)]">
                    {person.role || '演员'}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {crew.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-[var(--app-muted)]">主创</p>
          <div className="flex flex-wrap gap-1.5">
            {crew.map((person) => (
              <span
                key={`${person.person_id}-${person.type}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--app-border)] bg-[var(--app-control-bg)] px-2.5 py-1 text-[11px] text-[var(--app-subtle)]"
                title={person.biography || person.name}
              >
                <span className="font-medium text-[var(--app-text)]">{person.name}</span>
                <span className="text-[var(--app-muted)]">{crewLabel(person.type)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {active && (
        <div className="glass-2 relative rounded-glass-lg p-4">
          <button
            type="button"
            onClick={() => setActiveID(null)}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
            aria-label="收起人物简介"
          >
            <X size={14} />
          </button>
          <div className="flex gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-glass-md bg-[var(--app-panel-soft)]">
              {active.image_url ? (
                <img
                  src={imageURL(active.image_url, undefined, ARTWORK.posterTiny)}
                  alt={active.name}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[var(--app-muted)]">
                  <User size={26} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1.5 pr-6">
              <p className="text-[15px] font-semibold text-[var(--app-text)]">{active.name}</p>
              <p className="text-[12px] text-[var(--app-muted)]">
                {[active.role, active.place_of_birth, active.birthday].filter(Boolean).join(' · ') ||
                  crewLabel(active.type)}
              </p>
              <p className="whitespace-pre-line text-[13px] leading-6 text-[var(--app-subtle)]">
                {active.biography?.trim() || '暂无人物简介。'}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function PersonAvatar({ person, selected = false }: { person: MediaPerson; selected?: boolean }) {
  return (
    <span
      className={`h-20 w-20 shrink-0 overflow-hidden rounded-full bg-[var(--app-panel-soft)] transition-all duration-200 ease-apple group-hover:scale-[1.04] sm:h-24 sm:w-24 ${
        selected ? 'ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-bg)]' : ''
      }`}
    >
      {person.image_url ? (
        <img
          src={imageURL(person.image_url, undefined, ARTWORK.posterTiny)}
          alt={person.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-[var(--app-muted)]">
          {person.name?.slice(0, 1).toUpperCase() || '?'}
        </span>
      )}
    </span>
  )
}

function crewLabel(type?: string): string {
  switch ((type || '').toLowerCase()) {
    case 'director':
      return '导演'
    case 'writer':
      return '编剧'
    case 'producer':
      return '制片'
    case 'composer':
      return '作曲'
    default:
      return type || '主创'
  }
}
