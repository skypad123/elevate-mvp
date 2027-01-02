import { index, integer, primaryKey, snakeCase, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { classBlocks, classes } from './classes'
import { createdAt, id, updatedAt } from './columns'
import { lessons } from './courses'
import { mediaAssets } from './media'

/**
 * A class's materials (docs/designs/scheduled-classes-materials.md): its plan of lessons, its
 * files and its joining details. In the API, `ClassPlanService` is the one writer of
 * `class_plan_lessons` and `class_files`, and `ClassJoiningService` the one writer of
 * `class_joining_details`. The demo seed (`../seed/index.ts`) inserts plan rows for its own
 * class.
 */

/**
 * The plan: which lessons of its courses the class covers, and in which set. A lesson is in one
 * set at most. A null `blockId` means "before the class". No row means the lesson is not part of
 * the class. The database does not check that the lesson is live, that it belongs to a course the
 * class is linked to, or that the block belongs to the class; `ClassPlanService` does.
 */
export const classPlanLessons = snakeCase.table(
  'class_plan_lessons',
  {
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    /** A plan row goes with its lesson (D10). */
    lessonId: uuid()
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** Null is "before the class". A deleted block leaves the row here, in "before the class". */
    blockId: uuid().references(() => classBlocks.id, { onDelete: 'set null' }),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.lessonId] }),
    index().on(t.blockId),
    index().on(t.lessonId),
  ],
)

/**
 * A file on a class, in one set. An asset appears once per class. The limit of 50 files, the
 * `document` kind, the PDF check and the profile match are checked by the API (S8), not here.
 */
export const classFiles = snakeCase.table(
  'class_files',
  {
    id: id(),
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    /** Null is "before the class". A deleted block leaves the row here, in "before the class". */
    blockId: uuid().references(() => classBlocks.id, { onDelete: 'set null' }),
    mediaAssetId: uuid()
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),
    title: text().notNull(),
    /** Orders the files within one set. Not unique, so the service can renumber row by row. */
    position: integer().notNull().default(0),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex().on(t.classId, t.mediaAssetId),
    index().on(t.classId, t.blockId, t.position),
  ],
)

/**
 * A remote class's joining details. A table of its own so that a load of the class row never
 * holds the link; only `ClassJoiningService` names it. No row means "not provided yet" (S10).
 */
export const classJoiningDetails = snakeCase.table('class_joining_details', {
  classId: uuid()
    .primaryKey()
    .references(() => classes.id, { onDelete: 'cascade' }),
  url: text().notNull(),
  note: text(),
  updatedAt: updatedAt(),
  updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
})
