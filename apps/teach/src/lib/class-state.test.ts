import { describe, expect, it } from 'vitest'
import { classState, classTab, inOrder } from './class-state'

const now = Date.parse('2027-01-02T00:00:00Z')
const open = {
  status: 'published' as const,
  onHold: false,
  notOnSaleReason: null,
  seats: 8,
  enrolledCount: 2,
  firstBlockStartsAt: '2027-01-09T01:30:00Z' as string | null,
  lastBlockEndsAt: '2027-01-10T09:00:00Z' as string | null,
}

describe('classState', () => {
  const stateOf = (over: Partial<Parameters<typeof classState>[0]>) =>
    classState({ ...open, ...over }, now)
  it('says the one thing that matters most', () => {
    expect(stateOf({})).toBe('on_sale')
    expect(stateOf({ enrolledCount: 8 })).toBe('full')
    expect(stateOf({ enrolledCount: 8, onHold: true })).toBe('on_hold')
    expect(stateOf({ notOnSaleReason: 'account_not_payable' })).toBe('not_on_sale')
    expect(stateOf({ status: 'draft', firstBlockStartsAt: null })).toBe('not_published')
    expect(stateOf({ status: 'cancelled' })).toBe('cancelled')
  })
  it('goes by the dates once it has started', () => {
    const started = { firstBlockStartsAt: '2027-01-01T01:00:00Z', onHold: true }
    expect(stateOf(started)).toBe('under_way')
    expect(stateOf({ ...started, lastBlockEndsAt: '2027-01-01T04:00:00Z' })).toBe('ended')
  })
})

it('keeps a draft whose dates have gone among those coming up', () => {
  const gone = { ...open, status: 'draft' as const, lastBlockEndsAt: '2027-01-01T04:00:00Z' }
  expect(classTab(gone, now)).toBe('upcoming')
})

it('puts the next class first and one with no date last, and the latest past class first', () => {
  const at = (firstBlockStartsAt: string | null) => ({ ...open, firstBlockStartsAt })
  const [a, b, none] = [at('2027-01-09T00:00:00Z'), at('2027-02-09T00:00:00Z'), at(null)]
  expect(inOrder([none, b, a], 'upcoming')).toEqual([a, b, none])
  expect(inOrder([a, b], 'past')).toEqual([b, a])
})
