import { describe, expect, it } from 'vitest'
import {
  type AttendanceEventFacts,
  attendanceState,
  CLASS_CERTIFICATE_LOOKBACK_MS,
  CLASS_CERTIFICATE_NEEDS,
  CLASS_CERTIFICATE_RUN_CAP,
  CLASS_CLOSED_REASONS,
  CLASS_FILE_LINK_SECONDS,
  CLASS_MATERIALS_AUDIT_ACTIONS,
  CLASS_UNCOUNTED_REASONS,
  type ClassAccessInput,
  type ClassUncountedReason,
  classAccess,
  classCertificateEarned,
  classEnded,
  DISPUTE_WINDOW_MS,
  isClassClosedReason,
  type LocationStatus,
  MAX_CLASS_FILES,
  MAX_REMOVAL_REASON,
  planMeetsMinimum,
  type RefusalReason,
} from '../src'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const T0 = Date.UTC(2026, 2, 7, 1, 0) // 09:00 in Singapore
const at = (offsetMs: number) => new Date(T0 + offsetMs)

// ── Event builders, as in attendance.test.ts ────────────────────────────────

let seq = 0
function event(
  type: AttendanceEventFacts['type'],
  offsetMs: number,
  extra: Partial<AttendanceEventFacts> = {},
): AttendanceEventFacts {
  seq += 1
  return { id: `e${seq}`, type, createdAt: at(offsetMs), ...extra }
}
const checkIn = (status: LocationStatus = 'ok', offsetMs = 0) =>
  event('check_in', offsetMs, { locationStatus: status })
const overturn = (of: AttendanceEventFacts, offsetMs = MIN) =>
  event('overturn', offsetMs, { refersToEventId: of.id })
const mark = (offsetMs = 2 * MIN) => event('manual_mark', offsetMs)
const dispute = (of: AttendanceEventFacts, offsetMs = 3 * MIN) =>
  event('dispute', offsetMs, { refersToEventId: of.id })
const decision = (of: AttendanceEventFacts, value: 'upheld' | 'voided', offsetMs = 4 * MIN) =>
  event('dispute_decision', offsetMs, { refersToEventId: of.id, decision: value })
const refusal = (reason: RefusalReason, offsetMs: number) =>
  event('attempt_refused', offsetMs, { refusalReason: reason })

/** A mark that was disputed and voided. */
function voidedMark(offsetMs = 2 * MIN): AttendanceEventFacts[] {
  const m = mark(offsetMs)
  const d = dispute(m, offsetMs + MIN)
  return [m, d, decision(d, 'voided', offsetMs + 2 * MIN)]
}

// ── The fixture ─────────────────────────────────────────────────────────────

function blocks(
  events1: AttendanceEventFacts[] = [],
  events2: AttendanceEventFacts[] = [],
): ClassAccessInput['blocks'] {
  return [
    { id: 'b1', startsAt: at(DAY), endsAt: at(DAY + 2 * HOUR), events: events1 },
    { id: 'b2', startsAt: at(8 * DAY), endsAt: at(8 * DAY + 2 * HOUR), events: events2 },
  ]
}

function base(overrides: Partial<ClassAccessInput> = {}): ClassAccessInput {
  return {
    seat: { status: 'active', completedAt: at(0) },
    class: { status: 'published', cancelledAt: null },
    blocks: blocks(),
    plan: {
      lessons: [
        { lessonId: 'l1', blockId: null },
        { lessonId: 'l2', blockId: 'b1' },
        { lessonId: 'l3', blockId: 'b2' },
      ],
      files: [
        { id: 'f0', blockId: null },
        { id: 'f1', blockId: 'b1' },
        { id: 'f2', blockId: 'b2' },
      ],
    },
    liveLessonIds: ['l1', 'l2', 'l3', 'l4'],
    now: at(0),
    ...overrides,
  }
}

/** The end of `b2`, so the end of the class. */
const ENDED = at(8 * DAY + 2 * HOUR)

/** Read at `ENDED`, with a standing check-in in each block. */
function attended(overrides: Partial<ClassAccessInput> = {}): ClassAccessInput {
  return base({
    now: ENDED,
    blocks: blocks([checkIn('ok', DAY)], [checkIn('ok', 8 * DAY)]),
    ...overrides,
  })
}

