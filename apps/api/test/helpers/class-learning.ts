import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { DAY, HOUR } from './selling'
import type { TestApp } from './test-app'

/**
 * Fixtures for the class-learning suites (docs/designs/scheduled-classes-materials.md, Phases 4
 * and 5): a course whose quiz can be taken, a plan in a known shape, a seat, lessons complete
 * without the routes, a refunded seat, a cancelled class and an overturned check-in. Each takes
 * the `TestApp` first and writes straight to the database, as the helpers of `test-app.ts` do.
 */

let n = 0

/** Where a fixture lesson sits: "before the class", a block's index, or out of the plan. */
export type Place = 'before' | number | null

/**
 * Gives a fixture quiz one question and three attempts, and answers the passing answers.
 * `t.createCourse` makes its quiz with no questions, which `startQuizAttempt` refuses.
 */
export async function quizWithQuestion(
  t: TestApp,
  quizId: string,
): Promise<Record<string, string>> {
  await t.db
    .update(s.quizzes)
    .set({
      questionsJson: [
        {
          id: 'q1',
          prompt: 'Pick A',
          options: [
            { id: 'a', text: 'A', correct: true },
            { id: 'b', text: 'B', correct: false },
          ],
        },
      ],
      maxAttempts: 3,
    })
    .where(eq(s.quizzes.id, quizId))
  return { q1: 'a' }
}

/**
 * A class of its own: a payable profile, a live course of two lessons (`lessonA` with a text
 * artefact, `lessonB` with a quiz that can be taken), and a published class whose plan is
 * exactly `plan`. By default block 0 has started and block 1 starts tomorrow.
 */
export async function seatClass(
  t: TestApp,
  options: {
    plan: { a: Place; b: Place }
    blocks?: { startMs: number; endMs: number }[]
    delivery?: 'in_person' | 'remote'
    prerequisite?: boolean
  },
) {
  const ownerEmail = `owner-${++n}@example.com`
  const { profile } = await t.createProfile(ownerEmail, { payable: true })
  const course = await t.createCourse(profile.id, { status: 'live' })
  const answers = await quizWithQuestion(t, course.quizId)
  if (options.prerequisite) {
    await t.db
      .insert(s.lessonPrerequisites)
      .values({ lessonId: course.lessonB, prerequisiteLessonId: course.lessonA })
  }
  const blocks = options.blocks ?? [
    { startMs: -HOUR, endMs: HOUR },
    { startMs: DAY, endMs: DAY + 2 * HOUR },
  ]
  const { classId, blockIds } = await t.createClass(profile.id, course.courseId, {
    blocks,
    delivery: options.delivery,
    plan: false,
  })
  const place = (value: Place): string | null => {
    if (value === 'before' || value === null) return null
    const blockId = blockIds[value]
    if (!blockId) throw new Error(`no block ${value}`)
    return blockId
  }
  const rows: { lessonId: string; blockId: string | null }[] = []
  if (options.plan.a !== null)
    rows.push({ lessonId: course.lessonA, blockId: place(options.plan.a) })
  if (options.plan.b !== null)
    rows.push({ lessonId: course.lessonB, blockId: place(options.plan.b) })
  await t.planLessons(classId, rows)
  return { ownerEmail, profileId: profile.id, course, classId, blockIds, answers }
}

export type SeatClass = Awaited<ReturnType<typeof seatClass>>

/** An active seat in the class for a new learner, signed in. */
export async function learnerSeat(t: TestApp, classId: string) {
  const email = `seat-${++n}@example.com`
  const enrollment = await t.enrolInClass(email, classId)
  const { token } = await t.signIn(email)
  if (!token) throw new Error(`could not sign in ${email}`)
  return { email, userId: enrollment.userId, enrollmentId: enrollment.id, token }
}

export type LearnerSeat = Awaited<ReturnType<typeof learnerSeat>>

/**
 * One completed `artefact_progress` row for every live artefact of the lessons, by default every
 * live lesson of the enrollment's course. It sets no `completed_at` on the enrollment.
 */
export async function completeLessons(
  t: TestApp,
  enrollmentId: string,
  lessonIds?: string[],
): Promise<void> {
  const enrollment = await t.db.query.enrollments.findFirst({ where: { id: enrollmentId } })
  if (!enrollment) throw new Error(`no enrollment ${enrollmentId}`)
  const courseIds = enrollment.classId
    ? (await t.db.query.classCourses.findMany({ where: { classId: enrollment.classId } })).map(
        (link) => link.courseId,
      )
    : [enrollment.courseId as string]
  const ids =
    lessonIds ??
    (
      await t.db.query.lessons.findMany({
        where: { courseId: { in: courseIds }, changeSetId: { isNull: true } },
        columns: { id: true },
      })
    ).map((l) => l.id)
  if (ids.length === 0) return
  const artefacts = await t.db.query.artefacts.findMany({
    where: { lessonId: { in: ids }, changeSetId: { isNull: true } },
    columns: { id: true },
  })
  const now = t.now()
  for (const artefact of artefacts) {
    const values = { status: 'completed' as const, completedAt: now, updatedAt: now }
    await t.db
      .insert(s.artefactProgress)
      .values({ enrollmentId, artefactId: artefact.id, positionSeconds: 0, ...values })
      .onConflictDoUpdate({
        target: [s.artefactProgress.enrollmentId, s.artefactProgress.artefactId],
        set: values,
      })
  }
}

/** Sets the enrollment's status to `refunded`. */
export async function refundSeat(t: TestApp, enrollmentId: string): Promise<void> {
  await t.db
    .update(s.enrollments)
    .set({ status: 'refunded' })
    .where(eq(s.enrollments.id, enrollmentId))
}

/** Sets the class's status to `cancelled`, at the test clock. */
export async function cancelClass(t: TestApp, classId: string): Promise<void> {
  await t.db
    .update(s.classes)
    .set({ status: 'cancelled', cancelledAt: t.now() })
    .where(eq(s.classes.id, classId))
}

/**
 * Overturns a check-in that the `attendance` helper of `selling.ts` wrote, as the class profile's
 * owner. Core's `attendanceState` then reads the block as `overturned`.
 */
export async function overturn(t: TestApp, checkIn: typeof s.attendanceEvents.$inferSelect) {
  const found = await t.db.query.classes.findFirst({
    where: { id: checkIn.classId },
    with: { profile: { columns: { ownerUserId: true } } },
  })
  if (!found) throw new Error(`no class ${checkIn.classId}`)
  const [row] = await t.db
    .insert(s.attendanceEvents)
    .values({
      classId: checkIn.classId,
      blockId: checkIn.blockId,
      enrollmentId: checkIn.enrollmentId,
      learnerUserId: checkIn.learnerUserId,
      type: 'overturn',
      refersToEventId: checkIn.id,
      reasonCode: 'not_in_room',
      actorUserId: found.profile.ownerUserId,
      actorRole: 'owner',
      requestId: 'fixture',
      createdAt: t.now(),
    })
    .returning()
  if (!row) throw new Error('failed to write the overturn')
  return row
}

/** A learner class route of a seat. */
export const seatPath = (enrollmentId: string, rest = '') =>
  `/api/me/classes/${enrollmentId}${rest}`
