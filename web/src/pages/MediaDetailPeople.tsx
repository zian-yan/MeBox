import { useState } from 'react'
import { User, X } from 'lucide-react'

import { ARTWORK, imageURL } from '../api/client'
import type { MediaPerson } from '../types'

type MediaDetailPeopleProps = {
  people?: MediaPerson[]
}

/**
 * 演职人员区块。数据来自刮削落库的 media_credits（TMDb / MetaTube / 本地 NFO）：
 * 姓名、角色、头像与人物简介。点击演员卡片展开简介，与 Emby 详情页的
 * 「演职人员 → 点开人物」交互保持一致。
 */
export function MediaDetailPeople({ people }: MediaDetailPeopleProps) {
  const [activeID, setActiveID] = useState<string | null>(null)
  if (!people || people.length === 0) return null

  const actors = people.filter((person) => (person.type || 'Actor').toLowerCase() === 'actor')
  const crew = people.filter((person) => (person.type || '').toLowerCase() !== 'actor')
  if (actors.length === 0 && crew.length === 0) return null
  const active = people.find((person) => person.person_id === activeID) ?? null

  return (
    <section className="space-y-4">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
          演职人员
        </h2>
        <span className="text-[11px] text-[var(--app-muted)]">{actors.length} 位演员</span>
      </div>

      {actors.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {actors.map((person) => (
            <button
              key={person.person_id || person.name}
              type="button"
              onClick={() => setActiveID((current) => (current === person.person_id ? null : person.person_id))}
              className={`flex items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                activeID === person.person_id
                  ? 'border-[var(--app-border-strong)] bg-[var(--app-hover)]'
                  : 'border-[var(--app-border)] bg-[var(--app-panel)] hover:bg-[var(--app-hover)]'
              }`}
              title={person.biography ? '点击查看简介' : person.name}
            >
              <PersonAvatar person={person} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-[var(--app-text)]">
                  {person.name}
                </span>
                <span className="block truncate text-[11px] text-[var(--app-muted)]">
                  {person.role || '演员'}
                </span>
              </span>
            </button>
          ))}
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
        <div className="relative rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4">
          <button
            type="button"
            onClick={() => setActiveID(null)}
            className="absolute right-3 top-3 rounded-full p-1 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
            aria-label="收起人物简介"
          >
            <X size={14} />
          </button>
          <div className="flex gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[var(--app-panel-soft)]">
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
            <div className="min-w-0 flex-1 space-y-1.5">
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

function PersonAvatar({ person }: { person: MediaPerson }) {
  return (
    <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[var(--app-panel-soft)]">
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
        <span className="flex h-full w-full items-center justify-center text-[13px] font-semibold text-[var(--app-muted)]">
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
