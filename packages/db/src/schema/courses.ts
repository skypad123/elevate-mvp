import type { CourseChanges, CourseStatus, QuizQuestion, RichTextDoc } from '@elevate/core'
import { isNull, sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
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
import { createdAt, id, ts, updatedAt } from './columns'
import { artefactTypeEnum, changeSetStatusEnum, courseStatusEnum } from './enums'
import { mediaAssets } from './media'
import { profiles } from './profiles'

export const courses = snakeCase.table(
  'courses',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    title: text().notNull(),
    slug: text().notNull().unique(),
    summary: text(),
    descriptionJson: jsonb().$type<RichTextDoc>(),
    category: text().notNull(),
    thumbnailMediaId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    // The hover preview (docs/adr/011-course-preview-clips.md). The first three are the teacher's
    // setting: an empty video or start means the default. The last three are kept by
    // `CoursePreviewService` alone: the stored clip's key, and the video and start it was cut
    // from. A key with an empty source record is a clip that is hidden, its file still to delete.
    previewEnabled: boolean().notNull().default(true),
    previewMediaId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    previewStartSeconds: integer(),
    previewKey: text(),
    previewSourceMediaId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    previewSourceStartSeconds: integer(),
    priceCents: integer().notNull().default(0),
    currency: text().notNull().default('sgd'),
    /** ADR 021, ADR 025. The enum's other two values are from before ADR 017 and nothing writes them. */
    status: courseStatusEnum().$type<CourseStatus>().notNull().default('draft'),
    /** With `submittedAt`, `reviewedAt` and `reviewedBy`: kept from when Support reviewed courses. */
    rejectionReason: text(),
    /** Scheme fields exist from day one but stay null until SkillsFuture / Culture Pass work. */
    schemeStatus: text(),
    schemeType: text(),
    submittedAt: ts(),
    reviewedAt: ts(),
    reviewedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    publishedAt: ts(),
    /**
     * The version (ADR 023). Each major version is a course row of its own, with its own learners,
     * classes and payments; the rows of one course share `versionGroupId`. `minor` is that of the
     * last publication.
     */
    versionGroupId: uuid().notNull().defaultRandom(),
    major: integer().notNull().default(1),
    minor: integer().notNull().default(0),
    /** Denormalised for the "most enrolled" sort. */
    enrolCount: integer().notNull().default(0),
    /**
     * The last edit of the course's draft, and whose it was: Teach's dashboard shows each person the
     * draft they left off in. It means nothing once there is no draft. Null for one that was last
     * edited before this was kept.
     */
    draftEditedAt: ts(),
    draftEditedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.profileId),
    index().on(t.status, t.publishedAt),
    index().on(t.status, t.enrolCount),
    uniqueIndex('courses_one_of_each_major').on(t.versionGroupId, t.major),
    // Of the versions that were published, every one but the newest is replaced.
    uniqueIndex('courses_one_current_per_group')
      .on(t.versionGroupId)
      .where(sql`${t.publishedAt} is not null and ${t.status} <> 'replaced'`),
    uniqueIndex('courses_one_unpublished_per_group')
      .on(t.versionGroupId)
      .where(sql`${t.publishedAt} is null`),
    check('courses_price_cents_non_negative', sql`${t.priceCents} >= 0`),
    check(
      'courses_preview_start_seconds_non_negative',
      sql`${t.previewStartSeconds} is null or ${t.previewStartSeconds} >= 0`,
    ),
  ],
)

/**
 * One row for each publication of a course (ADR 023): a log, which names what changed and holds none
 * of the content. The API only adds to it.
 */
