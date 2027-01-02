import type { ClassSummary } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import {
  blocksOf,
  changeRow,
  datedCount,
  lengthLabel,
  newRow,
  rowNotes,
  rowProblems,
  rowsOf,
  timesKey,
} from './session-rows'

const SGT = 'Asia/Singapore'
const on = (date: string, startTime: string, endTime: string, name = '') =>
  newRow({ name, date, startTime, endTime })

describe('the length of a session', () => {
  it('gives the end, until an end is typed', () => {
    const planned = newRow({ name: 'Centring', minutes: 180 })
    const started = changeRow(planned, { startTime: '19:00' })
    expect(started.endTime).toBe('22:00')
    const shorter = changeRow(started, { endTime: '21:30' })
    expect(shorter.minutes).toBe(150)
    expect(changeRow(shorter, { startTime: '18:00' }).endTime).toBe('20:30')
  })
  it('leaves the end alone when it would pass midnight, or when no length is known', () => {
    expect(changeRow(newRow({ minutes: 180 }), { startTime: '22:00' }).endTime).toBe('')
    expect(changeRow(newRow(), { startTime: '10:00' }).endTime).toBe('')
  })
  it('is worded', () => {
    expect([60, 180, 90, 135, null].map(lengthLabel)).toEqual([
      '1 hour',
      '3 hours',
      '90 minutes',
      '2 h 15 min',
      '',
    ])
  })
})

describe('what is sent', () => {
  it('keeps the plan of a session with no date', () => {
    const rows = [
      on('2027-02-02', '19:00', '22:00', ' Centring '),
      newRow({ name: 'Bowls', minutes: 180 }),
    ]
    expect(blocksOf(rows)).toEqual([
      { name: 'Centring', date: '2027-02-02', startTime: '19:00', endTime: '22:00' },
      { name: 'Bowls', durationMinutes: 180 },
    ])
    expect(datedCount(rows)).toBe(1)
  })
  it('comes back as it was stored', () => {
    const stored = {
      id: 'b1',
      position: 0,
      name: 'Glazing',
      durationMinutes: 60,
      startsAt: '2027-01-15T10:30:00.000Z',
      endsAt: '2027-01-15T13:30:00.000Z',
      checkInOpensAt: null,
      checkInClosesAt: null,
      frozen: false,
      removable: true,
    }
    const [row] = rowsOf([stored], SGT)
    expect(row).toMatchObject({ date: '2027-01-15', startTime: '18:30', endTime: '21:30' })
    expect(row?.minutes).toBe(180)
  })
})

describe('rowProblems', () => {
  const problemsOf = (rows: ReturnType<typeof newRow>[], allDated = false) => {
    const found = rowProblems(rows, SGT, allDated)
    return rows.map((r) => found.get(r.key) ?? null)
  }
  it('lets a draft wait for its dates, and a published class not', () => {
    const rows = [on('2027-02-02', '19:00', '22:00'), newRow()]
    expect(problemsOf(rows)).toEqual([null, null])
    expect(problemsOf(rows, true)[1]).toContain('needs a date')
  })
  it('names the session that a later one overlaps, and a date that is half filled in', () => {
    const rows = [
      on('2027-02-16', '19:00', '22:00'),
      on('2027-02-16', '20:00', '23:00'),
      newRow({ date: '2027-02-17' }),
      on('2027-02-18', '12:00', '11:00'),
    ]
    const found = problemsOf(rows)
    expect(found[1]).toBe('This overlaps session 1, 19:00 to 22:00. Change one of them to save.')
    expect(found[2]).toContain('clear all three')
    expect(found[3]).toContain('after the start')
  })
})

describe('rowNotes', () => {
  const night = {
    id: 'c2',
    name: 'Raku Firing Night',
    status: 'published',
    timeZone: SGT,
    instructor: { userId: 'mei', displayName: 'Mei Lin' },
    sessions: [
      {
        id: 's',
        name: null,
        startsAt: '2027-03-02T10:30:00.000Z',
        endsAt: '2027-03-02T13:30:00.000Z',
      },
    ],
  } satisfies Partial<ClassSummary>
  const notesOf = (rows: ReturnType<typeof newRow>[], over: object = {}, classId = 'c1') => {
    const found = rowNotes(rows, SGT, {
      instructor: { userId: 'mei', name: 'Mei Lin' },
      classes: [{ ...night, ...over }],
      classId,
    })
    return rows.map((r) => found.get(r.key) ?? null)
  }
  it('says that a session is dated before the one in front of it', () => {
    const rows = [
      on('2027-02-02', '19:00', '22:00'),
      on('2027-02-16', '19:00', '22:00'),
      newRow(),
      on('2027-02-09', '19:00', '22:00'),
    ]
    expect(notesOf(rows)).toEqual([
      null,
      null,
      null,
      'This is before session 2. Saving puts sessions in date order, with their material.',
    ])
  })
  it('says what else the instructor teaches then', () => {
    const rows = [on('2027-03-02', '19:00', '22:00')]
    expect(notesOf(rows)[0]).toBe(
      'Mei Lin also teaches Raku Firing Night from 18:30 to 21:30 that day. You can still save.',
    )
    expect(notesOf(rows, { status: 'draft' })).toEqual([null])
    expect(notesOf(rows, {}, 'c2')).toEqual([null])
    expect(notesOf([on('2027-03-02', '21:30', '22:00')])).toEqual([null])
  })
})

it('compares times whatever the order of the sessions', () => {
  const a = on('2027-02-02', '19:00', '22:00')
  const b = on('2027-02-09', '19:00', '22:00')
  expect(timesKey([a, b, newRow()])).toBe(timesKey([b, a]))
  expect(timesKey([a])).not.toBe(timesKey([b]))
})
