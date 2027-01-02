import type { QuizAnswers, QuizDefinition } from '@elevate/core'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  primaryKey,
  snakeCase,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
import { classes } from './classes'
import { createdAt, id, ts, updatedAt } from './columns'
import { enrollments } from './commerce'
import { artefacts, quizzes } from './courses'
import { progressStatusEnum } from './enums'

export const artefactProgress = snakeCase.table(
  'artefact_progress',
  {
    enrollmentId: uuid()
      .notNull()
      .references(() => enrollments.id, { onDelete: 'cascade' }),
    artefactId: uuid()
      .notNull()
      .references(() => artefacts.id, { onDelete: 'cascade' }),
    status: progressStatusEnum().notNull().default('not_started'),
    positionSeconds: integer().notNull().default(0),
    completedAt: ts(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.enrollmentId, t.artefactId] }),
    index().on(t.enrollmentId, t.updatedAt),
  ],
)

export const quizAttempts = snakeCase.table(
  'quiz_attempts',
  {
    id: id(),
    enrollmentId: uuid()
      .notNull()
      .references(() => enrollments.id, { onDelete: 'cascade' }),
    quizId: uuid()
      .notNull()
      .references(() => quizzes.id, { onDelete: 'cascade' }),
    /**
     * The quiz as it was when the attempt started, which it is answered and graded on (ADR 023).
     * Null on an attempt from before this was kept: that one uses the quiz as it is.
     */
    quizJson: jsonb().$type<QuizDefinition>(),
    answersJson: jsonb().$type<QuizAnswers>().notNull().default(sql`'{}'::jsonb`),
    scorePercent: integer(),
    passed: boolean(),
    startedAt: createdAt(),
    submittedAt: ts(),
    expiresAt: ts(),
  },
  (t) => [index().on(t.enrollmentId, t.quizId)],
)

export const certificates = snakeCase.table('certificates', {
  id: id(),
  enrollmentId: uuid()
    .notNull()
    .unique()
    .references(() => enrollments.id, { onDelete: 'cascade' }),
  /** Public, unguessable token used in /c/{token}. */
  token: text().notNull().unique(),
  pdfStorageKey: text(),
  learnerName: text().notNull(),
  courseTitle: text().notNull(),
  teacherName: text().notNull(),
  issuedAt: createdAt(),
  revokedAt: ts(),
  // `classId`, `className`, `classTimeZone` and `classSessions` are a snapshot of the class the
  // certificate was earned in (docs/designs/scheduled-classes-materials.md). They are set together
  // by `ClassCertificatesService.tryIssue`, or not at all, and are null on a self-paced
  // certificate.
  /** The class the certificate was earned in. Null on a self-paced certificate. */
  classId: uuid().references(() => classes.id, { onDelete: 'restrict' }),
  /** The class's name at issue. Null on a self-paced certificate. */
  className: text(),
  /** The class's IANA time zone at issue. Null on a self-paced certificate. */
  classTimeZone: text(),
  /**
   * The blocks the certificate was earned on, earliest first, each as `{ startsAt, endsAt }` ISO
   * strings, written once at issue (D13). A later change to the class's schedule does not change
   * it. Null on a self-paced certificate.
   */
  classSessions: jsonb().$type<{ startsAt: string; endsAt: string }[]>(),
  /** Claims the one email of a class certificate (S45). It stays null on every self-paced row. */
  emailedAt: ts(),
})
