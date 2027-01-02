/** `GET /teach/profiles/:profileId/dashboard` (ADR 030). Instants are ISO strings. */
import type { PublishProblem } from '../domain/course-validation'
import type { Figure } from '../domain/dashboard'
import type { ClassPublishProblem, ClassSummary } from './classes'
import type { CourseVersion } from './teach'

/** Whether learners can pay the organisation, and if not, what is in the way. */
export type PaymentsState = 'on' | 'not_connected' | 'onboarding' | 'name_check'

/** One thing that waits for the person who is looking. They are told only of what they can settle. */
export type DashboardNeed =
  | { kind: 'payments'; state: Exclude<PaymentsState, 'on'> }
  | { kind: 'payout_failed'; amountCents: number; payDate: string }
  | { kind: 'storage'; usedBytes: number; limitBytes: number; planName: string }
  | {
      kind: 'dispute'
      eventId: string
      classId: string
      className: string
      learnerName: string
      sessionStartsAt: string | null
      timeZone: string
    }
  | {
      /** A class with a date that is near, or gone, and that nobody has published. */
      kind: 'class_draft'
      classId: string
      className: string
      /** The first thing in the way; null when it can be published as it is. */
      problem: ClassPublishProblem | null
      startsAt: string
      timeZone: string
    }
  | { kind: 'course_ready'; courseId: string; title: string; version: CourseVersion }

/** The tab of the dashboard that a need belongs to; null for the organisation itself. */
export function needTab(need: DashboardNeed): 'classes' | 'courses' | null {
  if (need.kind === 'dispute' || need.kind === 'class_draft') return 'classes'
  return need.kind === 'course_ready' ? 'courses' : null
}

export type DraftProblem = {
  code: PublishProblem['code']
  /** `key` is what the draft's address calls it. */
  lesson: { key: string; number: number; title: string } | null
  item: {
    key: string
    title: string
    type: 'video' | 'audio' | 'text' | 'quiz'
    /** Of a video or audio: whether the file is missing, on its way or unusable. */
    file: 'missing' | 'processing' | 'failed' | null
  } | null
}

/** A course's open draft. */
export type DashboardDraft = {
  courseId: string
  title: string
  thumbnailUrl: string | null
  /** What publishing it makes it. */
  version: CourseVersion
  /** `unchanged`: a draft of a published course that is still the same as what learners have. */
  state: 'ready' | 'unchanged' | 'unfinished'
  problems: DraftProblem[]
  editedAt: string
  /** The viewer was the last to edit it. */
  lastEditedByViewer: boolean
  /** Who is editing it now. */
  editor: { name: string; isViewer: boolean } | null
}

/** A published course with no draft beside it. */
export type DashboardCourse = {
  courseId: string
  title: string
  thumbnailUrl: string | null
  version: CourseVersion
  publishedAt: string
  enrolCount: number
  onSale: boolean
}

export type SalesFigures = {
  sold: Figure
  netCents: Figure
  /** Learners whose first class, or first course, here it is. */
  learners: Figure
}

export type BestClass = {
  classId: string
  name: string
  sold: number
  grossCents: number
  startsAt: string | null
  timeZone: string
  ended: boolean
  seatsLeft: number
}

export type BestCourse = {
  courseId: string
  title: string
  sold: number
  grossCents: number
  /** All its learners, in every version. */
  learners: number
  priceCents: number
}

export type DashboardView = {
  /** How much of the organisation the viewer was given; null for someone who has all of it. */
  given: { courses: number; classes: number; everyCourse: boolean; everyClass: boolean } | null
  /** What a new organisation has done so far; null once it has a learner, and for who does not run it. */
  setup: { made: boolean; look: boolean; paid: boolean; published: boolean } | null
  needs: DashboardNeed[]
  /** Null while classes are off, and for someone who neither runs nor teaches one. */
  classes: {
    /** Those with a session still to come, the next one first. */
    upcoming: (ClassSummary & { files: number })[]
  } | null
  courses: {
    /** Those that are finished first, then the last edited. */
    drafts: DashboardDraft[]
    published: DashboardCourse[]
  }
  /** What the viewer's courses and classes sold; null for someone who sees no money. */
  sales: {
    from: string
    to: string
    classes: SalesFigures & { best: BestClass[] }
    courses: SalesFigures & { best: BestCourse[] }
  } | null
  /** The organisation's own money; null for someone who does not see it. */
  payments: {
    state: PaymentsState
    heldCents: number
    heldClasses: number
  } | null
  plan: {
    name: string
    seats: { used: number; limit: number | null }
    storage: { usedBytes: number; limitBytes: number | null }
  } | null
}
