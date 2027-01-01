import type { EarningsMonth, MoneyBreakdown } from '@elevate/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FirstSaleCard, MonthlyEarningsCard, NetEarningsCard } from './earnings-charts'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

const b: MoneyBreakdown = {
  paymentCount: 2,
  grossCents: 20000,
  discountCents: 0,
  stripeFeeCents: 780,
  commissionCents: 2884,
  refundedCents: 10000,
  feeReturnedCents: 1832,
  disputeLostCents: 0,
  netCents: 8168,
}

describe('the earnings pictures say in words what they draw', () => {
  it('gives every step its name and amount', () => {
    const page = text(renderToStaticMarkup(<NetEarningsCard b={b} commissionBps={1500} />))
    for (const part of [
      'Learners paid 2 payments S$200.00',
      '−S$7.80',
      '15% of what is left after Stripe fees −S$28.84',
      '−S$100.00',
      '+S$18.32',
      'Net earnings S$81.68',
      '41% of the S$200.00 learners paid is yours',
    ])
      expect(page).toContain(part)
  })

  it('makes each month a button with its figures, with the latest one picked', () => {
    const months: EarningsMonth[] = Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, '0')}`,
      paymentCount: i,
      grossCents: i * 1000,
      netCents: i === 3 ? -50 : i * 800,
    }))
    const html = renderToStaticMarkup(<MonthlyEarningsCard months={months} />)
    expect(html.match(/<button/g)).toHaveLength(11)
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1)
    expect(html).toMatch(
      /aria-pressed="true" aria-label="December 2026: S\$88\.00 net, 11 payments, S\$110\.00 paid"/,
    )
    expect(html).toContain('April 2026: −S$0.50 net')
  })

  it('calls the split before a first sale an example', () => {
    const page = text(renderToStaticMarkup(<FirstSaleCard commissionBps={1500} />))
    expect(page).toContain('Example: how a S$100.00 sale is split')
    expect(page).toContain('You keep S$81.68')
    expect(page).not.toContain('1 payment')
  })
})
