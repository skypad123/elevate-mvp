import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Major versions (ADR 023): a full copy of a course, which takes over its address when it is
 * published. Whoever has the earlier version keeps it.
 */
let t: TestApp
let profileId: string
let site: string
const who = { owner: '', writer: '', learner: '', visitor: '' }
let states: ReturnType<typeof courseStates>

const as = (name: keyof typeof who) => (method: string, path: string, body?: unknown) =>
  t.api(method, states.teach(path), { token: who[name], body })
const owner = (method: string, path: string, body?: unknown) => as('owner')(method, path, body)
const row = async (courseId: string) =>
  (await t.db.query.courses.findFirst({ where: { id: courseId } })) as typeof s.courses.$inferSelect
const view = async (courseId: string) => (await owner('GET', `/courses/${courseId}`)).body.course
const learnerView = async (enrollmentId: string) =>
  (await t.api('GET', `/api/me/enrollments/${enrollmentId}`, { token: who.learner })).body
    .enrollment
const page = (slug: string, token?: string) =>
  t.api('GET', `/api/catalog/courses/${slug}`, { token, site })
const buy = (courseId: string, token: string) =>
  t.api('POST', `/api/checkout/courses/${courseId}`, { token, site, body: {} })
const code = (res: { status: number; body: { error?: { code: string } } }) => [
  res.status,
  res.body.error?.code,
]

async function v1(options: { priceCents?: number; videos?: 1 | 2 } = {}) {
  const course = await t.createCourse(profileId, options)
  await t.makePublishable(course)
  expect((await states.publish(course.courseId)).status).toBe(200)
  const enrollment = await t.enrol('learner@example.com', course.courseId)
  // as a purchase counts it
  await t.db.update(s.courses).set({ enrolCount: 1 }).where(eq(s.courses.id, course.courseId))
  return { ...course, enrollmentId: enrollment.id }
}
const start = async (courseId: string) => {
  const res = await owner('POST', `/courses/${courseId}/major-version`)
  expect(res.status).toBe(200)
  return res.body.course
}
async function v2(courseId: string) {
  const next = await start(courseId)
  const res = await states.publish(next.id)
  expect(res.status).toBe(200)
  return res.body.course
}

beforeAll(async () => {
  t = await createTestApp()
  const { profile } = await t.createProfile('owner@example.com', { payable: true })
  profileId = profile.id
  site = profile.siteSlug as string
  await t.addMember(profileId, 'writer@example.com', 'writer')
  who.owner = (await t.signIn('owner@example.com', 'teach')).token as string
  who.writer = (await t.signIn('writer@example.com', 'teach')).token as string
  who.learner = (await t.signIn('learner@example.com')).token as string
  who.visitor = (await t.signIn('visitor@example.com')).token as string
  states = courseStates(t, profileId, who.owner)
})
afterAll(async () => {
  await t.close()
})

