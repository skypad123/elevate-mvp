import type {
  ClassSummary,
  DashboardDraft,
  DashboardNeed,
  DashboardView,
  DraftProblem,
} from '@elevate/core'
import { instantToZoned } from '@elevate/core'
import { unwrap } from '@elevate/web-ui/portal'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from './api'
import { teachKeys } from './keys'
import { useCurrentProfile } from './profile'

/** What waits, what comes up and what sold, for the person who is looking (ADR 030). */
export function useDashboard() {
  const { profileId } = useCurrentProfile()
  return useQuery({
    queryKey: teachKeys.dashboard(profileId),
    // Everything else in Teach changes it, so each visit asks again and shows the last answer until then.
    staleTime: 0,
    queryFn: async () =>
      (
        await unwrap(
          await api.teach.profiles[':profileId'].dashboard.$get({ param: { profileId } }),
        )
      ).dashboard as DashboardView,
  })
}

// ── The tab ─────────────────────────────────────────────────────────────────

export type DashboardTab = 'classes' | 'courses'
const TAB_KEY = 'elevate.teach.dashboardTab'
const asTab = (value: string | null): DashboardTab | null =>
  value === 'classes' || value === 'courses' ? value : null

function lastTab(): DashboardTab | null {
  try {
    return asTab(window.localStorage.getItem(TAB_KEY))
  } catch {
    return null
  }
}

/** The tab in the address, else the one this browser had open last, else the one for the role. */
export function useDashboardTab(fallback: DashboardTab) {
  const [params, setParams] = useSearchParams()
  const [last, setLast] = useState(lastTab)
  const tab = asTab(params.get('tab')) ?? last ?? fallback
  const open = (next: DashboardTab) => {
    setLast(next)
    try {
      window.localStorage.setItem(TAB_KEY, next)
    } catch {
      // private mode: the tab is only in the address
    }
    setParams({ tab: next }, { replace: true })
  }
  return [tab, open] as const
}

// ── Classes ─────────────────────────────────────────────────────────────────

/** The session that is on now or comes next, with its place among them. */
export function nextSession(c: Pick<ClassSummary, 'sessions'>, now: number) {
  const dated = c.sessions.flatMap((x, i) =>
    x.startsAt && x.endsAt
      ? [{ id: x.id, number: i + 1, startsAt: x.startsAt, endsAt: x.endsAt }]
      : [],
  )
  return (
    dated
      .filter((x) => Date.parse(x.endsAt) > now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null
  )
}

/** Whether an instant is today in a class's own zone. */
export const isToday = (iso: string, timeZone: string, now: number): boolean =>
  instantToZoned(iso, timeZone).date === instantToZoned(now, timeZone).date

// ── Drafts ──────────────────────────────────────────────────────────────────

/** Codes that can be there for several lessons or items: a list counts them. */
export const COUNTED = [
  'empty_lesson',
  'media_not_ready',
  'empty_text',
  'empty_quiz',
  'incomplete_quiz',
] as const
type Counted = (typeof COUNTED)[number]
const isCounted = (code: string): code is Counted => COUNTED.some((c) => c === code)

export type ProblemSum =
  | { code: Counted; count: number }
  | { code: Exclude<DraftProblem['code'], Counted>; count: null }

/** What a draft needs, each kind once: what is in the lessons first, as the longest to finish. */
export function sumOfProblems(problems: readonly DraftProblem[]): ProblemSum[] {
  const counts = new Map<DraftProblem['code'], number>()
  for (const { code } of problems) counts.set(code, (counts.get(code) ?? 0) + 1)
  const sums = [...counts].map(
    ([code, count]): ProblemSum => (isCounted(code) ? { code, count } : { code, count: null }),
  )
  return [...sums.filter((x) => x.count !== null), ...sums.filter((x) => x.count === null)]
}

const DETAIL: Partial<Record<DraftProblem['code'], string>> = {
  title: 'title',
  summary: 'summary',
  category: 'category',
  description: 'description',
  thumbnail: 'cover',
  price: 'price',
}

/** Where in the organisation a problem is settled: the place in the draft, or the payments page. */
export function problemPath(courseId: string, { code, lesson, item }: DraftProblem): string {
  if (code === 'stripe') return '/settings?section=payments'
  const to = new URLSearchParams()
  const field = DETAIL[code]
  to.set('tab', field ? 'details' : code === 'prerequisites' ? 'map' : 'curriculum')
  if (item) to.set('item', item.key)
  else if (lesson) to.set('lesson', lesson.key)
  if (field) to.set('at', field)
  return `/courses/${courseId}/draft?${to}`
}

/**
 * The draft that a person is sent back to: the one they were in last, else the last edited that
 * nobody else has open, else the last edited.
 */
export function carryOnWith(drafts: readonly DashboardDraft[]): DashboardDraft | null {
  const free = (d: DashboardDraft) => !d.editor || d.editor.isViewer
  const latest = [...drafts].sort((a, b) => b.editedAt.localeCompare(a.editedAt))
  return (
    latest.find((d) => d.editor?.isViewer) ??
    latest.find((d) => d.lastEditedByViewer && free(d)) ??
    latest.find(free) ??
    latest[0] ??
    null
  )
}

/** A key for a list of needs. */
export const needKey = (need: DashboardNeed): string =>
  need.kind === 'dispute'
    ? need.eventId
    : need.kind === 'class_draft'
      ? need.classId
      : need.kind === 'course_ready'
        ? need.courseId
        : need.kind
