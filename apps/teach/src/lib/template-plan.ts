/**
 * What a class template's pages have to get right, kept pure so that a node test reaches it
 * (ADR 028): what they say of its sessions, and what a class that starts from it takes along.
 */
import type { ClassFileView, ClassPlanLesson, ClassPlanView, TemplateSession } from '@elevate/core'
import { lengthLabel, newRow, type SessionRow } from './session-rows'

// ── What a page says of one ─────────────────────────────────────────────────

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** The length that every session has, or null. */
const oneLength = (sessions: readonly TemplateSession[]): number | null => {
  const [first, ...rest] = sessions.map((s) => s.durationMinutes)
  return first && rest.every((minutes) => minutes === first) ? first : null
}
const totalLength = (sessions: readonly TemplateSession[]): number | null =>
  sessions.every((s) => s.durationMinutes)
    ? sessions.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0)
    : null

/** "5 sessions · 3 hours each", "3 sessions · 7 hours in all", or how many where a length is open. */
export function plannedLine(sessions: readonly TemplateSession[]): string {
  const many = counted(sessions.length, 'session')
  const each = oneLength(sessions)
  if (each) return `${many} · ${lengthLabel(each)}${sessions.length > 1 ? ' each' : ''}`
  const total = totalLength(sessions)
  return total ? `${many} · ${lengthLabel(total)} in all` : many
}

/** "5 sessions, 15 hours". */
export function totalLine(sessions: readonly TemplateSession[]): string {
  const total = totalLength(sessions)
  return `${counted(sessions.length, 'session')}${total ? `, ${lengthLabel(total)}` : ''}`
}

// ── A class that starts from one ────────────────────────────────────────────

/** Its sessions as rows that only miss their dates. */
export const rowsFrom = (sessions: readonly TemplateSession[]): SessionRow[] =>
  sessions.map((session) =>
    newRow({
      templateSessionId: session.id,
      name: session.name ?? '',
      minutes: session.durationMinutes,
      material: '',
    }),
  )

/**
 * What the class takes along, by session of the template: only the sessions that it keeps, and only
 * lessons of the courses that it is linked to. The API does the same when it makes the class.
 */
export function takenAlong(
  plan: ClassPlanView,
  rows: readonly SessionRow[],
  courseIds: readonly string[],
): Map<string | null, { lessons: ClassPlanLesson[]; files: ClassFileView[] }> {
  const kept = new Set<string | null>([null, ...rows.map((row) => row.templateSessionId ?? '')])
  return new Map(
    plan.sets
      .filter((set) => kept.has(set.blockId))
      .map((set) => [
        set.blockId,
        {
          lessons: set.lessons.filter((lesson) => courseIds.includes(lesson.courseId)),
          files: set.files,
        },
      ]),
  )
}
