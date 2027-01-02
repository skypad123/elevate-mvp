import type { ClassSummary } from '@elevate/core'
import { Badge, cn, type StatusTone } from '@elevate/web-ui'
import {
  CalendarDays,
  Check,
  CircleSlash,
  Flag,
  type LucideIcon,
  Pause,
  PencilLine,
  Play,
  Users,
} from 'lucide-react'
import { type ClassState, classState } from '../lib/class-state'
import { dateParts } from '../lib/classes'

/** A portal has one hue, so each state has a sign of its own beside the word. */
const LOOK: Record<
  ClassState,
  { label: string; icon?: LucideIcon; tone: StatusTone; className?: string }
> = {
  not_published: { label: 'Not published', icon: PencilLine, tone: 'neutral' },
  on_sale: { label: 'On sale', icon: Check, tone: 'success' },
  full: { label: 'Full', icon: Users, tone: 'success' },
  on_hold: {
    label: 'On hold',
    icon: Pause,
    tone: 'neutral',
    className: 'bg-warning-tint text-warning',
  },
  // A warning brings its own sign.
  not_on_sale: { label: 'Not on sale', tone: 'warning' },
  under_way: { label: 'Under way', icon: Play, tone: 'success' },
  ended: { label: 'Ended', icon: Flag, tone: 'neutral' },
  cancelled: { label: 'Cancelled', icon: CircleSlash, tone: 'neutral' },
}

export function ClassStatusBadge({
  of,
  now = Date.now(),
  word,
}: {
  of: ClassSummary
  now?: number
  /** A translated page's word for the state. */
  word?: (state: ClassState) => string
}) {
  const state = classState(of, now)
  const { label, icon: Icon, tone, className } = LOOK[state]
  return (
    <Badge tone={tone} className={className}>
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden /> : null}
      {word ? word(state) : label}
    </Badge>
  )
}

/** A date as a leaf of a calendar; without one, an empty leaf. */
export function DateTile({
  at,
  timeZone,
  locale,
  className,
}: {
  at: string | null
  timeZone: string
  /** The language of a translated page. */
  locale?: string
  className?: string
}) {
  const parts = at ? dateParts(at, timeZone, locale) : null
  return (
    <span
      className={cn(
        'flex w-14 shrink-0 flex-col overflow-hidden rounded-control border text-center text-ink',
        parts ? 'border-border-strong bg-surface' : 'border-dashed border-border-strong',
        className,
      )}
    >
      {parts ? (
        <>
          <span className="bg-brand-tint py-0.5 text-note font-semibold text-brand-fg">
            {parts.weekday}
          </span>
          <span className="pt-0.5 text-h3 leading-6 tabular-nums">{parts.day}</span>
          <span className="pb-1 text-note text-ink-secondary">{parts.month}</span>
        </>
      ) : (
        <span className="flex h-16 items-center justify-center text-ink-tertiary">
          <CalendarDays className="size-5" aria-hidden />
          <span className="sr-only">No date yet</span>
        </span>
      )}
    </span>
  )
}

/** How many of the seats are sold, in words and as a bar. */
export function SeatsSold({ of, className }: { of: ClassSummary; className?: string }) {
  const { enrolledCount: sold, seats } = of
  return (
    <div className={className}>
      <p className="whitespace-nowrap text-ink-secondary tabular-nums">
        <strong className="font-semibold text-ink">{sold}</strong> of {seats} sold
      </p>
      <Bar share={sold / seats} className="mt-1.5" />
    </div>
  )
}

/** How much of something there is. The words beside it say the same, so it is for the eye only. */
export function Bar({ share, className }: { share: number; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('h-1.5 overflow-hidden rounded-sm bg-surface-sunken', className)}
    >
      <div
        className="h-full rounded-sm bg-accent-line"
        style={{ width: `${Math.min(100, share * 100)}%` }}
      />
    </div>
  )
}
