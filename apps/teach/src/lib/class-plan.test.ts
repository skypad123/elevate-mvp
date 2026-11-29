import type { ClassFileView, ClassPlanLesson, ClassPlanView } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import {
  BEFORE,
  blocksWithoutAttendance,
  type Changes,
  changeLesson,
  coverageLine,
  fileChoices,
  filesLine,
  fileTitleFrom,
  groupLessons,
  lessonChoices,
  lessonsBody,
  movedFile,
  NONE,
  planLessons,
  planSets,
  pruneChanges,
  REFUSAL_TEXT,
  refusalText,
  removedBlocks,
  setKey,
} from './class-plan'

// ── Fixtures ────────────────────────────────────────────────────────────────

const lesson = (n: number): ClassPlanLesson => ({ id: `l${n}`, title: `Lesson ${n}`, position: n })

const file = (id: string, blockId: string | null): ClassFileView => ({
  id,
  blockId,
  title: `File ${id}`,
  position: 0,
  mediaAssetId: 'a1',
  filename: 'notes.pdf',
  sizeBytes: 1024,
  createdAt: '2026-03-01T00:00:00.000Z',
})

type SetInput = {
  blockId: string | null
  started: boolean
  lessons: ClassPlanLesson[]
  files: ClassFileView[]
}

const planOf = (sets: SetInput[], unplanned: ClassPlanLesson[] = []): ClassPlanView => {
  const planned = sets.reduce((n, s) => n + s.lessons.length, 0)
  return {
    classId: 'c1',
    courseId: 'k1',
    sets: sets.map((s) => ({
      ...s,
      startsAt: s.blockId === null ? null : '2026-03-07T01:30:00.000Z',
      endsAt: s.blockId === null ? null : '2026-03-07T04:30:00.000Z',
    })),
    unplannedLessons: unplanned,
    coverage: { planned, course: planned + unplanned.length },
    editable: true,
    filesCount: sets.reduce((n, s) => n + s.files.length, 0),
    maxFiles: 50,
  }
}

