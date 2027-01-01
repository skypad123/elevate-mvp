import type { EarningsMonth, MoneyBreakdown } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import { axisTicks, chartedMonths, formatAxis, keptPercent, moneySteps } from './earnings-figures'

const breakdown = (over: Partial<MoneyBreakdown>): MoneyBreakdown => ({
  paymentCount: 1,
  grossCents: 10000,
  discountCents: 0,
  stripeFeeCents: 400,
  commissionCents: 1440,
  netCents: 8160,
  refundedCents: 0,
  feeReturnedCents: 0,
  disputeLostCents: 0,
  ...over,
})
const keys = (b: MoneyBreakdown) => moneySteps(b).map((s) => s.key)

describe('moneySteps', () => {
  it('starts each bar where the one before it ended, down to the net', () => {
    const [gross, fee, commission, net] = moneySteps(breakdown({}))
    expect(gross).toMatchObject({ left: 0, width: 100, amountCents: 10000 })
    expect(fee).toMatchObject({ left: 96, width: 4, amountCents: -400 })
    expect(commission?.left).toBeCloseTo(81.6)
    expect(commission?.width).toBeCloseTo(14.4)
    expect(net).toMatchObject({ key: 'net', left: 0, amountCents: 8160 })
    expect(net?.width).toBeCloseTo(commission?.left ?? 0)
  })

  it('shows refunds and lost disputes only when there are any', () => {
    expect(keys(breakdown({}))).toEqual(['gross', 'stripeFee', 'commission', 'net'])
    expect(
      keys(breakdown({ refundedCents: 5000, feeReturnedCents: 700, disputeLostCents: 1000 })),
    ).toEqual(['gross', 'stripeFee', 'commission', 'refunded', 'feeReturned', 'dispute', 'net'])
  })

  it('ends at the net when money came back and when it was lost', () => {
    const steps = moneySteps(
      breakdown({
        refundedCents: 5000,
        feeReturnedCents: 700,
        disputeLostCents: 1000,
        netCents: 2860,
      }),
    )
    const dispute = steps.find((s) => s.key === 'dispute')
    const net = steps.at(-1)
    expect(dispute?.left).toBeCloseTo((net?.left ?? 0) + (net?.width ?? 0))
  })

  it('makes room on the left for a net below zero', () => {
    const steps = moneySteps(breakdown({ refundedCents: 10000, netCents: -1840 }))
    const net = steps.at(-1)
    expect(net?.left).toBeCloseTo(0)
    expect(steps[0]?.left).toBeCloseTo(net?.width ?? 0)
    for (const s of steps) expect(s.left + s.width).toBeLessThanOrEqual(100.0001)
  })

  it('draws nothing when nothing was paid', () => {
    const zero = breakdown({ grossCents: 0, stripeFeeCents: 0, commissionCents: 0, netCents: 0 })
    for (const s of moneySteps(zero)) expect(s).toMatchObject({ left: 0, width: 0 })
  })
})

describe('keptPercent', () => {
  it('is a share of what was paid, and nothing when there is none to speak of', () => {
    expect(keptPercent({ grossCents: 10000, netCents: 8160 })).toBe(82)
    expect(keptPercent({ grossCents: 0, netCents: 0 })).toBeNull()
    expect(keptPercent({ grossCents: 10000, netCents: -200 })).toBeNull()
  })
})

describe('chartedMonths', () => {
  const year = (paid: number[]): EarningsMonth[] =>
    Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, '0')}`,
      paymentCount: paid.includes(i) ? 1 : 0,
      grossCents: 0,
      netCents: 0,
    }))
  it('starts at the first month with a payment, with six months at least', () => {
    expect(chartedMonths(year([2, 11]))[0]?.month).toBe('2026-03')
    expect(chartedMonths(year([11]))).toHaveLength(6)
    expect(chartedMonths(year([0]))).toHaveLength(12)
    expect(chartedMonths(year([]))).toHaveLength(6)
  })
})

describe('axisTicks', () => {
  it('uses round steps that reach past the values and include zero', () => {
    expect(axisTicks([0, 41200])).toEqual([0, 20000, 40000, 60000])
    expect(axisTicks([0, 0])).toEqual([0, 100])
    expect(axisTicks([-2000, 9000])).toEqual([-5000, 0, 5000, 10000])
  })
  it('reads in whole dollars', () => {
    expect(axisTicks([0, 120000]).map(formatAxis)).toEqual(['S$0', 'S$500', 'S$1,000', 'S$1,500'])
    expect(formatAxis(-5000)).toBe('−S$50')
  })
})
