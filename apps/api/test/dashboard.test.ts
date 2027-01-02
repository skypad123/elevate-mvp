import type { DashboardView } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/** Teach's dashboard (ADR 030): what each role is told, and what the figures count. */
let t: TestApp
let profileId: string
const DAY = 24 * 60 * 60_000
const HOUR = 60 * 60_000
const on = (day: number) => ({ startMs: day * DAY, endMs: day * DAY + 2 * HOUR })

const tokens = new Map<string, string>()
async function token(who: string): Promise<string> {
  const known = tokens.get(who)
  if (known) return known
  const fresh = (await t.signIn(`${who}@example.com`, 'teach')).token as string
  tokens.set(who, fresh)
  return fresh
}
const as = async (who: string, method: string, path: string, body?: unknown) =>
  t.api(method, `/api/teach/profiles/${profileId}${path}`, { token: await token(who), body })
async function dashboard(who: string): Promise<DashboardView> {
  const res = await as(who, 'GET', '/dashboard')
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body.dashboard
}
const kinds = (view: DashboardView) => view.needs.map((n) => n.kind)

type Course = Awaited<ReturnType<TestApp['createCourse']>>
let pottery: Course
let baking: Course
let mine: { classId: string; blockId: string }
let other: { classId: string; blockId: string }
let memberId: string
let adminId: string

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  await t.optIn(profileId)
})
afterAll(async () => {
  await t.close()
})

describe('a new organisation', () => {
  it('is told what is left to do, and nothing waits for it', async () => {
    const view = await dashboard('owner')
    expect(view.setup).toEqual({ made: false, look: false, paid: true, published: false })
    expect(view.needs).toEqual([])
    expect(view.courses).toEqual({ drafts: [], published: [] })
    expect(view.classes).toEqual({ upcoming: [] })
    expect(view.sales?.courses.sold).toEqual({ now: 0, before: 0, bars: Array(10).fill(0) })
  })

  it('has made and published something once it has', async () => {
    pottery = await t.createCourse(profileId, { title: 'Pottery', videos: 1 })
    expect((await dashboard('owner')).setup).toMatchObject({ made: true, published: false })
    baking = await t.createCourse(profileId, { title: 'Baking', status: 'live', videos: 1 })
    expect((await dashboard('owner')).setup).toMatchObject({ made: true, published: true })
  })
})