describe('starting a major version', () => {
  it('copies what is published, with rows of its own and the same files', async () => {
    const c = await v1({ videos: 1 })
    await states.change(c.courseId, async () => {
      await owner('PUT', `/lessons/${await states.copyOf(c.lessonB)}/prerequisites`, {
        prerequisiteIds: [await states.copyOf(c.lessonA)],
      })
    })
    // a draft of the next minor version is not part of what is copied
    await owner('POST', `/courses/${c.courseId}/draft`)
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Not published' })
    const before = await row(c.courseId)

    const next = await start(c.courseId)
    expect(next).toMatchObject({
      status: 'draft',
      version: { major: 2, minor: 0 },
      showing: 'draft',
      title: before.title,
      summary: before.summary,
      priceCents: before.priceCents,
      enrolCount: 0,
      publishedAt: null,
    })
    const old = (await owner('GET', `/courses/${c.courseId}?version=published`)).body.course
    type L = (typeof old.lessons)[number]
    const shape = (course: { lessons: L[] }) =>
      course.lessons.map((l: L) => ({
        title: l.title,
        needs: l.prerequisiteIds.map((id: string) =>
          course.lessons.findIndex((x: L) => x.id === id),
        ),
        items: l.artefacts.map((a: L) => [a.type, a.title, a.media?.id, a.contentJson, a.quiz]),
      }))
    expect(shape(next)).toEqual(shape(old))
    const ids = (course: { lessons: L[] }) =>
      course.lessons.flatMap((l: L) => [l.id, ...l.artefacts.map((a: L) => a.id)])
    expect(ids(next).some((id: string) => ids(old).includes(id))).toBe(false)
    const copied = await row(next.id)
    expect(copied).toMatchObject({
      versionGroupId: before.versionGroupId,
      previewKey: null,
      previewSourceMediaId: null,
    })
    expect(copied.slug).not.toBe(before.slug)
    expect(await row(c.courseId)).toEqual(before)
  })

  it('gives a course one unpublished version at a time, which can be deleted', async () => {
    const c = await v1()
    const both = await Promise.all([
      owner('POST', `/courses/${c.courseId}/major-version`),
      owner('POST', `/courses/${c.courseId}/major-version`),
    ])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    const next = both.find((r) => r.status === 200)?.body.course
    expect(code(await owner('POST', `/courses/${c.courseId}/major-version`))).toEqual([
      409,
      'major_version_exists',
    ])
    expect((await owner('DELETE', `/courses/${next.id}`)).status).toBe(200)
    expect((await start(c.courseId)).version.major).toBe(2)
  })

  it('needs a published course that is not archived, and someone who may publish', async () => {
    const draft = await t.createCourse(profileId)
    const ask = (id: string) => owner('POST', `/courses/${id}/major-version`)
    expect(code(await ask(draft.courseId))).toEqual([409, 'not_published'])
    const c = await v1()
    expect((await as('writer')('POST', `/courses/${c.courseId}/major-version`)).status).toBe(403)
    await states.archive(c.courseId)
    expect(code(await ask(c.courseId))).toEqual([409, 'course_archived'])
    const d = await v1()
    await v2(d.courseId)
    expect(code(await ask(d.courseId))).toEqual([409, 'course_replaced'])
  })

  it('keeps an address of its own until it is published, whatever its title', async () => {
    const c = await v1()
    const next = await start(c.courseId)
    await owner('PATCH', `/courses/${next.id}`, { title: 'A second edition' })
    expect((await row(next.id)).slug).toBe(next.slug)
  })
})

