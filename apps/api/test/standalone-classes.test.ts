import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { completeLessons, quizWithQuestion, seatPath } from './helpers/class-learning'
import { courseStates } from './helpers/course-states'
import { attendance, block, DAY, HOUR, MINUTE, type Seller, seller } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * A class stands on its own and is linked to no course, one or several (ADR 027). Each case makes
 * the organisation it needs.
 */
let t: TestApp
let n = 0
const learner = () => `standalone-${++n}@example.com`

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

async function organisation() {
  const sell = await seller(t)
  const token = (await t.signIn(sell.email, 'teach')).token as string
  const owner = await t.ensureUser(sell.email)
  const base = `/api/teach/profiles/${sell.profileId}/classes`
  return {
    ...sell,
    token,
    ownerId: owner.id,
    base,
    course: (title: string, status: 'draft' | 'live' = 'live') =>
      t.createCourse(sell.profileId, { status, title, priceCents: 9000 }),
    create: (body: Record<string, unknown> = {}) =>
      t.api('POST', base, {
        token,
        body: {
          name: 'Saturday clay club',
          description: 'Bring an apron.',
          category: 'craft-making',
          priceCents: 12000,
          delivery: 'remote',
          seats: 8,
          instructorUserId: owner.id,
          // one session that has no date yet
          blocks: [{}],
          ...body,
        },
      }),
    call: (method: string, id: string, rest = '', body?: unknown) =>
      t.api(method, `${base}/${id}${rest}`, { token, body }),
  }
}
type Organisation = Awaited<ReturnType<typeof organisation>>

const siteSlugOf = async (sell: Seller | Organisation) =>
  (await t.db.query.profiles.findFirst({ where: { id: sell.profileId } }))?.siteSlug as string

describe('planning the sessions', () => {
  it('keeps sessions with no date in a draft, in their order, with their names and lengths', async () => {
    const org = await organisation()
    const res = await org.create({
      blocks: [
        { name: 'Throwing', durationMinutes: 180 },
        { name: 'Glazing', date: '2026-11-20', startTime: '10:00', endTime: '12:30' },
        {},
      ],
    })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const made = res.body.class
    expect(
      made.blocks.map((b: Record<string, unknown>) => [b.name, b.startsAt, b.durationMinutes]),
    ).toEqual([
      ['Throwing', null, 180],
      ['Glazing', '2026-11-20T02:00:00.000Z', 150],
      [null, null, null],
    ])
    expect(made.blocks[0]).toMatchObject({ checkInOpensAt: null, removable: true })
    expect(made.sessions).toHaveLength(3)
    expect(made.firstBlockStartsAt).toBe('2026-11-20T02:00:00.000Z')

    const refused = await org.call('POST', made.id, '/publish')
    expect(refused.status).toBe(422)
    expect(refused.body.error.details.problems).toEqual(['session_undated'])

    // Once every session has a date, they follow their dates; each keeps its name and its id.
    const [throwing, glazing, last] = made.blocks as { id: string }[]
    const dated = await org.call('PATCH', made.id, '', {
      blocks: [
        { id: throwing?.id, date: '2026-11-27', startTime: '10:00', endTime: '13:00' },
        { id: glazing?.id, date: '2026-11-20', startTime: '10:00', endTime: '12:30' },
        { id: last?.id, name: 'Firing', date: '2026-11-21', startTime: '10:00', endTime: '11:00' },
      ],
    })
    expect(dated.body.class.blocks.map((b: { name: string }) => b.name)).toEqual([
      'Glazing',
      'Firing',
      'Throwing',
    ])
    expect(dated.body.class.blocks[2]).toMatchObject({ id: throwing?.id, durationMinutes: 180 })
    expect((await org.call('POST', made.id, '/publish')).status).toBe(200)

    // A published class's sessions keep a date.
    const undated = await org.call('PATCH', made.id, '', {
      blocks: [{ id: glazing?.id }, { id: last?.id }, { id: throwing?.id }],
    })
    expect(undated.status).toBe(422)
    expect(undated.body.error).toMatchObject({ code: 'session_undated', details: { index: 0 } })
  })

  it('takes the date and both times of a session, or none of them, and names the row at fault', async () => {
    const org = await organisation()
    const half = await org.create({ blocks: [{}, { date: '2026-11-20', startTime: '10:00' }] })
    expect(half.status).toBe(400)
    const overlap = await org.create({
      blocks: [
        {},
        { date: '2026-11-20', startTime: '10:00', endTime: '12:00' },
        { date: '2026-11-20', startTime: '11:00', endTime: '13:00' },
      ],
    })
    expect(overlap.status).toBe(422)
    expect(overlap.body.error.details.problems).toEqual([
      { index: 1, problem: 'overlaps' },
      { index: 2, problem: 'overlaps' },
    ])
  })
})

