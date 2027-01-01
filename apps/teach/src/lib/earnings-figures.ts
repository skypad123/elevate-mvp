/**
 * What the pictures on the earnings page are drawn from, kept pure so that a node test reaches it.
 * Nothing here works out money: every figure comes from the API, and this only places it.
 */
import type { EarningsMonth, MoneyBreakdown } from '@elevate/core'

export type StepKey = 'gross' | 'stripeFee' | 'commission' | 'refunded' | 'feeReturned' | 'dispute'

export type MoneyStep = {
  key: StepKey | 'net'
  /** As it is read: below zero for what is taken out. */
  amountCents: number
  /** Where its bar starts and how long it is, in percent of the picture's width. */
  left: number
  width: number
}

const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)

/**
 * From what learners paid to what the organisation keeps, one bar a step, each starting where the
 * one before it ended. Refunds and disputes appear only when there are any. The net can be below
 * zero, and then the whole picture moves right to make room for it.
 */
export function moneySteps(b: MoneyBreakdown): MoneyStep[] {
  const changes: Array<{ key: StepKey; amountCents: number }> = [
    { key: 'gross', amountCents: b.grossCents },
    { key: 'stripeFee', amountCents: -b.stripeFeeCents },
    { key: 'commission', amountCents: -b.commissionCents },
  ]
  if (b.refundedCents) changes.push({ key: 'refunded', amountCents: -b.refundedCents })
  if (b.feeReturnedCents) changes.push({ key: 'feeReturned', amountCents: b.feeReturnedCents })
  if (b.disputeLostCents) changes.push({ key: 'dispute', amountCents: -b.disputeLostCents })

  let at = 0
  const spans = changes.map(({ key, amountCents }) => {
    const from = at
    at += amountCents
    return { key, amountCents, low: Math.min(from, at), high: Math.max(from, at) }
  })
  const all = [
    ...spans,
    {
      key: 'net' as const,
      amountCents: b.netCents,
      low: Math.min(0, b.netCents),
      high: Math.max(0, b.netCents),
    },
  ]
  const min = Math.min(...all.map((s) => s.low))
  const whole = Math.max(...all.map((s) => s.high)) - min
  return all.map(({ key, amountCents, low, high }) => ({
    key,
    amountCents,
    left: share(low - min, whole),
    width: share(high - low, whole),
  }))
}

/** What the organisation keeps of every dollar learners paid, in whole percent. */
export function keptPercent(b: Pick<MoneyBreakdown, 'grossCents' | 'netCents'>): number | null {
  return b.grossCents > 0 && b.netCents >= 0 ? Math.round(share(b.netCents, b.grossCents)) : null
}

/** How few months the chart shows. */
const FEWEST = 6

/** The months to chart: from the first one with a payment, and never fewer than `FEWEST`. */
export function chartedMonths(months: EarningsMonth[]): EarningsMonth[] {
  const first = months.findIndex((m) => m.paymentCount > 0)
  const start = first < 0 ? months.length : first
  return months.slice(Math.max(0, Math.min(start, months.length - FEWEST)))
}

/**
 * Round amounts for the axis, lowest first, that reach past both ends of the values and always
 * include zero. The step is 1, 2 or 5 times a power of ten, and a whole dollar at least.
 */
export function axisTicks(values: number[]): number[] {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const rough = Math.max((high - low) / 3, 100)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10) * power
  const first = Math.floor(low / step)
  const last = Math.max(Math.ceil(high / step), first + 1)
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
}

/** "S$1,200" for an axis, whose amounts are whole dollars. */
export function formatAxis(cents: number): string {
  return `${cents < 0 ? '−' : ''}S$${Math.abs(cents / 100).toLocaleString('en-SG')}`
}
