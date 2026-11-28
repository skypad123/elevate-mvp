/**
 * Class materials (docs/designs/scheduled-classes-materials.md): what is open to a class seat,
 * when a class has ended, the minimum plan of a published class, and when a seat has earned its
 * class certificate. The API, the certificates task, both portals and the learner app read these
 * rules, so they agree on one definition.
 *
 * Every function is pure and takes `now` from the caller; no function reads a clock.
 */
import { type AttendanceEventFacts, attendanceState, countedInBlock } from './attendance'

const DAY_MS = 24 * 60 * 60_000

// ── Constants ───────────────────────────────────────────────────────────────

/** The most files a class can have (S8). */
export const MAX_CLASS_FILES = 50
/** How long a link to a class file lasts, in seconds (S9). */
export const CLASS_FILE_LINK_SECONDS = 300
/** How far back the certificates task looks for classes that have ended (S22). */
export const CLASS_CERTIFICATE_LOOKBACK_MS = 8 * DAY_MS
/** The most seats one run of the certificates task handles (S22). */
export const CLASS_CERTIFICATE_RUN_CAP = 200
/** The longest reason for removing a block (S42). */
export const MAX_REMOVAL_REASON = 500

// ── Values ──────────────────────────────────────────────────────────────────

/** Why a set, lesson or file of a class is closed to a seat. */
export const CLASS_CLOSED_REASONS = ['seat_inactive', 'not_started', 'class_cancelled'] as const
export type ClassClosedReason = (typeof CLASS_CLOSED_REASONS)[number]

/** What a seat still needs for its class certificate, in the order `classCertificateEarned` lists them. */
export const CLASS_CERTIFICATE_NEEDS = [
  'seat_inactive',
  'class_cancelled',
  'class_not_ended',
  'attendance',
  'lessons',
] as const
export type ClassCertificateNeed = (typeof CLASS_CERTIFICATE_NEEDS)[number]

/** Why a learner is not counted as attended in a block that has ended. */
export const CLASS_UNCOUNTED_REASONS = [
  'not_present',
  'check_in_overturned',
  'mark_voided',
  'mark_open',
  'mark_disputed',
] as const
export type ClassUncountedReason = (typeof CLASS_UNCOUNTED_REASONS)[number]

/**
 * The audit actions of Part 3. The API writes these as string literals; the list is the agreed
 * spelling, as `CLASS_SALES_AUDIT_ACTIONS` is in `class-sales.ts`.
 */
export const CLASS_MATERIALS_AUDIT_ACTIONS = [
  'class.plan_changed',
  'class.file_added',
  'class.file_changed',
  'class.file_removed',
  'class.joining_details_changed',
  'class.details_changed',
  'class.block_removed',
  'class.plan_lesson_deleted',
] as const
export type ClassMaterialsAuditAction = (typeof CLASS_MATERIALS_AUDIT_ACTIONS)[number]

// ── Inputs ──────────────────────────────────────────────────────────────────

type Instant = Date | string | number

const toMillis = (value: Instant) =>
  value instanceof Date ? value.getTime() : new Date(value).getTime()

export type ClassAccessInput = {
  seat: {
    /** `enrollments.status`. */
    status: string
    /** Read only by `classCertificateEarned`. */
    completedAt: Instant | null
  }
  class: {
    /** `classes.status`. */
    status: string
    cancelledAt: Instant | null
  }
  /** Every block the class has now. */
  blocks: readonly {
    id: string
    startsAt: Instant
    /** Read only by `classCertificateEarned`. */
    endsAt: Instant
    /** This learner's events in the block, in any order; read only by `classCertificateEarned`. */
    events: readonly AttendanceEventFacts[]
  }[]
  plan: {
    /** `class_plan_lessons` rows; `blockId` null is "before the class". */
    lessons: readonly { lessonId: string; blockId: string | null }[]
    /** `class_files` rows, in position order. */
    files: readonly { id: string; blockId: string | null }[]
  }
  /** From `live_lessons`, in course order. */
  liveLessonIds: readonly string[]
  now: Instant
}

