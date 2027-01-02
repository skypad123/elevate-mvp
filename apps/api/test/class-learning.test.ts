import { ANALYTICS_EVENTS } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  cancelClass,
  completeLessons,
  type LearnerSeat,
  learnerSeat,
  overturn,
  refundSeat,
  type SeatClass,
  seatClass,
  seatPath,
} from './helpers/class-learning'
import { attendance, DAY } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Learning through a class seat (docs/designs/scheduled-classes-materials.md, "Learning through
 * a seat" and "The rule for open"): learner routes 2 to 5, the lesson, progress, attempt-start
 * and submit routes. Each case builds its own class and seats, with the default blocks (block 0
 * has started, block 1 starts tomorrow) unless it says otherwise. The check runs in four places
 * on the server, so each closed lesson is asked through all four routes.
 */
let t: TestApp

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

const MADE_UP = '00000000-0000-4000-8000-000000000000'
const YEAR = 365 * DAY

/** Reads a lesson through the seat. */
const readLesson = (seat: LearnerSeat, lessonId: string, token = seat.token) =>
  t.api('GET', seatPath(seat.enrollmentId, `/lessons/${lessonId}`), { token })

/** Writes progress on an artefact through the seat. */
const writeProgress = (
  seat: LearnerSeat,
  artefactId: string,
  body: Record<string, unknown> = { positionSeconds: 1 },
  token = seat.token,
) =>
  t.api('POST', seatPath(seat.enrollmentId, `/artefacts/${artefactId}/progress`), { token, body })

const startAttempt = (seat: LearnerSeat, quizId: string, token = seat.token) =>
  t.api('POST', seatPath(seat.enrollmentId, `/quizzes/${quizId}/attempts`), { token })

const submitAttempt = (
  seat: LearnerSeat,
  quizId: string,
  attemptId: string,
  answers: Record<string, string> = {},
  token = seat.token,
) =>
  t.api('POST', seatPath(seat.enrollmentId, `/quizzes/${quizId}/attempts/${attemptId}/submit`), {
    token,
    body: { answers },
  })

/**
 * The four routes on lesson B, which holds the quiz: read the lesson, write
 * `{ positionSeconds: 1 }` to its artefact, start an attempt, submit one. The submit uses the
 * started attempt when there is one, else a made-up id.
 */
async function fourRoutesOnB(c: SeatClass, seat: LearnerSeat, token = seat.token) {
  const read = await readLesson(seat, c.course.lessonB, token)
  const progress = await writeProgress(seat, c.course.quizArtefactId, undefined, token)
  const start = await startAttempt(seat, c.course.quizId, token)
  const attemptId = start.status === 200 ? (start.body.attempt.id as string) : MADE_UP
  const submit = await submitAttempt(seat, c.course.quizId, attemptId, c.answers, token)
  return { read, progress, start, submit }
}

const responses = (r: Awaited<ReturnType<typeof fourRoutesOnB>>) => [
  r.read,
  r.progress,
  r.start,
  r.submit,
]

const progressRows = (enrollmentId: string) =>
  t.db.query.artefactProgress.findMany({ where: { enrollmentId } })
const attemptRows = (enrollmentId: string) =>
  t.db.query.quizAttempts.findMany({ where: { enrollmentId } })
/** A started, unsubmitted attempt written straight to the table, for routes that refuse a start. */
const insertAttempt = async (enrollmentId: string, quizId: string) => {
  const [row] = await t.db
    .insert(s.quizAttempts)
    .values({ enrollmentId, quizId, startedAt: t.now() })
    .returning()
  if (!row) throw new Error('no attempt inserted')
  return row
}
const enrollmentOf = async (id: string) => {
  const row = await t.db.query.enrollments.findFirst({ where: { id } })
  if (!row) throw new Error(`no enrollment ${id}`)
  return row
}
const blockStart = async (blockId: string) => {
  const block = await t.db.query.classBlocks.findFirst({ where: { id: blockId } })
  if (!block?.startsAt) throw new Error(`no block ${blockId}`)
  return block.startsAt
}

describe('learning through a class seat', () => {
  it('opens "before the class" and refuses a block that has not started', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const seat = await learnerSeat(t, c.classId)
    expect((await readLesson(seat, c.course.lessonA)).status).toBe(200)
    expect(
      (await writeProgress(seat, c.course.textArtefactId, { status: 'completed' })).status,
    ).toBe(200)
    for (const res of responses(await fourRoutesOnB(c, seat))) {
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('lesson_not_open')
      expect(res.body.error.details).toEqual({ reason: 'not_started', blockId: c.blockIds[1] })
    }
    const rows = await progressRows(seat.enrollmentId)
    expect(rows.map((r) => r.artefactId)).toEqual([c.course.textArtefactId])
    expect(await attemptRows(seat.enrollmentId)).toEqual([])
  })

  it("opens a block's set at its start, whoever attends", async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const seat = await learnerSeat(t, c.classId)
    const marked = await learnerSeat(t, c.classId)
    const blockId = c.blockIds[1] as string
    await attendance(t, marked, c.classId, blockId, 'manual_mark')
    const startsAt = await blockStart(blockId)
    t.setClock(new Date(startsAt.getTime() - 1))
    for (const learner of [seat, marked]) {
      const res = await readLesson(learner, c.course.lessonB)
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('lesson_not_open')
    }
    t.setClock(startsAt)
    expect((await readLesson(seat, c.course.lessonB)).status).toBe(200)
    const start = await startAttempt(seat, c.course.quizId)
    expect(start.status).toBe(200)
    const submit = await submitAttempt(seat, c.course.quizId, start.body.attempt.id, c.answers)
    expect(submit.status).toBe(200)
    expect(submit.body.passed).toBe(true)
  })

  it('closes nothing on an overturned check-in', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 0 } })
    const seat = await learnerSeat(t, c.classId)
    expect(
      (await writeProgress(seat, c.course.textArtefactId, { status: 'completed' })).status,
    ).toBe(200)
    const checkIn = await attendance(t, seat, c.classId, c.blockIds[0] as string)
    await overturn(t, checkIn)
    const routes = await fourRoutesOnB(c, seat)
    for (const res of responses(routes)) expect(res.status).toBe(200)
    expect(routes.read.body.lesson.previous.status).toBe('completed')
  })

  it('answers 404 for a lesson outside the plan, and writes nothing', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: null } })
    const seat = await learnerSeat(t, c.classId)
    // A real attempt, so the submit's 404 is for the unplanned lesson, not a missing attempt.
    const attempt = await insertAttempt(seat.enrollmentId, c.course.quizId)
    const all = [
      await readLesson(seat, c.course.lessonB),
      await writeProgress(seat, c.course.quizArtefactId),
      await startAttempt(seat, c.course.quizId),
      await submitAttempt(seat, c.course.quizId, attempt.id, c.answers),
    ]
    for (const res of all) expect(res.status).toBe(404)
    expect(await progressRows(seat.enrollmentId)).toEqual([])
    expect(await attemptRows(seat.enrollmentId)).toEqual([
      expect.objectContaining({ id: attempt.id, submittedAt: null }),
    ])
  })

  it('locks nothing by prerequisites (S2)', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 0 }, prerequisite: true })
    const seat = await learnerSeat(t, c.classId)
    const read = await readLesson(seat, c.course.lessonB)
    const start = await startAttempt(seat, c.course.quizId)
    expect(read.status).toBe(200)
    expect(start.status).toBe(200)
    for (const res of [read, start]) expect(res.body?.error?.code).not.toBe('lesson_locked')
  })

  it('keeps open what had started in a cancelled class, and nothing else (S48)', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 1 } })
    const seat = await learnerSeat(t, c.classId)
    await cancelClass(t, c.classId)
    expect((await readLesson(seat, c.course.lessonA)).status).toBe(200)
    const closed = async () => {
      const res = await readLesson(seat, c.course.lessonB)
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('lesson_not_open')
      expect(res.body.error.details).toEqual({
        reason: 'class_cancelled',
        blockId: c.blockIds[1],
      })
    }
    await closed()
    t.setClock(new Date((await blockStart(c.blockIds[1] as string)).getTime() + 60_000))
    await closed()

    const before = await seatClass(t, { plan: { a: 'before', b: 0 } })
    const other = await learnerSeat(t, before.classId)
    await cancelClass(t, before.classId)
    expect((await readLesson(other, before.course.lessonA)).status).toBe(200)
    expect((await readLesson(other, before.course.lessonB)).status).toBe(200)
  })

  it('refuses a refunded seat everywhere, and writes nothing', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 0 } })
    const seat = await learnerSeat(t, c.classId)
    await refundSeat(t, seat.enrollmentId)
    const all = [
      await readLesson(seat, c.course.lessonA),
      await writeProgress(seat, c.course.textArtefactId),
      ...responses(await fourRoutesOnB(c, seat)),
    ]
    for (const res of all) {
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('enrollment_inactive')
    }
    expect(await progressRows(seat.enrollmentId)).toEqual([])
    expect(await attemptRows(seat.enrollmentId)).toEqual([])
  })

  it('refuses a closed lesson that is already complete', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const seat = await learnerSeat(t, c.classId)
    await completeLessons(t, seat.enrollmentId, [c.course.lessonB])
    const res = await readLesson(seat, c.course.lessonB)
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('lesson_not_open')
  })

  it('keeps seat progress apart from self-paced progress', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const seat = await learnerSeat(t, c.classId)
    const selfPaced = await t.enrol(seat.email, c.course.courseId)
    expect(
      (await writeProgress(seat, c.course.textArtefactId, { status: 'completed' })).status,
    ).toBe(200)
    const detail = await t.api('GET', `/api/me/enrollments/${selfPaced.id}`, { token: seat.token })
    expect(detail.status).toBe(200)
    const lessonA = detail.body.enrollment.lessons.find(
      (l: { id: string }) => l.id === c.course.lessonA,
    )
    expect(lessonA.percent).toBe(0)
  })

  it("answers 404 to another learner's token", async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 0 } })
    const seat = await learnerSeat(t, c.classId)
    const other = await learnerSeat(t, c.classId)
    // The seat's own attempt, so the submit's 404 is for the token, not a missing attempt.
    const own = await startAttempt(seat, c.course.quizId)
    expect(own.status).toBe(200)
    const all = [
      await readLesson(seat, c.course.lessonA, other.token),
      await writeProgress(seat, c.course.textArtefactId, undefined, other.token),
      await startAttempt(seat, c.course.quizId, other.token),
      await submitAttempt(seat, c.course.quizId, own.body.attempt.id, c.answers, other.token),
    ]
    for (const res of all) expect(res.status).toBe(404)
    expect(await progressRows(seat.enrollmentId)).toEqual([])
    expect(await attemptRows(seat.enrollmentId)).toEqual([
      expect.objectContaining({ id: own.body.attempt.id, submittedAt: null }),
    ])
  })

  it('carries the class on the analytics events', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 0 } })
    const seat = await learnerSeat(t, c.classId)
    expect(
      (await writeProgress(seat, c.course.textArtefactId, { status: 'completed' })).status,
    ).toBe(200)
    const start = await startAttempt(seat, c.course.quizId)
    const submit = await submitAttempt(seat, c.course.quizId, start.body.attempt.id, c.answers)
    expect(submit.body.passed).toBe(true)
    expect(submit.body.progress.isComplete).toBe(true)
    for (const name of [
      ANALYTICS_EVENTS.lessonStarted,
      ANALYTICS_EVENTS.quizSubmitted,
      ANALYTICS_EVENTS.courseCompleted,
    ]) {
      const newest = await t.db.query.analyticsEvents.findFirst({
        where: { name, userId: seat.userId },
        orderBy: { createdAt: 'desc' },
      })
      expect(newest?.properties?.classId, name).toBe(c.classId)
    }
  })

  describe('progress over the plan', () => {
    let c: SeatClass
    let seat: LearnerSeat
    let completedAt: Date

    it('counts the planned lessons only (D2)', async () => {
      c = await seatClass(t, { plan: { a: 'before', b: null } })
      seat = await learnerSeat(t, c.classId)
      const res = await writeProgress(seat, c.course.textArtefactId, { status: 'completed' })
      expect(res.status).toBe(200)
      expect(res.body.progress).toMatchObject({
        totalLessons: 1,
        completedLessons: 1,
        isComplete: true,
      })
    })

    it('records completion once and does not take it back (D11, S23)', async () => {
      const audits = () =>
        t.db.query.auditLog.findMany({
          where: { action: 'enrollment.completed', entityId: seat.enrollmentId },
        })
      completedAt = t.now()
      expect((await enrollmentOf(seat.enrollmentId)).completedAt).toEqual(completedAt)
      const first = await audits()
      expect(first).toHaveLength(1)
      expect(first[0]).toMatchObject({ actorId: seat.userId, metadata: { classId: c.classId } })

      t.advanceClock(60_000)
      expect(
        (await writeProgress(seat, c.course.textArtefactId, { positionSeconds: 2 })).status,
      ).toBe(200)
      expect(await audits()).toHaveLength(1)

      await t.planLessons(c.classId, [
        { lessonId: c.course.lessonB, blockId: c.blockIds[0] ?? null },
      ])
      const after = await writeProgress(seat, c.course.textArtefactId, { positionSeconds: 3 })
      expect(after.status).toBe(200)
      expect(after.body.progress.isComplete).toBe(false)
      expect((await enrollmentOf(seat.enrollmentId)).completedAt).toEqual(completedAt)
      expect(await audits()).toHaveLength(1)
    })
  })

  // Last: it moves the clock five years on.
  it('has no end date (D4)', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: null } })
    const seat = await learnerSeat(t, c.classId)
    expect((await readLesson(seat, c.course.lessonA)).status).toBe(200)
    t.advanceClock(5 * YEAR)
    // The session has lapsed by then; a new one reads the same seat.
    const token = (await t.signIn(seat.email)).token as string
    expect((await readLesson(seat, c.course.lessonA, token)).status).toBe(200)
  })
})