const TEN_YEARS = 10 * 365 * DAY

const setOf = (input: ClassAccessInput, blockId: string | null) =>
  classAccess(input).sets.find((s) => s.blockId === blockId)
const lessonOf = (input: ClassAccessInput, lessonId: string) =>
  classAccess(input).lessons.find((l) => l.lessonId === lessonId)
const fileOf = (input: ClassAccessInput, fileId: string) =>
  classAccess(input).files.find((f) => f.fileId === fileId)

type Instant = Date | string | number
/** The same input with every instant written by `f`. */
function withInstants(input: ClassAccessInput, f: (value: Instant) => Instant): ClassAccessInput {
  const opt = (value: Instant | null) => (value === null ? null : f(value))
  return {
    ...input,
    seat: { ...input.seat, completedAt: opt(input.seat.completedAt) },
    class: { ...input.class, cancelledAt: opt(input.class.cancelledAt) },
    blocks: input.blocks.map((b) => ({
      ...b,
      startsAt: f(b.startsAt),
      endsAt: f(b.endsAt),
      events: b.events.map((e) => ({ ...e, createdAt: f(e.createdAt) })),
    })),
    now: f(input.now),
  }
}
const toIso = (value: Instant) => new Date(value).toISOString()
const toNumber = (value: Instant) => new Date(value).getTime()

// ── Lists, guard and constants ──────────────────────────────────────────────

describe('lists, guard and constants', () => {
  it('holds the values of the design, in order', () => {
    expect(CLASS_CLOSED_REASONS).toEqual(['seat_inactive', 'not_started', 'class_cancelled'])
    expect(CLASS_CERTIFICATE_NEEDS).toEqual([
      'seat_inactive',
      'class_cancelled',
      'class_not_ended',
      'attendance',
      'lessons',
    ])
    expect(CLASS_UNCOUNTED_REASONS).toEqual([
      'not_present',
      'check_in_overturned',
      'mark_voided',
      'mark_open',
      'mark_disputed',
    ])
    expect(CLASS_MATERIALS_AUDIT_ACTIONS).toEqual([
      'class.plan_changed',
      'class.file_added',
      'class.file_changed',
      'class.file_removed',
      'class.joining_details_changed',
      'class.details_changed',
      'class.block_removed',
      'class.plan_lesson_deleted',
    ])
  })

  it('isClassClosedReason accepts each closed reason and nothing else', () => {
    for (const reason of CLASS_CLOSED_REASONS) expect(isClassClosedReason(reason)).toBe(true)
    expect(isClassClosedReason('attendance')).toBe(false)
    expect(isClassClosedReason(1)).toBe(false)
    expect(isClassClosedReason(null)).toBe(false)
    expect(isClassClosedReason(undefined)).toBe(false)
  })

  it('has the constants of the design', () => {
    expect(MAX_CLASS_FILES).toBe(50)
    expect(CLASS_FILE_LINK_SECONDS).toBe(300)
    expect(CLASS_CERTIFICATE_LOOKBACK_MS).toBe(8 * DAY)
    expect(CLASS_CERTIFICATE_RUN_CAP).toBe(200)
    expect(MAX_REMOVAL_REASON).toBe(500)
  })
})

// ── classEnded ──────────────────────────────────────────────────────────────

describe('classEnded', () => {
  it('is false with no blocks', () => {
    expect(classEnded([], at(TEN_YEARS))).toBe(false)
  })

  it('is true from the last block end exactly', () => {
    expect(classEnded(blocks(), at(8 * DAY + 2 * HOUR - 1))).toBe(false)
    expect(classEnded(blocks(), ENDED)).toBe(true)
    expect(classEnded(blocks(), at(9 * DAY))).toBe(true)
  })

  it('reads the latest end, whatever the order', () => {
    const reversed = [...blocks()].reverse()
    expect(classEnded(reversed, at(DAY + 3 * HOUR))).toBe(false)
    expect(classEnded(reversed, ENDED)).toBe(true)
  })

  it('gives the same answer for a Date, an ISO string and a number', () => {
    for (const now of [at(8 * DAY + 2 * HOUR - 1), ENDED]) {
      const expected = classEnded([{ endsAt: ENDED }], now)
      expect(classEnded([{ endsAt: ENDED.toISOString() }], now.toISOString())).toBe(expected)
      expect(classEnded([{ endsAt: ENDED.getTime() }], now.getTime())).toBe(expected)
    }
  })
})

