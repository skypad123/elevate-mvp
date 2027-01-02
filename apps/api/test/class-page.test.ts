import { schema as s } from '@elevate/db'
import { asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { datedOnly } from '../src/lib/class-blocks'
import type { SessionUser } from '../src/middleware/auth'
import { ClassLearningService } from '../src/services/class-learning.service'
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
import { attendance, block, HOUR, newClass, seat, seller, teachToken } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The class page, `GET /api/me/classes/:enrollmentId` (docs/designs/scheduled-classes-materials.md,
 * "Routes" and "The rule for open"): the seat's entry of `GET /api/me/classes` with the course,
 * the class's status, the instructor's name, the joining details and the materials (the sets,
 * progress over the plan, and the certificate or what it still needs). A read records
 * completion (S23) and hands an unfinished certificate to the hook (S45). Each case builds its
 * own class, with the default blocks (block 0 has started, block 1 starts tomorrow) unless it
 * says otherwise.
 */
let t: TestApp

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

type PageSet = {
  blockId: string | null
  open: boolean
  reason: string | null
  lessons: { id: string; open: boolean; reason: string | null; status: string }[]
  files: { id: string; title: string; open: boolean; reason: string | null }[]
}

const page = (enrollmentId: string, token: string) =>
  t.api('GET', seatPath(enrollmentId), { token })

/** The page's `class`, asserting a 200. */
async function classPage(learner: LearnerSeat, token = learner.token) {
  const res = await page(learner.enrollmentId, token)
  expect(res.status).toBe(200)
  return res.body.class
}

const setOf = (body: { materials: { sets: PageSet[] } }, blockId: string | null) => {
  const found = body.materials.sets.find((x) => x.blockId === blockId)
  if (!found) throw new Error(`no set ${blockId}`)
  return found
}

const enrollmentOf = async (id: string) => {
  const row = await t.db.query.enrollments.findFirst({ where: { id } })
  if (!row) throw new Error(`no enrollment ${id}`)
  return row
}
const completionAudits = (enrollmentId: string) =>
  t.db.query.auditLog.findMany({
    where: { action: 'enrollment.completed', entityId: enrollmentId },
  })
const blockOf = async (blockId: string) => {
  const found = await t.db.query.classBlocks.findFirst({ where: { id: blockId } })
  const [dated] = datedOnly(found ? [found] : [])
  if (!dated) throw new Error(`no block ${blockId}`)
  return dated
}
const ownerOf = async (c: SeatClass) => t.ensureUser(c.ownerEmail)

describe('the class page', () => {
  describe('a class with "before the class" and block 1 planned', () => {
    let c: SeatClass
    let learner: LearnerSeat
    let readingList: string
    let worksheet: string

    beforeAll(async () => {
      c = await seatClass(t, { plan: { a: 'before', b: 1 } })
      learner = await learnerSeat(t, c.classId)
    })

    it('answers the seat of the classes list with the courses, status, instructor and materials', async () => {
      const res = await page(learner.enrollmentId, learner.token)
      expect(res.status).toBe(200)
      expect(Object.keys(res.body)).toEqual(['class'])
      const body = res.body.class
      const list = await t.api('GET', '/api/me/classes', { token: learner.token })
      const entry = list.body.items.find(
        (x: { enrollmentId: string }) => x.enrollmentId === learner.enrollmentId,
      )
      expect(entry).toBeDefined()
      expect({
        enrollmentId: body.enrollmentId,
        class: body.class,
        blocks: body.blocks,
        seat: body.seat,
      }).toEqual(entry)
      expect(body.courses).toEqual([
        { id: c.course.courseId, slug: c.course.slug, title: 'Fixture course' },
      ])
      expect(body.classStatus).toBe('published')
      expect(body).toHaveProperty('instructorName')
      expect(body.joining).toBeNull()
      expect(Object.keys(body.materials).sort()).toEqual(['certificate', 'progress', 'sets'])
    })

    it('lists the sets in order, each lesson and file with its set', async () => {
      readingList = await t.classFile(
        c.classId,
        null,
        await t.createDocumentMedia(c.profileId),
        'Reading list',
      )
      worksheet = await t.classFile(
        c.classId,
        c.blockIds[1] as string,
        await t.createDocumentMedia(c.profileId),
        'Worksheet',
      )
      const body = await classPage(learner)
      expect(body.materials.sets).toHaveLength(3)
      expect(body.materials.sets).toMatchObject([
        {
          blockId: null,
          open: true,
          reason: null,
          lessons: [
            {
              id: c.course.lessonA,
              open: true,
              reason: null,
              status: 'available',
              prerequisiteIds: [],
              blockedBy: [],
            },
          ],
          files: [{ id: readingList, title: 'Reading list', open: true, reason: null }],
        },
        { blockId: c.blockIds[0], open: true, reason: null, lessons: [], files: [] },
        {
          blockId: c.blockIds[1],
          open: false,
          reason: 'not_started',
          lessons: [{ id: c.course.lessonB, open: false, reason: 'not_started', status: 'locked' }],
          files: [{ id: worksheet, title: 'Worksheet', open: false, reason: 'not_started' }],
        },
      ])

      t.setClock((await blockOf(c.blockIds[1] as string)).startsAt)
      const fresh = await learnerSeat(t, c.classId)
      const later = setOf(await classPage(fresh), c.blockIds[1] as string)
      expect(later).toMatchObject({
        open: true,
        reason: null,
        lessons: [{ id: c.course.lessonB, open: true, reason: null }],
        files: [{ id: worksheet, open: true, reason: null }],
      })
    })
  })

  it('does not list a lesson outside the plan', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: null } })
    const learner = await learnerSeat(t, c.classId)
    const body = await classPage(learner)
    const ids = body.materials.sets.flatMap((x: PageSet) => x.lessons.map((l) => l.id))
    expect(ids).toEqual([c.course.lessonA])
    expect(body.materials.progress.totalLessons).toBe(1)
  })

  it('answers an empty plan with empty sets and no progress', async () => {
    const c = await seatClass(t, { plan: { a: null, b: null } })
    const learner = await learnerSeat(t, c.classId)
    const body = await classPage(learner)
    for (const x of body.materials.sets as PageSet[]) {
      expect(x.lessons).toEqual([])
      expect(x.files).toEqual([])
    }
    expect(body.materials.progress).toEqual({
      percent: 0,
      completedLessons: 0,
      totalLessons: 0,
      isComplete: false,
      resume: null,
    })
    expect((await enrollmentOf(learner.enrollmentId)).completedAt).toBeNull()
  })

  it('names the instructor, trimmed, and never by their email (S35)', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const learner = await learnerSeat(t, c.classId)
    const owner = await ownerOf(c)
    await t.db.update(s.users).set({ name: '  Mei Tan ' }).where(eq(s.users.id, owner.id))
    const named = await page(learner.enrollmentId, learner.token)
    expect(named.body.class.instructorName).toBe('Mei Tan')
    expect(JSON.stringify(named.body)).not.toContain(c.ownerEmail)
    await t.db.update(s.users).set({ name: null }).where(eq(s.users.id, owner.id))
    const unnamed = await page(learner.enrollmentId, learner.token)
    expect(unnamed.body.class.instructorName).toBeNull()
    expect(JSON.stringify(unnamed.body)).not.toContain(c.ownerEmail)
  })

  it('shows a changed venue and instructor at once', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const learner = await learnerSeat(t, c.classId)
    const second = await t.ensureUser('second@example.com', 'Tan Wei')
    await t.db
      .update(s.classes)
      .set({ venueAddress: '2 New Road', instructorUserId: second.id })
      .where(eq(s.classes.id, c.classId))
    const body = await classPage(learner)
    expect(body.class.venueAddress).toBe('2 New Road')
    expect(body.instructorName).toBe('Tan Wei')
  })

  it('keeps open what had started in a cancelled class, and nothing else (S48)', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 1 } })
    const learner = await learnerSeat(t, c.classId)
    await cancelClass(t, c.classId)
    const check = async () => {
      const body = await classPage(learner)
      expect(body.classStatus).toBe('cancelled')
      expect(setOf(body, c.blockIds[0] as string)).toMatchObject({ open: true, reason: null })
      expect(setOf(body, c.blockIds[1] as string)).toMatchObject({
        open: false,
        reason: 'class_cancelled',
      })
      expect(body.materials.certificate.needs).toContain('class_cancelled')
    }
    await check()
    t.setClock(new Date((await blockOf(c.blockIds[1] as string)).startsAt.getTime() + 60_000))
    await check()
  })

  it('shows the joining details to an active seat of a remote class only', async () => {
    const c = await seatClass(t, { plan: { a: 0, b: 1 }, delivery: 'remote' })
    const learner = await learnerSeat(t, c.classId)
    const refunded = await learnerSeat(t, c.classId)
    expect((await classPage(learner)).joining).toBeNull()
    const teach = (await t.signIn(c.ownerEmail, 'teach')).token as string
    const put = await t.api(
      'PUT',
      `/api/teach/profiles/${c.profileId}/classes/${c.classId}/joining-details`,
      { token: teach, body: { url: 'https://meet.example.com/abc', note: 'Passcode 1234' } },
    )
    expect(put.status).toBe(200)
    expect((await classPage(learner)).joining).toEqual({
      url: 'https://meet.example.com/abc',
      note: 'Passcode 1234',
    })
    await refundSeat(t, refunded.enrollmentId)
    expect((await classPage(refunded)).joining).toBeNull()
    await cancelClass(t, c.classId)
    expect((await classPage(learner)).joining).toBeNull()
  })

  describe('what the certificate still needs', () => {
    it('lists the needs while block 0 runs and after it ends', async () => {
      const c = await seatClass(t, { plan: { a: 0, b: 1 } })
      const learner = await learnerSeat(t, c.classId)
      expect((await classPage(learner)).materials.certificate).toEqual({
        issued: null,
        needs: ['class_not_ended', 'lessons'],
        uncountedBlocks: [],
      })
      t.setClock(new Date((await blockOf(c.blockIds[0] as string)).endsAt.getTime() + 60_000))
      expect((await classPage(learner)).materials.certificate).toEqual({
        issued: null,
        needs: ['class_not_ended', 'attendance', 'lessons'],
        uncountedBlocks: [{ blockId: c.blockIds[0], reason: 'not_present' }],
      })
    })

    it('closes nothing on an overturned check-in, and names it', async () => {
      const c = await seatClass(t, { plan: { a: 0, b: 1 } })
      const learner = await learnerSeat(t, c.classId)
      const checkIn = await attendance(t, learner, c.classId, c.blockIds[0] as string)
      t.setClock(new Date((await blockOf(c.blockIds[0] as string)).endsAt.getTime() + 60_000))
      expect((await classPage(learner)).materials.certificate.uncountedBlocks).toEqual([])
      await overturn(t, checkIn)
      const body = await classPage(learner)
      expect(setOf(body, c.blockIds[0] as string)).toMatchObject({ open: true, reason: null })
      expect(body.materials.certificate.uncountedBlocks).toEqual([
        { blockId: c.blockIds[0], reason: 'check_in_overturned' },
      ])
    })
  })

  it('shows a refunded seat nothing open (CUJ 7)', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    await t.classFile(c.classId, null, await t.createDocumentMedia(c.profileId), 'Reading list')
    await t.classFile(
      c.classId,
      c.blockIds[0] as string,
      await t.createDocumentMedia(c.profileId),
      'Slides',
    )
    const learner = await learnerSeat(t, c.classId)
    await refundSeat(t, learner.enrollmentId)
    const body = await classPage(learner)
    const sets = body.materials.sets as PageSet[]
    expect(sets.flatMap((x) => x.lessons)).toHaveLength(2)
    expect(sets.flatMap((x) => x.files)).toHaveLength(2)
    for (const row of [...sets, ...sets.flatMap((x) => [...x.lessons, ...x.files])]) {
      expect(row).toMatchObject({ open: false, reason: 'seat_inactive' })
    }
    expect(body.materials.certificate.needs[0]).toBe('seat_inactive')
  })

  it('records completion on a read, once (S23)', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: null } })
    const learner = await learnerSeat(t, c.classId)
    await completeLessons(t, learner.enrollmentId, [c.course.lessonA])
    const at = t.now()
    await classPage(learner)
    expect((await enrollmentOf(learner.enrollmentId)).completedAt).toEqual(at)
    expect(await completionAudits(learner.enrollmentId)).toHaveLength(1)
    t.advanceClock(60_000)
    await classPage(learner)
    expect((await enrollmentOf(learner.enrollmentId)).completedAt).toEqual(at)
    expect(await completionAudits(learner.enrollmentId)).toHaveLength(1)

    const other = await seatClass(t, { plan: { a: 'before', b: null } })
    const refunded = await learnerSeat(t, other.classId)
    await refundSeat(t, refunded.enrollmentId)
    await completeLessons(t, refunded.enrollmentId, [other.course.lessonA])
    await classPage(refunded)
    expect((await enrollmentOf(refunded.enrollmentId)).completedAt).toBeNull()
    expect(await completionAudits(refunded.enrollmentId)).toEqual([])
  })

  it('answers 404 to another learner, a reservation, a self-paced id and a non-UUID', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const learner = await learnerSeat(t, c.classId)
    const other = await learnerSeat(t, c.classId)
    expect((await page(learner.enrollmentId, other.token)).status).toBe(404)

    // A reservation of a learner of its own: a learner has one enrollment per class.
    const reserving = await t.ensureUser('reserving@example.com')
    const [pending] = await t.db
      .insert(s.enrollments)
      .values({
        userId: reserving.id,
        classId: c.classId,
        status: 'pending_payment',
      })
      .returning()
    const reservingToken = (await t.signIn('reserving@example.com')).token as string
    expect((await page(pending?.id as string, reservingToken)).status).toBe(404)

    const selfPaced = await t.enrol(learner.email, c.course.courseId)
    expect((await page(selfPaced.id, learner.token)).status).toBe(404)
    expect((await page('not-a-uuid', learner.token)).status).toBe(404)
  })

  it('leaves GET /api/me/classes as it was: a refunded seat with no refund row is not listed', async () => {
    const c = await seatClass(t, { plan: { a: 'before', b: 1 } })
    const learner = await learnerSeat(t, c.classId)
    await refundSeat(t, learner.enrollmentId)
    const list = await t.api('GET', '/api/me/classes', { token: learner.token })
    expect(list.status).toBe(200)
    expect(list.body.items.map((x: { enrollmentId: string }) => x.enrollmentId)).not.toContain(
      learner.enrollmentId,
    )
    expect((await page(learner.enrollmentId, learner.token)).status).toBe(200)
  })

  it('follows a moved seat to its new class (D14, S26)', async () => {
    const sell = await seller(t)
    const from = await newClass(t, sell)
    const to = await newClass(t, sell, [block(20)])
    const [first] = await t.db
      .select({ id: s.liveLessons.id })
      .from(s.liveLessons)
      .where(eq(s.liveLessons.courseId, sell.courseId))
      .orderBy(asc(s.liveLessons.position))
      .limit(1)
    const firstLesson = first?.id as string
    const learner = await seat(t, from.classId)
    await completeLessons(t, learner.enrollmentId, [firstLesson])
    const moved = await t.api(
      'POST',
      `/api/teach/profiles/${sell.profileId}/classes/${from.classId}/learners/${learner.enrollmentId}/move`,
      { token: await teachToken(t, sell), body: { toClassId: to.classId } },
    )
    expect(moved.status).toBe(200)

    const res = await page(learner.enrollmentId, learner.token)
    expect(res.status).toBe(200)
    const body = res.body.class
    expect(body.class.id).toBe(to.classId)
    const sets = body.materials.sets as PageSet[]
    expect(sets.map((x) => x.blockId)).not.toContain(from.blockId)
    expect(setOf(body, to.blockId).lessons).toEqual([
      expect.objectContaining({ id: firstLesson, status: 'completed', open: false }),
    ])
    const read = await t.api('GET', seatPath(learner.enrollmentId, `/lessons/${firstLesson}`), {
      token: learner.token,
    })
    expect(read.status).toBe(403)
    expect(read.body.error.code).toBe('lesson_not_open')
  })

  // These cases call the service: the routes set no hook until Phase 5.
  describe('the read that records completion also asks for the certificate', () => {
    /**
     * A class of one block that has ended, lesson A planned in it, and a seat whose planned
     * lesson is complete but whose `completed_at` is still null. With `checkIn`, the learner has a
     * check-in row in the block.
     */
    async function endedSeat(checkIn = true) {
      const c = await seatClass(t, {
        blocks: [{ startMs: -HOUR, endMs: HOUR }],
        plan: { a: 0, b: null },
      })
      const learner = await learnerSeat(t, c.classId)
      if (checkIn) await attendance(t, learner, c.classId, c.blockIds[0] as string)
      t.advanceClock(2 * HOUR)
      await completeLessons(t, learner.enrollmentId, [c.course.lessonA])
      const row = await t.db.query.users.findFirst({ where: { id: learner.userId } })
      // The service reads the user's `id` only.
      const user = row as unknown as SessionUser
      return { c, learner, user }
    }

    /** A service whose hook records each call, or throws with `throws`. */
    function service(throws = false) {
      const calls: string[] = []
      const learning = new ClassLearningService(t.deps)
      learning.onCompleted = async (enrollmentId) => {
        calls.push(enrollmentId)
        if (throws) throw new Error('the hook failed')
      }
      return { learning, calls }
    }

    it('calls the hook once with the enrollment id', async () => {
      const { learner, user } = await endedSeat()
      const { learning, calls } = service()
      const answer = await learning.page(user, learner.enrollmentId)
      expect(calls).toEqual([learner.enrollmentId])
      expect((await enrollmentOf(learner.enrollmentId)).completedAt).toEqual(t.now())
      expect(answer.materials.certificate).toEqual({ issued: null, needs: [], uncountedBlocks: [] })
    })

    it('still answers when the hook throws', async () => {
      const { learner, user } = await endedSeat()
      const { learning, calls } = service(true)
      const answer = await learning.page(user, learner.enrollmentId)
      expect(calls).toEqual([learner.enrollmentId])
      expect((await enrollmentOf(learner.enrollmentId)).completedAt).toEqual(t.now())
      expect(answer.materials.certificate).toEqual({ issued: null, needs: [], uncountedBlocks: [] })
    })

    it('does not call the hook without attendance; a write that leaves the seat complete does', async () => {
      const { c, learner, user } = await endedSeat(false)
      const { learning, calls } = service()
      const answer = await learning.page(user, learner.enrollmentId)
      expect(calls).toEqual([])
      expect(answer.materials.certificate.needs).toEqual(['attendance'])
      const written = await learning.updateProgress(
        user,
        learner.enrollmentId,
        c.course.textArtefactId,
        { positionSeconds: 1 },
      )
      expect(written.progress.isComplete).toBe(true)
      expect(calls).toEqual([learner.enrollmentId])
    })

    it('hands an unfinished certificate to the hook (S45)', async () => {
      const { c, learner, user } = await endedSeat()
      const classRow = await t.db.query.classes.findFirst({ where: { id: c.classId } })
      const only = await blockOf(c.blockIds[0] as string)
      if (!classRow) throw new Error('no class')
      const [certificate] = await t.db
        .insert(s.certificates)
        .values({
          enrollmentId: learner.enrollmentId,
          token: `class-page-${learner.enrollmentId}`,
          pdfStorageKey: `certificates/class-page-${learner.enrollmentId}.pdf`,
          learnerName: 'A Learner',
          courseTitle: 'Fixture course',
          teacherName: 'Test Teacher',
          issuedAt: t.now(),
          classId: classRow.id,
          className: classRow.name,
          classTimeZone: classRow.timeZone,
          classSessions: [
            { startsAt: only.startsAt.toISOString(), endsAt: only.endsAt.toISOString() },
          ],
          emailedAt: null,
        })
        .returning()
      if (!certificate) throw new Error('no certificate')
      // Completion already recorded, so the unfinished row is the only reason left for the hook.
      await t.db
        .update(s.enrollments)
        .set({ completedAt: t.now() })
        .where(eq(s.enrollments.id, learner.enrollmentId))
      const { learning, calls } = service()
      const answer = await learning.page(user, learner.enrollmentId)
      expect(calls).toEqual([learner.enrollmentId])
      expect(answer.materials.certificate.issued?.token).toBe(certificate.token)
      expect(answer.materials.certificate.needs).toEqual([])
      expect(answer.materials.certificate.uncountedBlocks).toEqual([])

      await t.db
        .update(s.certificates)
        .set({ emailedAt: t.now() })
        .where(eq(s.certificates.id, certificate.id))
      await learning.page(user, learner.enrollmentId)
      expect(calls).toEqual([learner.enrollmentId])
    })
  })
})