// ── Outputs ─────────────────────────────────────────────────────────────────

export type ClassAccessSet = {
  /** Null is "before the class". */
  blockId: string | null
  open: boolean
  /** Null when open. */
  reason: ClassClosedReason | null
  /** Planned live lessons, in course order. */
  lessonIds: string[]
  /** In `plan.files` order. */
  fileIds: string[]
}

export type ClassLessonAccess = {
  lessonId: string
  /** The set that holds it. */
  blockId: string | null
  open: boolean
  reason: ClassClosedReason | null
}

export type ClassFileAccess = {
  fileId: string
  blockId: string | null
  open: boolean
  reason: ClassClosedReason | null
}

export type ClassAccess = {
  /** `seat.status` is `active`. */
  seatActive: boolean
  /** "Before the class", then every block. */
  sets: ClassAccessSet[]
  /** One per planned live lesson. */
  lessons: ClassLessonAccess[]
  /** In `plan.files` order. */
  files: ClassFileAccess[]
  /** The ids of `lessons`, in course order. */
  plannedLessonIds: string[]
  /** Planned live lessons that are closed. */
  closedLessonIds: string[]
}

export type ClassCertificateStatus = {
  /** `needs` is empty. */
  earned: boolean
  /** Every need that applies, in the order of `CLASS_CERTIFICATE_NEEDS`. */
  needs: ClassCertificateNeed[]
  uncountedBlocks: { blockId: string; reason: ClassUncountedReason }[]
}

// ── Helpers ─────────────────────────────────────────────────────────────────

export function isClassClosedReason(value: unknown): value is ClassClosedReason {
  return typeof value === 'string' && (CLASS_CLOSED_REASONS as readonly string[]).includes(value)
}

/** The class reads as cancelled when its status is `cancelled` or it has a cancellation time. */
function readsCancelled(input: ClassAccessInput): boolean {
  return input.class.status === 'cancelled' || input.class.cancelledAt != null
}

