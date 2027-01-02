/**
 * Scheduled classes and attendance: the request schemas the API validates with, and the answers
 * the Teach portal, the Support portal and the learner app type against
 * (docs/designs/scheduled-classes-attendance.md). Instants are ISO strings.
 *
 * No answer carries a block's code secret. Only `SupportClassBlock` carries coordinates. No type in
 * this file carries a joining link.
 */
import { z } from 'zod'
import {
  type AttendanceEventType,
  type AttendanceState,
  CHECK_IN_METHODS,
  CHECK_IN_PLATFORMS,
  type CheckInMethod,
  DISPUTE_DECISIONS,
  type DisputeDecision,
  type FlagReason,
  ID_DOCUMENT_TYPES,
  MANUAL_MARK_REASON_CODES,
  type ManualMarkReasonCode,
  type ManualMarkSubState,
  NO_READING_STATUSES,
  OVERTURN_REASON_CODES,
  type OverturnReasonCode,
  type RefusalReason,
} from '../domain/attendance'
import { courseCategorySchema } from '../domain/categories'
import { MAX_REMOVAL_REASON } from '../domain/class-access'
import { LINK_CODE_LENGTH, normaliseTypedCode, TYPED_CODE_LENGTH } from '../domain/class-code'
import type { NotOnSaleReason } from '../domain/class-sales'
import { isValidZonedDateTime, MAX_BLOCKS } from '../domain/class-time'
import type { LearnerSeat } from './class-sales'
import { uuidSchema } from './common'
import type { CourseStatus } from './teach'

// ── Requests ────────────────────────────────────────────────────────────────

export const classDeliverySchema = z.enum(['in_person', 'remote'])
export type ClassDelivery = z.infer<typeof classDeliverySchema>
export const classStatusSchema = z.enum(['draft', 'published', 'cancelled'])
export type ClassStatus = z.infer<typeof classStatusSchema>

/** What stops a draft class being published, in the order the API reports it (ADR 027). */
export const CLASS_PUBLISH_PROBLEMS = [
  'price_missing',
  'no_blocks',
  'session_undated',
  'block_ended',
  'instructor_not_member',
  'venue_address_missing',
] as const
export type ClassPublishProblem = (typeof CLASS_PUBLISH_PROBLEMS)[number]

/** The longest name of a session. */
export const MAX_SESSION_NAME = 80
/** The longest planned session: a whole day. */
export const MAX_SESSION_MINUTES = 24 * 60

export const sessionNameSchema = z.string().trim().max(MAX_SESSION_NAME)
export const sessionMinutesSchema = z.number().int().min(5).max(MAX_SESSION_MINUTES)

/**
 * One session as the Teach form sends it: a wall-clock date and times in the class's time zone, or
 * none of the three for a session that has no date yet, which only a draft may have. On a session
 * that is there already, a name or a length left out stays as it is; an empty name clears it.
 */
export const classBlockInputSchema = z
  .object({
    name: sessionNameSchema.nullish(),
    durationMinutes: sessionMinutesSchema.nullish(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
      .nullish(),
    startTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:mm')
      .nullish(),
    endTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:mm')
      .nullish(),
  })
  .superRefine((block, ctx) => {
    const given = [block.date, block.startTime, block.endTime].filter((value) => value != null)
    if (given.length === 0) return
    if (given.length < 3) {
      for (const key of ['date', 'startTime', 'endTime'] as const)
        if (block[key] == null)
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Give the date, the start and the end, or none of them',
          })
      return
    }
    for (const key of ['startTime', 'endTime'] as const) {
      if (!isValidZonedDateTime({ date: block.date ?? '', time: block[key] ?? '' })) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Not a real date and time' })
      }
    }
  })
export type ClassBlockInput = z.infer<typeof classBlockInputSchema>

/** The longest description of a class or a class template. */
export const MAX_CLASS_DESCRIPTION = 4000
/** The most courses a class or a class template links to. */
export const MAX_CLASS_COURSES = 20

/** What a class and a class template both have, whatever else each needs. */
export const classAboutFields = {
  name: z.string().trim().min(1).max(120),
  /** Plain text; an empty one clears it. */
  description: z.string().trim().max(MAX_CLASS_DESCRIPTION).nullish(),
  category: courseCategorySchema,
  thumbnailMediaId: uuidSchema.nullish(),
  /** What a seat costs. Publishing a class asks for at least the least that can be charged. */
  priceCents: z.number().int().min(0).max(10_000_00),
}