// ── planMeetsMinimum ────────────────────────────────────────────────────────

describe('planMeetsMinimum', () => {
  const live = ['l1', 'l2']

  it('is false for an empty plan', () => {
    expect(planMeetsMinimum([], live)).toBe(false)
  })

  it('is false with rows in "before the class" only', () => {
    expect(planMeetsMinimum([{ lessonId: 'l1', blockId: null }], live)).toBe(false)
  })

  it('is true with one live lesson in a block', () => {
    expect(planMeetsMinimum([{ lessonId: 'l2', blockId: 'b1' }], live)).toBe(true)
  })

  it('is false when the lesson in a block is not live', () => {
    expect(planMeetsMinimum([{ lessonId: 'l9', blockId: 'b1' }], live)).toBe(false)
  })
})

// ── classAccess ─────────────────────────────────────────────────────────────

describe('classAccess', () => {
  describe('the seat', () => {
    it('is active for an active seat', () => {
      expect(classAccess(base()).seatActive).toBe(true)
    })

    for (const status of ['refunded', 'cancelled', 'pending_payment']) {
      it(`closes everything with seat_inactive for a ${status} seat`, () => {
        const access = classAccess(base({ seat: { status, completedAt: null }, now: at(9 * DAY) }))
        expect(access.seatActive).toBe(false)
        for (const item of [...access.sets, ...access.lessons, ...access.files]) {
          expect(item).toMatchObject({ open: false, reason: 'seat_inactive' })
        }
        expect(access.closedLessonIds).toEqual(['l1', 'l2', 'l3'])
      })
    }

    it('says seat_inactive, not class_cancelled, in a cancelled class', () => {
      const access = classAccess(
        base({
          seat: { status: 'refunded', completedAt: null },
          class: { status: 'cancelled', cancelledAt: at(DAY + HOUR) },
          now: at(9 * DAY),
        }),
      )
      for (const item of [...access.sets, ...access.lessons, ...access.files]) {
        expect(item).toMatchObject({ open: false, reason: 'seat_inactive' })
      }
    })
  })

  describe('"before the class"', () => {
    it('is open to an active seat before any block starts', () => {
      expect(setOf(base(), null)).toMatchObject({ open: true, reason: null })
      expect(lessonOf(base(), 'l1')).toEqual({
        lessonId: 'l1',
        blockId: null,
        open: true,
        reason: null,
      })
      expect(fileOf(base(), 'f0')).toEqual({
        fileId: 'f0',
        blockId: null,
        open: true,
        reason: null,
      })
    })

    it('is open in a class cancelled before every block', () => {
      const input = base({ class: { status: 'cancelled', cancelledAt: at(HOUR) }, now: at(DAY) })
      expect(setOf(input, null)).toMatchObject({ open: true, reason: null })
    })

    it('is still open ten years later (D4)', () => {
      expect(setOf(base({ now: at(TEN_YEARS) }), null)).toMatchObject({ open: true })
    })
  })

  describe("a block's set", () => {
    it('opens at the start exactly', () => {
      expect(setOf(base({ now: at(DAY - 1) }), 'b1')).toMatchObject({
        open: false,
        reason: 'not_started',
      })
      expect(setOf(base({ now: at(DAY) }), 'b1')).toMatchObject({ open: true, reason: null })
    })

    it('keeps a later block closed while an earlier one is open', () => {
      const input = base({ now: at(DAY + HOUR) })
      expect(lessonOf(input, 'l2')).toMatchObject({ open: true, reason: null })
      expect(lessonOf(input, 'l3')).toEqual({
        lessonId: 'l3',
        blockId: 'b2',
        open: false,
        reason: 'not_started',
      })
      expect(fileOf(input, 'f2')).toEqual({
        fileId: 'f2',
        blockId: 'b2',
        open: false,
        reason: 'not_started',
      })
    })

    it('opens whatever the attendance in the block', () => {
      const now = at(9 * DAY)
      const c = checkIn('out_of_range', DAY)
      const settled = mark(DAY + MIN)
      const disputed = mark(DAY + MIN)
      const disputeOf = dispute(disputed, DAY + 2 * MIN)
      const upheld = mark(DAY + MIN)
      const upheldDispute = dispute(upheld, DAY + 2 * MIN)
      const cases: [AttendanceEventFacts[], string, string | null][] = [
        [[], 'not_arrived', null],
        [[refusal('code_wrong', DAY), refusal('code_expired', DAY + MIN)], 'not_arrived', null],
        [[checkIn('ok', DAY)], 'present', null],
        [[checkIn('out_of_range', DAY)], 'present_flagged', null],
        [[c, overturn(c, DAY + MIN)], 'overturned', null],
        [[mark(3 * DAY)], 'marked_by_hand', 'open'],
        [[settled], 'marked_by_hand', 'settled'],
        [[disputed, disputeOf], 'marked_by_hand', 'disputed'],
        [
          [upheld, upheldDispute, decision(upheldDispute, 'upheld', DAY + 3 * MIN)],
          'marked_by_hand',
          'upheld',
        ],
        [voidedMark(DAY + MIN), 'mark_voided', null],
      ]
      for (const [events, state, subState] of cases) {
        expect(attendanceState(events, now)).toMatchObject({ state, subState })
        const input = base({ now, blocks: blocks(events) })
        expect(setOf(input, 'b1'), state).toMatchObject({ open: true, reason: null })
      }
    })

    it('is still open ten years later (D4)', () => {
      expect(setOf(base({ now: at(DAY) }), 'b1')).toMatchObject({ open: true })
      expect(setOf(base({ now: at(DAY + TEN_YEARS) }), 'b1')).toMatchObject({ open: true })
    })

    it('has a set with empty lists for a block with no rows', () => {
      const input = base({ plan: { lessons: [{ lessonId: 'l1', blockId: null }], files: [] } })
      expect(setOf(input, 'b1')).toMatchObject({ lessonIds: [], fileIds: [] })
      expect(setOf(input, 'b2')).toMatchObject({ lessonIds: [], fileIds: [] })
    })
  })

  describe('not in the plan', () => {
    it('leaves out a live lesson with no plan row', () => {
      const access = classAccess(base({ now: at(DAY) }))
      for (const set of access.sets) expect(set.lessonIds).not.toContain('l4')
      expect(access.lessons.map((l) => l.lessonId)).not.toContain('l4')
      expect(access.plannedLessonIds).not.toContain('l4')
      expect(access.closedLessonIds).not.toContain('l4')
    })

    it('gives empty lists and three empty sets for an empty plan (D8)', () => {
      const access = classAccess(base({ plan: { lessons: [], files: [] } }))
      expect(access.lessons).toEqual([])
      expect(access.files).toEqual([])
      expect(access.plannedLessonIds).toEqual([])
      expect(access.closedLessonIds).toEqual([])
      expect(access.sets).toHaveLength(3)
      for (const set of access.sets) expect(set).toMatchObject({ lessonIds: [], fileIds: [] })
    })

    it('ignores a plan row for a lesson that is not live', () => {
      const input = base({
        plan: {
          lessons: [
            { lessonId: 'l1', blockId: null },
            { lessonId: 'gone', blockId: 'b1' },
          ],
          files: [],
        },
      })
      const access = classAccess(input)
      expect(access.plannedLessonIds).toEqual(['l1'])
      for (const set of access.sets) expect(set.lessonIds).not.toContain('gone')
    })

    it('reads a row naming a block the class does not have as "before the class"', () => {
      const input = base({
        plan: {
          lessons: [{ lessonId: 'l2', blockId: 'b9' }],
          files: [{ id: 'f9', blockId: 'b9' }],
        },
      })
      expect(lessonOf(input, 'l2')).toEqual({
        lessonId: 'l2',
        blockId: null,
        open: true,
        reason: null,
      })
      expect(fileOf(input, 'f9')).toEqual({ fileId: 'f9', blockId: null, open: true, reason: null })
      expect(setOf(input, null)).toMatchObject({ lessonIds: ['l2'], fileIds: ['f9'] })
    })
  })

  describe('a cancelled class', () => {
    it('keeps open the blocks that started before the cancellation, and only those', () => {
      const input = base({
        class: { status: 'cancelled', cancelledAt: at(DAY + HOUR) },
        now: at(9 * DAY),
      })
      expect(setOf(input, 'b1')).toMatchObject({ open: true, reason: null })
      expect(setOf(input, 'b2')).toMatchObject({ open: false, reason: 'class_cancelled' })
    })

    it('opens a block that starts at the cancellation exactly', () => {
      const input = base({ class: { status: 'cancelled', cancelledAt: at(DAY) }, now: at(9 * DAY) })
      expect(setOf(input, 'b1')).toMatchObject({ open: true, reason: null })
    })

    it('closes every block when it has no cancellation time', () => {
      const input = base({ class: { status: 'cancelled', cancelledAt: null }, now: at(9 * DAY) })
      expect(setOf(input, null)).toMatchObject({ open: true, reason: null })
      expect(setOf(input, 'b1')).toMatchObject({ open: false, reason: 'class_cancelled' })
      expect(setOf(input, 'b2')).toMatchObject({ open: false, reason: 'class_cancelled' })
    })

    it('reads a published class with a cancellation time as cancelled', () => {
      const input = base({
        class: { status: 'published', cancelledAt: at(DAY + HOUR) },
        now: at(9 * DAY),
      })
      expect(setOf(input, 'b1')).toMatchObject({ open: true })
      expect(setOf(input, 'b2')).toMatchObject({ open: false, reason: 'class_cancelled' })
    })
  })

  describe('shape', () => {
    it('orders the sets "before the class", then by start, with ties by id', () => {
      const tie = { id: 'b1a', startsAt: at(DAY), endsAt: at(DAY + HOUR), events: [] }
      // b1a, b2, b1: neither by start nor by id.
      const input = base({ blocks: [...blocks(), tie].reverse() })
      expect(classAccess(input).sets.map((s) => s.blockId)).toEqual([null, 'b1', 'b1a', 'b2'])
    })

    it('orders lessons by the course and files by the plan', () => {
      const input = base({
        now: at(9 * DAY),
        plan: {
          lessons: [
            { lessonId: 'l3', blockId: 'b1' },
            { lessonId: 'l2', blockId: null },
            { lessonId: 'l1', blockId: 'b1' },
          ],
          files: [
            { id: 'f2', blockId: 'b1' },
            { id: 'f0', blockId: null },
            { id: 'f1', blockId: 'b1' },
          ],
        },
      })
      const access = classAccess(input)
      expect(access.lessons.map((l) => l.lessonId)).toEqual(['l1', 'l2', 'l3'])
      expect(access.plannedLessonIds).toEqual(['l1', 'l2', 'l3'])
      expect(setOf(input, 'b1')?.lessonIds).toEqual(['l1', 'l3'])
      expect(access.files.map((f) => f.fileId)).toEqual(['f2', 'f0', 'f1'])
      expect(setOf(input, 'b1')?.fileIds).toEqual(['f2', 'f1'])
    })

    it('lists the planned lessons that are not open as closed', () => {
      expect(classAccess(base({ now: at(DAY) })).closedLessonIds).toEqual(['l3'])
      expect(classAccess(base()).closedLessonIds).toEqual(['l2', 'l3'])
    })

    it('gives the same answer for Dates, ISO strings and numbers', () => {
      for (const input of [
        base({ now: at(DAY) }),
        base({ class: { status: 'cancelled', cancelledAt: at(DAY) }, now: at(9 * DAY) }),
      ]) {
        const expected = classAccess(input)
        expect(classAccess(withInstants(input, toIso))).toEqual(expected)
        expect(classAccess(withInstants(input, toNumber))).toEqual(expected)
      }
    })

    it('reads neither completion nor attendance', () => {
      const plain = base({ now: at(DAY + HOUR) })
      const other = base({
        now: at(DAY + HOUR),
        seat: { status: 'active', completedAt: null },
        blocks: blocks([checkIn('ok', DAY)], [mark(DAY)]),
      })
      expect(classAccess(other)).toEqual(classAccess(plain))
    })
  })
})