describe('publishing a major version', () => {
  it('takes over the address and the sale, in one go', async () => {
    const c = await v1()
    const next = await start(c.courseId)
    await owner('PATCH', `/courses/${next.id}`, { title: 'Second edition' })
    const done = await states.publish(next.id)
    expect(done.body.course).toMatchObject({
      status: 'live',
      slug: c.slug,
      version: { major: 2, minor: 0 },
    })
    expect(await row(c.courseId)).toMatchObject({ status: 'replaced', slug: `${c.slug}-v1` })
    const items = (await t.api('GET', '/api/catalog/courses?limit=48', { site })).body.items
    const ids = items.map((i: { id: string }) => i.id)
    expect(ids).toContain(next.id)
    expect(ids).not.toContain(c.courseId)
    expect((await buy(c.courseId, who.visitor)).status).toBe(404)
    expect((await buy(next.id, who.visitor)).status).toBe(200)
  })

  it('leaves everything that a learner of the earlier version has', async () => {
    const c = await v1()
    const me = `/api/me/enrollments/${c.enrollmentId}`
    const { classId } = await t.createClass(profileId, c.courseId)
    const seat = await t.enrolInClass('seat@example.com', classId)
    const seatToken = (await t.signIn('seat@example.com')).token as string
    await t.api('POST', `${me}/artefacts/${c.textArtefactId}/progress`, {
      token: who.learner,
      body: { status: 'completed' },
    })
    const attempt = (
      await t.api('POST', `${me}/quizzes/${c.quizId}/attempts`, { token: who.learner })
    ).body.attempt
    /** All but the address in it, which is a link and opens what they have either way. */
    const has = async () => {
      const { course, ...rest } = await learnerView(c.enrollmentId)
      const { class: k } = (await t.api('GET', `/api/me/classes/${seat.id}`, { token: seatToken }))
        .body
      const { body } = await t.api('GET', `/api/me/classes/${seat.id}/lessons/${c.lessonA}`, {
        token: seatToken,
      })
      return {
        rest,
        title: course.title,
        seat: k.id,
        lesson: { ...body.lesson, course: { ...body.lesson.course, slug: undefined } },
        attempts: await t.db.query.quizAttempts.findMany({ where: { quizId: c.quizId } }),
      }
    }
    const before = await has()
    const next = await start(c.courseId)
    await owner('DELETE', `/lessons/${next.lessons[1].id}`)
    await owner('PATCH', `/lessons/${next.lessons[0].id}`, { title: 'All new' })
    expect((await states.publish(next.id)).status).toBe(200)
    expect(await has()).toEqual(before)

    // and they can finish it, with a certificate
    const submitted = await t.api(
      'POST',
      `${me}/quizzes/${c.quizId}/attempts/${attempt.id}/submit`,
      {
        token: who.learner,
        body: { answers: { q1: 'a' } },
      },
    )
    expect(submitted.status).toBe(200)
    const after = await learnerView(c.enrollmentId)
    expect(after.certificateId).toBeTruthy()
    const cert = await t.db.query.certificates.findFirst({ where: { id: after.certificateId } })
    const verified = await t.api('GET', `/api/certificates/verify/${cert?.token}`)
    expect(verified.status).toBe(200)
    // its link opens for anyone: on the version that is on sale now
    const slug = (verified.body.pageUrl as string).split('/course/')[1] as string
    expect((await page(slug)).body.course.id).toBe(next.id)
  })

  it('lets one of two people through', async () => {
    const c = await v1()
    const next = await start(c.courseId)
    const both = await Promise.all([states.publish(next.id), states.publish(next.id)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    const live = await t.db.query.courses.findMany({
      where: { versionGroupId: (await row(c.courseId)).versionGroupId, status: 'live' },
    })
    expect(live.map((l) => l.id)).toEqual([next.id])
  })

  it('takes over the hold of a course that is on hold, and waits for one that is archived', async () => {
    const held = await v1()
    await states.hold(held.courseId)
    const sent = t.mailer.sent.length
    const two = await v2(held.courseId)
    expect((await row(held.courseId)).status).toBe('replaced')
    expect(await row(two.id)).toMatchObject({ status: 'on_hold', slug: held.slug })
    // nobody can enrol, so nobody is told that it is on the site
    expect(t.mailer.sent).toHaveLength(sent)
    expect((await states.resume(two.id)).body.course.status).toBe('live')

    const c = await v1()
    const next = await start(c.courseId)
    await states.archive(c.courseId)
    expect(code(await states.publish(next.id))).toEqual([409, 'previous_version_archived'])
    expect((await row(next.id)).status).toBe('draft')
    await states.restore(c.courseId)
    expect((await states.publish(next.id)).status).toBe(200)
  })

  it('makes its own clip and deletes the earlier one', async () => {
    const c = await v1({ videos: 1 })
    const old = (await row(c.courseId)).previewKey as string
    expect(t.storage.objects.has(old)).toBe(true)
    const next = await v2(c.courseId)
    expect(t.storage.objects.has(old)).toBe(false)
    expect((await row(c.courseId)).previewKey).toBeNull()
    expect((await row(next.id)).previewKey).toContain(next.id)
  })

  it('says first which version it replaces, and the classes that stop selling', async () => {
    const c = await v1({ priceCents: 50000 })
    const { classId } = await t.createClass(profileId, c.courseId)
    const next = await start(c.courseId)
    const changes = (await owner('GET', `/courses/${next.id}/draft`)).body.changes
    expect(changes.version).toEqual({ major: 2, minor: 0 })
    expect(changes.replaces).toMatchObject({
      version: { major: 1, minor: 0 },
      enrolCount: 1,
      classes: [{ id: classId }],
    })
    await owner('POST', `/courses/${c.courseId}/draft`)
    expect((await owner('GET', `/courses/${c.courseId}/draft`)).body.changes.replaces).toBeNull()
  })
})

describe('a replaced version', () => {
  it('still gets minor versions, and never goes back on sale', async () => {
    const c = await v1()
    const next = await v2(c.courseId)
    expect((await owner('POST', `/courses/${c.courseId}/draft`)).status).toBe(200)
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Corrected' })
    const done = await states.publish(c.courseId)
    expect(done.body.course).toMatchObject({
      status: 'replaced',
      version: { major: 1, minor: 1 },
    })
    expect((await learnerView(c.enrollmentId)).lessons[0].title).toBe('Corrected')
    expect((await row(next.id)).status).toBe('live')
    expect((await view(next.id)).lessons[0].title).toBe('First lesson')
    expect(code(await states.hold(c.courseId))).toEqual([409, 'not_live'])
    expect(code(await states.archive(c.courseId))).toEqual([409, 'course_replaced'])
    expect(code(await states.publish(c.courseId))).toEqual([409, 'already_live'])
  })

  it('is not deleted while the course has other versions, nor is the one on top of it', async () => {
    const c = await v1()
    await t.db.delete(s.enrollments).where(eq(s.enrollments.courseId, c.courseId))
    const next = await v2(c.courseId)
    expect(code(await owner('DELETE', `/courses/${c.courseId}`))).toEqual([409, 'has_versions'])
    await states.archive(next.id)
    expect(code(await owner('DELETE', `/courses/${next.id}`))).toEqual([409, 'has_versions'])
  })

  it('cannot be linked to a class that did not have it', async () => {
    const c = await v1()
    await v2(c.courseId)
    const other = await v1()
    const made = await t.createClass(profileId, other.courseId, { status: 'draft' })
    const linked = await t.api('PUT', states.teach(`/classes/${made.classId}/courses`), {
      token: who.owner,
      body: { courseIds: [other.courseId, c.courseId] },
    })
    expect(code(linked)).toEqual([409, 'course_replaced'])
  })
})

describe('the course site', () => {
  it('opens the version a learner has, and the one on sale for everyone else', async () => {
    const c = await v1()
    const { classId } = await t.createClass(profileId, c.courseId)
    await t.enrolInClass('learner@example.com', classId)
    const next = await v2(c.courseId)
    const opens = async (slug: string, token?: string) => (await page(slug, token)).body.course
    for (const slug of [c.slug, `${c.slug}-v1`]) {
      expect((await opens(slug)).id).toBe(next.id)
      expect((await opens(slug, who.visitor)).id).toBe(next.id)
      expect(await opens(slug, who.learner)).toMatchObject({
        id: c.courseId,
        viewer: { enrollmentId: c.enrollmentId },
        viewerClassSeats: [{ classId }],
      })
    }
    // on hold: there for the learner only
    await states.hold(next.id)
    expect((await page(c.slug)).status).toBe(404)
    expect((await opens(c.slug, who.learner)).id).toBe(c.courseId)
  })

  it('does not show a version that is not published, except to its teachers', async () => {
    const c = await v1()
    const next = await start(c.courseId)
    await owner('PATCH', `/courses/${next.id}`, { title: 'Secret plans' })
    expect((await page(next.slug, who.visitor)).body.course.id).toBe(c.courseId)
    const teacher = (await t.signIn('owner@example.com')).token as string
    expect((await page(next.slug, teacher)).body.course.id).toBe(next.id)
  })

  it('counts the learners of every version, and sorts by them', async () => {
    const many = await v1()
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com'])
      await t.enrol(email, many.courseId)
    const few = await v1()
    for (const email of ['a@example.com', 'b@example.com']) await t.enrol(email, few.courseId)
    await t.db.update(s.courses).set({ enrolCount: 500 }).where(eq(s.courses.id, many.courseId))
    await t.db.update(s.courses).set({ enrolCount: 400 }).where(eq(s.courses.id, few.courseId))
    const next = await v2(many.courseId)
    expect((await page(many.slug)).body.course.enrolCount).toBe(500)
    const popular = (await t.api('GET', '/api/catalog/courses?sort=popular&limit=2', { site })).body
      .items
    expect(popular.map((i: { id: string; enrolCount: number }) => [i.id, i.enrolCount])).toEqual([
      [next.id, 500],
      [few.courseId, 400],
    ])
  })
})

describe('buying across versions', () => {
  it('sells a learner one version only', async () => {
    const c = await v1()
    const next = await v2(c.courseId)
    expect(code(await buy(next.id, who.learner))).toEqual([409, 'already_enrolled'])
    // one whose enrolment was refunded can come back, on the new version
    await t.db
      .update(s.enrollments)
      .set({ status: 'refunded' })
      .where(eq(s.enrollments.id, c.enrollmentId))
    expect((await buy(next.id, who.learner)).body.kind).toBe('redirect')
  })

  it('gives the version they were paying for to someone already at the till', async () => {
    const c = await v1()
    const token = (await t.signIn('paying@example.com')).token as string
    const session = (await buy(c.courseId, token)).body.sessionId as string
    await v2(c.courseId)
    expect((await t.stripeWebhook(t.payments.completeCheckout(session))).status).toBe(200)
    const mine = (await t.api('GET', '/api/me/enrollments', { token, site })).body.items
    expect(mine.map((m: { course: { id: string } }) => m.course.id)).toEqual([c.courseId])
  })

  it('does not take the money twice from someone who paid for the earlier version meanwhile', async () => {
    const c = await v1()
    const token = (await t.signIn('twice@example.com')).token as string
    const session = (await buy(c.courseId, token)).body.sessionId as string
    const next = await v2(c.courseId)
    // paid at Stripe, and the webhook has not arrived
    t.payments.completeCheckout(session)
    expect((await buy(next.id, token)).body.kind).toBe('enrolled')
    const mine = (await t.api('GET', '/api/me/enrollments', { token, site })).body.items
    expect(mine.map((m: { course: { id: string } }) => m.course.id)).toEqual([c.courseId])
  })

  it('takes a promo code of the course on any version', async () => {
    const c = await v1()
    await t.db
      .insert(s.promoCodes)
      .values({ code: 'EDITION', type: 'percent', value: 10, courseId: c.courseId })
    const next = await v2(c.courseId)
    const quote = (courseId: string) =>
      t.api('POST', '/api/checkout/quote', {
        token: who.visitor,
        site,
        body: { courseId, promoCode: 'EDITION' },
      })
    expect((await quote(next.id)).body.promo.code).toBe('EDITION')
    const other = await v1()
    expect(code(await quote(other.courseId))).toEqual([400, 'promo_wrong_course'])
  })
})

describe('the versions of a course in Teach', () => {
  it('lists the course once, and its versions with their log on each of them', async () => {
    const c = await v1()
    await states.change(c.courseId, async () => {
      await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Fixed' })
    })
    t.advanceClock(1000)
    const next = await start(c.courseId)
    const listed = async () =>
      (await owner('GET', '/courses')).body.items.filter((i: { id: string }) =>
        [c.courseId, next.id].includes(i.id),
      )
    // while the next version is being written, the card is the one on sale
    expect(await listed()).toMatchObject([
      {
        id: c.courseId,
        version: { major: 1, minor: 1 },
        drafts: [{ courseId: next.id, version: { major: 2, minor: 0 }, editor: null }],
      },
    ])
    for (const id of [c.courseId, next.id]) {
      const { versions } = await view(id)
      expect(versions).toMatchObject([
        {
          id: next.id,
          version: { major: 2, minor: 0 },
          copiedFrom: { major: 1, minor: 1 },
          releases: [],
        },
        {
          id: c.courseId,
          version: { major: 1, minor: 1 },
          status: 'live',
          enrolCount: 1,
          copiedFrom: null,
          releases: [{ minor: 1 }, { minor: 0 }],
        },
      ])
    }
    await states.publish(next.id)
    expect(await listed()).toMatchObject([
      { id: next.id, version: { major: 2, minor: 0 }, drafts: [], enrolCount: 1 },
    ])
  })

  it('keeps one line of earnings for each version, labelled once there are two', async () => {
    const c = await v1()
    const lines = async (ids: string[]) =>
      (await owner('GET', '/earnings')).body.earnings.courses
        .filter((l: { courseId: string }) => ids.includes(l.courseId))
        .map((l: { courseId: string; major: number | null }) => [l.courseId, l.major])
    expect(await lines([c.courseId])).toEqual([[c.courseId, null]])
    const next = await v2(c.courseId)
    expect(new Map(await lines([c.courseId, next.id]))).toEqual(
      new Map([
        [c.courseId, 1],
        [next.id, 2],
      ]),
    )
    const one = (await owner('GET', `/earnings/courses/${next.id}`)).body.earnings.course
    expect(one.major).toBe(2)
  })

  it('opens no second payment page while the one of the earlier version can still be paid', async () => {
    const c = await v1({ priceCents: 5000 })
    const token = (await t.signIn('stuck@example.com')).token as string
    const first = (await buy(c.courseId, token)).body.sessionId as string
    const next = await v2(c.courseId)
    const expire = t.payments.expireCheckoutSession
    t.payments.expireCheckoutSession = async () => {
      throw new Error('Stripe timed out')
    }
    try {
      expect(code(await buy(next.id, token))).toEqual([409, 'earlier_payment_open'])
    } finally {
      t.payments.expireCheckoutSession = expire
    }
    const again = await buy(next.id, token)
    expect(again.body.kind).toBe('redirect')
    expect(() => t.payments.completeCheckout(first)).toThrow('has expired')
  })

  it('gives each class the price of its own version', async () => {
    const c = await v1({ priceCents: 5000 })
    const next = await start(c.courseId)
    await owner('PUT', `/courses/${next.id}/price`, { priceCents: 90000 })
    expect((await states.publish(next.id)).status).toBe(200)
    await t.optIn(profileId)
    const DAY = 86_400_000
    const { classId } = await t.createClass(profileId, next.id, {
      blocks: [{ startMs: 14 * DAY, endMs: 14.1 * DAY }],
    })
    const { course } = (await page(c.slug, who.learner)).body
    expect(course).toMatchObject({ id: c.courseId, priceCents: 5000 })
    expect(course.classes).toMatchObject([{ id: classId, priceCents: 90000 }])
  })

  it('corrects a replaced version while the organisation cannot be paid', async () => {
    const c = await v1()
    await v2(c.courseId)
    const account = eq(s.payoutAccounts.profileId, profileId)
    await t.db.update(s.payoutAccounts).set({ chargesEnabled: false }).where(account)
    try {
      await owner('POST', `/courses/${c.courseId}/draft`)
      await owner('PATCH', `/courses/${c.courseId}`, { summary: 'A correction for them.' })
      expect((await states.publish(c.courseId)).body.course).toMatchObject({
        status: 'replaced',
        version: { major: 1, minor: 1 },
      })
    } finally {
      await t.db.update(s.payoutAccounts).set({ chargesEnabled: true }).where(account)
    }
  })
})
