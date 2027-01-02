import { describe, expect, it } from 'vitest'
import { dashboardPeriod, figure, needTab } from '../src'

// 2 January 2027, 01:00 in Singapore, when it is still the 1st in UTC.
const now = new Date('2027-01-01T17:00:00Z')

describe('the 30 days of the dashboard', () => {
  it('are whole days in Singapore that end with today', () => {
    const { before, from, to } = dashboardPeriod(now)
    expect(from.toISOString()).toBe('2026-12-03T16:00:00.000Z')
    expect(before.toISOString()).toBe('2026-11-03T16:00:00.000Z')
    expect(to.toISOString()).toBe('2027-01-02T15:59:59.999Z')
  })

  it('are added up beside the 30 before them, in ten bars', () => {
    const at = (iso: string, value: number) => ({ at: new Date(iso), value })
    const sum = figure(
      [
        at('2026-12-03T16:00:00Z', 5), // the first moment of the first day
        at('2026-12-03T15:59:59Z', 7), // the last of the 30 before
        at('2026-11-03T15:59:59Z', 100), // too long ago
        at('2027-01-01T16:30:00Z', 2), // today
        at('2027-01-02T16:00:00Z', 100), // tomorrow
      ],
      now,
    )
    expect(sum).toEqual({ now: 7, before: 7, bars: [5, 0, 0, 0, 0, 0, 0, 0, 0, 2] })
  })
})

it('puts a need under the tab that it is about', () => {
  expect(needTab({ kind: 'payments', state: 'onboarding' })).toBe(null)
  expect(
    needTab({ kind: 'course_ready', courseId: 'c', title: 'T', version: { major: 1, minor: 0 } }),
  ).toBe('courses')
})
