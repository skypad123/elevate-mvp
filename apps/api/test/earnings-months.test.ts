import { EARNINGS_MONTHS, type EarningsView, type MoneyBreakdown } from '@elevate/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { byMonth } from '../src/services/earnings.service'
import { buyCourse, N, newClass, seat, seller, teachToken } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

let t: TestApp
beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

const added = (b: MoneyBreakdown) =>
  b.grossCents -
  b.stripeFeeCents -
  b.commissionCents -
  b.refundedCents +
  b.feeReturnedCents -
  b.disputeLostCents

describe('earnings by month', () => {
  const paid = (paidAt: string) =>
    ({
      paidAt: new Date(paidAt),
      amountCents: 1000,
      teacherNetCents: 800,
      applicationFeeCents: 200,
      classId: null,
      bankDisputeStatus: null,
      refunds: [],
    }) as unknown as Parameters<typeof byMonth>[0][number]

  it('counts a payment in its month in Singapore, which starts at 16:00 UTC the day before', () => {
    const months = byMonth(
      [paid('2026-12-31T15:59:59Z'), paid('2026-12-31T16:00:00Z'), paid('2026-01-31T16:00:00Z')],
      new Date('2027-01-01T04:00:00Z'),
    )
    expect(months).toHaveLength(EARNINGS_MONTHS)
    expect(months[0]).toEqual({
      month: '2026-02',
      paymentCount: 1,
      grossCents: 1000,
      netCents: 800,
    })
    expect(months.at(-2)).toMatchObject({ month: '2026-12', paymentCount: 1 })
    expect(months.at(-1)).toMatchObject({ month: '2027-01', paymentCount: 1 })
  })

  it('leaves out a payment older than the months it lists', () => {
    const months = byMonth([paid('2025-12-31T00:00:00Z')], new Date('2027-01-01T04:00:00Z'))
    expect(months.every((m) => m.paymentCount === 0)).toBe(true)
  })
})

describe('the earnings page', () => {
  it('adds up, by month and by step, also after a lost bank dispute', async () => {
    const sell = await seller(t)
    await buyCourse(t, sell.courseId)
    const c = await newClass(t, sell)
    const learner = await seat(t, c.classId)
    const before = await earnings(sell)
    expect(before.totals).toMatchObject({ paymentCount: 2, netCents: 2 * N, disputeLostCents: 0 })

    for (const status of ['created', 'lost'] as const)
      expect(
        (await t.stripeWebhook(t.payments.disputeEvent(learner.paymentIntentId, status))).status,
      ).toBe(200)

    const { totals, courses, months } = await earnings(sell)
    expect(totals).toMatchObject({ netCents: N, disputeLostCents: N })
    expect(added(totals)).toBe(totals.netCents)
    for (const course of courses) expect(added(course)).toBe(course.netCents)
    expect(months.reduce((sum, m) => sum + m.netCents, 0)).toBe(totals.netCents)
    expect(months.reduce((sum, m) => sum + m.grossCents, 0)).toBe(totals.grossCents)
    expect(months.at(-1)?.paymentCount).toBe(2)
  })
})

async function earnings(sell: Awaited<ReturnType<typeof seller>>): Promise<EarningsView> {
  const token = await teachToken(t, sell)
  return (await t.api('GET', `/api/teach/profiles/${sell.profileId}/earnings`, { token })).body
    .earnings
}
