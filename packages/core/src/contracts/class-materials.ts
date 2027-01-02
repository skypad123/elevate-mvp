/**
 * Class materials (docs/designs/scheduled-classes-materials.md): the request schemas the API
 * validates with, and the answers Teach and the learner app type against. Instants are ISO
 * strings.
 *
 * Only `JoiningDetailsView` and `LearnerClassPage.joining` carry a joining link.
 */
import { z } from 'zod'
import type {
  ClassCertificateNeed,
  ClassClosedReason,
  ClassUncountedReason,
} from '../domain/class-access'
import type { ClassCourseLink, ClassStatus, LearnerClass } from './classes'
import { uuidSchema } from './common'
import type { CertificateView, CourseProgressView, LessonProgressView } from './learning'

// ── Requests ────────────────────────────────────────────────────────────────

const fileTitleSchema = z.string().trim().min(1).max(120)

/**
 * `PUT /teach/profiles/:profileId/classes/:id/plan/lessons`. The list is the whole plan; a live
 * lesson left out of it is not in the class. `blockId` null is "before the class".
 */
export const setPlanLessonsSchema = z
  .object({
    lessons: z.array(z.object({ lessonId: uuidSchema, blockId: uuidSchema.nullable() })).max(500),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>()
    value.lessons.forEach((row, index) => {
      if (seen.has(row.lessonId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lessons', index, 'lessonId'],
          message: 'This lesson is listed twice',
        })
      }
      seen.add(row.lessonId)
    })
  })
export type SetPlanLessons = z.infer<typeof setPlanLessonsSchema>

/** `POST /teach/profiles/:profileId/classes/:id/files`. */
export const addClassFileSchema = z.object({
  mediaAssetId: uuidSchema,
  blockId: uuidSchema.nullable(),
  title: fileTitleSchema,
})
export type AddClassFile = z.infer<typeof addClassFileSchema>

/** `PATCH /teach/profiles/:profileId/classes/:id/files/:fileId`. At least one key is sent. */
export const updateClassFileSchema = z
  .object({
    title: fileTitleSchema.optional(),
    blockId: uuidSchema.nullable().optional(),
    /** The 0-based place among the other files of the target set; a value past the end means last. */
    position: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined || value.blockId !== undefined || value.position !== undefined,
    { path: [], message: 'Send at least one of title, blockId or position' },
  )
export type UpdateClassFile = z.infer<typeof updateClassFileSchema>

/**
 * `PUT /teach/profiles/:profileId/classes/:id/joining-details`. `url` is required on every save
 * (S34) and must start with `https://`, in any case. The start is tested on the string: the
 * package has no DOM types for the `URL` global. A missing or empty `note` is stored as null.
 */
export const setJoiningDetailsSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .url()
    .refine((value) => value.toLowerCase().startsWith('https://'), {
      message: 'The link must start with https://',
    }),
  note: z.string().trim().max(1000).optional(),
})
export type SetJoiningDetails = z.infer<typeof setJoiningDetailsSchema>

// `DELETE /teach/profiles/:profileId/classes/:id/files/:fileId` takes no body.

// ── Answers ─────────────────────────────────────────────────────────────────

/** Part of `ClassPlanView` (`GET .../plan`): a class file, as Teach shows it. */
export type ClassFileView = {
  id: string
  blockId: string | null
  title: string
  position: number
  mediaAssetId: string
  filename: string
  sizeBytes: number | null
  createdAt: string
}

/** A live lesson in `ClassPlanView` (`GET .../plan`). `position` is its place in its own course. */
export type ClassPlanLesson = { id: string; title: string; position: number; courseId: string }

/** Part of `ClassPlanView` (`GET .../plan`): one set, "before the class" or a block. */
export type ClassPlanSetView = {
  /** Null is "before the class". */
  blockId: string | null
  /** The session's own name, if it has one. */
  name: string | null
  /** Null for "before the class", and for a draft's session with no date yet. */
  startsAt: string | null
  /** Null when `startsAt` is. */
  endsAt: string | null
  /**
   * The open set of S3 and S40: "before the class" once the class has an active seat, or a block
   * whose start has passed. A lesson or file here can move only to another set whose `started`
   * is true.
   */
  started: boolean
  /** Live lessons, by course in the order of `ClassPlanView.courses`, then in course order. */
  lessons: ClassPlanLesson[]
  /** In position order. */
  files: ClassFileView[]
}