export const courseReleases = snakeCase.table(
  'course_releases',
  {
    id: id(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    major: integer().notNull(),
    minor: integer().notNull(),
    note: text(),
    /**
     * What it changed (ADR 025). Null for the first release of a major version, and for one from
     * before this was kept.
     */
    changes: jsonb().$type<CourseChanges>(),
    /** Null on a publication from before the log, and once the person is gone. */
    publishedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    publishedAt: ts().notNull(),
  },
  (t) => [uniqueIndex('course_releases_one_of_each_minor').on(t.courseId, t.minor)],
)

/** What the draft of a published course changes about the course itself. An absent field is as published. */
export type DraftDetails = Partial<{
  title: string
  summary: string | null
  descriptionJson: RichTextDoc | null
  category: string
  thumbnailMediaId: string | null
  priceCents: number
  previewEnabled: boolean
  previewMediaId: string | null
  previewStartSeconds: number | null
}>

/**
 * The draft copy of a course that was published before (ADR 021, ADR 023). The
 * course's lessons, artefacts, quizzes and prerequisite links then exist twice, as the published
 * rows that its learners keep, and as draft rows that carry this row's ID. Publishing applies the
 * drafts to the published rows and closes it. A course has at most one open copy, and one that
 * was never published has none.
 *
 * The table and its columns are named for what they held before: a writer's edits to a live course,
 * waiting for approval.
 */
export const courseChangeSets = snakeCase.table(
  'course_change_sets',
  {
    id: id(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    openedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    status: changeSetStatusEnum().notNull().default('open'),
    openedAt: createdAt(),
    /** The title, price and other details as the draft has them; the course row keeps the published ones. */
    details: jsonb().$type<DraftDetails>().notNull().default(sql`'{}'::jsonb`),
    // The next four are from before ADR 021 and nothing reads them.
    openedAtSnapshot: ts().notNull().defaultNow(),
    openedPrerequisites: jsonb().notNull().default(sql`'[]'::jsonb`),
    openedFingerprints: jsonb().notNull().default(sql`'{}'::jsonb`),
    resolutions: jsonb().notNull().default(sql`'[]'::jsonb`),
    decidedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    decidedAt: ts(),
  },
  (t) => [
    uniqueIndex('course_change_sets_one_open_per_course')
      .on(t.courseId)
      .where(sql`${t.status} = 'open'`),
    index().on(t.courseId),
  ],
)

/**
 * Who is editing a course's draft (ADR 022). One row per course, and none when nobody is. A row
 * that has not been renewed for too long holds nothing (`draftLockIsActive` in `packages/core`), so
 * nothing has to clear it.
 */
export const courseDraftLocks = snakeCase.table('course_draft_locks', {
  courseId: uuid()
    .primaryKey()
    .references(() => courses.id, { onDelete: 'cascade' }),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Known only to the browser tab that took the lock, and never shown to anyone else. */
  token: uuid().notNull(),
  acquiredAt: ts().notNull(),
  renewedAt: ts().notNull(),
  /** The last edit under this lock; null when there has been none. */
  lastSavedAt: ts(),
})

/**
 * The columns that make a row a draft. All four are empty on a published row.
 *
 * - `changeSetId`: the draft copy the row belongs to; the row goes when the copy does.
 * - `sourceId`: the published row it stands for. Null for one that was added to the draft, which
 *   keeps its own ID when it is published.
 * - `copiedFromLive`: it was copied from a published row.
 * - `removed`: from before ADR 021; nothing sets it.
 */
const draftColumns = (self: () => AnyPgColumn) => ({
  changeSetId: uuid().references(() => courseChangeSets.id, { onDelete: 'cascade' }),
  sourceId: uuid().references(self, { onDelete: 'set null' }),
  removed: boolean().notNull().default(false),
  copiedFromLive: boolean().notNull().default(false),
})

/** A published row carries no draft fields. */
const liveRowIsClean = (t: {
  changeSetId: AnyPgColumn
  sourceId: AnyPgColumn
  removed: AnyPgColumn
  copiedFromLive: AnyPgColumn
}) =>
  sql`${t.changeSetId} is not null or (${t.sourceId} is null and not ${t.removed} and not ${t.copiedFromLive})`

export const lessons = snakeCase.table(
  'lessons',
  {
    id: id(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    summary: text(),
    position: integer().notNull().default(0),
    /**
     * The lesson this one was copied from when its course's next major version was started, so that
     * a class template can follow the course to it (ADR 028).
     */
    originId: uuid().references((): AnyPgColumn => lessons.id, { onDelete: 'set null' }),
    ...draftColumns((): AnyPgColumn => lessons.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.courseId, t.position),
    index().on(t.changeSetId),
    index().on(t.sourceId),
    index().on(t.originId),
    check('lessons_live_row_is_clean', liveRowIsClean(t)),
  ],
)

/**
 * Edge of the course DAG: `lessonId` requires `prerequisiteLessonId` to be completed first.
 * A draft link joins two draft lessons, so it never collides with a live link.
 */
export const lessonPrerequisites = snakeCase.table(
  'lesson_prerequisites',
  {
    lessonId: uuid()
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    prerequisiteLessonId: uuid()
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    changeSetId: uuid().references(() => courseChangeSets.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.prerequisiteLessonId] }),
    index().on(t.changeSetId),
    check('lesson_prerequisites_not_self', sql`${t.lessonId} <> ${t.prerequisiteLessonId}`),
  ],
)

export const artefacts = snakeCase.table(
  'artefacts',
  {
    id: id(),
    lessonId: uuid()
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    type: artefactTypeEnum().notNull(),
    title: text().notNull(),
    position: integer().notNull().default(0),
    /** video / audio */
    mediaAssetId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    /** text */
    contentJson: jsonb().$type<RichTextDoc>(),
    durationSeconds: integer(),
    ...draftColumns((): AnyPgColumn => artefacts.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.lessonId, t.position),
    index().on(t.changeSetId),
    index().on(t.sourceId),
    check('artefacts_live_row_is_clean', liveRowIsClean(t)),
  ],
)

export const quizzes = snakeCase.table(
  'quizzes',
  {
    id: id(),
    artefactId: uuid()
      .notNull()
      .unique()
      .references(() => artefacts.id, { onDelete: 'cascade' }),
    passMarkPercent: integer().notNull().default(70),
    maxAttempts: integer().notNull().default(1),
    timeLimitMinutes: integer(),
    questionsJson: jsonb().$type<QuizQuestion[]>().notNull().default(sql`'[]'::jsonb`),
    ...draftColumns((): AnyPgColumn => quizzes.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.changeSetId),
    index().on(t.sourceId),
    check('quizzes_live_row_is_clean', liveRowIsClean(t)),
  ],
)

// ── What learners read ───────────────────────────────────────────────────────
//
// Each view is its table without the draft rows. Learner-facing code reads course content only
// through these (see `learner-relations.ts`), so the draft of a published course cannot reach a learner.

export const liveLessons = snakeCase
  .view('live_lessons')
  .as((qb) => qb.select().from(lessons).where(isNull(lessons.changeSetId)))

export const liveArtefacts = snakeCase
  .view('live_artefacts')
  .as((qb) => qb.select().from(artefacts).where(isNull(artefacts.changeSetId)))

export const liveQuizzes = snakeCase
  .view('live_quizzes')
  .as((qb) => qb.select().from(quizzes).where(isNull(quizzes.changeSetId)))

export const liveLessonPrerequisites = snakeCase
  .view('live_lesson_prerequisites')
  .as((qb) => qb.select().from(lessonPrerequisites).where(isNull(lessonPrerequisites.changeSetId)))
