import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  primaryKey,
  snakeCase,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { classTemplates } from './class-templates'
import { createdAt, id, ts, updatedAt } from './columns'
import { enrollments } from './commerce'
import { courses } from './courses'
import { attendanceEventTypeEnum, classDeliveryEnum, classStatusEnum } from './enums'
import { mediaAssets } from './media'
import { payoutRuns } from './payouts'
import { profiles } from './profiles'

/**
 * Something taught at fixed dates, with an instructor and a limited group of learners
 * (docs/designs/scheduled-classes-attendance.md). It stands on its own (ADR 027): its name,
 * description, picture, price and page are its own, and it links to no course, one or several
 * (`classCourses`). A learner in a class has a class enrollment: an `enrollments` row whose
 * `class_id` is this class, and whose `course_id` is empty.
 */
export const classes = snakeCase.table(
  'classes',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    /** Plain text, for the class's page on the course site. */
    description: text(),
    /** One of `COURSE_CATEGORIES`, as a course's is. */
    category: text().notNull(),
    thumbnailMediaId: uuid().references(() => mediaAssets.id, { onDelete: 'set null' }),
    /** What a seat costs. Classes are paid for, so publishing asks for a price. */
    priceCents: integer().notNull(),
    delivery: classDeliveryEnum().notNull(),
    /** Free text. Required for an in-person class before it is published. */
    venueAddress: text(),
    /** The venue position, set together from the instructor's device. */
    venueLat: doublePrecision(),
    venueLng: doublePrecision(),
    venueAccuracyM: doublePrecision(),
    venueSetAt: ts(),
    venueSetBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    venueRadiusM: integer().notNull().default(200),
    /** The owner, or a current member of the profile. */
    instructorUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    /** Stored now, enforced by Part 2. */
    seats: integer().notNull(),
    /** An IANA name. The API sets it; no request can. */
    timeZone: text().notNull().default('Asia/Singapore'),
    status: classStatusEnum().notNull().default('draft'),
    publishedAt: ts(),
    /**
     * Set while a published class takes no new learners. It is then off the course site, and its
     * status stays `published`: everything for the learners who have a seat goes on.
     */
    onHoldAt: ts(),
    onHoldBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** The template it was started from, for the template's list. Nothing else reads it (ADR 028). */
    templateId: uuid().references(() => classTemplates.id, { onDelete: 'set null' }),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Selling a class (docs/designs/scheduled-classes-selling.md).
    /** Set with the status `cancelled`. */
    cancelledAt: ts(),
    cancelledBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    cancelReason: text(),
    /** Set by the run that releases the class's money. `payouts.ts` imports this file. */
    releasedRunId: uuid().references((): AnyPgColumn => payoutRuns.id, { onDelete: 'restrict' }),
    releasedAt: ts(),
    /** `due` or `support`. */
    releaseReason: text(),
    /** Set by a run that finds the class due with no learner counted as attended. */
    reviewNeededAt: ts(),
    /** Set when a Support admin releases a class under review. */
    reviewClearedAt: ts(),
    reviewClearedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    reviewNote: text(),
  },
  (t) => [
    index().on(t.profileId, t.status),
    index().on(t.templateId),
    check('classes_price_cents_non_negative', sql`${t.priceCents} >= 0`),
  ],
)

/**
 * The courses a class is linked to (ADR 027). A link does two things: the course's lessons can go
 * into the class's sessions, and the class shows on that course's page. It is to a course row, so to
 * one major version, and stays with it when a newer one is published.
 */
export const classCourses = snakeCase.table(
  'class_courses',
  {
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    /** The order the courses are shown in. */
    position: integer().notNull().default(0),
    addedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.courseId] }), index().on(t.courseId)],
)

/**
 * One meeting of a class, which people read as a session. A draft's may have no date yet; a published
 * class's always has one (`ClassesService` checks it). Its times can change, and it can be removed, until it has a `check_in`
 * or `manual_mark` event; after that the API refuses the change. Part 3 adds refusals of its own
 * to a change of times (docs/designs/scheduled-classes-materials.md, S41 and S46). A plan row or a
 * class file that points at a block stays when the block is deleted: its `block_id` becomes null,
 * which is 'before the class'. `ClassesService.update` calls `ClassPlanService.moveBlockRows`
 * before it deletes a removed block, to count the rows for the audit entry and to place the moved
 * files (S42).
 */
