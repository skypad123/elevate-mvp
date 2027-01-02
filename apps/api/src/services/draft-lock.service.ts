import { type DraftLockView, draftLockIsActive, takingDraftLock } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, inArray, notInArray } from 'drizzle-orm'
import { teachingName, teachingNameColumns } from '../lib/account-settings'
import { errors } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import type { DraftTx } from './course-drafts.service'

/**
 * The lock on a course's draft (ADR 022): one browser tab edits at a time, and its token comes with
 * every edit. Only `CoursesService` calls these functions, in a transaction that holds the course's
 * row, so a lock cannot change hands while an edit under it is being written. The last two are for
 * the members of an organisation, and only ever end a lock.
 */

type Lock = typeof s.courseDraftLocks.$inferSelect
type Db = Pick<DraftTx, 'query'>

const find = async (db: Db, courseId: string): Promise<Lock | null> =>
  (await db.query.courseDraftLocks.findFirst({ where: { courseId } })) ?? null

const isHolder = (lock: Lock | null, actor: ProfileActor): lock is Lock =>
  lock !== null && lock.userId === actor.userId && lock.token === actor.draftLock

/** What an organisation calls someone who edits its course. Elevate's staff go without a name. */
export async function editorName(db: Db, profileId: string, userId: string): Promise<string> {
  const user = await db.query.users.findFirst({
    where: { id: userId },
    columns: teachingNameColumns,
  })
  const staff = await db.query.userRoles.findFirst({ where: { userId } })
  const belongs =
    !staff ||
    (await db.query.profiles.findFirst({
      where: { id: profileId, ownerUserId: userId },
      columns: { id: true },
    })) ||
    (await db.query.profileMemberships.findFirst({
      where: { profileId, userId },
      columns: { userId: true },
    }))
  return user && belongs ? teachingName(user) : 'Elevate Support'
}

/** What the organisation sees of who is editing. Elevate's own staff are not named to it. */
export async function draftLockView(
  db: Db,
  profileId: string,
  courseId: string,
  now: Date,
): Promise<DraftLockView | null> {
  const lock = await find(db, courseId)
  if (!draftLockIsActive(lock, now)) return null
  return {
    userId: lock.userId,
    name: await editorName(db, profileId, lock.userId),
    acquiredAt: lock.acquiredAt.toISOString(),
    lastSavedAt: lock.lastSavedAt?.toISOString() ?? null,
  }
}

/** The refusal of anything that needs the lock, naming whoever has it. */
async function locked(db: Db, actor: ProfileActor, courseId: string, now: Date) {
  const holder = await draftLockView(db, actor.profileId, courseId, now)
  const message = !holder
    ? 'Press "Start editing" before you change this course. If this page was open for a while, reload it first'
    : holder.userId === actor.userId
      ? 'You are editing this course in another tab'
      : `${holder.name} is editing this course`
  return errors.conflict('draft_locked', message, { holder: holder?.name ?? null })
}

/** Gives the lock to the actor and returns its new token, or refuses. */
export async function takeDraftLock(
  tx: DraftTx,
  actor: ProfileActor,
  courseId: string,
  options: { takeOverFrom: string | null; mayTakeOver: boolean; now: Date },
): Promise<string> {
  const { now } = options
  const lock = await find(tx, courseId)
  const outcome = takingDraftLock({
    lock,
    userId: actor.userId,
    takeOver: lock !== null && lock.userId === options.takeOverFrom,
    mayTakeOver: options.mayTakeOver,
    now,
  })
  if (outcome === 'held') throw await locked(tx, actor, courseId, now)
  const values = {
    userId: actor.userId,
    token: crypto.randomUUID() as string,
    acquiredAt: now,
    renewedAt: now,
    lastSavedAt: null,
  }
  await tx
    .insert(s.courseDraftLocks)
    .values({ courseId, ...values })
    .onConflictDoUpdate({ target: s.courseDraftLocks.courseId, set: values })
  if (outcome === 'take_over' && lock)
    await tx.insert(s.auditLog).values({
      actorId: actor.userId,
      action: 'course.lock_taken_over',
      entityType: 'course',
      entityId: courseId,
      profileId: actor.profileId,
      metadata: { from: lock.userId },
    })
  return values.token
}

