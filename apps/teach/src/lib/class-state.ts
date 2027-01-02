/** What a class's row, page and card say about where it is; pure, so that a node test reaches it. */
import type { ClassSummary } from '@elevate/core'

export type ClassState =
  | 'not_published'
  | 'on_sale'
  | 'full'
  | 'on_hold'
  | 'not_on_sale'
  | 'under_way'
  | 'ended'
  | 'cancelled'

type Stated = Pick<
  ClassSummary,
  | 'status'
  | 'onHold'
  | 'notOnSaleReason'
  | 'seats'
  | 'enrolledCount'
  | 'firstBlockStartsAt'
  | 'lastBlockEndsAt'
>

const reached = (at: string | null, now: number) => at !== null && Date.parse(at) <= now

export function classState(c: Stated, now: number): ClassState {
  if (c.status === 'cancelled') return 'cancelled'
  if (c.status === 'draft') return 'not_published'
  if (reached(c.lastBlockEndsAt, now)) return 'ended'
  if (reached(c.firstBlockStartsAt, now)) return 'under_way'
  if (c.onHold) return 'on_hold'
  if (c.enrolledCount >= c.seats) return 'full'
  return c.notOnSaleReason === null ? 'on_sale' : 'not_on_sale'
}

/** The tab of the Classes page that a class is under. A draft whose dates have gone needs new ones. */
export function classTab(c: Stated, now: number): 'upcoming' | 'past' | 'cancelled' {
  const state = classState(c, now)
  return state === 'cancelled' ? 'cancelled' : state === 'ended' ? 'past' : 'upcoming'
}

/** The next to start first and those with no date last; what is over, the latest first. */
export function inOrder<T extends Stated>(classes: readonly T[], tab: string): T[] {
  const at = (c: T) =>
    c.firstBlockStartsAt ? Date.parse(c.firstBlockStartsAt) : Number.POSITIVE_INFINITY
  const sign = tab === 'upcoming' ? 1 : -1
  return [...classes].sort((a, b) => (at(a) === at(b) ? 0 : sign * (at(a) < at(b) ? -1 : 1)))
}