/** The blocks by `startsAt` ascending, then by `id`. */
function blocksByStart(blocks: ClassAccessInput['blocks']) {
  return [...blocks].sort((a, b) => {
    const diff = toMillis(a.startsAt) - toMillis(b.startsAt)
    if (diff !== 0) return diff
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

// ── Ended and the minimum ───────────────────────────────────────────────────

/**
 * True when there is a block and the latest `endsAt` is at or before `now`. The specification's
 * test also needs the class to be published or cancelled; a caller that holds a class row tests
 * the status itself.
 */
export function classEnded(blocks: readonly { endsAt: Instant }[], now: Instant): boolean {
  if (blocks.length === 0) return false
  const lastEnd = Math.max(...blocks.map((b) => toMillis(b.endsAt)))
  return lastEnd <= toMillis(now)
}

/**
 * The minimum of a published class (D19): at least one row in a block (not "before the class")
 * whose lesson is live. Files are not an input (S44).
 */
export function planMeetsMinimum(
  planLessons: readonly { lessonId: string; blockId: string | null }[],
  liveLessonIds: readonly string[],
): boolean {
  const live = new Set(liveLessonIds)
  return planLessons.some((row) => row.blockId !== null && live.has(row.lessonId))
}

// ── What is open ────────────────────────────────────────────────────────────

/**
 * What is open to a seat. A planned live lesson or a file takes its set's answer. "Before the
 * class" is open to an active seat; a block's set opens at its start, and in a cancelled class
 * only when it started at or before the cancellation. A seat that is not active has every set
 * closed with `seat_inactive`. Attendance is not an input to "open".
 */
export function classAccess(input: ClassAccessInput): ClassAccess {
  const now = toMillis(input.now)
  const seatActive = input.seat.status === 'active'
  const cancelled = readsCancelled(input)
  const cancelledAt = input.class.cancelledAt == null ? null : toMillis(input.class.cancelledAt)

  const blocks = blocksByStart(input.blocks)
  const blockIds = new Set(blocks.map((b) => b.id))
  const setOf = (blockId: string | null) =>
    blockId !== null && blockIds.has(blockId) ? blockId : null

  const live = new Set(input.liveLessonIds)
  const lessonSet = new Map<string, string | null>()
  for (const row of input.plan.lessons) {
    if (!live.has(row.lessonId) || lessonSet.has(row.lessonId)) continue
    lessonSet.set(row.lessonId, setOf(row.blockId))
  }

  const state = (
    block: { startsAt: Instant } | null,
  ): { open: boolean; reason: ClassClosedReason | null } => {
    if (!seatActive) return { open: false, reason: 'seat_inactive' }
    if (block === null) return { open: true, reason: null }
    const startsAt = toMillis(block.startsAt)
    if (!cancelled) {
      return now >= startsAt ? { open: true, reason: null } : { open: false, reason: 'not_started' }
    }
    return cancelledAt !== null && startsAt <= cancelledAt
      ? { open: true, reason: null }
      : { open: false, reason: 'class_cancelled' }
  }

  const sets: ClassAccessSet[] = [null, ...blocks].map((block) => ({
    blockId: block?.id ?? null,
    ...state(block),
    lessonIds: [],
    fileIds: [],
  }))
  const setById = new Map(sets.map((s) => [s.blockId, s]))
  const setFor = (blockId: string | null) => setById.get(blockId) as ClassAccessSet

  const lessons: ClassLessonAccess[] = []
  for (const lessonId of input.liveLessonIds) {
    if (!lessonSet.has(lessonId)) continue
    const blockId = lessonSet.get(lessonId) ?? null
    const set = setFor(blockId)
    if (set.lessonIds.includes(lessonId)) continue
    set.lessonIds.push(lessonId)
    lessons.push({ lessonId, blockId, open: set.open, reason: set.reason })
  }

  const files: ClassFileAccess[] = input.plan.files.map((file) => {
    const blockId = setOf(file.blockId)
    const set = setFor(blockId)
    set.fileIds.push(file.id)
    return { fileId: file.id, blockId, open: set.open, reason: set.reason }
  })

  return {
    seatActive,
    sets,
    lessons,
    files,
    plannedLessonIds: lessons.map((l) => l.lessonId),
    closedLessonIds: lessons.filter((l) => !l.open).map((l) => l.lessonId),
  }
}

// ── The class certificate ───────────────────────────────────────────────────

function uncountedReason(
  events: readonly AttendanceEventFacts[],
  now: Instant,
): ClassUncountedReason {
  const view = attendanceState(events, now)
  switch (view.state) {
    case 'overturned':
      return 'check_in_overturned'
    case 'mark_voided':
      return 'mark_voided'
    case 'marked_by_hand':
      return view.subState === 'open' ? 'mark_open' : 'mark_disputed'
    default:
      return 'not_present'
  }
}

/**
 * Whether a seat has earned its class certificate, and every need that is left. The learner is
 * counted in every block that has ended (`countedInBlock`), the class has ended and was not
 * cancelled, the seat is active, and the planned lessons are complete (`seat.completedAt`). The
 * function reads the blocks it is given and nothing else about the schedule, so removing a block
 * changes its answer (D12).
 */
export function classCertificateEarned(input: ClassAccessInput): ClassCertificateStatus {
  const now = toMillis(input.now)
  const uncountedBlocks = blocksByStart(input.blocks)
    .filter((b) => toMillis(b.endsAt) <= now && !countedInBlock(b.events, input.now))
    .map((b) => ({ blockId: b.id, reason: uncountedReason(b.events, input.now) }))

  const applies: Record<ClassCertificateNeed, boolean> = {
    seat_inactive: input.seat.status !== 'active',
    class_cancelled: readsCancelled(input),
    class_not_ended:
      (input.class.status !== 'published' && input.class.status !== 'cancelled') ||
      !classEnded(input.blocks, input.now),
    attendance: uncountedBlocks.length > 0,
    lessons: input.seat.completedAt == null,
  }
  const needs = CLASS_CERTIFICATE_NEEDS.filter((need) => applies[need])
  return { earned: needs.length === 0, needs, uncountedBlocks }
}
