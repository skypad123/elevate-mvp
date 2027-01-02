import { schema as s } from '@elevate/db'
import { and, eq, inArray, or, type SQL } from 'drizzle-orm'
import type { ProfileActor } from '../middleware/auth'

/**
 * Which courses and classes of an organisation someone may reach (ADR 029). What they may do there
 * is `can` in `packages/core/src/domain/permissions.ts`; both have to allow a request.
 *
 * This file is the one place that turns an actor into a filter. Every lookup for Teach of a course,
 * a class, a payment for one or a file on one takes a filter from here in the same query, so what
 * someone was not given answers 404, as another organisation's does (`apps/api/test/access.test.ts`).
 */

/** IDs, or every one there is and every one to come. */
export type Reach = 'all' | ReadonlySet<string>

export type Access = {
  /** By `version_group_id`: a course with all its versions. */
  courses: Reach
  /** The classes the actor runs. One they only teach is not in it: see `openClasses`. */
  classes: Reach
}

export const EVERYTHING: Access = { courses: 'all', classes: 'all' }

type Who = Pick<ProfileActor, 'access' | 'profileId'>

const has = (reach: Reach, id: string) => reach === 'all' || reach.has(id)

export const hasCourse = (actor: Pick<ProfileActor, 'access'>, versionGroupId: string): boolean =>
  has(actor.access.courses, versionGroupId)

/** Whether the actor runs the class. Someone who only teaches it does not. */
export const runsClass = (actor: Pick<ProfileActor, 'access'>, classId: string): boolean =>
  has(actor.access.classes, classId)

/** The actor's courses, as a filter of `db.query.courses`. */
export function givenCourses({ access, profileId }: Who) {
  return access.courses === 'all'
    ? { profileId }
    : { profileId, versionGroupId: { in: [...access.courses] } }
}

/** The same, as a condition on `courses`. */
export function givenCoursesSql({ access, profileId }: Who): SQL {
  return and(
    eq(s.courses.profileId, profileId),
    access.courses === 'all' ? undefined : inArray(s.courses.versionGroupId, [...access.courses]),
  ) as SQL
}

/** The classes the actor runs, as a filter of `db.query.classes`. */
export function runClasses({ access, profileId }: Who) {
  return access.classes === 'all' ? { profileId } : { profileId, id: { in: [...access.classes] } }
}

/** The same, as a condition on `classes`. */
export function runClassesSql({ access, profileId }: Who): SQL {
  return and(
    eq(s.classes.profileId, profileId),
    access.classes === 'all' ? undefined : inArray(s.classes.id, [...access.classes]),
  ) as SQL
}

/** The ones the actor runs and the ones they teach: for what a class's instructor may read and do. */
export function openClasses({ access, profileId, userId }: Who & Pick<ProfileActor, 'userId'>) {
  return access.classes === 'all'
    ? { profileId }
    : { profileId, OR: [{ id: { in: [...access.classes] } }, { instructorUserId: userId }] }
}

/** The same, as a condition on `classes`. */
export function openClassesSql({
  access,
  profileId,
  userId,
}: Who & Pick<ProfileActor, 'userId'>): SQL {
  return and(
    eq(s.classes.profileId, profileId),
    access.classes === 'all'
      ? undefined
      : or(inArray(s.classes.id, [...access.classes]), eq(s.classes.instructorUserId, userId)),
  ) as SQL
}

/** The payments for the courses and classes the actor runs, as a filter of `db.query.payments`. */
export function givenPayments({ access: { courses, classes } }: Pick<ProfileActor, 'access'>) {
  return {
    OR: [
      courses === 'all'
        ? { courseId: { isNotNull: true as const } }
        : { course: { versionGroupId: { in: [...courses] } } },
      { classId: classes === 'all' ? { isNotNull: true as const } : { in: [...classes] } },
    ],
  }
}