// ── classCertificateEarned ──────────────────────────────────────────────────

describe('classCertificateEarned', () => {
  const b2CheckIn = () => [checkIn('ok', 8 * DAY)]

  it('is earned by a learner present at every block who completed the lessons', () => {
    expect(classCertificateEarned(attended())).toEqual({
      earned: true,
      needs: [],
      uncountedBlocks: [],
    })
  })

  it('reports each need alone', () => {
    const cases: [ClassAccessInput, string][] = [
      [attended({ seat: { status: 'refunded', completedAt: at(0) } }), 'seat_inactive'],
      [attended({ class: { status: 'published', cancelledAt: ENDED } }), 'class_cancelled'],
      [attended({ now: at(8 * DAY + 2 * HOUR - 1) }), 'class_not_ended'],
      [attended({ class: { status: 'draft', cancelledAt: null } }), 'class_not_ended'],
      [attended({ blocks: blocks([], b2CheckIn()) }), 'attendance'],
      [attended({ seat: { status: 'active', completedAt: null } }), 'lessons'],
    ]
    for (const [input, need] of cases) {
      const status = classCertificateEarned(input)
      expect(status.needs, need).toEqual([need])
      expect(status.earned).toBe(false)
    }
  })

  it('has not ended with no blocks, and lists no uncounted block', () => {
    expect(classCertificateEarned(attended({ blocks: [] }))).toEqual({
      earned: false,
      needs: ['class_not_ended'],
      uncountedBlocks: [],
    })
  })

  it('lists every need at once in the order of CLASS_CERTIFICATE_NEEDS', () => {
    const status = classCertificateEarned(
      attended({
        seat: { status: 'refunded', completedAt: null },
        class: { status: 'published', cancelledAt: at(0) },
        now: at(8 * DAY),
        blocks: blocks([], b2CheckIn()),
      }),
    )
    expect(status.needs).toEqual([...CLASS_CERTIFICATE_NEEDS])
  })

  it('gives each uncounted reason', () => {
    const c = checkIn('ok', DAY)
    const m = mark(2 * DAY)
    const d = dispute(m, 2 * DAY + MIN)
    const cases: [AttendanceEventFacts[], ClassUncountedReason][] = [
      [[], 'not_present'],
      [[refusal('code_wrong', DAY)], 'not_present'],
      [[c, overturn(c, DAY + MIN)], 'check_in_overturned'],
      [voidedMark(2 * DAY), 'mark_voided'],
      [[mark(2 * DAY)], 'mark_open'],
      [[m, d], 'mark_disputed'],
      [[m, d, decision(d, 'upheld', 2 * DAY + 2 * MIN)], 'mark_disputed'],
    ]
    for (const [events, reason] of cases) {
      const status = classCertificateEarned(attended({ blocks: blocks(events, b2CheckIn()) }))
      expect(status.uncountedBlocks, reason).toEqual([{ blockId: 'b1', reason }])
      expect(status.needs).toEqual(['attendance'])
    }
  })

  it('counts a manual mark once its dispute window has passed', () => {
    const markedAt = 8 * DAY + HOUR
    const input = (now: Date) =>
      attended({ blocks: blocks([checkIn('ok', DAY)], [mark(markedAt)]), now })
    const open = classCertificateEarned(input(at(markedAt + DISPUTE_WINDOW_MS)))
    expect(open.earned).toBe(false)
    expect(open.uncountedBlocks).toEqual([{ blockId: 'b2', reason: 'mark_open' }])
    expect(classCertificateEarned(input(at(markedAt + DISPUTE_WINDOW_MS + 1))).earned).toBe(true)
  })

  it('lists only the blocks that have ended', () => {
    expect(classCertificateEarned(base({ now: at(8 * DAY + HOUR) })).uncountedBlocks).toEqual([
      { blockId: 'b1', reason: 'not_present' },
    ])
    expect(classCertificateEarned(base({ now: at(0) })).uncountedBlocks).toEqual([])
  })

  it('orders the uncounted blocks by start', () => {
    const status = classCertificateEarned(attended({ blocks: [...blocks()].reverse() }))
    expect(status.uncountedBlocks.map((b) => b.blockId)).toEqual(['b1', 'b2'])
  })

  it('reads only the blocks it is given (D12)', () => {
    const input = attended({ blocks: blocks([], b2CheckIn()) })
    expect(classCertificateEarned(input).needs).toEqual(['attendance'])
    const removed = { ...input, blocks: input.blocks.filter((b) => b.id !== 'b1') }
    expect(classCertificateEarned(removed).earned).toBe(true)
  })
})