/** The courses a class is linked to, in the order they are shown; none is as good as several. */
export const classCourseIdsSchema = z
  .array(uuidSchema)
  .max(MAX_CLASS_COURSES)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'A course is listed twice' })

const classFields = {
  ...classAboutFields,
  delivery: classDeliverySchema,
  venueAddress: z.string().trim().max(300).optional(),
  seats: z.number().int().min(1).max(500),
  instructorUserId: uuidSchema,
}

/** No `timeZone`: the API sets it. */
export const createClassSchema = z.object({
  ...classFields,
  courseIds: classCourseIdsSchema.default([]),
  /** The template it starts from (ADR 028): the material of each session named below is copied. */
  templateId: uuidSchema.optional(),
  blocks: z
    .array(
      classBlockInputSchema.and(
        /** The template's session that this one is, whose lessons and files it takes. */
        z.object({ templateSessionId: uuidSchema.optional() }),
      ),
    )
    .min(1)
    .max(MAX_BLOCKS),
})
export type CreateClass = z.input<typeof createClassSchema>

/**
 * A block with an `id` changes that block; one without is new; a block left out is removed.
 * `removalReason` is the reason for the blocks this save removes; a published class needs one
 * (S42).
 */
export const updateClassSchema = z
  .object({
    ...classFields,
    blocks: z
      .array(classBlockInputSchema.and(z.object({ id: uuidSchema.optional() })))
      .min(1)
      .max(MAX_BLOCKS),
    removalReason: z.string().trim().min(1).max(MAX_REMOVAL_REASON),
  })
  .partial()
export type UpdateClass = z.infer<typeof updateClassSchema>

/** `PUT classes/:id/courses`: every course the class is to be linked to. */
export const setClassCoursesSchema = z.object({ courseIds: classCourseIdsSchema })
export type SetClassCourses = z.infer<typeof setClassCoursesSchema>

export const setInstructorSchema = z.object({ userId: uuidSchema })
export type SetInstructor = z.infer<typeof setInstructorSchema>

export const setVenueLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().min(0),
  confirmPoorAccuracy: z.boolean().optional(),
})
export type SetVenueLocation = z.infer<typeof setVenueLocationSchema>

export const checkInMethodSchema = z.enum(CHECK_IN_METHODS)
export const checkInPlatformSchema = z.enum(CHECK_IN_PLATFORMS)

/** A reading from the device, or the reason there is none. */
export const checkInLocationSchema = z.union([
  z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracyM: z.number().min(0),
  }),
  z.object({ status: z.enum(NO_READING_STATUSES) }),
])
export type CheckInLocation = z.infer<typeof checkInLocationSchema>

/**
 * The code is normalised as typed (upper case, no spaces or dashes), then must be 6 characters
 * for `typed_code` or 20 for `qr_link`.
 */
export const checkInSchema = z
  .object({
    code: z.string().max(40).transform(normaliseTypedCode),
    method: checkInMethodSchema,
    platform: checkInPlatformSchema,
    appVersion: z.string().max(40).optional(),
    clientTime: z.iso.datetime({ offset: true }).optional(),
    location: checkInLocationSchema,
  })
  .superRefine((value, ctx) => {
    const length = value.method === 'typed_code' ? TYPED_CODE_LENGTH : LINK_CODE_LENGTH
    if (value.code.length !== length) {
      ctx.addIssue({ code: 'custom', path: ['code'], message: `The code has ${length} characters` })
    }
  })
export type CheckIn = z.infer<typeof checkInSchema>

/** A typed note: required, as 1 to 500 characters, when the reason code is `other`. */
function requireReasonForOther(
  value: { reasonCode: string; reason?: string },
  ctx: z.RefinementCtx,
) {
  if (value.reasonCode === 'other' && !value.reason) {
    ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Say what the reason is' })
  }
}