/**
 * Refuses unless the request comes from the tab that holds the lock, and renews it. A lock that
 * has run out still counts while nobody else has taken it: a laptop that slept loses nothing.
 */
export async function useDraftLock(
  tx: DraftTx,
  actor: ProfileActor,
  courseId: string,
  now: Date,
  saved: boolean,
): Promise<void> {
  const lock = await find(tx, courseId)
  if (!isHolder(lock, actor)) throw await locked(tx, actor, courseId, now)
  await tx
    .update(s.courseDraftLocks)
    .set({ renewedAt: now, ...(saved ? { lastSavedAt: now } : {}) })
    .where(eq(s.courseDraftLocks.courseId, courseId))
}

/** Refuses while someone else is editing: for moving the whole course, which ends their draft. */
export async function assertNobodyElseEdits(
  tx: DraftTx,
  actor: ProfileActor,
  courseId: string,
  now: Date,
): Promise<void> {
  const lock = await find(tx, courseId)
  if (draftLockIsActive(lock, now) && lock.userId !== actor.userId)
    throw await locked(tx, actor, courseId, now)
}

/** Gives up the actor's lock. Someone else's, or none, is left as it is. */
export async function releaseDraftLock(
  tx: DraftTx,
  actor: ProfileActor,
  courseId: string,
): Promise<void> {
  if (!actor.draftLock) return
  await tx
    .delete(s.courseDraftLocks)
    .where(
      and(
        eq(s.courseDraftLocks.courseId, courseId),
        eq(s.courseDraftLocks.userId, actor.userId),
        eq(s.courseDraftLocks.token, actor.draftLock),
      ),
    )
}

/** Ends whatever lock there is: the course is no longer a draft. */
export async function clearDraftLock(tx: DraftTx, courseId: string): Promise<void> {
  await tx.delete(s.courseDraftLocks).where(eq(s.courseDraftLocks.courseId, courseId))
}

/**
 * Ends what someone is editing in an organisation but for these courses, when the others are taken
 * from them (ADR 029). Their next save is refused anyway; this lets the next person in at once.
 */
export async function dropDraftLocks(
  tx: Pick<DraftTx, 'select' | 'delete'>,
  profileId: string,
  userId: string,
  keptGroupIds: readonly string[] = [],
): Promise<void> {
  await tx.delete(s.courseDraftLocks).where(
    and(
      eq(s.courseDraftLocks.userId, userId),
      inArray(
        s.courseDraftLocks.courseId,
        tx
          .select({ id: s.courses.id })
          .from(s.courses)
          .where(
            and(
              eq(s.courses.profileId, profileId),
              notInArray(s.courses.versionGroupId, [...keptGroupIds]),
            ),
          ),
      ),
    ),
  )
}

/** The course that each person of an organisation is editing now, by user. */
export async function editingNow(
  db: Pick<DraftTx, 'select'>,
  profileId: string,
  now: Date,
): Promise<Map<string, { versionGroupId: string; title: string }>> {
  const rows = await db
    .select({
      lock: s.courseDraftLocks,
      versionGroupId: s.courses.versionGroupId,
      title: s.courses.title,
    })
    .from(s.courseDraftLocks)
    .innerJoin(s.courses, eq(s.courses.id, s.courseDraftLocks.courseId))
    .where(eq(s.courses.profileId, profileId))
    .orderBy(s.courseDraftLocks.renewedAt)
  return new Map(
    rows
      .filter(({ lock }) => draftLockIsActive(lock, now))
      .map(({ lock, versionGroupId, title }) => [lock.userId, { versionGroupId, title }]),
  )
}
