import type { ClassCourseRef, CourseStatus } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { hasCourse } from '../lib/access'
import { errors, HttpError } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { groupsWithVersions } from './course-versions'

/**
 * The courses a class is linked to (ADR 027): none, one or several. A link is to a course row, so to
 * one major version, and a class never links two versions of one course. What a link gives is in
 * `ClassPlanService` (its lessons can go into the sessions) and `CatalogService` (the class shows on
 * the course's page). Nothing else about a class depends on a course: not its price, not its sale.
 */

export type LinkedCourse = {
  id: string
  title: string
  slug: string
  status: CourseStatus
  major: number
  versionGroupId: string
}

/** The linked courses of each class, in the order they are shown. Every class has an entry. */
export async function linkedCourses(
  db: Deps['db'],
  classIds: readonly string[],
): Promise<Map<string, LinkedCourse[]>> {
  const out = new Map<string, LinkedCourse[]>(classIds.map((id) => [id, []]))
  if (classIds.length === 0) return out
  const rows = await db
    .select({
      classId: s.classCourses.classId,
      id: s.courses.id,
      title: s.courses.title,
      slug: s.courses.slug,
      status: s.courses.status,
      major: s.courses.major,
      versionGroupId: s.courses.versionGroupId,
    })
    .from(s.classCourses)
    .innerJoin(s.courses, eq(s.courses.id, s.classCourses.courseId))
    .where(inArray(s.classCourses.classId, [...classIds]))
    .orderBy(asc(s.classCourses.position), asc(s.classCourses.createdAt), asc(s.courses.title))
  for (const { classId, ...course } of rows) out.get(classId)?.push(course)
  return out
}

/** The same as Teach and Support read them, with the version named where a course has several. */
export const courseRefs = async (
  db: Deps['db'],
  classIds: readonly string[],
): Promise<Map<string, ClassCourseRef[]>> => asRefs(db, await linkedCourses(db, classIds))

/** Names the version of each linked course that has several; the links are of classes or templates. */
export async function asRefs(
  db: Deps['db'],
  linked: ReadonlyMap<string, LinkedCourse[]>,
): Promise<Map<string, ClassCourseRef[]>> {
  const several = await groupsWithVersions(
    db,
    [...linked.values()].flat().map((course) => course.versionGroupId),
  )
  return new Map(
    [...linked].map(([classId, courses]) => [
      classId,
      courses.map(({ versionGroupId, major, ...course }) => ({
        ...course,
        major: several.has(versionGroupId) ? major : null,
      })),
    ]),
  )
}

/**
 * The linked courses whose pages a visitor can open: those on sale. The link to one that is on hold
 * or archived is left out until it is back, and the class goes on (ADR 027).
 */
export function openCourses(
  courses: readonly LinkedCourse[],
): { id: string; slug: string; title: string }[] {
  return courses
    .filter((course) => course.status === 'live')
    .map(({ id, slug, title }) => ({ id, slug, title }))
}

/**
 * Refuses courses that cannot be linked together to a class or a class template: another profile's,
 * one that was never published, one that is archived or replaced, and two versions of one course.
 * One that is linked already (`kept`) stays whatever has become of it since, and whoever has it. Any
 * other has to be one that the actor was given, or come with the template they start from (`offered`).
 */
export async function assertLinkable(
  db: Deps['db'],
  actor: ProfileActor,
  courseIds: readonly string[],
  { kept = new Set(), offered = new Set() }: Partial<Record<'kept' | 'offered', Set<string>>> = {},
): Promise<void> {
  if (courseIds.length === 0) return
  const rows = await db
    .select({
      id: s.courses.id,
      title: s.courses.title,
      status: s.courses.status,
      versionGroupId: s.courses.versionGroupId,
    })
    .from(s.courses)
    .where(and(inArray(s.courses.id, [...courseIds]), eq(s.courses.profileId, actor.profileId)))
  const reached = rows.filter(
    (course) =>
      kept.has(course.id) || offered.has(course.id) || hasCourse(actor, course.versionGroupId),
  )
  if (reached.length !== courseIds.length) throw errors.notFound('Course')
  const refuse = (code: string, message: string, courseId: string) =>
    new HttpError(409, code, message, { courseId })
  for (const course of rows) {
    if (kept.has(course.id)) continue
    if (course.status === 'replaced')
      throw refuse(
        'course_replaced',
        `A newer version of "${course.title}" replaced this one. Link the newest version.`,
        course.id,
      )
    if (course.status === 'archived')
      throw refuse(
        'course_archived',
        `"${course.title}" is archived, so it cannot be linked.`,
        course.id,
      )
    if (course.status === 'draft')
      throw refuse(
        'course_not_published',
        `"${course.title}" has never been published, so it cannot be linked yet.`,
        course.id,
      )
  }
  const groups = new Set<string>()
  for (const course of rows) {
    if (groups.has(course.versionGroupId))
      throw refuse(
        'course_linked_twice',
        `Only one version of "${course.title}" can be linked.`,
        course.id,
      )
    groups.add(course.versionGroupId)
  }
}

/** What is in a class, counted when it is read. Only lessons that are live count. */
export type PlanCounts = {
  lessons: number
  files: number
  /** Of each linked course: its lessons, and how many of them are in the class. */
  byCourse: Map<string, { lessons: number; planned: number }>
}

/** The counts of each class. Every class has an entry. */
export async function planCounts(
  db: Deps['db'],
  classIds: readonly string[],
): Promise<Map<string, PlanCounts>> {
  const out = new Map<string, PlanCounts>(
    classIds.map((id) => [id, { lessons: 0, files: 0, byCourse: new Map() }]),
  )
  if (classIds.length === 0) return out
  const [courses, files] = await Promise.all([
    db
      .select({
        classId: s.classCourses.classId,
        courseId: s.classCourses.courseId,
        lessons: sql<number>`count(${s.liveLessons.id})::int`,
        planned: sql<number>`count(${s.classPlanLessons.lessonId})::int`,
      })
      .from(s.classCourses)
      .leftJoin(s.liveLessons, eq(s.liveLessons.courseId, s.classCourses.courseId))
      .leftJoin(
        s.classPlanLessons,
        and(
          eq(s.classPlanLessons.classId, s.classCourses.classId),
          eq(s.classPlanLessons.lessonId, s.liveLessons.id),
        ),
      )
      .where(inArray(s.classCourses.classId, [...classIds]))
      .groupBy(s.classCourses.classId, s.classCourses.courseId),
    db
      .select({ classId: s.classFiles.classId, count: sql<number>`count(*)::int` })
      .from(s.classFiles)
      .where(inArray(s.classFiles.classId, [...classIds]))
      .groupBy(s.classFiles.classId),
  ])
  for (const { classId, courseId, lessons, planned } of courses) {
    const counts = out.get(classId)
    if (!counts) continue
    counts.byCourse.set(courseId, { lessons, planned })
    counts.lessons += planned
  }
  for (const { classId, count } of files) {
    const counts = out.get(classId)
    if (counts) counts.files = count
  }
  return out
}
