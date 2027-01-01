import type { Page, PersonDetail, PersonSummary, Role } from '@elevate/core'
import { schema as s } from '@elevate/db'
import {
  and,
  EmptyFilter,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  notExists,
  or,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { recordAudit } from './audit.service'
import { profileSummary } from './auth.service'

export type PeopleQuery = {
  q?: string
  role?: 'learner' | 'staff' | 'non_staff'
  cursor?: string
  limit: number
}

type ProfileColumns = Pick<typeof s.profiles.$inferSelect, 'id' | 'displayName' | 'status'>

type UserWithRelations = typeof s.users.$inferSelect & {
  roles: (typeof s.userRoles.$inferSelect)[]
  ownedProfiles: ProfileColumns[]
  memberships: Array<
    Pick<typeof s.profileMemberships.$inferSelect, 'role'> & { profile: ProfileColumns }
  >
}

const PROFILE_COLUMNS = { id: true, displayName: true, status: true } as const

/** The relations a person is listed with: staff roles, and every profile they own or are on. */
const PERSON_RELATIONS = {
  roles: true,
  ownedProfiles: { columns: PROFILE_COLUMNS, orderBy: { appliedAt: 'asc' } },
  memberships: {
    columns: { role: true },
    with: { profile: { columns: PROFILE_COLUMNS } },
    orderBy: { createdAt: 'asc' },
  },
} as const

const STAFF_ROLES = ['support_agent', 'super_admin'] as const

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify([createdAt.toISOString(), id])).toString('base64url')
}
function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const [iso, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as [
      string,
      string,
    ]
    const createdAt = new Date(iso)
    if (Number.isNaN(createdAt.getTime()) || typeof id !== 'string') return null
    return { createdAt, id }
  } catch {
    return null
  }
}

export function personSummary(user: UserWithRelations): PersonSummary {
  // Staff go by what they set in Support, which is apart from the rest of Elevate (ADR 020).
  const staff = user.roles.length > 0
  return {
    id: user.id,
    email: user.email,
    name: staff ? user.supportName : user.name,
    avatarUrl: staff ? user.supportAvatarUrl : user.avatarUrl,
    roles: user.roles.map((r) => r.role),
    createdAt: user.createdAt.toISOString(),
    // Owned profiles first, then the ones the person is a manager or writer of.
    profiles: [
      ...user.ownedProfiles.map((p) => profileSummary(p, 'owner')),
      ...user.memberships.map((m) => profileSummary(m.profile, m.role)),
    ],
  }
}

export class PeopleService {
  constructor(private readonly deps: Deps) {}

  async list(query: PeopleQuery): Promise<Page<PersonSummary>> {
    const { db } = this.deps
    const cursor = query.cursor ? decodeCursor(query.cursor) : null

    /**
     * The filters as SQL. `users` is the alias the relational query gives the table; the
     * subqueries have to refer to it, because `s.users` is not in scope inside that query.
     */
    const conditionsFor = (users: typeof s.users): SQL[] => {
      const conditions: SQL[] = []

      const ownsProfile = (extra?: SQL) =>
        db
          .select({ one: sql`1` })
          .from(s.profiles)
          .where(
            extra
              ? and(eq(s.profiles.ownerUserId, users.id), extra)
              : eq(s.profiles.ownerUserId, users.id),
          )
      const staffRole = db
        .select({ one: sql`1` })
        .from(s.userRoles)
        .where(and(eq(s.userRoles.userId, users.id), inArray(s.userRoles.role, [...STAFF_ROLES])))

      if (query.role === 'staff') conditions.push(exists(staffRole))
      if (query.role === 'learner' || query.role === 'non_staff')
        conditions.push(notExists(staffRole))
      // A learner owns no profile and is not staff.
      if (query.role === 'learner') conditions.push(notExists(ownsProfile()))
      if (query.q) {
        const like = `%${query.q.replace(/[%_]/g, '\\$&')}%`
        const nameMatch = exists(ownsProfile(ilike(s.profiles.displayName, like)))
        // A certificate or a class may show a name that is not the global one.
        const q = or(
          ilike(sql`${users.email}::text`, like),
          ilike(users.name, like),
          ilike(users.studentName, like),
          ilike(users.teachingName, like),
          ilike(users.supportName, like),
          nameMatch,
        )
        if (q) conditions.push(q)
      }
      if (cursor)
        conditions.push(
          sql`(${users.createdAt}, ${users.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`,
        )
      return conditions
    }

    const rows = await db.query.users.findMany({
      // No conditions means no filter; Drizzle wants that said with EmptyFilter, not undefined.
      where: { RAW: (users) => and(...conditionsFor(users)) ?? EmptyFilter },
      with: PERSON_RELATIONS,
      orderBy: { createdAt: 'desc', id: 'desc' },
      limit: query.limit + 1,
    })
    const items = rows.slice(0, query.limit).map(personSummary)
    const last = rows.length > query.limit ? rows[query.limit - 1] : null
    return { items, nextCursor: last ? encodeCursor(last.createdAt, last.id) : null }
  }

  async detail(userId: string): Promise<PersonDetail> {
    const { db } = this.deps
    const user = await db.query.users.findFirst({
      where: { id: userId },
      with: PERSON_RELATIONS,
    })
    if (!user) throw errors.notFound('Person')
    const [enrollments] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.enrollments)
      // Self-paced enrollments only, as this count has always meant.
      .where(
        and(
          eq(s.enrollments.userId, userId),
          inArray(s.enrollments.status, ['active']),
          isNull(s.enrollments.classId),
        ),
      )
    return {
      ...personSummary(user),
      stats: { enrollments: enrollments?.count ?? 0 },
    }
  }

  async setRole(
    actor: SessionUser,
    userId: string,
    role: Role,
    grant: boolean,
  ): Promise<PersonDetail> {
    const { db } = this.deps
    if (userId === actor.id && role === 'super_admin' && !grant)
      throw errors.badRequest('self_demotion', 'You cannot remove your own super admin role')
    const user = await db.query.users.findFirst({ where: { id: userId } })
    if (!user) throw errors.notFound('Person')
    if (grant) {
      await db
        .insert(s.userRoles)
        .values({ userId, role, grantedBy: actor.id })
        .onConflictDoNothing()
      // Someone new starts with the name and picture they have; from then on the two are apart.
      if (user.supportName === null)
        await db
          .update(s.users)
          .set({ supportName: user.name, supportAvatarUrl: user.avatarUrl })
          .where(eq(s.users.id, userId))
    } else
      await db
        .delete(s.userRoles)
        .where(and(eq(s.userRoles.userId, userId), eq(s.userRoles.role, role)))
    await recordAudit(this.deps, {
      actorId: actor.id,
      action: grant ? 'role.grant' : 'role.revoke',
      entityType: 'user',
      entityId: userId,
      metadata: { role },
    })
    return this.detail(userId)
  }
}
