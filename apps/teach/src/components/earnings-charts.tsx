import { type EarningsMonth, formatSgd, type MoneyBreakdown, quote } from '@elevate/core'
import { Card, CardHeader, cn, formatBps, formatDate } from '@elevate/web-ui'
import { type KeyboardEvent, useRef, useState } from 'react'
import {
  axisTicks,
  chartedMonths,
  formatAxis,
  keptPercent,
  type MoneyStep,
  moneySteps,
} from '../lib/earnings-figures'

/** What each step is called, and the one thing to know about it. */
function stepText(
  key: MoneyStep['key'],
  b: MoneyBreakdown,
  commissionBps: number | undefined,
): { label: string; hint?: string } {
  switch (key) {
    case 'gross':
      return {
        label: 'Learners paid',
        hint: `${b.paymentCount} payment${b.paymentCount === 1 ? '' : 's'}${
          b.discountCents ? ` after ${formatSgd(b.discountCents)} in promo discounts` : ''
        }`,
      }
    case 'stripeFee':
      return { label: 'Stripe fees', hint: 'Set at checkout. Elevate pays Stripe’s actual fee.' }
    case 'commission':
      return {
        label: 'Elevate’s commission',
        hint:
          commissionBps === undefined
            ? 'Elevate’s share after Stripe fees'
            : `${formatBps(commissionBps)} of what is left after Stripe fees`,
      }
    case 'refunded':
      return { label: 'Refunds', hint: 'Taken back from your transfers' }
    case 'feeReturned':
      return { label: 'Elevate’s fee returned', hint: 'Given back to you when a sale is refunded' }
    case 'dispute':
      return { label: 'Lost bank disputes', hint: 'Class payments a learner’s bank took back' }
    case 'net':
      return { label: 'Net earnings' }
  }
}

/** Blue is the organisation's money, grey is what is taken out of it. */
const isKept = (key: MoneyStep['key']) => key === 'gross' || key === 'feeReturned' || key === 'net'

const signed = (key: MoneyStep['key'], cents: number) =>
  key === 'feeReturned' ? `+${formatSgd(cents)}` : formatSgd(cents)

/**
 * From what learners paid to what the organisation keeps. Every step has its name and its amount in
 * words, so the bars are for the eye only.
 */