/** `GET .../plan`, and the answer to every plan or file write, as `{ plan }`. */
export type ClassPlanView = {
  classId: string
  /** The linked courses, in the order they are shown, with how much of each is in the plan. */
  courses: ClassCourseLink[]
  /**
   * "Before the class" first, then every block in position order, which is the order of
   * `ClassDetail.blocks`, and start order once every session has a date.
   */
  sets: ClassPlanSetView[]
  /** Live lessons of the linked courses with no plan row, in the same order. */
  unplannedLessons: ClassPlanLesson[]
  /** False for a cancelled class, where removing a file is still allowed (S4). */
  editable: boolean
  filesCount: number
  /** `MAX_CLASS_FILES`. */
  maxFiles: number
}

/**
 * `GET .../joining-details` answers `{ joining: JoiningDetailsView | null }`, null meaning no row;
 * `PUT .../joining-details` answers `{ joining: JoiningDetailsView }`.
 */
export type JoiningDetailsView = {
  url: string
  note: string | null
  updatedAt: string
  updatedByName: string | null
}

/**
 * Part of `LearnerClassPage` (`GET /me/classes/:enrollmentId`): a planned lesson through a seat.
 * `prerequisiteIds` and `blockedBy` are always `[]` (S2).
 */
export type LearnerClassLesson = LessonProgressView & {
  /** The linked course it comes from. */
  courseTitle: string
  open: boolean
  reason: ClassClosedReason | null
}

/** Part of `LearnerClassPage` (`GET /me/classes/:enrollmentId`): a class file through a seat. */
export type LearnerClassFile = {
  id: string
  title: string
  open: boolean
  reason: ClassClosedReason | null
}

/** Part of `LearnerClassPage` (`GET /me/classes/:enrollmentId`): one set of the class. */
export type LearnerClassSet = {
  /** Null is "before the class". */
  blockId: string | null
  open: boolean
  reason: ClassClosedReason | null
  /** By linked course, each in course order. */
  lessons: LearnerClassLesson[]
  /** Position order. */
  files: LearnerClassFile[]
}

/** Part of `LearnerClassPage` (`GET /me/classes/:enrollmentId`): the seat's certificate. */
export type LearnerClassCertificate = {
  /** Whatever the seat's state (S27). */
  issued: CertificateView | null
  needs: ClassCertificateNeed[]
  uncountedBlocks: { blockId: string; reason: ClassUncountedReason }[]
}

/** Part of `LearnerClassPage` (`GET /me/classes/:enrollmentId`): its `materials`. */
export type LearnerClassMaterials = {
  /** "Before the class" first, then every block by start. */
  sets: LearnerClassSet[]
  /** Over the planned live lessons (D2). */
  progress: CourseProgressView
  certificate: LearnerClassCertificate
}

/**
 * `GET /me/classes/:enrollmentId`, as `{ class }`. `materials` is always present; a seat that is
 * not active has every set closed with `seat_inactive`. `joining` is null unless the class is
 * remote and not cancelled, the seat is active and a row exists. The app works out a session's
 * number and an open mark's date from `blocks`; no field carries them. The lesson, progress and
 * quiz routes of a seat answer the self-paced types in the self-paced routes' shapes;
 * `GET .../certificate` answers `{ certificate: CertificateView }`.
 */
export type LearnerClassPage = LearnerClass & {
  /** The linked courses whose own pages can be opened now (ADR 027). */
  courses: { id: string; slug: string; title: string }[]
  classStatus: ClassStatus
  /**
   * Null when no name is set, and the app then shows "your instructor"; never the email address
   * (S35).
   */
  instructorName: string | null
  joining: { url: string; note: string | null } | null
  materials: LearnerClassMaterials
}

/** `GET /me/classes/:enrollmentId/files/:fileId`, as `{ download }`. */
export type ClassFileDownload = {
  url: string
  filename: string
  expiresAt: string
}
