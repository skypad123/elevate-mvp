/**
 * Class templates (ADR 028): a class planned once and started many times. The request schemas the
 * API validates with, and the answers Teach types against. A template has no dates.
 *
 * Its material is answered as a `ClassPlanView`, a class's own shape, in which `classId` is the
 * template's ID and a `blockId` is the ID of one of its sessions; the writes to it take the same
 * bodies as a class's (`setPlanLessonsSchema`, `addClassFileSchema`, `updateClassFileSchema`).
 */
import { z } from 'zod'
import { MAX_BLOCKS } from '../domain/class-time'
import {
  type ClassCourseLink,
  type ClassCourseRef,
  type ClassDelivery,
  type ClassSummary,
  classAboutFields,
  classCourseIdsSchema,
  classDeliverySchema,
  sessionMinutesSchema,
  sessionNameSchema,
} from './classes'
import { uuidSchema } from './common'

// ── Requests ────────────────────────────────────────────────────────────────

/** One planned session. */
export const templateSessionInputSchema = z.object({
  name: sessionNameSchema.nullish(),
  durationMinutes: sessionMinutesSchema.nullish(),
})
export type TemplateSessionInput = z.infer<typeof templateSessionInputSchema>

const templateFields = {
  ...classAboutFields,
  seats: z.number().int().min(1).max(500),
  delivery: classDeliverySchema,
  /** Where it usually meets; an empty one clears it. */
  venueAddress: z.string().trim().max(300).nullish(),
  /** Who usually teaches it; null is nobody in particular. */
  instructorUserId: uuidSchema.nullish(),
}

/** `POST /teach/profiles/:profileId/class-templates`. */
export const createClassTemplateSchema = z.object({
  ...templateFields,
  courseIds: classCourseIdsSchema.default([]),
  sessions: z.array(templateSessionInputSchema).min(1).max(MAX_BLOCKS),
})
export type CreateClassTemplate = z.input<typeof createClassTemplateSchema>

/**
 * `PATCH .../class-templates/:id`. `sessions` is every session in its new order: one with an `id`
 * keeps its lessons and files, one without is new, and one left out is removed and what it held goes
 * to "before the class". On a session that is there already, a name or a length left out stays.
 */
export const updateClassTemplateSchema = z
  .object({
    ...templateFields,
    sessions: z
      .array(templateSessionInputSchema.extend({ id: uuidSchema.optional() }))
      .min(1)
      .max(MAX_BLOCKS),
    /** Takes the list of lessons that a newer version left out off the template. */
    missingSeen: z.literal(true),
  })
  .partial()
export type UpdateClassTemplate = z.infer<typeof updateClassTemplateSchema>

/** `POST /teach/profiles/:profileId/classes/:id/template`: saves a class as a new template. */
export const saveAsTemplateSchema = z.object({ name: classAboutFields.name })
export type SaveAsTemplate = z.infer<typeof saveAsTemplateSchema>

// ── Answers ─────────────────────────────────────────────────────────────────

export type TemplateSession = { id: string; name: string | null; durationMinutes: number | null }

/** `GET class-templates`. */
export type ClassTemplateSummary = {
  id: string
  name: string
  category: string
  thumbnailUrl: string | null
  priceCents: number
  seats: number
  courses: ClassCourseRef[]
  /** In order. */
  sessions: TemplateSession[]
  /** How many lessons and files it has. */
  lessons: number
  files: number
  /** How many lessons a newer version of a course left out, for someone to replace. */
  missing: number
  /** How many classes were started from it, and when the next of them starts. */
  classes: number
  nextStartsAt: string | null
  updatedAt: string
}

/** `GET class-templates/:id` and the answer to every write to it. */
export type ClassTemplateDetail = Omit<ClassTemplateSummary, 'courses' | 'classes'> & {
  description: string | null
  thumbnailMediaId: string | null
  delivery: ClassDelivery
  venueAddress: string | null
  /** Null when nobody usually teaches it, or whoever did has left the organisation. */
  instructor: { userId: string; displayName: string } | null
  courses: ClassCourseLink[]
  /** Lessons that were planned and that the course's newer version no longer has. */
  missingLessons: { title: string; courseTitle: string; sessionId: string | null }[]
  /** The classes started from it, the latest made first. Changing the template changes none. */
  classes: ClassSummary[]
}
