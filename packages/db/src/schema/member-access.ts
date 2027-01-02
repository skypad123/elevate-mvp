import { foreignKey, index, primaryKey, snakeCase, uuid } from 'drizzle-orm/pg-core'
import { classes } from './classes'
import { profileMemberships } from './profiles'

/**
 * The courses and classes that someone in an organisation was given (ADR 029), beside
 * `profile_memberships`. Only `MemberAccessService` writes these tables, and only
 * `apps/api/src/lib/access.ts` turns them into what a request may reach. Rows go with the membership.
 */

/** A course, which means every version of it: there is no row that stands for a version group. */
export const memberCourses = snakeCase.table(
  'member_courses',
  {
    profileId: uuid().notNull(),
    userId: uuid().notNull(),
    versionGroupId: uuid().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.userId, t.versionGroupId] }),
    index().on(t.versionGroupId),
    foreignKey({
      name: 'member_courses_membership_fkey',
      columns: [t.profileId, t.userId],
      foreignColumns: [profileMemberships.profileId, profileMemberships.userId],
    }).onDelete('cascade'),
  ],
)

/** A class that an admin runs. Someone who only teaches it has no row: see `instructorUserId`. */
export const memberClasses = snakeCase.table(
  'member_classes',
  {
    profileId: uuid().notNull(),
    userId: uuid().notNull(),
    classId: uuid()
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.userId, t.classId] }),
    index().on(t.classId),
    foreignKey({
      name: 'member_classes_membership_fkey',
      columns: [t.profileId, t.userId],
      foreignColumns: [profileMemberships.profileId, profileMemberships.userId],
    }).onDelete('cascade'),
  ],
)