describe('each role', () => {
  beforeAll(async () => {
    memberId = (
      await t.addMember(profileId, 'member@example.com', 'member', {
        courseIds: [pottery.courseId],
      })
    ).id
    mine = await t.createClass(profileId, null, {
      name: 'Mine',
      instructorUserId: memberId,
      seats: 10,
      blocks: [on(-3), on(5)],
    })
    other = await t.createClass(profileId, null, { name: 'Other', blocks: [on(2)] })
    await t.createClass(profileId, null, { name: 'Over', blocks: [on(-9)] })
    adminId = (
      await t.addMember(profileId, 'admin@example.com', 'admin', {
        courseIds: [pottery.courseId],
        classIds: [mine.classId],
      })
    ).id
    await t.addMember(profileId, 'superadmin@example.com', 'superadmin', {})
    await t.addMember(profileId, 'nothing@example.com', 'member', {})

    const account = await t.db.query.payoutAccounts.findFirst({ where: { profileId } })
    let n = 0
    const sale = async (
      who: string,
      what: { courseId: string } | { classId: string },
      amountCents: number,
      days: number,
      status: 'succeeded' | 'refunded' = 'succeeded',
    ) => {
      const learner = await t.ensureUser(`${who}@learners.example.com`)
      const at = new Date(t.now().getTime() - days * DAY)
      const [enrollment] = await t.db
        .insert(s.enrollments)
        .values({ userId: learner.id, status: 'active', enrolledAt: at, ...what })
        .returning()
      const [payment] = await t.db
        .insert(s.payments)
        .values({
          userId: learner.id,
          enrollmentId: enrollment?.id as string,
          profileId,
          payoutAccountId: account?.id as string,
          stripeCheckoutSessionId: `cs_dashboard_${++n}`,
          listPriceCents: amountCents,
          amountCents,
          stripeFeeEstimateCents: 0,
          commissionCents: 0,
          applicationFeeCents: 0,
          teacherNetCents: amountCents,
          platformNetCents: 0,
          paidAt: at,
          status,
          refundedCents: status === 'refunded' ? amountCents : 0,
          ...what,
        })
        .returning()
      if (status === 'refunded')
        await t.db.insert(s.refunds).values({
          paymentId: payment?.id as string,
          stripeRefundId: `re_dashboard_${n}`,
          amountCents,
        })
      return enrollment?.id as string
    }
    await sale('ann', { courseId: baking.courseId }, 1000, 1)
    await sale('ben', { courseId: baking.courseId }, 1000, 40)
    await sale('ann', { classId: mine.classId }, 4000, 2)
    await sale('ben', { classId: mine.classId }, 4000, 2)
    await sale('ann', { classId: other.classId }, 9000, 2)
    await sale('cat', { classId: other.classId }, 9000, 2, 'refunded')
  })

  it('owner and superadmin see all of it, the organisation’s own money and plan too', async () => {
    for (const who of ['owner', 'superadmin']) {
      const view = await dashboard(who)
      expect(view.given, who).toBe(null)
      // It has learners now.
      expect(view.setup, who).toBe(null)
      expect(view.payments, who).toMatchObject({ state: 'on' })
      expect(view.plan?.seats.used, who).toBe(5)
      expect(view.classes?.upcoming.map((c) => c.name)).toEqual(['Other', 'Mine'])
      const sales = view.sales as NonNullable<DashboardView['sales']>
      // What was given back counts neither as sold nor in the net.
      expect(sales.classes.sold).toMatchObject({ now: 3, before: 0 })
      expect(sales.classes.netCents.now).toBe(17000)
      expect(sales.classes.learners.now).toBe(3)
      expect(sales.classes.best).toMatchObject([
        { name: 'Mine', sold: 2, grossCents: 8000, seatsLeft: 8, ended: false },
        { name: 'Other', sold: 1, grossCents: 9000 },
      ])
      expect(sales.courses.sold).toMatchObject({ now: 1, before: 1 })
      expect(sales.courses.learners).toMatchObject({ now: 1, before: 1 })
      expect(sales.courses.best).toMatchObject([{ title: 'Baking', sold: 1, grossCents: 1000 }])
    }
  })

  it('an admin sees what they run, and none of the organisation’s own', async () => {
    const view = await dashboard('admin')
    expect(view.given).toEqual({ courses: 1, classes: 1, everyCourse: false, everyClass: false })
    expect(view).toMatchObject({ setup: null, payments: null, plan: null })
    expect(view.classes?.upcoming.map((c) => c.name)).toEqual(['Mine'])
    expect(view.courses.drafts.map((d) => d.title)).toEqual(['Pottery'])
    expect(view.courses.published).toEqual([])
    expect(view.sales?.classes.netCents.now).toBe(8000)
    expect(view.sales?.classes.learners.now).toBe(2)
    expect(view.sales?.courses.sold.now).toBe(0)
    expect(view.sales?.classes.best.map((c) => c.name)).toEqual(['Mine'])
    expect(JSON.stringify(view)).not.toMatch(/Other|Baking|9000|17000/)
  })

  it('a class that an admin only teaches is listed, and its sales are not', async () => {
    await t.db
      .update(s.classes)
      .set({ instructorUserId: adminId })
      .where(eq(s.classes.id, other.classId))
    const view = await dashboard('admin')
    expect(view.classes?.upcoming.map((c) => [c.name, c.viewerRuns])).toEqual([
      ['Other', false],
      ['Mine', true],
    ])
    expect(view.sales?.classes.netCents.now).toBe(8000)
    expect(view.sales?.classes.learners.now).toBe(2)
  })

  it('a standard member sees their courses, the classes they teach and no money', async () => {
    const view = await dashboard('member')
    expect(view.given).toMatchObject({ courses: 1, classes: 1 })
    expect(view).toMatchObject({ sales: null, payments: null, plan: null, needs: [] })
    expect(view.classes?.upcoming.map((c) => c.name)).toEqual(['Mine'])
    expect(view.courses.drafts.map((d) => d.title)).toEqual(['Pottery'])
  })

  it('someone who was given nothing is told so', async () => {
    expect(await dashboard('nothing')).toMatchObject({
      given: { courses: 0, classes: 0 },
      classes: null,
      courses: { drafts: [], published: [] },
      needs: [],
    })
  })
})

