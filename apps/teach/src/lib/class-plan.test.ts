import type { ClassCourseLink, ClassFileView, ClassPlanLesson, ClassPlanView } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import {
  BEFORE,
  blocksWithoutAttendance,
  certificateLine,
  fileTitleFrom,
  materialLine,
  moveChoices,
  movedFile,
  movedLessons,
  NONE,
  planSets,
  REFUSAL_TEXT,
  refusalText,
  removedBlocks,
  setKey,
  unusedLessons,
} from './class-plan'

// ── Fixtures ────────────────────────────────────────────────────────────────

const course: ClassCourseLink = {
  id: 'k1',
  title: 'Wheel-thrown',
  slug: 'wheel-thrown',
  status: 'live',
  major: null,
  lessons: 5,
  planned: 0,
  locked: false,
}

const lesson = (n: number): ClassPlanLesson => ({
  id: `l${n}`,
  title: `Lesson ${n}`,
  position: n,
  courseId: 'k1',
})

type SetInput = {
  blockId: string | null
  started: boolean
  lessons: ClassPlanLesson[]
  files: ClassFileView[]
}

const planOf = (sets: SetInput[], unplanned: ClassPlanLesson[] = []): ClassPlanView => {
  return {
    classId: 'c1',
    courses: [course],
    sets: sets.map((s) => ({
      ...s,
      name: s.blockId === 'b2' ? 'Bowls' : null,
      startsAt: s.blockId === null ? null : '2026-03-07T01:30:00.000Z',
      endsAt: s.blockId === null ? null : '2026-03-07T04:30:00.000Z',
    })),
    unplannedLessons: unplanned,
    editable: true,
    filesCount: sets.reduce((n, s) => n + s.files.length, 0),
    maxFiles: 50,
  }
}

const block = (id: string, endsAt: string, over: Record<string, unknown> = {}) => ({
  id,
  name: null,
  startsAt: endsAt,
  endsAt,
  frozen: false,
  removable: true,
  ...over,
})

/** "Before the class" (started), `b1` (started), `b2` and `b3` (neither started). */
const defaultPlan = (
  lessons: { before?: number[]; b1?: number[]; b2?: number[]; b3?: number[] } = {},
  unplanned: number[] = [],
) =>
  planOf(
    [
      {
        blockId: null,
        started: true,
        lessons: (lessons.before ?? []).map(lesson),
        files: [],
      },
      {
        blockId: 'b1',
        started: true,
        lessons: (lessons.b1 ?? []).map(lesson),
        files: [],
      },
      { blockId: 'b2', started: false, lessons: (lessons.b2 ?? []).map(lesson), files: [] },
      { blockId: 'b3', started: false, lessons: (lessons.b3 ?? []).map(lesson), files: [] },
    ],
    unplanned.map(lesson),
  )

const ALL_SETS = [BEFORE, 'b1', 'b2', 'b3']

// ── Sets and lessons ────────────────────────────────────────────────────────

describe('setKey', () => {
  it('answers before for null and the id for a block', () => {
    expect(setKey(null)).toBe('before')
    expect(setKey('b1')).toBe('b1')
  })
})

describe('planSets', () => {
  it('puts "Before the class" first and numbers the sessions, with their names', () => {
    const sets = planSets(defaultPlan())
    expect(sets.map((s) => s.label)).toEqual([
      'Before the class',
      'Session 1',
      '2. Bowls',
      'Session 3',
    ])
    expect(sets.map((s) => s.key)).toEqual(ALL_SETS)
  })
})

describe('unusedLessons', () => {
  it('lists what no set holds under its course, and leaves out a course with none left', () => {
    const plan = defaultPlan({ b1: [1] }, [2, 4])
    plan.courses.push({ ...course, id: 'k2', title: 'Glazing' })
    expect(unusedLessons(plan)).toEqual([
      {
        courseId: 'k1',
        title: 'Wheel-thrown',
        lessons: [2, 4].map((n) => ({ ...lesson(n), courseTitle: 'Wheel-thrown' })),
      },
    ])
  })
})

