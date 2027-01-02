/**
 * What a class's material, its page and its form have to get right, kept pure so a node test
 * reaches it. A class template's material is held the same way (ADR 028). No React, no fetch, and
 * only type imports from `@elevate/core`.
 */
import type {
  ClassFileView,
  ClassPlanLesson,
  ClassPlanView,
  ClassSessionView,
  ClassStatus,
  SetPlanLessons,
} from '@elevate/core'

// ── Sessions ────────────────────────────────────────────────────────────────

/** "Session 2", or "2. Cylinders" when the session has a name. `index` counts from 0. */
export function sessionLabel(index: number, name: string | null): string {
  return name ? `${index + 1}. ${name}` : `Session ${index + 1}`
}

// ── Sets and lessons ────────────────────────────────────────────────────────

/** The set "Before the class". */
export const BEFORE = 'before'
/** Not a set: a lesson of a linked course that the class does not use. */
export const NONE = 'none'
/** A set is named by `BEFORE`, by a session's id, or by `NONE` for "not in this class". */
export type SetKey = string

export function setKey(blockId: string | null): SetKey {
  return blockId === null ? BEFORE : blockId
}

export type PlanLesson = ClassPlanLesson & { courseTitle: string }

export type PlanSet = {
  key: SetKey
  blockId: string | null
  label: string
  startsAt: string | null
  endsAt: string | null
  started: boolean
  lessons: PlanLesson[]
  files: ClassFileView[]
}

const withCourse = (plan: ClassPlanView) => {
  const titles = new Map(plan.courses.map((c) => [c.id, c.title]))
  return (lesson: ClassPlanLesson): PlanLesson => ({
    ...lesson,
    courseTitle: titles.get(lesson.courseId) ?? '',
  })
}

/** One entry per set, in order: "Before the class", then each session. */
export function planSets(plan: ClassPlanView): PlanSet[] {
  const named = withCourse(plan)
  return plan.sets.map((set, at) => ({
    key: setKey(set.blockId),
    blockId: set.blockId,
    label: set.blockId === null ? 'Before the class' : sessionLabel(at - 1, set.name),
    startsAt: set.startsAt,
    endsAt: set.endsAt,
    started: set.started,
    lessons: set.lessons.map(named),
    files: set.files,
  }))
}

/** The lessons that no set holds, under their courses. A course with none left is not listed. */
export function unusedLessons(
  plan: ClassPlanView,
): { courseId: string; title: string; lessons: PlanLesson[] }[] {
  const unused = plan.unplannedLessons.map(withCourse(plan))
  return plan.courses
    .map((c) => ({
      courseId: c.id,
      title: c.title,
      lessons: unused.filter((l) => l.courseId === c.id),
    }))
    .filter((c) => c.lessons.length > 0)
}

/** The whole plan to save, with the lessons named put in `to`, or taken out with `NONE`. */
export function movedLessons(
  plan: ClassPlanView,
  lessonIds: readonly string[],
  to: SetKey,
): SetPlanLessons {
  const moved = new Set(lessonIds)
  const lessons = plan.sets.flatMap((set) =>
    set.lessons
      .filter((l) => !moved.has(l.id))
      .map((l) => ({ lessonId: l.id, blockId: set.blockId })),
  )
  if (to !== NONE)
    for (const lessonId of lessonIds) lessons.push({ lessonId, blockId: to === BEFORE ? null : to })
  return { lessons }
}

/**
 * The other sets that a lesson or a file in `from` may move to (S3, S40), in order. What learners
 * can open already stays where they can open it, and a lesson of an open set stays in the class.
 */
export function moveChoices(sets: PlanSet[], from: SetKey): { to: PlanSet[]; canRemove: boolean } {
  const open = sets.find((s) => s.key === from)?.started ?? false
  return {
    to: sets.filter((s) => s.key !== from && (!open || s.started)),
    canRemove: !open,
  }
}

// ── Files ───────────────────────────────────────────────────────────────────

/**
 * Which one file a reorder moved, and to which place. `SortableList.onReorder` gives the whole
 * new order; PATCH `/files/:fileId` takes one file's place. An adjacent swap is read as the
 * earlier file moving down one place; the saved order is the same either way.
 */
export function movedFile(
  before: readonly string[],
  after: readonly string[],
): { id: string; position: number } | null {
  if (before.length !== after.length) return null
  let i = 0
  while (i < before.length && before[i] === after[i]) i++
  if (i === before.length) return null
  let j = before.length - 1
  while (j > i && before[j] === after[j]) j--
  const first = before[i] as string
  if (after[j] === first) return { id: first, position: j }
  return { id: before[j] as string, position: i }
}