describe('with CLASSES off', () => {
  it('answers 404 on learner class routes 1 to 6', async () => {
    const off = await createTestApp({ CLASSES: 'false' })
    try {
      const c = await seatClass(off, { plan: { a: 'before', b: 0 } })
      const learner = await learnerSeat(off, c.classId)
      const id = learner.enrollmentId
      // A real file and a real attempt, so routes 5 and 6 answer 404 for the flag alone.
      const fileId = await off.classFile(
        c.classId,
        null,
        await off.createDocumentMedia(c.profileId),
        'F',
      )
      const [attempt] = await off.db
        .insert(s.quizAttempts)
        .values({ enrollmentId: id, quizId: c.course.quizId, startedAt: off.now() })
        .returning()
      if (!attempt) throw new Error('no attempt')
      const routes: [string, string, unknown?][] = [
        ['GET', seatPath(id)],
        ['GET', seatPath(id, `/lessons/${c.course.lessonA}`)],
        [
          'POST',
          seatPath(id, `/artefacts/${c.course.textArtefactId}/progress`),
          { positionSeconds: 1 },
        ],
        ['POST', seatPath(id, `/quizzes/${c.course.quizId}/attempts`)],
        [
          'POST',
          seatPath(id, `/quizzes/${c.course.quizId}/attempts/${attempt.id}/submit`),
          { answers: c.answers },
        ],
        ['GET', seatPath(id, `/files/${fileId}`)],
      ]
      for (const [method, path, body] of routes) {
        const res = await off.api(method, path, { token: learner.token, body })
        expect(res.status, `${method} ${path}`).toBe(404)
      }
    } finally {
      await off.close()
    }
  })
})