describe('movedLessons', () => {
  const plan = defaultPlan({ before: [2], b2: [1, 3] }, [4])
  it('sends the whole plan with the lessons in their new set', () => {
    expect(movedLessons(plan, ['l4', 'l3'], BEFORE)).toEqual({
      lessons: [
        { lessonId: 'l2', blockId: null },
        { lessonId: 'l1', blockId: 'b2' },
        { lessonId: 'l4', blockId: null },
        { lessonId: 'l3', blockId: null },
      ],
    })
  })
  it('leaves out what is taken out of the class', () => {
    expect(movedLessons(plan, ['l1', 'l2'], NONE)).toEqual({
      lessons: [{ lessonId: 'l3', blockId: 'b2' }],
    })
  })
})

describe('moveChoices', () => {
  const sets = planSets(defaultPlan())
  const keys = (from: string) => moveChoices(sets, from).to.map((s) => s.key)
  it('keeps what learners can open already where they can open it', () => {
    expect(keys('b1')).toEqual([BEFORE])
    expect(moveChoices(sets, 'b1').canRemove).toBe(false)
  })
  it('lets anything else go anywhere, and out', () => {
    expect(keys('b2')).toEqual([BEFORE, 'b1', 'b3'])
    expect(moveChoices(sets, 'b2').canRemove).toBe(true)
  })
})

// ── Files ───────────────────────────────────────────────────────────────────

describe('movedFile', () => {
  const before = ['a', 'b', 'c', 'd']
  it('reads the first file moved to the end', () => {
    expect(movedFile(before, ['b', 'c', 'd', 'a'])).toEqual({ id: 'a', position: 3 })
  })
  it('reads the last file moved to the start', () => {
    expect(movedFile(before, ['d', 'a', 'b', 'c'])).toEqual({ id: 'd', position: 0 })
  })
  it('reads a middle file moved up and moved down', () => {
    expect(movedFile(before, ['a', 'c', 'b', 'd'])).toEqual({ id: 'b', position: 2 })
    expect(movedFile(before, ['c', 'a', 'b', 'd'])).toEqual({ id: 'c', position: 0 })
    expect(movedFile(before, ['a', 'c', 'd', 'b'])).toEqual({ id: 'b', position: 3 })
  })
  it('reads an adjacent swap as the earlier file taking the later place', () => {
    expect(movedFile(before, ['b', 'a', 'c', 'd'])).toEqual({ id: 'a', position: 1 })
  })
  it('answers null for the same order and for lists of different lengths', () => {
    expect(movedFile(before, [...before])).toBeNull()
    expect(movedFile(before, ['a', 'b', 'c'])).toBeNull()
  })
})

describe('fileTitleFrom', () => {
  it('strips .pdf in any case, trims, cuts to 120 characters, and falls back to File', () => {
    expect(fileTitleFrom('Week 1 notes.pdf')).toBe('Week 1 notes')
    expect(fileTitleFrom('Week 1 notes.PDF')).toBe('Week 1 notes')
    expect(fileTitleFrom('  Handout  .pdf')).toBe('Handout')
    expect(fileTitleFrom(`${'x'.repeat(130)}.pdf`)).toBe('x'.repeat(120))
    expect(fileTitleFrom('.pdf')).toBe('File')
  })
})

// ── Lines of text ───────────────────────────────────────────────────────────

describe('materialLine', () => {
  it('words what goes with a session', () => {
    expect(materialLine(1, 2)).toBe('1 lesson, 2 files')
    expect(materialLine(0, 1)).toBe('1 file')
    expect(materialLine(0, 0)).toBe('No material')
  })
})

describe('certificateLine', () => {
  it('asks for lessons only when the class has some', () => {
    expect(certificateLine(1, 0)).toBe('Attend the session')
    expect(certificateLine(2, 0)).toBe('Attend both sessions')
    expect(certificateLine(4, 5)).toBe('Attend all 4 sessions, finish all 5 lessons')
  })
})

// ── The class page and the class form ───────────────────────────────────────

