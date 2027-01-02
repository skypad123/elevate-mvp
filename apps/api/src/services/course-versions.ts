import type { CourseVersionView } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, exists, inArray, type SQL, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Deps } from '../deps'
import { teachingNameOnly } from '../lib/account-settings'

/**
 * The major versions of one course (ADR 023) are course records with the same `version_group_id`.
 * A learner has one of them, and everything they have points at it. What belongs to the course as a
 * whole, such as its address and the number of its learners, asks here.
 */

/** How many learners each course has, all its versions together, by `version_group_id`. */
export async function enrolCounts(
  db: Deps['db'],
  groupIds: string[],
): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const rows = await db
    .select({ id: s.courses.versionGroupId, count: sql<number>`sum(${s.courses.enrolCount})::int` })
    .from(s.courses)
    .where(inArray(s.courses.versionGroupId, groupIds))
    .groupBy(s.courses.versionGroupId)
  return new Map(rows.map((r) => [r.id, r.count]))
}

/** The same number for one row of a query, to sort by. */
export const enrolCountOf = (groupId: typeof s.courses.versionGroupId): SQL =>
  sql`(select sum(v.enrol_count) from ${s.courses} v where v.version_group_id = ${groupId})`

/** The IDs of every version of the course that `courseId` is a version of. */
export async function versionIds(db: Deps['db'], courseId: string): Promise<string[]> {
  const one = alias(s.courses, 'one')
  const rows = await db
    .select({ id: s.courses.id })
    .from(s.courses)
    .where(
      exists(
        db
          .select({ id: one.id })
          .from(one)
          .where(and(eq(one.id, courseId), eq(one.versionGroupId, s.courses.versionGroupId))),
      ),
    )
  return rows.map((r) => r.id)
}

/** Those of the groups that have more than one major version, so that a course's version is named. */
export async function groupsWithVersions(
  db: Deps['db'],
  groupIds: readonly string[],
): Promise<Set<string>> {
  if (groupIds.length === 0) return new Set()
  const rows = await db
    .select({ id: s.courses.versionGroupId })
    .from(s.courses)
    .where(inArray(s.courses.versionGroupId, [...new Set(groupIds)]))
    .groupBy(s.courses.versionGroupId)
    .having(sql`count(*) > 1`)
  return new Set(rows.map((r) => r.id))
}

/** Every version with its log, newest first. */
export async function versionsView(db: Deps['db'], groupId: string): Promise<CourseVersionView[]> {
  const rows = await db.query.courses.findMany({
    where: { versionGroupId: groupId },
    orderBy: { major: 'desc' },
    with: {
      releases: { orderBy: { minor: 'desc' }, with: { publisher: true } },
      changeSets: { where: { status: 'open' }, columns: { id: true } },
    },
  })
  return rows.map((row) => {
    // What was published of the version before when the copy was made.
    const before = rows.find((r) => r.major < row.major)
    const source = before?.releases.find((r) => r.publishedAt <= row.createdAt)
    return {
      id: row.id,
      version: { major: row.major, minor: row.minor },
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      hasDraft: row.publishedAt !== null && row.changeSets.length > 0,
      enrolCount: row.enrolCount,
      copiedFrom: source ? { major: source.major, minor: source.minor } : null,
      releases: row.releases.map((r) => ({
        minor: r.minor,
        note: r.note,
        changes: r.changes,
        publishedAt: r.publishedAt.toISOString(),
        publishedBy: r.publisher ? teachingNameOnly(r.publisher) : null,
      })),
    }
  })
}
