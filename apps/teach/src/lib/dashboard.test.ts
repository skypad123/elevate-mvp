// @vitest-environment jsdom
import type { DashboardDraft, DraftProblem } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import { carryOnWith, isToday, nextSession, problemPath, sumOfProblems } from './dashboard'

const problem = (code: DraftProblem['code'], over: Partial<DraftProblem> = {}): DraftProblem => ({
  code,
  lesson: null,
  item: null,
  ...over,
})
const lesson = { key: 'l1', number: 2, title: 'Centring' }
const item = { key: 'i1', title: 'Check', type: 'quiz', file: null } as const

describe('the next session of a class', () => {
  const sessions = [
    { id: 'a', startsAt: '2027-01-09T01:30:00.000Z', endsAt: '2027-01-09T04:30:00.000Z' },
    { id: 'none', startsAt: null, endsAt: null },
    { id: 'b', startsAt: '2027-01-10T01:30:00.000Z', endsAt: '2027-01-10T04:30:00.000Z' },
  ]
  const at = (iso: string) => nextSession({ sessions } as never, Date.parse(iso))

  it('is the one that is on until it ends, and keeps its place among them', () => {
    expect(at('2027-01-09T04:00:00.000Z')).toMatchObject({ id: 'a', number: 1 })
    expect(at('2027-01-09T05:00:00.000Z')).toMatchObject({ id: 'b', number: 3 })
    expect(at('2027-01-11T00:00:00.000Z')).toBeNull()
  })

  it('is today by the class’s own clock', () => {
    // 07:00 on the 2nd in Singapore is still the 1st in London.
    const now = Date.parse('2027-01-01T23:00:00.000Z')
    expect(isToday('2027-01-02T06:00:00.000Z', 'Asia/Singapore', now)).toBe(true)
    expect(isToday('2027-01-02T06:00:00.000Z', 'Europe/London', now)).toBe(false)
  })
})

describe('what a draft needs', () => {
  it('counts what is in the lessons and names the rest once, lessons first', () => {
    expect(
      sumOfProblems([
        problem('thumbnail'),
        problem('empty_lesson', { lesson }),
        problem('incomplete_quiz', { lesson, item }),
        problem('empty_lesson', { lesson: { ...lesson, key: 'l2' } }),
      ]),
    ).toEqual([
      { code: 'empty_lesson', count: 2 },
      { code: 'incomplete_quiz', count: 1 },
      { code: 'thumbnail', count: null },
    ])
  })

  it('leads to the place where it is settled', () => {
    expect(problemPath('c', problem('incomplete_quiz', { lesson, item }))).toBe(
      '/courses/c/draft?tab=curriculum&item=i1',
    )
    expect(problemPath('c', problem('empty_lesson', { lesson }))).toBe(
      '/courses/c/draft?tab=curriculum&lesson=l1',
    )
    expect(problemPath('c', problem('thumbnail'))).toBe('/courses/c/draft?tab=details&at=cover')
    expect(problemPath('c', problem('prerequisites'))).toBe('/courses/c/draft?tab=map')
    expect(problemPath('c', problem('stripe'))).toBe('/settings?section=payments')
  })
})

describe('the draft to carry on with', () => {
  const draft = (courseId: string, day: number, over: Partial<DashboardDraft> = {}) =>
    ({
      courseId,
      editedAt: `2027-01-0${day}T00:00:00.000Z`,
      lastEditedByViewer: false,
      editor: null,
      ...over,
    }) as DashboardDraft
  const taken = { name: 'Priya', isViewer: false }
  const pick = (...drafts: DashboardDraft[]) => carryOnWith(drafts)?.courseId ?? null

  it('is the one the person was in last, though someone edited another one later', () => {
    expect(pick(draft('later', 5), draft('mine', 2, { lastEditedByViewer: true }))).toBe('mine')
  })
  it('is never one that someone else has open while another is free', () => {
    expect(
      pick(draft('mine', 5, { lastEditedByViewer: true, editor: taken }), draft('free', 2)),
    ).toBe('free')
    expect(pick(draft('taken', 5, { editor: taken }))).toBe('taken')
  })
  it('is the one that is open in another tab, and nothing without a draft', () => {
    expect(
      pick(draft('later', 5), draft('open', 1, { editor: { name: 'Arif', isViewer: true } })),
    ).toBe('open')
    expect(pick()).toBeNull()
  })
})
