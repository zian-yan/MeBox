import type { ReactNode } from 'react'

import { PageBackButton } from './PageBackButton'

type PageHeaderProps = {
  title: string
  description?: string
  backTo?: string
  backLabel?: string
  onBack?: () => void
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  description,
  backTo,
  backLabel,
  onBack,
  actions,
  className,
}: PageHeaderProps) {
  const showBack = Boolean(backTo || onBack)

  return (
    <header className={className ?? 'space-y-3'}>
      {showBack && <PageBackButton to={backTo} label={backLabel} onClick={onBack} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-[var(--app-text)] sm:text-[32px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-[13px] text-[var(--app-muted)]">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  )
}
