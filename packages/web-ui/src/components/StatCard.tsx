import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export function StatCard({
  label,
  value,
  hint,
  className,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-card border border-border bg-surface p-card-pad', className)}>
      <p className="text-eyebrow text-ink-secondary">{label}</p>
      <p className="mt-2 text-h2 text-ink">{value}</p>
      {hint ? <p className="mt-1 text-small text-ink-secondary">{hint}</p> : null}
    </div>
  )
}

/**
 * Labels with their values. `spread` sets them out in as many columns as fit, the label over the
 * value, for a card that runs the width of the page; without it they are two columns in a list.
 */
export function DescriptionList({
  items,
  spread,
  className,
}: {
  items: Array<{ label: string; value: ReactNode }>
  spread?: boolean
  className?: string
}) {
  if (spread)
    return (
      <dl
        className={cn(
          'grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-8 gap-y-4 text-small',
          className,
        )}
      >
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-ink-tertiary">{item.label}</dt>
            <dd className="mt-0.5 break-words text-ink">{item.value}</dd>
          </div>
        ))}
      </dl>
    )
  return (
    <dl className={cn('grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-small', className)}>
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-ink-tertiary">{item.label}</dt>
          <dd className="min-w-0 break-words text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A date for display. `locale` is a BCP 47 tag; it defaults to English because most pages are
 * still English. A translated page uses `useFormatDate()` from `@elevate/web-ui/preferences`,
 * which passes the chosen language.
 */
export function formatDate(
  iso: string | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
  locale = 'en-SG',
): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(locale, options).format(new Date(iso))
}

export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`
}
