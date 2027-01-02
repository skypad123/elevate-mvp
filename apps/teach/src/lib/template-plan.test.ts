import type { ClassPlanView } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import { blocksOf, changeRow } from './session-rows'
import { plannedLine, rowsFrom, takenAlong, totalLine } from './template-plan'

const session = (durationMinutes: number | null, name: string | null = null, id = 's') => ({
  id,
  name,
  durationMinutes,
})

describe('what a page says of a template', () => {
  it('says how long its sessions are, as far as that is planned', () => {
    const three = [session(180), session(180), session(180)]
    expect([plannedLine(three), totalLine(three)]).toEqual([
      '3 sessions · 3 hours each',
      '3 sessions, 9 hours',
    ])
    expect(plannedLine([session(150)])).toBe('1 session · 2 h 30 min')
    expect(plannedLine([session(60), session(180)])).toBe('2 sessions · 4 hours in all')
    expect([plannedLine([session(60), session(null)]), totalLine([session(null)])]).toEqual([
      '2 sessions',
      '1 session',
    ])
  })
})

describe('a class from a template', () => {
  const lesson = (id: string, courseId: string) => ({ id, courseId, title: id, position: 0 })
  const plan = {
    sets: [
      { blockId: null, lessons: [lesson('intro', 'wheel')], files: [{ id: 'map' }] },
      {
        blockId: 'one',
        lessons: [lesson('centring', 'wheel'), lesson('slip', 'glaze')],
        files: [],
      },
      { blockId: 'two', lessons: [], files: [{ id: 'sheet' }] },
    ],
  } as unknown as ClassPlanView
  const sessions = [session(180, 'Centring', 'one'), session(null, null, 'two')]

  it('starts with its sessions, which only miss their dates', () => {
    const [first, second] = rowsFrom(sessions)
    if (!first || !second) throw new Error('no rows')
    const dated = changeRow(changeRow(first, { date: '2027-02-02' }), { startTime: '19:00' })
    expect(blocksOf([dated, second])).toEqual([
      {
        templateSessionId: 'one',
        name: 'Centring',
        durationMinutes: 180,
        date: '2027-02-02',
        startTime: '19:00',
        endTime: '22:00',
      },
      { templateSessionId: 'two', name: '' },
    ])
  })

  it('takes along what belongs to the sessions it keeps and the courses it is linked to', () => {
    const rows = rowsFrom(sessions)
    const ids = (kept: typeof rows, courses: string[]) =>
      [...takenAlong(plan, kept, courses)].map(([key, set]) => [
        key,
        ...set.lessons.map((l) => l.id),
        ...set.files.map((f) => f.id),
      ])
    expect(ids(rows, ['wheel', 'glaze'])).toEqual([
      [null, 'intro', 'map'],
      ['one', 'centring', 'slip'],
      ['two', 'sheet'],
    ])
    expect(ids(rows.slice(0, 1), ['glaze'])).toEqual([
      [null, 'map'],
      ['one', 'slip'],
    ])
  })
})