const block = (id: string, endsAt: string, over: Record<string, unknown> = {}) => ({
  id,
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
  files: { before?: ClassFileView[]; b1?: ClassFileView[] } = {},
) =>
  planOf(
    [
      {
        blockId: null,
        started: true,
        lessons: (lessons.before ?? []).map(lesson),
        files: files.before ?? [],
      },
      {
        blockId: 'b1',
        started: true,
        lessons: (lessons.b1 ?? []).map(lesson),
        files: files.b1 ?? [],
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
  it('puts "Before the class" first and numbers the blocks in plan order', () => {
    const sets = planSets(defaultPlan())
    expect(sets.map((s) => s.label)).toEqual(['Before the class', 'Block 1', 'Block 2', 'Block 3'])
    expect(sets.map((s) => s.key)).toEqual(ALL_SETS)
  })
})

describe('planLessons', () => {
  it('lists every set lesson and every unplanned lesson once, in course order', () => {
    const plan = defaultPlan({ before: [3], b1: [1], b3: [5] }, [4, 2])
    expect(planLessons(plan)).toEqual([
      { id: 'l1', title: 'Lesson 1', position: 1, saved: 'b1' },
      { id: 'l2', title: 'Lesson 2', position: 2, saved: 'none' },
      { id: 'l3', title: 'Lesson 3', position: 3, saved: 'before' },
      { id: 'l4', title: 'Lesson 4', position: 4, saved: 'none' },
      { id: 'l5', title: 'Lesson 5', position: 5, saved: 'b3' },
    ])
  })
})

// ── Unsaved changes ─────────────────────────────────────────────────────────

describe('changeLesson', () => {
  it('records a change and deletes it when the saved set is chosen again', () => {
    const plan = defaultPlan({ b2: [1] })
    const changed = changeLesson(plan, new Map(), 'l1', 'b3')
    expect([...changed]).toEqual([['l1', 'b3']])
    const back = changeLesson(plan, changed, 'l1', 'b2')
    expect(back.size).toBe(0)
  })
})

describe('pruneChanges', () => {
  it('drops a lesson that left, an entry equal to the saved set and a gone block', () => {
    const plan = defaultPlan({ b2: [1, 2] }, [3])
    const changes: Changes = new Map([
      ['l9', 'b3'], // the lesson left the plan view
      ['l1', 'b2'], // equal to the saved set
      ['l2', 'b4'], // a block that is gone
      ['l3', 'b3'], // kept
    ])
    expect([...pruneChanges(plan, changes)]).toEqual([['l3', 'b3']])
  })

  it('returns the same map for a plan view that differs only in one set’s files', () => {
    const before = defaultPlan({ b2: [1] }, [2])
    const changes: Changes = new Map([
      ['l1', 'b3'],
      ['l2', BEFORE],
    ])
    const after = defaultPlan({ b2: [1] }, [2], { b1: [file('f1', 'b1')] })
    expect(pruneChanges(before, changes)).toBe(changes)
    expect(pruneChanges(after, changes)).toBe(changes)
  })
})

describe('groupLessons', () => {
  it('puts a changed lesson under its chosen set, in course order, with empty lists', () => {
    const plan = defaultPlan({ b2: [1, 3] }, [2])
    const groups = groupLessons(plan, new Map([['l3', BEFORE]]))
    expect([...groups.keys()]).toEqual([...ALL_SETS, NONE])
    expect(groups.get(BEFORE)?.map((l) => l.id)).toEqual(['l3'])
    expect(groups.get('b2')?.map((l) => l.id)).toEqual(['l1'])
    expect(groups.get(NONE)?.map((l) => l.id)).toEqual(['l2'])
    expect(groups.get('b1')).toEqual([])
    expect(groups.get('b3')).toEqual([])

    const ordered = groupLessons(plan, new Map([['l2', 'b2']]))
    expect(ordered.get('b2')?.map((l) => l.id)).toEqual(['l1', 'l2', 'l3'])
    expect(ordered.get(NONE)).toEqual([])
  })
})

describe('lessonChoices', () => {
  const plan = defaultPlan({ b1: [1], b2: [2] }, [3])
  const lessons = planLessons(plan)
  const find = (id: string) => {
    const found = lessons.find((l) => l.id === id)
    if (!found) throw new Error(id)
    return found
  }

  it('allows only started sets for a lesson saved in b1', () => {
    const { allowed } = lessonChoices(plan, find('l1'), false)
    expect(allowed).toContain('b1')
    expect(allowed).toContain(BEFORE)
    for (const key of ['b2', 'b3', NONE]) expect(allowed).not.toContain(key)
  })

  it('allows every set and none for a lesson saved in b2 and for an unplanned lesson', () => {
    expect(lessonChoices(plan, find('l2'), false).allowed).toEqual([...ALL_SETS, NONE])
    expect(lessonChoices(plan, find('l3'), false).allowed).toEqual([...ALL_SETS, NONE])
  })

  it('is locked when read-only and not otherwise', () => {
    expect(lessonChoices(plan, find('l2'), true).locked).toBe(true)
    expect(lessonChoices(plan, find('l2'), false).locked).toBe(false)
  })
})

describe('lessonsBody', () => {
  it('sends one row per lesson with a set, in course order, applying the changes', () => {
    const plan = defaultPlan({ before: [2], b2: [1, 3] }, [4])
    const body = lessonsBody(
      plan,
      new Map([
        ['l3', NONE],
        ['l4', 'b3'],
      ]),
    )
    expect(body).toEqual({
      lessons: [
        { lessonId: 'l1', blockId: 'b2' },
        { lessonId: 'l2', blockId: null },
        { lessonId: 'l4', blockId: 'b3' },
      ],
    })
  })

  it('CUJ 1: 16 lessons of which 13 have a set', () => {
    const plan = defaultPlan(
      { before: [1], b1: [2, 3, 4, 5], b2: [6, 7, 8, 9], b3: [10, 11, 12, 13] },
      [14, 15, 16],
    )
    expect(lessonsBody(plan, new Map()).lessons).toHaveLength(13)
    expect(groupLessons(plan, new Map()).get(NONE)).toHaveLength(3)
  })
})

// ── Files ───────────────────────────────────────────────────────────────────

describe('fileChoices', () => {
  it('keeps a file in a started set among the started sets, and lets any other go anywhere', () => {
    const sets = planSets(defaultPlan())
    expect(fileChoices(sets, 'b1')).toEqual([BEFORE, 'b1'])
    expect(fileChoices(sets, 'b2')).toEqual(ALL_SETS)
  })
})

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

describe('coverageLine', () => {
  it('words the coverage', () => {
    expect(coverageLine(13, 16)).toBe('This class covers 13 of the course’s 16 lessons')
    expect(coverageLine(1, 1).endsWith('1 lesson')).toBe(true)
  })
})

describe('filesLine', () => {
  it('words the count', () => {
    expect(filesLine(0)).toBe('No files')
    expect(filesLine(1)).toBe('1 file')
    expect(filesLine(3)).toBe('3 files')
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
      { id: 'b2', number: 2, startsAt: ended, endsAt: ended, removable: false },
      { id: 'b3', number: 3, startsAt: atNow, endsAt: atNow, removable: true },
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
    'plan_below_minimum',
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

  it('answers a sentence from the table for each of the twelve codes', () => {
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
      "Some of these lessons are not live lessons of this class's course. Check the plan and save again.",
    )
    expect(REFUSAL_TEXT.block_set_open).toBe(
      'This block has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another block that has started, on the plan page.',
    )
    expect(REFUSAL_TEXT.venue_address_missing).toBe(
      'A published in-person class needs a venue address.',
    )
    expect(REFUSAL_TEXT.removal_reason_required).toBe(
      'Give a reason for removing a block. Every learner with a seat is emailed the reason.',
    )
    expect(REFUSAL_TEXT.schedule_locked).toBe(
      'This class has ended. A block can still be removed, but none can be added or given new times.',
    )
  })
})