describe('a class with no course', () => {
  it('is published, listed, opened and sold on its own, and its seat is for the class alone', async () => {
    const org = await organisation()
    const made = await org.create({
      blocks: [{ date: '2026-11-20', startTime: '10:00', endTime: '12:00' }],
    })
    const id = made.body.class.id as string
    const site = await siteSlugOf(org)
    // nobody outside sees a draft
    expect((await t.api('GET', `/api/catalog/classes/${id}`, { site })).status).toBe(404)
    expect((await org.call('POST', id, '/publish')).status).toBe(200)

    const list = await t.api('GET', '/api/catalog/classes', { site })
    expect(list.body).toMatchObject({
      total: 1,
      items: [
        {
          id,
          name: 'Saturday clay club',
          description: 'Bring an apron.',
          category: 'craft-making',
          priceCents: 12000,
          seats: 8,
          seatsLeft: 8,
          plannedLessons: 0,
          courses: [],
        },
      ],
    })
    const page = await t.api('GET', `/api/catalog/classes/${id}`, { site })
    expect(page.body.class).toMatchObject({
      id,
      notOnSaleReason: null,
      viewerSeat: null,
      teacher: { id: org.profileId },
    })

    const email = learner()
    const seat = await t.buySeat(email, id)
    expect(seat.payment).toMatchObject({ classId: id, courseId: null, amountCents: 12000 })
    const enrollment = await t.db.query.enrollments.findFirst({
      where: { id: seat.enrollmentId },
    })
    expect(enrollment).toMatchObject({ classId: id, courseId: null, status: 'active' })
    const mine = await t.api('GET', `/api/catalog/classes/${id}`, { site, token: seat.token })
    expect(mine.body.class).toMatchObject({
      seatsLeft: 7,
      viewerSeat: { classId: id, enrollmentId: seat.enrollmentId, status: 'active' },
    })
    const learning = await t.api('GET', seatPath(seat.enrollmentId), { site, token: seat.token })
    expect(learning.status).toBe(200)
    expect(learning.body.class).toMatchObject({ courses: [], materials: { sets: [{}, {}] } })

    // Its sale is the class's own line in the earnings, and Support finds it by the class's name.
    const earnings = await t.api('GET', `/api/teach/profiles/${org.profileId}/earnings`, {
      token: org.token,
    })
    expect(earnings.body.earnings.classes).toMatchObject([
      { classId: id, name: 'Saturday clay club', paymentCount: 1, grossCents: 12000 },
    ])
    expect(earnings.body.earnings.courses).toMatchObject([{ paymentCount: 0 }])
    expect(earnings.body.earnings.recent).toMatchObject([
      { title: 'Saturday clay club', kind: 'class' },
    ])
    const support = await supportToken()
    const found = await t.api('GET', '/api/support/transactions?q=Saturday%20clay', {
      token: support,
    })
    expect(found.body.items).toMatchObject([{ title: 'Saturday clay club', kind: 'class' }])
  })

  it('gives a certificate for attendance alone, in the class’s name', async () => {
    const org = await organisation()
    const { classId, blockIds } = await t.createClass(org.profileId, null, {
      name: 'Knife skills',
      blocks: [block(1)],
    })
    const email = learner()
    const token = await t.learnerToken(email)
    const enrollment = await t.enrolInClass(email, classId)
    t.advanceClock(DAY + 10 * MINUTE)
    await attendance(
      t,
      { enrollmentId: enrollment.id, userId: enrollment.userId },
      classId,
      blockIds[0] as string,
    )
    t.advanceClock(3 * HOUR)
    t.mailer.sent.length = 0
    const res = await t.api('GET', seatPath(enrollment.id, '/certificate'), { token })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body.certificate).toMatchObject({
      courseTitle: 'Knife skills',
      class: { name: 'Knife skills' },
    })
    const mail = t.mailer.sent.find((m) => m.to === email)
    expect(mail?.text).toContain('present at every session of "Knife skills"')
    expect(mail?.text).not.toContain('completed the lessons')
    const verified = await t.api(
      'GET',
      `/api/certificates/verify/${res.body.certificate.token as string}`,
    )
    expect(verified.body.pageUrl).toBe(`${await t.siteOf(org.profileId)}/classes/${classId}`)
  })
})

