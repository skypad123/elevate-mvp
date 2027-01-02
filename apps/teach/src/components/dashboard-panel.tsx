import { cn } from '@elevate/web-ui'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** A card of the dashboard whose rows run from edge to edge under its title. */
export function Panel({
  title,
  note,
  action,
  children,
  className,
}: {
  title: ReactNode
  /** A few words beside the title. */
  note?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn('overflow-hidden rounded-card border border-border bg-surface', className)}
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-card-pad py-3">
        <h2 className="flex flex-wrap items-baseline gap-x-3 text-h3 text-ink">
          {title}
          {note ? <span className="text-note font-normal text-ink-tertiary">{note}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** The rows of a `Panel`. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border border-t border-border">{children}</ul>
}

/** In place of a panel's rows when there are none. */
export function NoRows({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-border px-card-pad py-8 text-center text-small text-ink-secondary">
      {children}
    </p>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="rounded-sm text-small font-semibold text-brand-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      {children}
    </Link>
  )
}

/** A number that waits for someone, beside a title or on a tab. */
export function Count({ n, label }: { n: number; label: string }) {
  return (
    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-sm bg-brand px-1.5 text-note font-semibold tabular-nums text-brand-ink">
      <span aria-hidden>{n}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** The sign of a row, on the portal's tint. */
export function Sign({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-control bg-brand-tint text-brand-fg"
    >
      <Icon className="size-5" strokeWidth={2} />
    </span>
  )
}

/** A course's picture, or a sign where it has none. */
export function Cover({
  url,
  icon: Icon,
  className,
}: {
  url: string | null
  icon: LucideIcon
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex aspect-[4/3] w-18 shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-sunken text-ink-tertiary',
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Icon className="size-6" aria-hidden />
      )}
    </span>
  )
}