export function MoneySteps({
  b,
  commissionBps,
  example,
}: {
  b: MoneyBreakdown
  commissionBps?: number
  /** An example, not this organisation's money: no hints that speak of payments made. */
  example?: boolean
}) {
  return (
    <ul className="space-y-3.5">
      {moneySteps(b).map((step) => {
        const { label, hint } = stepText(step.key, b, commissionBps)
        const net = step.key === 'net'
        return (
          <li
            key={step.key}
            className={cn(
              'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_7rem]',
              net && 'border-t border-border pt-3.5',
            )}
          >
            <div className="min-w-0">
              <p className={cn(net ? 'text-small-strong text-ink' : 'text-small text-ink')}>
                {net && example ? 'You keep' : label}
              </p>
              {hint && !(example && step.key === 'gross') ? (
                <p className="text-note text-ink-tertiary">{hint}</p>
              ) : null}
            </div>
            <p
              className={cn(
                'text-right tabular-nums sm:col-start-3 sm:row-start-1',
                net ? 'text-body-strong text-ink' : 'text-small text-ink',
              )}
            >
              {signed(step.key, step.amountCents)}
            </p>
            <div
              aria-hidden
              className="relative col-span-2 h-3 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:h-5"
            >
              <div
                className={cn(
                  'absolute inset-y-0 rounded-sm',
                  isKept(step.key) ? 'bg-brand' : 'bg-ink-secondary',
                )}
                style={{
                  left: `${step.left}%`,
                  width: `${step.width}%`,
                  minWidth: step.amountCents ? 2 : 0,
                }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** The page's headline, the net, over the steps that lead to it. */
export function NetEarningsCard({
  b,
  commissionBps,
  className,
}: {
  b: MoneyBreakdown
  commissionBps?: number
  className?: string
}) {
  const kept = keptPercent(b)
  return (
    <Card as="section" className={cn('2xl:p-6', className)}>
      <h2 className="text-eyebrow text-ink-secondary">Net earnings</h2>
      <p className="mt-1 text-h1 text-ink sm:text-display">{formatSgd(b.netCents)}</p>
      <p className="mb-6 mt-1 text-small text-ink-secondary">
        {kept === null
          ? 'What is left for you of what learners paid'
          : `${kept}% of the ${formatSgd(b.grossCents)} learners paid is yours`}
      </p>
      <MoneySteps b={b} commissionBps={commissionBps} />
    </Card>
  )
}

/** The price the example below is worked out for. */
const EXAMPLE_CENTS = 10000

/** Before the first sale: how one would be split, with the same estimate as a course's price form. */
export function FirstSaleCard({ commissionBps }: { commissionBps: number }) {
  const q = quote({
    listPriceCents: EXAMPLE_CENTS,
    commissionBps,
    stripeFeeBps: 340,
    stripeFixedCents: 50,
  })
  return (
    <Card as="section" className="2xl:p-6">
      <CardHeader
        title={`Example: how a ${formatSgd(EXAMPLE_CENTS)} sale is split`}
        description="You have no payments yet. Once a learner pays, your own figures take the place of this example."
        className="mb-6"
      />
      <MoneySteps
        example
        commissionBps={commissionBps}
        b={{
          paymentCount: 1,
          grossCents: q.amountCents,
          discountCents: 0,
          stripeFeeCents: q.stripeFeeEstimateCents,
          commissionCents: q.commissionCents,
          netCents: q.teacherNetCents,
          refundedCents: 0,
          feeReturnedCents: 0,
          disputeLostCents: 0,
        }}
      />
    </Card>
  )
}

/** A month key, `YYYY-MM`, as a date in the middle of it, safe in every time zone. */
const midMonth = (month: string) => `${month}-15T12:00:00Z`
const payments = (n: number) => `${n} payment${n === 1 ? '' : 's'}`

/**
 * The net of each month's payments. One month is always picked, the latest to begin with, and its
 * figures stand above the chart, so that a finger, a key and a pointer all reach the same numbers.
 */
export function MonthlyEarningsCard({
  months: all,
  className,
}: {
  months: EarningsMonth[]
  className?: string
}) {
  const months = chartedMonths(all)
  const [picked, setPicked] = useState(months.length - 1)
  const bars = useRef<Array<HTMLButtonElement | null>>([])
  const index = Math.min(picked, months.length - 1)
  const month = months[index]
  if (!month) return null

  const ticks = axisTicks(months.map((m) => m.netCents))
  const bottom = ticks[0] ?? 0
  const range = (ticks.at(-1) ?? 0) - bottom
  const height = (cents: number) => `${((cents - bottom) / range) * 100}%`
  const size = (cents: number) => `${(Math.abs(cents) / range) * 100}%`
  const name = (m: EarningsMonth, style: 'short' | 'long' = 'long') =>
    formatDate(midMonth(m.month), { month: style, year: 'numeric' })

  function onKeyDown(e: KeyboardEvent) {
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: months.length - 1 }[
      e.key
    ]
    if (to === undefined) return
    e.preventDefault()
    const next = Math.max(0, Math.min(months.length - 1, to))
    setPicked(next)
    bars.current[next]?.focus()
  }

  return (
    <Card as="section" className={cn('flex flex-col 2xl:p-6', className)}>
      <h2 className="text-eyebrow text-ink-secondary">Net earnings by month</h2>
      <p className="mt-1 text-h2 text-ink">{formatSgd(month.netCents)}</p>
      <p className="mb-8 mt-1 text-small text-ink-secondary">
        {name(month)}:{' '}
        {month.paymentCount
          ? `${payments(month.paymentCount)}, ${formatSgd(month.grossCents)} paid`
          : 'no payments'}
      </p>
      <div className="flex min-h-56 flex-1 gap-3">
        <div aria-hidden className="relative mb-11 w-14 shrink-0">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 whitespace-nowrap text-note tabular-nums text-ink-tertiary"
              style={{ bottom: height(tick) }}
            >
              {formatAxis(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden className="absolute inset-x-0 bottom-11 top-0">
            {ticks.map((tick) => (
              <div
                key={tick}
                className={cn(
                  'absolute inset-x-0 border-t',
                  tick === 0 ? 'border-border-strong' : 'border-border',
                )}
                style={{ bottom: height(tick) }}
              />
            ))}
          </div>
          <div
            role="toolbar"
            aria-label="Months"
            onKeyDown={onKeyDown}
            className="absolute inset-0"
          >
            {months.map((m, i) => (
              <button
                key={m.month}
                ref={(el) => {
                  bars.current[i] = el
                }}
                type="button"
                tabIndex={i === index ? 0 : -1}
                aria-pressed={i === index}
                aria-label={`${name(m)}: ${formatSgd(m.netCents)} net, ${payments(m.paymentCount)}, ${formatSgd(m.grossCents)} paid`}
                onPointerEnter={() => setPicked(i)}
                onFocus={() => setPicked(i)}
                onClick={() => setPicked(i)}
                style={{ left: `${(i / months.length) * 100}%`, width: `${100 / months.length}%` }}
                className={cn(
                  'absolute top-0 h-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                  i === index && 'bg-brand-tint/50',
                )}
              >
                <span className="absolute inset-x-0 bottom-11 top-0">
                  {m.netCents ? (
                    <span
                      className={cn(
                        'absolute inset-x-[20%] mx-auto max-w-6 bg-brand',
                        m.netCents > 0 ? 'rounded-t-sm' : 'rounded-b-sm',
                      )}
                      style={{
                        bottom: height(Math.min(0, m.netCents)),
                        height: size(m.netCents),
                        minHeight: 2,
                      }}
                    />
                  ) : null}
                </span>
                <span
                  className={cn(
                    'absolute inset-x-0 bottom-0 h-11 pt-1.5 text-center',
                    i === index ? 'text-caption text-ink' : 'text-note text-ink-tertiary',
                  )}
                >
                  {formatDate(midMonth(m.month), { month: 'short' })}
                  {i === 0 || m.month.endsWith('-01') ? (
                    <span className="block text-note text-ink-tertiary">{m.month.slice(0, 4)}</span>
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-3 text-note text-ink-tertiary">
        Counted in the month the learner paid. A later refund lowers that month.
      </p>
    </Card>
  )
}

/** One bar against the longest in its list: blue is kept, grey is what was taken out. */
export function SplitBar({
  b,
  largestCents,
}: {
  b: Pick<MoneyBreakdown, 'grossCents' | 'netCents'>
  largestCents: number
}) {
  if (b.grossCents <= 0 || largestCents <= 0) return null
  const net = Math.max(0, Math.min(b.netCents, b.grossCents))
  const width = (cents: number) => `${(cents / largestCents) * 100}%`
  return (
    <div aria-hidden className="flex h-2 w-full gap-0.5">
      {net > 0 ? (
        <div className="rounded-sm bg-brand" style={{ width: width(net), minWidth: 2 }} />
      ) : null}
      {b.grossCents > net ? (
        <div
          className="rounded-sm bg-ink-secondary"
          style={{ width: width(b.grossCents - net), minWidth: 2 }}
        />
      ) : null}
    </div>
  )
}