async function supportToken(): Promise<string> {
  const email = 'standalone-support@example.com'
  const user = await t.ensureUser(email)
  await t.db
    .insert(s.userRoles)
    .values({ userId: user.id, role: 'support_agent' })
    .onConflictDoNothing()
  return (await t.signIn(email, 'support')).token as string
}

describe('linking courses', () => {
  it('links several at any time, in their order, and refuses what cannot be linked', async () => {
    const org = await organisation()
    const clay = await org.course('Clay basics')
    const glaze = await org.course('Glazing at home')
    const unpublished = await org.course('Not out yet', 'draft')
    const theirs = await organisation()
    const made = await org.create({ courseIds: [glaze.courseId] })
    const id = made.body.class.id as string
    const link = (courseIds: string[]) => org.call('PUT', id, '/courses', { courseIds })

    const both = await link([clay.courseId, glaze.courseId])
    expect(both.status).toBe(200)
    expect(both.body.class.courses).toMatchObject([
      { id: clay.courseId, title: 'Clay basics', major: null, lessons: 2, planned: 0 },
      { id: glaze.courseId, title: 'Glazing at home', locked: false },
    ])
    for (const [courseId, status, code] of [
      [unpublished.courseId, 409, 'course_not_published'],
      [theirs.courseId, 404, 'not_found'],
    ] as const) {
      const res = await link([clay.courseId, courseId])
      expect([res.status, res.body.error.code]).toEqual([status, code])
    }
    expect((await link([clay.courseId, clay.courseId])).status).toBe(400)

    // One that was linked stays linked when it is archived, and cannot be linked again after that.
    await t.db.update(s.courses).set({ status: 'archived' }).where(eq(s.courses.id, glaze.courseId))
    expect((await link([glaze.courseId, clay.courseId])).status).toBe(200)
    expect((await link([clay.courseId])).status).toBe(200)
    expect((await link([clay.courseId, glaze.courseId])).body.error.code).toBe('course_archived')
    const audit = await t.db.query.auditLog.findMany({
      where: { action: 'class.courses_changed', entityId: id },
    })
    expect(audit.map((a) => a.metadata)).toEqual([
      { added: [clay.courseId], removed: [] },
      { added: [], removed: [glaze.courseId] },
    ])
  })

  it('links one version of a course, and never two', async () => {
    const org = await organisation()
    const one = await org.course('Wheel throwing')
    await t.makePublishable(one)
    const states = courseStates(t, org.profileId, org.token)
    const made = await org.create({ courseIds: [one.courseId] })
    const id = made.body.class.id as string
    const started = await t.api('POST', states.teach(`/courses/${one.courseId}/major-version`), {
      token: org.token,
    })
    expect(started.status, JSON.stringify(started.body)).toBeLessThan(300)
    const two = started.body.course.id as string
    expect((await states.publish(two)).status).toBe(200)

    const view = (await org.call('GET', id)).body.class
    expect(view.courses).toMatchObject([{ id: one.courseId, status: 'replaced', major: 1 }])
    const twice = await org.call('PUT', id, '/courses', { courseIds: [one.courseId, two] })
    expect(twice.body.error.code).toBe('course_linked_twice')
    // The newer one can take its place, and then the older one cannot come back.
    const swapped = await org.call('PUT', id, '/courses', { courseIds: [two] })
    expect(swapped.body.class.courses).toMatchObject([{ id: two, major: 2 }])
    const back = await org.call('PUT', id, '/courses', { courseIds: [one.courseId] })
    expect(back.body.error.code).toBe('course_replaced')
  })

  it('keeps a course linked once someone has a seat and its lessons are in a session', async () => {
    const org = await organisation()
    const used = await org.course('Used')
    const spare = await org.course('Spare')
    const { classId, blockId } = await t.createClass(org.profileId, used.courseId, {
      plan: false,
      blocks: [block(14)],
    })
    await org.call('PUT', classId, '/courses', { courseIds: [used.courseId, spare.courseId] })
    await t.planLessons(classId, [{ lessonId: used.lessonA, blockId }])
    await t.buySeat(learner(), classId)
    const view = (await org.call('GET', classId)).body.class
    expect(view.courses).toMatchObject([
      { id: used.courseId, planned: 1, locked: true },
      { id: spare.courseId, planned: 0, locked: false },
    ])
    const refused = await org.call('PUT', classId, '/courses', { courseIds: [spare.courseId] })
    expect(refused.status).toBe(409)
    expect(refused.body.error).toMatchObject({
      code: 'course_in_use',
      details: { courseIds: [used.courseId] },
    })
    expect(
      (await org.call('PUT', classId, '/courses', { courseIds: [used.courseId] })).status,
    ).toBe(200)
  })

  it('shows the class on the page of each course, and hides the link to one that is off the site', async () => {
    const org = await organisation()
    const clay = await org.course('Clay basics')
    const glaze = await org.course('Glazing at home')
    const { classId } = await t.createClass(org.profileId, clay.courseId, { blocks: [block(14)] })
    await org.call('PUT', classId, '/courses', { courseIds: [clay.courseId, glaze.courseId] })
    const seat = await t.buySeat(learner(), classId)
    for (const course of [clay, glaze]) {
      const page = await t.api('GET', `/api/catalog/courses/${course.slug}`, { token: seat.token })
      expect(page.body.course.classes).toMatchObject([{ id: classId }])
      expect(page.body.course.viewerClassSeats).toMatchObject([
        { classId, enrollmentId: seat.enrollmentId },
      ])
      // a seat in the class is not an enrolment in its course
      expect(page.body.course.viewer).toBeNull()
    }
    await t.db.update(s.courses).set({ status: 'on_hold' }).where(eq(s.courses.id, clay.courseId))
    const site = await siteSlugOf(org)
    const view = await t.api('GET', `/api/catalog/classes/${classId}`, { site })
    expect(view.body.class).toMatchObject({
      notOnSaleReason: null,
      courses: [{ id: glaze.courseId, slug: glaze.slug, title: 'Glazing at home' }],
    })
    // the search reads the names of the courses that can be opened
    const search = async (q: string) =>
      (await t.api('GET', `/api/catalog/classes?q=${encodeURIComponent(q)}`, { site })).body.total
    expect(await search('glazing')).toBe(1)
    expect(await search('clay')).toBe(0)
    expect((await t.api('GET', '/api/catalog/classes?category=music', { site })).body.total).toBe(0)
  })

  it('opens the planned lessons of every linked course to a seat, and no others', async () => {
    const org = await organisation()
    const clay = await org.course('Clay basics')
    const glaze = await org.course('Glazing at home')
    await quizWithQuestion(t, glaze.quizId)
    const { classId, blockId } = await t.createClass(org.profileId, clay.courseId, {
      plan: false,
      blocks: [{ startMs: -HOUR, endMs: HOUR }],
    })
    await org.call('PUT', classId, '/courses', { courseIds: [glaze.courseId, clay.courseId] })
    const saved = await org.call('PUT', classId, '/plan/lessons', {
      lessons: [
        { lessonId: clay.lessonA, blockId },
        { lessonId: glaze.lessonB, blockId },
      ],
    })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    // By course in the order they are linked, then in course order.
    expect(
      saved.body.plan.sets[1].lessons.map((l: { id: string; courseId: string }) => [
        l.id,
        l.courseId,
      ]),
    ).toEqual([
      [glaze.lessonB, glaze.courseId],
      [clay.lessonA, clay.courseId],
    ])
    expect(saved.body.plan.unplannedLessons.map((l: { id: string }) => l.id)).toEqual([
      glaze.lessonA,
      clay.lessonB,
    ])

    const email = learner()
    const token = await t.learnerToken(email)
    const seat = await t.enrolInClass(email, classId)
    const page = async () => (await t.api('GET', seatPath(seat.id), { token })).body.class
    expect((await page()).materials.sets[1].lessons).toMatchObject([
      { id: glaze.lessonB, courseTitle: 'Glazing at home', open: true },
      { id: clay.lessonA, courseTitle: 'Clay basics', open: true },
    ])
    expect((await page()).courses).toHaveLength(2)
    const lesson = await t.api('GET', seatPath(seat.id, `/lessons/${clay.lessonA}`), { token })
    expect(lesson.status).toBe(200)
    expect(lesson.body.lesson.course).toMatchObject({ id: clay.courseId, title: 'Clay basics' })
    // the lesson before it is the other course's
    expect(lesson.body.lesson.previous).toMatchObject({ lessonId: glaze.lessonB })
    expect(
      (await t.api('GET', seatPath(seat.id, `/lessons/${clay.lessonB}`), { token })).status,
    ).toBe(404)
    await completeLessons(t, seat.id, [clay.lessonA])
    expect((await page()).materials.progress).toMatchObject({
      totalLessons: 2,
      completedLessons: 1,
      isComplete: false,
    })
    await completeLessons(t, seat.id, [glaze.lessonB])
    expect((await page()).materials.progress.isComplete).toBe(true)
  })
})