export const classBlocks = snakeCase.table(
  'class_blocks',
  {
    id: id(),
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    /** Order within the class. */
    position: integer().notNull(),
    /** What it is called, such as "Centring". Without one it reads as "Session 1". */
    name: text(),
    /** How long it is planned to be: the end time follows it when a start is typed. */
    durationMinutes: integer(),
    startsAt: ts(),
    endsAt: ts(),
    /** 32 random bytes as base64url text; the rotating code is an HMAC with it. Never sent. */
    codeSecret: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex().on(t.classId, t.position),
    check('class_blocks_ends_after_starts', sql`${t.endsAt} > ${t.startsAt}`),
    check(
      'class_blocks_both_times_or_neither',
      sql`(${t.startsAt} is null) = (${t.endsAt} is null)`,
    ),
    check('class_blocks_duration_positive', sql`${t.durationMinutes} > 0`),
  ],
)

/**
 * The attendance record: every refused attempt, check-in, overturn, manual mark, dispute and
 * decision. Rows are only inserted, and only by `AttendanceService`; the API's database user
 * holds no update, delete or truncate on this table (see `../roles.ts`). The state of a learner
 * in a block is worked out from these rows by `attendanceState` in `@elevate/core`.
 */
export const attendanceEvents = snakeCase.table(
  'attendance_events',
  {
    id: id(),
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    blockId: uuid()
      .notNull()
      .references(() => classBlocks.id, { onDelete: 'restrict' }),
    // `commerce.ts` imports this file for `enrollments.class_id`, hence the typed callback.
    enrollmentId: uuid()
      .notNull()
      .references((): AnyPgColumn => enrollments.id, { onDelete: 'restrict' }),
    /** Copied from the enrollment when the row is written. */
    learnerUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    type: attendanceEventTypeEnum().notNull(),
    actorUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    /** `learner`, `owner`, `manager` or `writer`, as it was at that moment. */
    actorRole: text().notNull(),
    /** `qr_link` or `typed_code`, for attempts and check-ins. */
    method: text(),
    /** For `attempt_refused`. */
    refusalReason: text(),
    locationStatus: text(),
    accuracyM: doublePrecision(),
    distanceM: doublePrecision(),
    /** A copy of the venue as it was at that moment. */
    venueLat: doublePrecision(),
    venueLng: doublePrecision(),
    venueAccuracyM: doublePrecision(),
    venueRadiusM: integer(),
    /** The code period that matched. */
    codePeriod: bigint({ mode: 'number' }),
    /** The device's clock, as evidence only. */
    clientTime: ts(),
    platform: text(),
    appVersion: text(),
    /** A fixed reason for an overturn or manual mark, so the learner app can word it. */
    reasonCode: text(),
    /** The typed note. */
    reason: text(),
    /** For a manual mark: the type of document checked. Not its number. */
    idDocumentType: text(),
    /** For `dispute_decision`: `upheld` or `voided`. */
    decision: text(),
    /** An overturn points at a check-in, a dispute at a manual mark, a decision at a dispute. */
    refersToEventId: uuid().references((): AnyPgColumn => attendanceEvents.id, {
      onDelete: 'restrict',
    }),
    /** The API request that wrote the row. */
    requestId: text().notNull(),
    /** Set by the service from the API's clock, so no database default. */
    createdAt: ts().notNull(),
  },
  (t) => [
    index().on(t.blockId, t.enrollmentId, t.createdAt),
    index().on(t.classId, t.createdAt),
    uniqueIndex('attendance_events_one_check_in')
      .on(t.blockId, t.enrollmentId)
      .where(sql`${t.type} = 'check_in'`),
    uniqueIndex('attendance_events_one_per_referred_event')
      .on(t.refersToEventId, t.type)
      .where(sql`${t.refersToEventId} is not null`),
  ],
)

/**
 * The coordinates of a reading, kept apart from the event so they can be erased. Deleting a row
 * leaves the event, with its distance, accuracy and status, untouched.
 */
export const attendanceEventLocations = snakeCase.table('attendance_event_locations', {
  eventId: uuid()
    .primaryKey()
    .references(() => attendanceEvents.id, { onDelete: 'restrict' }),
  lat: doublePrecision().notNull(),
  lng: doublePrecision().notNull(),
  createdAt: createdAt(),
})