export const overturnSchema = z
  .object({
    reasonCode: z.enum(OVERTURN_REASON_CODES),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine(requireReasonForOther)
export type Overturn = z.infer<typeof overturnSchema>

export const manualMarkSchema = z
  .object({
    reasonCode: z.enum(MANUAL_MARK_REASON_CODES),
    reason: z.string().trim().max(500).optional(),
    idDocumentType: z.enum(ID_DOCUMENT_TYPES),
  })
  .superRefine(requireReasonForOther)
export type ManualMark = z.infer<typeof manualMarkSchema>

export const disputeSchema = z.object({ reason: z.string().trim().min(1).max(500) })
export type Dispute = z.infer<typeof disputeSchema>

export const disputeDecisionSchema = z.object({
  decision: z.enum(DISPUTE_DECISIONS),
  reason: z.string().trim().min(1).max(500),
})
export type DisputeDecisionInput = z.infer<typeof disputeDecisionSchema>

export const supportClassSearchSchema = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})
export type SupportClassSearch = z.infer<typeof supportClassSearchSchema>

/** `POST /support/learners/:userId/erase-coordinates`: why, kept in the audit log. */
export const eraseCoordinatesSchema = z.object({ reason: z.string().trim().min(3).max(500) })
export type EraseCoordinatesInput = z.infer<typeof eraseCoordinatesSchema>

// ── Answers ─────────────────────────────────────────────────────────────────
// Every list route answers `{ items: T[] }`.

/** Each learner counted once by state. The last six add up to `enrolled`. */
export type CheckInMix = {
  enrolled: number
  selfCheckIn: number
  flaggedFromApp: number
  flaggedOther: number
  overturned: number
  markedByHand: number
  notArrived: number
}

/** A session with its date. Learners and the roster only ever meet one of these. */
export type ClassBlockView = {
  id: string
  position: number
  /** Null when it has none of its own, and then reads as "Session 1". */
  name: string | null
  startsAt: string
  endsAt: string
  /** A check-in or manual mark exists, so the block's times can no longer change. */
  frozen: boolean
  /** No attendance event of any kind exists, so the block can be removed. */
  removable: boolean
  checkInOpensAt: string
  checkInClosesAt: string
}

/** A session of a class on the class's own page, where a draft's may have no date yet. */
export type ClassSessionView = Omit<
  ClassBlockView,
  'startsAt' | 'endsAt' | 'checkInOpensAt' | 'checkInClosesAt'
> & {
  durationMinutes: number | null
  /** These four are null together. */
  startsAt: string | null
  endsAt: string | null
  checkInOpensAt: string | null
  checkInClosesAt: string | null
}

/** A course that a class is linked to. */
export type ClassCourseRef = {
  id: string
  title: string
  slug: string
  status: CourseStatus
  /** The major version, when the course has more than one; else null. */
  major: number | null
}

/** A linked course on the class's own page, and how much of it the class uses. */
export type ClassCourseLink = ClassCourseRef & {
  /** Its live lessons, and how many of them are in the class's plan. */
  lessons: number
  planned: number
  /** Someone has a seat and one of its lessons is in the plan, so the course stays linked. */
  locked: boolean
}

/** `GET classes`. */
export type ClassSummary = {
  id: string
  name: string
  category: string
  thumbnailUrl: string | null
  priceCents: number
  courses: ClassCourseRef[]
  delivery: ClassDelivery
  venueAddress: string | null
  status: ClassStatus
  /** Published, and taking no new learners (ADR 027). */
  onHold: boolean
  /** Why learners cannot buy a seat now, or null when the class is on sale. */
  notOnSaleReason: NotOnSaleReason | null
  /** In order. A draft's may have no date yet. */
  sessions: { id: string; name: string | null; startsAt: string | null; endsAt: string | null }[]
  seats: number
  timeZone: string
  instructor: { userId: string; displayName: string }
  firstBlockStartsAt: string | null
  lastBlockEndsAt: string | null
  enrolledCount: number
  /** False when the viewer has the class only because they teach it (ADR 029). */
  viewerRuns: boolean
}

/** `GET classes/:id` and the answer to every class write. */
export type ClassDetail = Omit<ClassSummary, 'courses'> & {
  description: string | null
  thumbnailMediaId: string | null
  courses: ClassCourseLink[]
  venue: {
    lat: number
    lng: number
    accuracyM: number
    radiusM: number
    setAt: string
  } | null
  publishedAt: string | null
  viewerIsInstructor: boolean
  blocks: (ClassSessionView & { mix: CheckInMix })[]
  mix: CheckInMix
  cancelReason: string | null
  cancelledAt: string | null
  /** When the release job released the class's money; the profile can no longer cancel it. */
  releasedAt: string | null
  /** Active seats and current reservations. */
  seatsTaken: number
  /** The seats a block-time edit would give the right to withdraw in full. */
  seatsWithChangeRight: number
  /** The live lessons in the class's plan, in any set; those of its linked courses; its class files. */
  plan: { lessons: number; courseLessons: number; files: number }
  /** Joining details have been saved for the class. Never the link. */
  joiningDetailsSet: boolean
}

