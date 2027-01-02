import { describe, expect, it } from 'vitest'
import { classBlockInputSchema, createClassSchema, setClassCoursesSchema } from '../src'

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`

describe('classBlockInputSchema', () => {
  const ok = (value: unknown) => classBlockInputSchema.safeParse(value).success
  const times = { date: '2027-03-06', startTime: '09:30', endTime: '12:30' }

  it('takes a session with its date, its start and its end', () => {
    expect(ok(times)).toBe(true)
    expect(ok({ ...times, name: 'Centring', durationMinutes: 180 })).toBe(true)
  })

  it('takes one with no date yet, named or not', () => {
    expect(ok({})).toBe(true)
    expect(ok({ name: 'Centring', date: null, startTime: null, endTime: null })).toBe(true)
  })

  it('refuses half of a date and says what is missing', () => {
    const result = classBlockInputSchema.safeParse({ date: '2027-03-06', startTime: '09:30' })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['endTime']])
  })

  it('refuses a day that is not on the calendar', () => {
    expect(ok({ ...times, date: '2027-02-30' })).toBe(false)
  })
})

describe('createClassSchema', () => {
  const body = {
    name: 'March weekends',
    category: 'craft-making',
    priceCents: 24000,
    delivery: 'remote',
    seats: 12,
    instructorUserId: ID(1),
    blocks: [{}],
  }
  it('needs no course', () => {
    expect(createClassSchema.parse(body).courseIds).toEqual([])
  })
  it('takes several courses, each once', () => {
    expect(createClassSchema.safeParse({ ...body, courseIds: [ID(2), ID(3)] }).success).toBe(true)
    expect(setClassCoursesSchema.safeParse({ courseIds: [ID(2), ID(2)] }).success).toBe(false)
  })
  it('needs a category from the list', () => {
    expect(createClassSchema.safeParse({ ...body, category: 'pots' }).success).toBe(false)
  })
})