describe('blocksWithoutAttendance', () => {
  const now = Date.parse('2026-03-10T00:00:00.000Z')
  const ended = '2026-03-07T04:30:00.000Z'
  const atNow = '2026-03-10T00:00:00.000Z'
  const later = '2026-03-14T04:30:00.000Z'

  it('returns an ended block with nobody counted, with its number and removable value', () => {
    const detail = {
      status: 'published' as const,
      enrolledCount: 1,
      blocks: [
        block('b1', ended, { frozen: true }),
        block('b2', ended, { removable: false }),
        block('b3', atNow),
        block('b4', later),
      ],
    }
    expect(blocksWithoutAttendance(detail, now)).toEqual([
      { id: 'b2', label: 'Session 2', startsAt: ended, endsAt: ended, removable: false },
      { id: 'b3', label: 'Session 3', startsAt: atNow, endsAt: atNow, removable: true },
    ])
  })

  it('still returns the block when every block of the class has ended', () => {
    const detail = {
      status: 'published' as const,
      enrolledCount: 1,
      blocks: [block('b1', ended, { frozen: true }), block('b2', ended)],
    }
    expect(blocksWithoutAttendance(detail, now).map((b) => b.id)).toEqual(['b2'])
  })

  it('returns nothing for a draft, a cancelled class, no seats, a frozen or a later block', () => {
    const blocks = [block('b1', ended)]
    expect(blocksWithoutAttendance({ status: 'draft', enrolledCount: 1, blocks }, now)).toEqual([])
    expect(blocksWithoutAttendance({ status: 'cancelled', enrolledCount: 1, blocks }, now)).toEqual(
      [],
    )
    expect(blocksWithoutAttendance({ status: 'published', enrolledCount: 0, blocks }, now)).toEqual(
      [],
    )
    expect(
      blocksWithoutAttendance(
        { status: 'published', enrolledCount: 1, blocks: [block('b1', ended, { frozen: true })] },
        now,
      ),
    ).toEqual([])
    expect(
      blocksWithoutAttendance(
        { status: 'published', enrolledCount: 1, blocks: [block('b1', later)] },
        now,
      ),
    ).toEqual([])
  })
})

describe('removedBlocks', () => {
  it('answers the saved blocks missing from the kept ids, with their numbers', () => {
    expect(removedBlocks(['b1', 'b2', 'b3'], ['b1', 'b3'])).toEqual([{ id: 'b2', number: 2 }])
    expect(removedBlocks(['b1', 'b2', 'b3'], ['b3', undefined])).toEqual([
      { id: 'b1', number: 1 },
      { id: 'b2', number: 2 },
    ])
    expect(removedBlocks(['b1', 'b2'], ['b1', 'b2', undefined])).toEqual([])
  })
})

// ── The words for a refusal ─────────────────────────────────────────────────

describe('refusalText', () => {
  const CODES = [
    'plan_set_started',
    'lesson_not_in_course',
    'block_set_open',
    'schedule_locked',
    'removal_reason_required',
    'too_many_class_files',
    'file_already_on_class',
    'not_a_pdf',
    'file_too_large',
    'class_not_remote',
    'venue_address_missing',
  ]

  it('answers a sentence from the table for each of its codes', () => {
    expect(Object.keys(REFUSAL_TEXT).sort()).toEqual([...CODES].sort())
    for (const code of CODES) {
      const text = refusalText(code, 'fallback')
      expect(text).not.toBe('fallback')
      expect(text).toBe(REFUSAL_TEXT[code])
    }
  })

  it('answers the fallback for an unknown code and for undefined', () => {
    expect(refusalText('class_cancelled', 'The API’s words')).toBe('The API’s words')
    expect(refusalText('constructor', 'fallback')).toBe('fallback')
    expect(refusalText(undefined, 'fallback')).toBe('fallback')
  })

  it('holds the API’s sentences whole', () => {
    expect(REFUSAL_TEXT.plan_set_started).toBe(
      'A lesson or a file that learners can already open can move only to another open set. A lesson cannot leave the class. A file can be removed.',
    )
    expect(REFUSAL_TEXT.lesson_not_in_course).toBe(
      'Some of these lessons are not in a course linked to this class. Check the plan and save again.',
    )
    expect(REFUSAL_TEXT.block_set_open).toBe(
      'This session has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another session that has started, under Material.',
    )
    expect(REFUSAL_TEXT.venue_address_missing).toBe(
      'A published in-person class needs a venue address.',
    )
    expect(REFUSAL_TEXT.removal_reason_required).toBe(
      'Give a reason for removing a session. Every learner with a seat is emailed the reason.',
    )
    expect(REFUSAL_TEXT.schedule_locked).toBe(
      'This class has ended. A session can still be removed, but none can be added or given new times.',
    )
  })
})