/** A file's title from its name: without `.pdf`, trimmed, at most 120 characters, or "File". */
export function fileTitleFrom(filename: string): string {
  const title = filename
    .replace(/\.pdf$/i, '')
    .trim()
    .slice(0, 120)
  return title || 'File'
}

// ── Lines of text ───────────────────────────────────────────────────────────

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** "1 lesson, 2 files", "3 files" or "No material". */
export function materialLine(lessons: number, files: number): string {
  const parts = [
    ...(lessons ? [counted(lessons, 'lesson')] : []),
    ...(files ? [counted(files, 'file')] : []),
  ]
  return parts.join(', ') || 'No material'
}

/** What earns the certificate, in a few words (ADR 027). */
export function certificateLine(sessions: number, lessons: number): string {
  const attend =
    sessions <= 1
      ? 'Attend the session'
      : `Attend ${sessions === 2 ? 'both' : `all ${sessions}`} sessions`
  if (lessons === 0) return attend
  return `${attend}, finish ${lessons === 1 ? 'the lesson' : `all ${lessons} lessons`}`
}

// ── The class page and the class form ───────────────────────────────────────

/**
 * The blocks of a published class with seats that have ended with nobody counted as attended
 * in them: `frozen` false means no check-in and no manual mark. The class having ended changes
 * nothing here: a block can still be removed then (S46).
 */
export function blocksWithoutAttendance(
  detail: {
    status: ClassStatus
    enrolledCount: number
    blocks: readonly Pick<
      ClassSessionView,
      'id' | 'name' | 'startsAt' | 'endsAt' | 'frozen' | 'removable'
    >[]
  },
  now: number,
): { id: string; label: string; startsAt: string; endsAt: string; removable: boolean }[] {
  if (detail.status !== 'published' || detail.enrolledCount <= 0) return []
  const out: {
    id: string
    label: string
    startsAt: string
    endsAt: string
    removable: boolean
  }[] = []
  detail.blocks.forEach((block, index) => {
    if (!block.startsAt || !block.endsAt) return
    if (Date.parse(block.endsAt) <= now && block.frozen === false) {
      out.push({
        id: block.id,
        label: sessionLabel(index, block.name),
        startsAt: block.startsAt,
        endsAt: block.endsAt,
        removable: block.removable,
      })
    }
  })
  return out
}

/** The saved blocks the form no longer keeps, each with its 1-based place among the saved. */
export function removedBlocks(
  savedIds: readonly string[],
  keptIds: readonly (string | undefined)[],
): { id: string; number: number }[] {
  const kept = new Set(keptIds.filter((id): id is string => id !== undefined))
  const out: { id: string; number: number }[] = []
  savedIds.forEach((id, index) => {
    if (!kept.has(id)) out.push({ id, number: index + 1 })
  })
  return out
}

// ── The words for a refusal ─────────────────────────────────────────────────

/**
 * One sentence for each Teach code of Part 3. Each is the API's message for the code, character
 * for character, from `class-plan.service.ts`, `class-joining.service.ts` and
 * `classes.service.ts`: a sentence is changed there first and copied here.
 */
export const REFUSAL_TEXT: Record<string, string> = {
  plan_set_started:
    'A lesson or a file that learners can already open can move only to another open set. A lesson cannot leave the class. A file can be removed.',
  lesson_not_in_course:
    'Some of these lessons are not in a course linked to this class. Check the plan and save again.',
  block_set_open:
    'This session has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another session that has started, under Material.',
  schedule_locked:
    'This class has ended. A session can still be removed, but none can be added or given new times.',
  removal_reason_required:
    'Give a reason for removing a session. Every learner with a seat is emailed the reason.',
  too_many_class_files: 'A class can have at most 50 files.',
  file_already_on_class: 'That file is already on this class.',
  not_a_pdf: 'That file is not a PDF.',
  file_too_large: 'That file is larger than 25 MB.',
  class_not_remote: 'Only a remote class has joining details.',
  venue_address_missing: 'A published in-person class needs a venue address.',
}

/** The table's sentence for a code it holds, otherwise `fallback` (the API's message). */
export function refusalText(code: string | undefined, fallback: string): string {
  if (code !== undefined && Object.hasOwn(REFUSAL_TEXT, code)) {
    return REFUSAL_TEXT[code] as string
  }
  return fallback
}
