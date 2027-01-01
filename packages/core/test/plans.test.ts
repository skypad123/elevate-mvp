import { describe, expect, it } from 'vitest'
import {
  BYTES_PER_GB,
  createPlanSchema,
  fitsLimit,
  formatBytes,
  overLimit,
  planActions,
  planIntervals,
  planOpenTo,
  planStatus,
} from '../src'

const now = new Date('2027-01-01T04:00:00Z')
const past = new Date('2026-12-01T00:00:00Z')
const future = new Date('2027-02-01T00:00:00Z')

describe('planStatus', () => {
  it('follows from the two times, with nothing to run when one of them comes', () => {
    expect(planStatus({ publishAt: null, discontinueAt: null }, now)).toBe('draft')
    expect(planStatus({ publishAt: future, discontinueAt: null }, now)).toBe('scheduled')
    expect(planStatus({ publishAt: past, discontinueAt: null }, now)).toBe('published')
    expect(planStatus({ publishAt: past, discontinueAt: future }, now)).toBe('ending')
    expect(planStatus({ publishAt: past, discontinueAt: past }, now)).toBe('discontinued')
  })

  it('changes at the moment itself', () => {
    expect(planStatus({ publishAt: now, discontinueAt: null }, now)).toBe('published')
    expect(planStatus({ publishAt: past, discontinueAt: now }, now)).toBe('discontinued')
  })
})

describe('planOpenTo', () => {
  const open = { publishAt: past, discontinueAt: null }
  it('opens a plan for everyone to everyone, and a custom one to its organisation only', () => {
    expect(planOpenTo({ ...open, profileId: null }, 'a', now)).toBe(true)
    expect(planOpenTo({ ...open, profileId: 'a' }, 'a', now)).toBe(true)
    expect(planOpenTo({ ...open, profileId: 'b' }, 'a', now)).toBe(false)
  })

  it('opens no plan that is not out yet or is discontinued, and one that is ending still', () => {
    expect(planOpenTo({ publishAt: null, discontinueAt: null, profileId: null }, 'a', now)).toBe(
      false,
    )
    expect(planOpenTo({ publishAt: future, discontinueAt: null, profileId: null }, 'a', now)).toBe(
      false,
    )
    expect(planOpenTo({ publishAt: past, discontinueAt: past, profileId: null }, 'a', now)).toBe(
      false,
    )
    expect(planOpenTo({ publishAt: past, discontinueAt: future, profileId: null }, 'a', now)).toBe(
      true,
    )
  })
})

describe('planActions', () => {
  const plan = { isDefault: false, custom: false, everUsed: false }
  it('offers what each status allows', () => {
    expect(planActions({ ...plan, status: 'draft' })).toEqual(['publish', 'delete'])
    expect(planActions({ ...plan, status: 'scheduled' })).toEqual(['publish', 'withdraw'])
    expect(planActions({ ...plan, status: 'published' })).toEqual(['discontinue', 'makeDefault'])
    expect(planActions({ ...plan, status: 'ending' })).toEqual(['discontinue', 'resume'])
    expect(planActions({ ...plan, status: 'discontinued' })).toEqual(['resume'])
  })

  it('never lets the plan new organisations start on go, or a custom one become it', () => {
    expect(planActions({ ...plan, status: 'published', isDefault: true })).toEqual([])
    expect(planActions({ ...plan, status: 'published', custom: true })).toEqual(['discontinue'])
  })
})

describe('limits', () => {
  it('lets the last seat be taken and nothing after it', () => {
    expect(fitsLimit(3, 2, 1)).toBe(true)
    expect(fitsLimit(3, 3, 1)).toBe(false)
    expect(fitsLimit(null, 1_000_000, 1)).toBe(true)
  })

  it('is over only above the limit', () => {
    expect(overLimit(3, 3)).toBe(false)
    expect(overLimit(3, 4)).toBe(true)
    expect(overLimit(null, 4)).toBe(false)
  })
})

describe('planIntervals', () => {
  it('has the intervals with a price, a price of nothing included', () => {
    expect(planIntervals({ monthlyPriceCents: null, yearlyPriceCents: null })).toEqual([])
    expect(planIntervals({ monthlyPriceCents: 0, yearlyPriceCents: null })).toEqual(['monthly'])
    expect(planIntervals({ monthlyPriceCents: 4900, yearlyPriceCents: 49000 })).toEqual([
      'monthly',
      'yearly',
    ])
  })
})

describe('formatBytes', () => {
  it('reads as a person would write it', () => {
    expect(formatBytes(0)).toBe('0 MB')
    expect(formatBytes(400)).toBe('< 1 MB')
    expect(formatBytes(350_000_000)).toBe('350 MB')
    expect(formatBytes(50 * BYTES_PER_GB)).toBe('50 GB')
    expect(formatBytes(2.44 * BYTES_PER_GB)).toBe('2.4 GB')
    expect(formatBytes(1500 * BYTES_PER_GB)).toBe('1.5 TB')
  })
  // 999.6 MB must not read as 1000 MB.
  it('goes up a unit rather than round to a thousand', () => {
    expect(formatBytes(999_600_000)).toBe('1 GB')
    expect(formatBytes(999.96 * BYTES_PER_GB)).toBe('1 TB')
  })
})

describe('createPlanSchema', () => {
  it('leaves what is not given unset', () => {
    expect(createPlanSchema.parse({ name: ' Studio ' })).toEqual({
      name: 'Studio',
      description: null,
      monthlyPriceCents: null,
      yearlyPriceCents: null,
      seats: null,
      storageBytes: null,
      profileId: null,
    })
  })

  it('refuses a plan with no seat for its owner, and a negative price', () => {
    expect(createPlanSchema.safeParse({ name: 'Studio', seats: 0 }).success).toBe(false)
    expect(createPlanSchema.safeParse({ name: 'Studio', monthlyPriceCents: -1 }).success).toBe(
      false,
    )
  })
})