describe('the drafts', () => {
  const draftOf = async (who: string, title: string) =>
    (await dashboard(who)).courses.drafts.find((d) => d.title === title)

  it('say what is unfinished, and in which lesson', async () => {
    const draft = await draftOf('member', 'Pottery')
    expect(draft).toMatchObject({ state: 'unfinished', version: { major: 1, minor: 0 } })
    expect(draft?.problems.map((p) => p.code)).toContain('thumbnail')
    expect(draft?.problems.find((p) => p.code === 'empty_quiz')).toMatchObject({
      lesson: { key: pottery.lessonB, number: 2, title: 'Second lesson' },
      item: { key: pottery.quizArtefactId, title: 'Check yourself', type: 'quiz', file: null },
    })
  })

  it('know who was in them last, and who is in them now', async () => {
    expect(await draftOf('member', 'Pottery')).toMatchObject({
      lastEditedByViewer: false,
      editor: null,
    })
    const path = `/courses/${pottery.courseId}`
    expect((await as('member', 'PATCH', path, { summary: 'Clay, wheels and kilns' })).status).toBe(
      200,
    )
    expect(await draftOf('member', 'Pottery')).toMatchObject({ lastEditedByViewer: true })
    expect(await draftOf('admin', 'Pottery')).toMatchObject({
      lastEditedByViewer: false,
      editedAt: t.now().toISOString(),
    })
  })

  it('wait for whoever can publish them once they are finished', async () => {
    await t.makePublishable(pottery)
    await t.db.delete(s.courseDraftLocks)
    for (const who of ['owner', 'superadmin', 'admin']) {
      expect((await draftOf(who, 'Pottery'))?.state, who).toBe('ready')
      expect(kinds(await dashboard(who)), who).toEqual(['course_ready'])
    }
    expect((await draftOf('member', 'Pottery'))?.state).toBe('ready')
    expect(kinds(await dashboard('member'))).toEqual([])
  })

  it('of a published course are not ready while they change nothing', async () => {
    await t.makePublishable(baking)
    expect((await as('owner', 'POST', `/courses/${baking.courseId}/draft`)).status).toBe(200)
    expect(await draftOf('owner', 'Baking')).toMatchObject({
      state: 'unchanged',
      version: { major: 1, minor: 1 },
      lastEditedByViewer: true,
    })
    expect(
      (await as('owner', 'PATCH', `/courses/${baking.courseId}`, { title: 'Bread' })).status,
    ).toBe(200)
    expect(await draftOf('owner', 'Bread')).toMatchObject({ state: 'ready' })
    await as('owner', 'DELETE', `/courses/${baking.courseId}/draft`)
    const { courses } = await dashboard('owner')
    expect(courses.published.map((c) => c.title)).toEqual(['Baking'])
  })
})

describe('what waits', () => {
  it('has the draft classes whose date is near, for who runs them', async () => {
    const near = await t.createClass(profileId, null, {
      name: 'No venue',
      status: 'draft',
      venueAddress: null,
      instructorUserId: memberId,
      blocks: [on(20)],
    })
    await t.createClass(profileId, null, { name: 'Far off', status: 'draft', blocks: [on(60)] })
    const need = (await dashboard('owner')).needs.filter((n) => n.kind === 'class_draft')
    expect(need).toMatchObject([
      { classId: near.classId, className: 'No venue', problem: 'venue_address_missing' },
    ])
    expect(kinds(await dashboard('admin'))).not.toContain('class_draft')
    expect(kinds(await dashboard('member'))).toEqual([])
  })

  it('has the disputes that nobody has decided', async () => {
    const seat = await t.enrolInClass('dora@example.com', mine.classId)
    const base = {
      classId: mine.classId,
      blockId: mine.blockId,
      enrollmentId: seat.id,
      learnerUserId: seat.userId,
      requestId: 'test',
      createdAt: t.now(),
    }
    const [mark] = await t.db
      .insert(s.attendanceEvents)
      .values({ ...base, type: 'manual_mark', actorUserId: memberId, actorRole: 'member' })
      .returning()
    const [dispute] = await t.db
      .insert(s.attendanceEvents)
      .values({
        ...base,
        type: 'dispute',
        actorUserId: seat.userId,
        actorRole: 'learner',
        reason: 'I was not there',
        refersToEventId: mark?.id,
      })
      .returning()
    const disputes = async (who: string) =>
      (await dashboard(who)).needs.filter((n) => n.kind === 'dispute')
    for (const who of ['owner', 'admin'])
      expect(await disputes(who), who).toMatchObject([
        { classId: mine.classId, className: 'Mine', eventId: dispute?.id },
      ])
    expect(await disputes('member')).toEqual([])
    const decided = await as(
      'admin',
      'POST',
      `/classes/${mine.classId}/disputes/${dispute?.id}/decision`,
      { decision: 'upheld', reason: 'The register says otherwise' },
    )
    expect(decided.status, JSON.stringify(decided.body)).toBe(200)
    expect(await disputes('owner')).toEqual([])
  })

  it('tells only the owner that learners cannot pay, and who sees the plan that it is full', async () => {
    await t.db
      .update(s.payoutAccounts)
      .set({ chargesEnabled: false })
      .where(eq(s.payoutAccounts.profileId, profileId))
    expect((await dashboard('owner')).needs[0]).toEqual({ kind: 'payments', state: 'onboarding' })
    expect(kinds(await dashboard('superadmin'))).not.toContain('payments')
    expect((await dashboard('superadmin')).payments?.state).toBe('onboarding')
    await t.db
      .update(s.payoutAccounts)
      .set({ chargesEnabled: true })
      .where(eq(s.payoutAccounts.profileId, profileId))

    await t.db.update(s.plans).set({ storageBytes: 100_000_000 })
    await t.db.insert(s.mediaAssets).values({
      profileId,
      kind: 'video',
      provider: 'mux',
      status: 'ready',
      filename: 'long.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 95_000_000,
    })
    for (const who of ['owner', 'superadmin'])
      expect(kinds(await dashboard(who)), who).toContain('storage')
    expect(kinds(await dashboard('admin'))).not.toContain('storage')
  })
})
