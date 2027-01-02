import type { MemberAccess, MemberAccessView, MembershipRole } from '@elevate/core'
import { type InvitedAccess, schema as s } from '@elevate/db'
import { and, eq, inArray } from 'drizzle-orm'
import type { Deps } from '../deps'
import type { ProfileActor } from '../middleware/auth'
import { dropDraftLocks } from './draft-lock.service'

/**
 * Which courses and classes someone in an organisation was given (ADR 029). This is the only file
 * that writes `member_courses`, `member_classes` and the two `all…` switches of a membership
 * (`apps/api/test/access.test.ts`). What a request may reach because of them is `lib/access.ts`.
 */

type Db = Deps['db']
type Tx = Pick<Db, 'query' | 'select' | 'insert' | 'update' | 'delete'>

const NOTHING: InvitedAccess = {
  allCourses: false,
  allClasses: false,
  courseGroupIds: [],
  classIds: [],
}

/**
 * What is kept for a role. A superadmin has everything without being given it, and a standard member
 * has the classes they teach and no others.
 */
export function accessFor(role: MembershipRole, access: Partial<MemberAccess> = {}): InvitedAccess {
  if (role === 'superadmin') return NOTHING
  const { allCourses = false, allClasses = false, courseGroupIds = [], classIds = [] } = access
  return {
    allCourses,
    allClasses: role === 'admin' && allClasses,
    courseGroupIds: allCourses ? [] : [...new Set(courseGroupIds)],
    classIds: role !== 'admin' || allClasses ? [] : [...new Set(classIds)],
  }
}

/** The names of the organisation's courses and classes, by the ID that they are given by. */
export async function namesOf(
  db: Tx,
  profileId: string,
  given: readonly Pick<InvitedAccess, 'courseGroupIds' | 'classIds'>[],
): Promise<{ courses: Map<string, string>; classes: Map<string, string> }> {
  const groupIds = [...new Set(given.flatMap((access) => access.courseGroupIds))]
  const classIds = [...new Set(given.flatMap((access) => access.classIds))]
  const courses = groupIds.length
    ? await db.query.courses.findMany({
        where: { profileId, versionGroupId: { in: groupIds } },
        columns: { versionGroupId: true, title: true, publishedAt: true },
        orderBy: { major: 'asc' },
      })
    : []
  const classes = classIds.length
    ? await db.query.classes.findMany({
        where: { profileId, id: { in: classIds } },
        columns: { id: true, name: true },
      })
    : []
  const titles = new Map<string, string>()
  // The newest version that was published names the course, or else the only one there is.
  for (const { versionGroupId, title, publishedAt } of courses)
    if (publishedAt || !titles.has(versionGroupId)) titles.set(versionGroupId, title)
  return { courses: titles, classes: new Map(classes.map((c) => [c.id, c.name])) }
}

/** The access as it is shown, without what has gone since. */
export function accessView(
  access: InvitedAccess,
  names: Awaited<ReturnType<typeof namesOf>>,
): MemberAccessView {
  const pick = (ids: string[], of: Map<string, string>) =>
    ids
      .flatMap((id) => {
        const name = of.get(id)
        return name === undefined ? [] : [{ id, name }]
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  return {
    allCourses: access.allCourses,
    allClasses: access.allClasses,
    courses: pick(access.courseGroupIds, names.courses).map(({ id, name }) => ({
      versionGroupId: id,
      title: name,
    })),
    classes: pick(access.classIds, names.classes).map(({ id, name }) => ({ classId: id, name })),
  }
}

/** Gives a member exactly this, and ends their editing of any course that is not in it. */
export async function setAccess(
  tx: Tx,
  profileId: string,
  userId: string,
  role: MembershipRole,
  wanted: InvitedAccess,
): Promise<void> {
  const access = accessFor(role, wanted)
  const names = await namesOf(tx, profileId, [access])
  await tx
    .update(s.profileMemberships)
    .set({ allCourses: access.allCourses, allClasses: access.allClasses })
    .where(
      and(eq(s.profileMemberships.profileId, profileId), eq(s.profileMemberships.userId, userId)),
    )
  await tx
    .delete(s.memberCourses)
    .where(and(eq(s.memberCourses.profileId, profileId), eq(s.memberCourses.userId, userId)))
  await tx
    .delete(s.memberClasses)
    .where(and(eq(s.memberClasses.profileId, profileId), eq(s.memberClasses.userId, userId)))
  // Only what the organisation still has: a course may have been deleted since the invitation.
  const groups = [...names.courses.keys()]
  const classes = [...names.classes.keys()]
  if (groups.length)
    await tx
      .insert(s.memberCourses)
      .values(groups.map((versionGroupId) => ({ profileId, userId, versionGroupId })))
  if (classes.length)
    await tx
      .insert(s.memberClasses)
      .values(classes.map((classId) => ({ profileId, userId, classId })))
  if (role !== 'superadmin' && !access.allCourses)
    await dropDraftLocks(tx, profileId, userId, groups)
}

/** Gives a course to these members of the organisation, or takes it from them. */
export async function setCourseFor(
  tx: Tx,
  profileId: string,
  versionGroupId: string,
  userIds: readonly string[],
  given: boolean,
): Promise<void> {
  if (userIds.length === 0) return
  if (given) {
    await tx
      .insert(s.memberCourses)
      .values(userIds.map((userId) => ({ profileId, userId, versionGroupId })))
      .onConflictDoNothing()
    return
  }
  await tx
    .delete(s.memberCourses)
    .where(
      and(
        eq(s.memberCourses.profileId, profileId),
        eq(s.memberCourses.versionGroupId, versionGroupId),
        inArray(s.memberCourses.userId, [...userIds]),
      ),
    )
  for (const userId of userIds) {
    const left = await tx.query.memberCourses.findMany({
      where: { profileId, userId },
      columns: { versionGroupId: true },
    })
    await dropDraftLocks(
      tx,
      profileId,
      userId,
      left.map((row) => row.versionGroupId),
    )
  }
}

/** An admin who makes a course has it, without being given it. */
export async function giveMadeCourse(
  tx: Tx,
  actor: ProfileActor,
  versionGroupId: string,
): Promise<void> {
  if (actor.access.courses === 'all') return
  const { profileId, userId } = actor
  await tx.insert(s.memberCourses).values({ profileId, userId, versionGroupId })
}

/** The same for a class. */
export async function giveMadeClass(tx: Tx, actor: ProfileActor, classId: string): Promise<void> {
  if (actor.access.classes === 'all') return
  const { profileId, userId } = actor
  await tx.insert(s.memberClasses).values({ profileId, userId, classId })
}

/** The last version of a course is gone, and nothing stands for a version group to cascade from. */
export async function forgetCourse(tx: Tx, versionGroupId: string): Promise<void> {
  await tx.delete(s.memberCourses).where(eq(s.memberCourses.versionGroupId, versionGroupId))
}
