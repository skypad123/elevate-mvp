import { describe, expect, it } from 'vitest'
import { computeLessonStates } from '../src/domain/lesson-state'

const lessons = [
  { id: 'l1', position: 0, artefactIds: ['a1', 'a2'], prerequisiteIds: [] },
  { id: 'l2', position: 1, artefactIds: ['a3'], prerequisiteIds: ['l1'] },
  { id: 'l3', position: 2, artefactIds: ['a4'], prerequisiteIds: [] },
  { id: 'l4', position: 3, artefactIds: ['a5', 'q1'], prerequisiteIds: ['l2', 'l3'] },
]

const at = (iso: string) => new Date(iso)

describe('computeLessonStates', () => {
  it('starts with prerequisite-free lessons available and the rest locked', () => {
    const r = computeLessonStates(lessons, [])
    expect(r.lessons.map((l) => l.status)).toEqual(['available', 'locked', 'available', 'locked'])
    expect(r.resume).toEqual({ lessonId: 'l1', artefactId: 'a1', positionSeconds: 0 })
    expect(r.isComplete).toBe(false)
    expect(r.percent).toBe(0)
  })

  it('unlocks dependants only when every prerequisite is complete', () => {
    const done = (id: string) => ({
      artefactId: id,
      status: 'completed' as const,
      positionSeconds: 0,
      updatedAt: at('2026-01-01'),
    })
    let r = computeLessonStates(lessons, [done('a1'), done('a2')])
    expect(r.lessons.find((l) => l.id === 'l2')?.status).toBe('available')
    expect(r.lessons.find((l) => l.id === 'l4')?.status).toBe('locked')
    expect(r.lessons.find((l) => l.id === 'l4')?.blockedBy).toEqual(['l2', 'l3'])
    r = computeLessonStates(lessons, [done('a1'), done('a2'), done('a3'), done('a4')])
    expect(r.lessons.find((l) => l.id === 'l4')?.status).toBe('available')
  })

  it('resumes the most recently touched in-progress artefact', () => {
    const r = computeLessonStates(lessons, [
      { artefactId: 'a1', status: 'completed', positionSeconds: 0, updatedAt: at('2026-01-01') },
      { artefactId: 'a2', status: 'in_progress', positionSeconds: 95, updatedAt: at('2026-01-02') },
      { artefactId: 'a4', status: 'in_progress', positionSeconds: 10, updatedAt: at('2026-01-03') },
    ])
    expect(r.resume).toEqual({ lessonId: 'l3', artefactId: 'a4', positionSeconds: 10 })
    expect(r.lessons[0]?.status).toBe('in_progress')
    expect(r.lessons[0]?.percent).toBe(50)
  })

  it('completes the course when every artefact (including the quiz) is complete', () => {
    const all = ['a1', 'a2', 'a3', 'a4', 'a5', 'q1'].map((id) => ({
      artefactId: id,
      status: 'completed' as const,
      positionSeconds: 0,
      updatedAt: at('2026-01-01'),
    }))
    const r = computeLessonStates(lessons, all)
    expect(r.isComplete).toBe(true)
    expect(r.percent).toBe(100)
    expect(r.resume).toBeNull()
    const missingQuiz = computeLessonStates(
      lessons,
      all.filter((p) => p.artefactId !== 'q1'),
    )
    expect(missingQuiz.isComplete).toBe(false)
    expect(missingQuiz.lessons[3]?.status).toBe('in_progress')
  })

  describe('closed lessons', () => {
    const row = (
      artefactId: string,
      status: 'in_progress' | 'completed',
      updatedAt = '2026-01-01',
      positionSeconds = 0,
    ) => ({ artefactId, status, positionSeconds, updatedAt: at(updatedAt) })
    const statusOf = (r: ReturnType<typeof computeLessonStates>, id: string) =>
      r.lessons.find((l) => l.id === id)

    it('gives the same output with no option, {} and an empty list', () => {
      const progress = [row('a1', 'completed'), row('a4', 'in_progress', '2026-01-02', 30)]
      const plain = computeLessonStates(lessons, progress)
      expect(computeLessonStates(lessons, progress, {})).toEqual(plain)
      expect(computeLessonStates(lessons, progress, { closedLessonIds: [] })).toEqual(plain)
    })

    it('locks a closed lesson with no progress, with nothing in blockedBy', () => {
      const r = computeLessonStates(lessons, [], { closedLessonIds: ['l3'] })
      expect(statusOf(r, 'l3')).toMatchObject({ status: 'locked', blockedBy: [] })
    })

    it('keeps the counts of a closed lesson part-way through, and locks it', () => {
      const progress = [row('a1', 'completed')]
      const open = statusOf(computeLessonStates(lessons, progress), 'l1')
      const closed = statusOf(
        computeLessonStates(lessons, progress, { closedLessonIds: ['l1'] }),
        'l1',
      )
      expect(closed?.status).toBe('locked')
      expect(closed?.percent).toBe(open?.percent)
      expect(closed?.completedArtefacts).toBe(open?.completedArtefacts)
      expect(closed?.completedArtefacts).toBe(1)
    })

    it('keeps a completed lesson completed while it is closed (S26)', () => {
      const r = computeLessonStates(lessons, [row('a4', 'completed')], { closedLessonIds: ['l3'] })
      expect(statusOf(r, 'l3')?.status).toBe('completed')
      expect(r.completedLessons).toBe(1)
    })

    it('counts closed lessons in the totals, and completes when every lesson is complete', () => {
      const all = ['a1', 'a2', 'a3', 'a4', 'a5', 'q1'].map((id) => row(id, 'completed'))
      const r = computeLessonStates(lessons, all, { closedLessonIds: ['l2', 'l3'] })
      expect(r.totalLessons).toBe(4)
      expect(r.completedLessons).toBe(4)
      expect(r.isComplete).toBe(true)
      const partial = computeLessonStates(lessons, [], { closedLessonIds: ['l2', 'l3'] })
      expect(partial.totalLessons).toBe(4)
    })

    it('does not resume in a closed lesson, even its latest artefact in progress', () => {
      const progress = [
        row('a2', 'in_progress', '2026-01-02', 95),
        row('a4', 'in_progress', '2026-01-03', 10),
      ]
      expect(computeLessonStates(lessons, progress).resume?.lessonId).toBe('l3')
      const r = computeLessonStates(lessons, progress, { closedLessonIds: ['l3'] })
      expect(r.resume).toEqual({ lessonId: 'l1', artefactId: 'a2', positionSeconds: 95 })
    })

    it('keeps the prerequisite in blockedBy for a lesson both closed and blocked', () => {
      const r = computeLessonStates(lessons, [], { closedLessonIds: ['l2'] })
      expect(statusOf(r, 'l2')).toMatchObject({ status: 'locked', blockedBy: ['l1'] })
    })

    it('ignores an id that is no lesson', () => {
      const progress = [row('a1', 'completed')]
      expect(computeLessonStates(lessons, progress, { closedLessonIds: ['nope'] })).toEqual(
        computeLessonStates(lessons, progress),
      )
    })

    it('accepts an array and a Set', () => {
      const progress = [row('a1', 'completed')]
      const fromArray = computeLessonStates(lessons, progress, { closedLessonIds: ['l1', 'l3'] })
      const fromSet = computeLessonStates(lessons, progress, {
        closedLessonIds: new Set(['l1', 'l3']),
      })
      expect(fromSet).toEqual(fromArray)
      expect(statusOf(fromSet, 'l3')?.status).toBe('locked')
    })

    it('is never complete with no lessons (S44)', () => {
      const r = computeLessonStates([], [], { closedLessonIds: ['l1'] })
      expect(r.totalLessons).toBe(0)
      expect(r.isComplete).toBe(false)
    })

    it('never completes a lesson with no artefacts (S19)', () => {
      const empty = { id: 'l5', position: 4, artefactIds: [], prerequisiteIds: [] }
      const all = ['a1', 'a2', 'a3', 'a4', 'a5', 'q1'].map((id) => row(id, 'completed'))
      const r = computeLessonStates([...lessons, empty], all)
      expect(statusOf(r, 'l5')?.status).not.toBe('completed')
      expect(r.totalLessons).toBe(5)
      expect(r.completedLessons).toBe(4)
      expect(r.isComplete).toBe(false)
    })
  })
})
