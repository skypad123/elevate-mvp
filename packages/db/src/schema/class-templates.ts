import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  jsonb,
  primaryKey,
  snakeCase,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, updatedAt } from './columns'
import { courses, lessons } from './courses'
import { classDeliveryEnum } from './enums'
import { mediaAssets } from './media'
import { profiles } from './profiles'

/**
 * Class templates (ADR 028): a class planned once, with no dates, that a class is started from.
 * `ClassTemplatesService` is the one writer of every table here. A class made from a template is a
 * copy: nothing about it is read from the template again, so these rows can change or go without it.
 */
export const classTemplates = snakeCase.table(
  'class_templates',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    description: text(),
    /** One of `COURSE_CATEGORIES`. */
    category: text().notNull(),
    thumbnailMediaId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    priceCents: integer().notNull(),
    seats: integer().notNull(),
    delivery: classDeliveryEnum().notNull(),
    /** Where it usually meets. */
    venueAddress: text(),
    /** Who usually teaches it, if anyone is named. */
    instructorUserId: uuid().references(() => users.id, { onDelete: 'set null' }),
    /**
     * Lessons the template had that a newer major version of their course no longer has, for its
     * owner to replace. `sessionId` is where each was; null is "before the class".
     */
    missingLessons: jsonb()
      .$type<{ title: string; courseTitle: string; sessionId: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.profileId),
    check('class_templates_price_cents_non_negative', sql`${t.priceCents} >= 0`),
  ],
)

/** One planned session: its place, its name and how long it is. Never a date. */
export const classTemplateSessions = snakeCase.table(
  'class_template_sessions',
  {
    id: id(),
    templateId: uuid()
      .notNull()
      .references(() => classTemplates.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    name: text(),
    durationMinutes: integer(),
  },
  (t) => [
    uniqueIndex().on(t.templateId, t.position),
    check('class_template_sessions_duration_positive', sql`${t.durationMinutes} > 0`),
  ],
)

/** The courses that a class made from the template starts linked to. */
export const classTemplateCourses = snakeCase.table(
  'class_template_courses',
  {
    templateId: uuid()
      .notNull()
      .references(() => classTemplates.id, { onDelete: 'cascade' }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    position: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.templateId, t.courseId] }), index().on(t.courseId)],
)

/** Which lessons go with which session. A null `sessionId` is "before the class". */
export const classTemplateLessons = snakeCase.table(
  'class_template_lessons',
  {
    templateId: uuid()
      .notNull()
      .references(() => classTemplates.id, { onDelete: 'cascade' }),
    lessonId: uuid()
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    sessionId: uuid().references(() => classTemplateSessions.id, { onDelete: 'set null' }),
  },
  (t) => [
    primaryKey({ columns: [t.templateId, t.lessonId] }),
    index().on(t.sessionId),
    index().on(t.lessonId),
  ],
)

/** A file that goes with a session. The file is the organisation's: a class made from it shares it. */
export const classTemplateFiles = snakeCase.table(
  'class_template_files',
  {
    id: id(),
    templateId: uuid()
      .notNull()
      .references(() => classTemplates.id, { onDelete: 'cascade' }),
    sessionId: uuid().references(() => classTemplateSessions.id, { onDelete: 'set null' }),
    mediaAssetId: uuid()
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),
    title: text().notNull(),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.templateId, t.mediaAssetId), index().on(t.mediaAssetId)],
)