describe('on hold', () => {
  it('takes no new learners and leaves the site, and its learners keep it', async () => {
    const org = await organisation()
    const { classId } = await t.createClass(org.profileId, org.courseId, { blocks: [block(14)] })
    const seat = await t.buySeat(learner(), classId)
    const paying = learner()
    const open = await t.buySeat(paying, classId, { pay: false })
    const site = await siteSlugOf(org)

    const held = await org.call('POST', classId, '/hold')
    expect(held.body.class).toMatchObject({
      status: 'published',
      onHold: true,
      notOnSaleReason: 'on_hold',
    })
    expect((await org.call('POST', classId, '/hold')).status).toBe(200)
    expect((await t.api('GET', '/api/catalog/classes', { site })).body.items).toEqual([])
    expect((await t.api('GET', `/api/catalog/classes/${classId}`, { site })).status).toBe(404)
    const mine = { site, token: seat.token }
    expect((await t.api('GET', `/api/catalog/classes/${classId}`, mine)).status).toBe(200)
    expect((await t.api('GET', seatPath(seat.enrollmentId), mine)).status).toBe(200)
    const other = await t.api('GET', `/api/checkout/classes/${classId}`, {
      token: await t.learnerToken(learner()),
    })
    expect(other.body.error.details.reason).toBe('on_hold')

    // someone who was paying already gets the seat
    await t.stripeWebhook(t.payments.completeCheckout(open.sessionId))
    expect(
      (await t.db.query.enrollments.findFirst({ where: { id: open.enrollmentId } }))?.status,
    ).toBe('active')

    const resumed = await org.call('POST', classId, '/resume')
    expect(resumed.body.class).toMatchObject({ onHold: false, notOnSaleReason: null })
    expect((await t.api('GET', '/api/catalog/classes', { site })).body.total).toBe(1)
    const audit = await t.db.query.auditLog.findMany({
      where: { entityId: classId, action: { in: ['class.held', 'class.resumed'] } },
      orderBy: { createdAt: 'asc' },
    })
    expect(audit.map((a) => a.action).sort()).toEqual(['class.held', 'class.resumed'])
  })

  it('is for a published class only', async () => {
    const org = await organisation()
    const draft = await org.create()
    const res = await org.call('POST', draft.body.class.id, '/hold')
    expect([res.status, res.body.error.code]).toEqual([409, 'class_not_published'])
  })
})

describe('what a class keeps from being deleted', () => {
  it('keeps a linked course and a class’s picture', async () => {
    const org = await organisation()
    const course = await org.course('Linked')
    await t.createClass(org.profileId, course.courseId, { blocks: [block(14)] })
    await t.db
      .update(s.courses)
      .set({ status: 'archived' })
      .where(eq(s.courses.id, course.courseId))
    const res = await t.api(
      'DELETE',
      `/api/teach/profiles/${org.profileId}/courses/${course.courseId}`,
      { token: org.token },
    )
    expect([res.status, res.body.error.code]).toEqual([409, 'has_classes'])
  })
})
