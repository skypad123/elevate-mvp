/**
 * The rows that a class's sessions are named and dated in, kept pure so that a node test reaches
 * them. Each session is planned first and gets its own date and time (ADR 027).
 */
import {
  type BlockProblem,
  type ClassBlockInput,
  type ClassSessionView,
  type ClassSummary,
  instantToZoned,
  isValidZonedDateTime,
  MAX_BLOCKS,
  validateBlocks,
  zonedToInstant,
} from '@elevate/core'

/**
 * One session: a wall-clock date and times in the class's zone, each empty until it is given.
 * `id` is the stored session's; a row without one is new. `key` keeps React's rows steady.
 */
export type SessionRow = {
  key: string
  id?: string
  name: string
  /** The planned length, which the end time follows; null until there is one. */
  minutes: number | null
  date: string
  startTime: string
  endTime: string
  /** The session of a class template that the row was planned as (ADR 028). */
  templateSessionId?: string
  /** What is in it, in a few words; left out where there is nothing to say yet. */
  material?: string
  /** It has a check-in or a manual mark, so its times can no longer change. */
  frozen: boolean
  /** It has no attendance event of any kind, so it can be removed. */
  removable: boolean
}

let nextKey = 0

export function newRow(from: Partial<SessionRow> = {}): SessionRow {
  return {
    name: '',
    minutes: null,
    date: '',
    startTime: '',
    endTime: '',
    frozen: false,
    removable: true,
    ...from,
    key: `row-${++nextKey}`,
  }
}

/** The stored sessions as rows, in the class's zone. */
export function rowsOf(blocks: readonly ClassSessionView[], timeZone: string): SessionRow[] {
  return blocks.map((block) => {
    const start = block.startsAt ? instantToZoned(block.startsAt, timeZone) : null
    const end = block.endsAt ? instantToZoned(block.endsAt, timeZone) : null
    const row = {
      key: block.id,
      id: block.id,
      name: block.name ?? '',
      date: start?.date ?? '',
      startTime: start?.time ?? '',
      endTime: end?.time ?? '',
      frozen: block.frozen,
      removable: block.removable,
    }
    return { ...row, minutes: spanOf(row) ?? block.durationMinutes }
  })
}

/** What the API takes: kept sessions with their id, and no date for one that has none. */
export function blocksOf(
  rows: readonly SessionRow[],
): (ClassBlockInput & { id?: string; templateSessionId?: string })[] {
  return rows.map((row) => ({
    ...(row.id ? { id: row.id } : {}),
    ...(row.templateSessionId ? { templateSessionId: row.templateSessionId } : {}),
    name: row.name.trim(),
    ...(row.minutes !== null ? { durationMinutes: row.minutes } : {}),
    ...(isDated(row) ? { date: row.date, startTime: row.startTime, endTime: row.endTime } : {}),
  }))
}

type Times = Pick<SessionRow, 'date' | 'startTime' | 'endTime'>

/** A whole date with a start and an end. */
export function isDated(row: Times): boolean {
  return (
    isValidZonedDateTime({ date: row.date, time: row.startTime }) &&
    isValidZonedDateTime({ date: row.date, time: row.endTime })
  )
}

/** Nothing of the date is filled in. */
export const isUndated = (row: Times): boolean => !row.date && !row.startTime && !row.endTime

const minuteOf = (time: string): number | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

/** The minutes from the start to the end, or null while they do not make a length. */
function spanOf(row: Pick<SessionRow, 'startTime' | 'endTime'>): number | null {
  const start = minuteOf(row.startTime)
  const end = minuteOf(row.endTime)
  return start === null || end === null || end <= start ? null : end - start
}

/** `time` plus `minutes`, or '' when that is past midnight: a session is on one day. */
export function addMinutes(time: string, minutes: number): string {
  const start = minuteOf(time)
  if (start === null || start + minutes >= 24 * 60) return ''
  const at = start + minutes
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}

/**
 * The row with what was typed. The end follows the start by the session's length; an end that is
 * typed gives the session its length.
 */
export function changeRow(row: SessionRow, patch: Partial<SessionRow>): SessionRow {
  const next = { ...row, ...patch }
  if (patch.startTime !== undefined && patch.endTime === undefined && next.minutes !== null)
    next.endTime = addMinutes(next.startTime, next.minutes) || next.endTime
  if (patch.endTime !== undefined) next.minutes = spanOf(next) ?? next.minutes
  return next
}

