/**
 * The rules of a class's plan page, class page and class form that can be wrong, kept pure so a
 * node test reaches them (docs/designs/scheduled-classes-materials.md, entry 6.2). No React, no
 * fetch, and only type imports from `@elevate/core`.
 */
import type {
  ClassBlockView,
  ClassFileView,
  ClassPlanView,
  ClassStatus,
  SetPlanLessons,
} from '@elevate/core'

// ── Sets and lessons ────────────────────────────────────────────────────────

/** The set "Before the class". */
export const BEFORE = 'before'
/** Not a set: "Not in this class". */
export const NONE = 'none'
/** A set is named by `BEFORE`, by a block id, or by `NONE` for "Not in this class". */
export type SetKey = string

export function setKey(blockId: string | null): SetKey {
  return blockId === null ? BEFORE : blockId
}

export type PlanSet = {
  key: SetKey
  blockId: string | null
  label: string
  startsAt: string | null
  endsAt: string | null
  started: boolean
  files: ClassFileView[]
}

/** One entry per set of the plan, in its order: "Before the class", then "Block 1", "Block 2"… */
export function planSets(plan: ClassPlanView): PlanSet[] {
  let block = 0
  return plan.sets.map((set) => {
    const label = set.blockId === null ? 'Before the class' : `Block ${++block}`
    return {
      key: setKey(set.blockId),
      blockId: set.blockId,
      label,
      startsAt: set.startsAt,
      endsAt: set.endsAt,
      started: set.started,
      files: set.files,
    }
  })
}

export type PlanLesson = { id: string; title: string; position: number; saved: SetKey }

/** Every live lesson of the course, planned or not, with its saved set, in course order. */
export function planLessons(plan: ClassPlanView): PlanLesson[] {
  const out: PlanLesson[] = []
  for (const set of plan.sets) {
    const saved = setKey(set.blockId)
    for (const l of set.lessons) {
      out.push({ id: l.id, title: l.title, position: l.position, saved })
    }
  }
  for (const l of plan.unplannedLessons) {
    out.push({ id: l.id, title: l.title, position: l.position, saved: NONE })
  }
  return out.sort((a, b) => a.position - b.position)
}

// ── Unsaved changes ─────────────────────────────────────────────────────────

/** Lesson id to the set chosen for it. A lesson with no entry is in its saved set. */
export type Changes = ReadonlyMap<string, SetKey>

/** A new map with the lesson's choice, or without its entry when the saved set is chosen. */
export function changeLesson(
  plan: ClassPlanView,
  changes: Changes,
  lessonId: string,
  key: SetKey,
): Changes {
  const saved = planLessons(plan).find((l) => l.id === lessonId)?.saved
  const next = new Map(changes)
  if (key === saved) next.delete(lessonId)
  else next.set(lessonId, key)
  return next
}

/**
 * Drops an entry whose lesson has left the plan, one equal to the saved set, and one whose set
 * is gone. Answers the map it was given when it drops nothing, so a file action that replaces
 * the plan view keeps the unsaved lesson choices as they are.
 */
export function pruneChanges(plan: ClassPlanView, changes: Changes): Changes {
  const saved = new Map(planLessons(plan).map((l) => [l.id, l.saved]))
  const keys = new Set<SetKey>([BEFORE, NONE, ...planSets(plan).map((s) => s.key)])
  let next: Map<string, SetKey> | null = null
  for (const [id, key] of changes) {
    const savedKey = saved.get(id)
    if (savedKey === undefined || savedKey === key || !keys.has(key)) {
      next ??= new Map(changes)
      next.delete(id)
    }
  }
  return next ?? changes
}

/** A list for every set and for `NONE`, empty lists included, each in course order. */
export function groupLessons(plan: ClassPlanView, changes: Changes): Map<SetKey, PlanLesson[]> {
  const groups = new Map<SetKey, PlanLesson[]>()
  for (const set of planSets(plan)) groups.set(set.key, [])
  groups.set(NONE, [])
  for (const lesson of planLessons(plan)) {
    const chosen = changes.get(lesson.id) ?? lesson.saved
    const list = groups.get(chosen) ?? groups.get(lesson.saved)
    list?.push(lesson)
  }
  return groups
}

/**
 * The sets a lesson may be put in (S3). A lesson saved in a started set may move only to another
 * started set; any other lesson may go to any set, or out of the class.
 */
export function lessonChoices(
  plan: ClassPlanView,
  lesson: PlanLesson,
  readOnly: boolean,
): { locked: boolean; allowed: SetKey[] } {
  const sets = planSets(plan)
  const savedSet = sets.find((s) => s.key === lesson.saved)
  const allowed = savedSet?.started
    ? sets.filter((s) => s.started).map((s) => s.key)
    : [...sets.map((s) => s.key), NONE]
  return { locked: readOnly, allowed }
}

/** The whole plan to save: one row per lesson in a set, in course order. */
export function lessonsBody(plan: ClassPlanView, changes: Changes): SetPlanLessons {
  const lessons: SetPlanLessons['lessons'] = []
  for (const lesson of planLessons(plan)) {
    const current = changes.get(lesson.id) ?? lesson.saved
    if (current === NONE) continue
    lessons.push({ lessonId: lesson.id, blockId: current === BEFORE ? null : current })
  }
  return { lessons }
}

export const LESSON_SET_STARTED =
  'Learners can already open this lesson’s set, so it can move only to another set that is already open, and it cannot be taken out of the class.'

// ── Files ───────────────────────────────────────────────────────────────────

/** The sets a file in `from` may move to (S40), in the order of `sets`. */
export function fileChoices(sets: PlanSet[], from: SetKey): SetKey[] {
  const fromSet = sets.find((s) => s.key === from)
  if (fromSet?.started) return sets.filter((s) => s.started).map((s) => s.key)
  return sets.map((s) => s.key)
}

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

/** "This class covers 13 of the course’s 16 lessons". No full stop. */
export function coverageLine(planned: number, course: number): string {
  return `This class covers ${planned} of the course’s ${course} ${course === 1 ? 'lesson' : 'lessons'}`
}

/** "No files", "1 file" or "3 files". */
export function filesLine(count: number): string {
  if (count === 0) return 'No files'
  return count === 1 ? '1 file' : `${count} files`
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
    blocks: readonly Pick<ClassBlockView, 'id' | 'startsAt' | 'endsAt' | 'frozen' | 'removable'>[]
  },
  now: number,
): { id: string; number: number; startsAt: string; endsAt: string; removable: boolean }[] {
  if (detail.status !== 'published' || detail.enrolledCount <= 0) return []
  const out: {
    id: string
    number: number
    startsAt: string
    endsAt: string
    removable: boolean
  }[] = []
  detail.blocks.forEach((block, index) => {
    if (Date.parse(block.endsAt) <= now && block.frozen === false) {
      out.push({
        id: block.id,
        number: index + 1,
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
  plan_below_minimum:
    'A published class needs at least one lesson in a block. Keep a lesson in a block, or add one.',
  lesson_not_in_course:
    "Some of these lessons are not live lessons of this class's course. Check the plan and save again.",
  block_set_open:
    'This block has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another block that has started, on the plan page.',
  schedule_locked:
    'This class has ended. A block can still be removed, but none can be added or given new times.',
  removal_reason_required:
    'Give a reason for removing a block. Every learner with a seat is emailed the reason.',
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