export type ManualMarkView = {
  eventId: string
  reasonCode: ManualMarkReasonCode
  reason: string | null
  markedAt: string
  subState: ManualMarkSubState
  disputeUntil: string
}

export type RosterRow = {
  enrollmentId: string
  learner: { userId: string; displayName: string; email: string }
  state: AttendanceState
  flagReason: FlagReason | null
  distanceM: number | null
  accuracyM: number | null
  checkedInAt: string | null
  method: CheckInMethod | null
  lastRefusal: { reason: RefusalReason; at: string } | null
  lockedUntil: string | null
  manualMark: ManualMarkView | null
}

/** `GET .../roster`, and the answer to an overturn or a manual mark. */
export type RosterView = {
  block: ClassBlockView
  serverTime: string
  venueSet: boolean
  learners: RosterRow[]
}

/** `GET .../code`: the current period's code and the next two. */
export type CodeView = {
  codes: { typed: string; qrSvg: string; startsInMs: number; endsInMs: number }[]
  checkInClosesAt: string
}

/**
 * `GET /me/classes`. `GET /me/classes/:enrollmentId` answers `LearnerClassPage`
 * (`contracts/class-materials.ts`), which is this type and more.
 */
export type LearnerClass = {
  enrollmentId: string
  class: {
    id: string
    name: string
    thumbnailUrl: string | null
    delivery: ClassDelivery
    venueAddress: string | null
    timeZone: string
  }
  blocks: {
    id: string
    name: string | null
    startsAt: string
    endsAt: string
    checkInOpen: boolean
    state: AttendanceState
    flagReason: FlagReason | null
    manualMark: ManualMarkView | null
    overturn: { reasonCode: OverturnReasonCode; at: string } | null
  }[]
  /** The seat: withdrawing, a move or a changed class, its refund, and marks still open. */
  seat: LearnerSeat
}

/** `GET /me/classes/blocks/:blockId`. */
export type CheckInContext = {
  blockId: string
  /** The learner's class enrollment, for the link back to their class screen. */
  enrollmentId: string
  className: string
  sessionName: string | null
  startsAt: string
  endsAt: string
  timeZone: string
  asksLocation: boolean
  checkInOpensAt: string
  checkInClosesAt: string
  state: AttendanceState
}

/** `POST /me/classes/blocks/:blockId/check-in`. */
export type CheckInResult = {
  state: AttendanceState
  flagReason: FlagReason | null
  checkedInAt: string | null
}

/** `GET classes/:id/disputes`, and the answer to a decision. */
export type DisputeView = {
  disputeEventId: string
  markEventId: string
  blockId: string
  learnerName: string
  markReasonCode: ManualMarkReasonCode
  markReason: string | null
  markedByName: string
  markedAt: string
  disputeReason: string
  disputedAt: string
  decision: {
    decision: DisputeDecision
    reason: string
    decidedByName: string
    decidedAt: string
  } | null
}

type ProfileRef = { profile: { id: string; displayName: string } }

/** `GET /support/classes`. */
export type SupportClassSummary = ClassSummary & ProfileRef
/** `GET /support/classes/:id`. */
export type SupportClass = ClassDetail & ProfileRef

/** `GET /support/classes/:id/blocks/:blockId`. */
export type SupportClassBlock = {
  class: SupportClass
  block: ClassBlockView
  /** Refused attempts per reason over the last 15 minutes. */
  attemptsByReason: Record<RefusalReason, number>
  learners: (RosterRow & {
    /** The reading; `'erased'` when the check-in has an accuracy but no location row; null when no reading was sent. */
    coordinates: { lat: number; lng: number } | 'erased' | null
    events: {
      type: AttendanceEventType
      at: string
      actorName: string
      reasonCode: string | null
      reason: string | null
      /** For a `dispute_decision`: `upheld` or `voided`; otherwise null. */
      decision: string | null
    }[]
  })[]
}

/** The answer to an erasure: how many location rows were deleted. */
export type EraseCoordinatesResult = { erased: number }

/** `GET /support/features`. */
export type SupportFeatures = { classes: boolean }