/** "3 hours", "90 minutes" or "2 h 15 min". */
export function lengthLabel(minutes: number | null): string {
  if (minutes === null) return ''
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (rest === 0) return hours === 1 ? '1 hour' : `${hours} hours`
  return minutes < 120 ? `${minutes} minutes` : `${hours} h ${rest} min`
}

export const datedCount = (rows: readonly Times[]): number => rows.filter(isDated).length

const PROBLEM: Record<Exclude<BlockProblem, 'overlaps'>, string> = {
  end_not_after_start: 'The end must be after the start, on the same day.',
  too_many: `A class can have at most ${MAX_BLOCKS} sessions.`,
}

/** The words for a problem that the API reports in `blocks_invalid`. */
export const problemText = (problem: string): string =>
  problem === 'overlaps'
    ? 'This overlaps another session. Change one of them to save.'
    : (PROBLEM[problem as keyof typeof PROBLEM] ?? 'Check this session.')

const INCOMPLETE = 'Give the date, the start and the end, or clear all three.'
const MISSING = 'A published class needs a date and time for every session.'

/** What stops each row being saved, by its key. `allDated`: the class is published. */
export function rowProblems(
  rows: readonly SessionRow[],
  timeZone: string,
  allDated = false,
): Map<string, string> {
  const out = new Map<string, string>()
  for (const row of rows) {
    if (isDated(row)) continue
    if (!isUndated(row)) out.set(row.key, INCOMPLETE)
    else if (allDated) out.set(row.key, MISSING)
  }
  const dated = rows.filter(isDated)
  const spans = dated.map((row) => ({
    startsAt: zonedToInstant(row.date, row.startTime, timeZone),
    endsAt: zonedToInstant(row.date, row.endTime, timeZone),
  }))
  for (const { index, problem } of validateBlocks(spans)) {
    const row = dated[index]
    if (!row || out.has(row.key)) continue
    const other =
      problem === 'overlaps'
        ? dated.find(
            (r, at) =>
              at !== index &&
              r.date === row.date &&
              r.startTime < row.endTime &&
              row.startTime < r.endTime,
          )
        : undefined
    out.set(
      row.key,
      other
        ? `This overlaps session ${rows.indexOf(other) + 1}, ${other.startTime} to ${other.endTime}. Change one of them to save.`
        : problemText(problem),
    )
  }
  return out
}

type Taught = Pick<ClassSummary, 'id' | 'name' | 'status' | 'instructor' | 'sessions' | 'timeZone'>

/** What is worth knowing about a row that can be saved as it is, by its key. */
export function rowNotes(
  rows: readonly SessionRow[],
  timeZone: string,
  teaches: {
    instructor: { userId: string; name: string }
    /** The organisation's classes, and the one that the rows are of. */
    classes: readonly Taught[]
    classId: string | null
  },
): Map<string, string> {
  const notes = new Map<string, string>()
  const { instructor, classes, classId } = teaches
  const others = classes.filter(
    (c) =>
      c.id !== classId && c.status === 'published' && c.instructor.userId === instructor.userId,
  )
  rows.forEach((row, at) => {
    if (!isDated(row)) return
    const startsAt = `${row.date} ${row.startTime}`
    const later = rows
      .slice(0, at)
      .findLastIndex((r) => isDated(r) && `${r.date} ${r.startTime}` > startsAt)
    if (later >= 0) {
      notes.set(
        row.key,
        `This is before session ${later + 1}. Saving puts sessions in date order, with their material.`,
      )
      return
    }
    const start = zonedToInstant(row.date, row.startTime, timeZone).getTime()
    const end = zonedToInstant(row.date, row.endTime, timeZone).getTime()
    for (const other of others) {
      const clash = other.sessions.find(
        (s) =>
          s.startsAt && s.endsAt && Date.parse(s.startsAt) < end && start < Date.parse(s.endsAt),
      )
      if (!clash?.startsAt || !clash.endsAt) continue
      const from = instantToZoned(clash.startsAt, timeZone).time
      const to = instantToZoned(clash.endsAt, timeZone).time
      notes.set(
        row.key,
        `${instructor.name} also teaches ${other.name} from ${from} to ${to} that day. You can still save.`,
      )
      return
    }
  })
  return notes
}

/** The sessions' times whatever their order: what a right to withdraw in full follows. */
export const timesKey = (rows: readonly Times[]): string =>
  rows
    .filter(isDated)
    .map((r) => `${r.date} ${r.startTime}-${r.endTime}`)
    .sort()
    .join('|')
