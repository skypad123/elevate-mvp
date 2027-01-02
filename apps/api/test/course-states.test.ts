import { schema as s } from '@elevate/db'
import { eq, isNotNull } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Draft, live and archived (ADR 021): a course is edited only as a draft, and whoever has enrolled
 * keeps the version that was last published. Each case has its own course with a learner on it.
 *
 * The fixture course has two lessons: "First lesson" with a text artefact, and "Second lesson"
 * with a quiz artefact.
 */
let t: TestApp
let profileId: string
let site: string
let owner: string
let writer: string
let learner: string
let states: ReturnType<typeof courseStates>

type Lesson = {
  id: string
  sourceId: string | null
  title: string
  prerequisiteIds: string[]
  artefacts: Array<{ id: string; sourceId: string | null; title: string }>
}
const titles = (course: { lessons: Array<{ title: string }> }) => course.lessons.map((l) => l.title)
const teach = (path: string) => states.teach(path)
const as = (token: string) => (method: string, path: string, body?: unknown) =>
  t.api(method, teach(path), { token, body })

async function liveCourse(options: { priceCents?: number } = {}) {
  const course = await t.createCourse(profileId, { status: 'live', ...options })
  await t.makePublishable(course)
  const enrollment = await t.enrol('learner@example.com', course.courseId)
  return { ...course, enrollmentId: enrollment.id }
}
const view = async (courseId: string) =>
  (await t.api('GET', teach(`/courses/${courseId}`), { token: owner })).body.course
const learnerView = async (enrollmentId: string) =>
  (await t.api('GET', `/api/me/enrollments/${enrollmentId}`, { token: learner })).body.enrollment
const page = (slug: string, token?: string) =>
  t.api('GET', `/api/catalog/courses/${slug}`, { token, site })
const row = (courseId: string) => t.db.query.courses.findFirst({ where: { id: courseId } })
const audits = async (courseId: string) =>
  (
    await t.db.query.auditLog.findMany({
      where: { entityId: courseId },
      orderBy: { createdAt: 'asc' },
    })
  ).map((a) => a.action)

const question = (id: string, prompt: string) => ({
  id,
  prompt,
  options: [
    { id: 'a', text: 'Yes', correct: true },
    { id: 'b', text: 'No', correct: false },
  ],
})
const words = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** Every draft row in the database, in all four tables. */
async function draftRows(): Promise<number> {
  const counts = await Promise.all([
    t.db.select().from(s.lessons).where(isNotNull(s.lessons.changeSetId)),
    t.db.select().from(s.artefacts).where(isNotNull(s.artefacts.changeSetId)),
    t.db.select().from(s.quizzes).where(isNotNull(s.quizzes.changeSetId)),
    t.db.select().from(s.lessonPrerequisites).where(isNotNull(s.lessonPrerequisites.changeSetId)),
  ])
  return counts.reduce((n, rows) => n + rows.length, 0)
}

beforeAll(async () => {
  t = await createTestApp()
  const { profile } = await t.createProfile('owner@example.com', { payable: true })
  profileId = profile.id
  site = profile.siteSlug as string
  await t.addMember(profileId, 'writer@example.com', 'writer')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
  learner = (await t.signIn('learner@example.com')).token as string
  states = courseStates(t, profileId, owner)
})
afterAll(async () => {
  await t.close()
})

describe('the moves between draft, live and archived', () => {
  it('goes live, back to draft, to the archive and back, and records each move', async () => {
    const c = await liveCourse()
    const status = async () => (await row(c.courseId))?.status
    expect((await states.unpublish(c.courseId)).body.course.status).toBe('draft')
    expect((await states.publish(c.courseId)).body.course.status).toBe('live')
    expect((await states.archive(c.courseId)).body.course.status).toBe('archived')
    // never straight back on sale
    expect((await states.restore(c.courseId)).body.course.status).toBe('draft')
    expect((await states.archive(c.courseId)).body.course.status).toBe('archived')
    expect(await status()).toBe('archived')
    expect(await audits(c.courseId)).toEqual([
      'course.unpublish',
      'course.publish',
      'course.archive',
      'course.restore',
      'course.archive',
    ])
  })

  it('refuses a move from a state it does not start in, and changes nothing', async () => {
    const codes = async (courseId: string) => {
      const out: Record<string, string | undefined> = {}
      for (const move of ['publish', 'unpublish', 'archive', 'restore'] as const) {
        const before = await row(courseId)
        const res = await states[move](courseId)
        if (res.status === 200) throw new Error(`${move} was not refused`)
        expect(res.status).toBe(409)
        expect(await row(courseId)).toEqual(before)
        out[move] = res.body.error.code
        if (move === 'unpublish') break
      }
      return out
    }
    const live = await liveCourse()
    expect((await states.publish(live.courseId)).body.error.code).toBe('already_live')
    expect((await states.restore(live.courseId)).body.error.code).toBe('not_archived')
    await states.archive(live.courseId)
    expect(await codes(live.courseId)).toEqual({
      publish: 'course_archived',
      unpublish: 'not_live',
    })
    expect((await states.archive(live.courseId)).body.error.code).toBe('course_archived')
    const draft = await t.createCourse(profileId)
    expect((await states.unpublish(draft.courseId)).body.error.code).toBe('not_live')
  })

  it('keeps every move from a writer, and answers 404 to another organisation', async () => {
    const c = await liveCourse()
    const stranger = (await t.createProfile('stranger@example.com')).profile.id
    const strangerToken = (await t.signIn('stranger@example.com', 'teach')).token as string
    for (const move of ['publish', 'unpublish', 'archive', 'restore'] as const) {
      expect((await states[move](c.courseId, writer)).status, move).toBe(403)
      const res = await t.api(
        'POST',
        `/api/teach/profiles/${stranger}/courses/${c.courseId}/${move}`,
        { token: strangerToken },
      )
      expect(res.status, move).toBe(404)
    }
    expect((await row(c.courseId))?.status).toBe('live')
  })

  it('publishes only what its checklist lets through, and leaves the learners version as it was', async () => {
    const c = await liveCourse()
    await states.unpublish(c.courseId)
    for (const lesson of (await view(c.courseId)).lessons as Lesson[])
      expect((await as(owner)('DELETE', `/lessons/${lesson.id}`)).status).toBe(200)
    const refused = await states.publish(c.courseId)
    expect(refused.status).toBe(422)
    expect(refused.body.error.details.map((p: { code: string }) => p.code)).toContain('no_lessons')
    expect((await row(c.courseId))?.status).toBe('draft')
    expect(titles(await learnerView(c.enrollmentId))).toEqual(['First lesson', 'Second lesson'])
  })

  it('sends the "is live" email on the first publication only, and keeps the first date', async () => {
    const c = await liveCourse()
    const first = (await row(c.courseId))?.publishedAt
    const sent = t.mailer.sent.length
    await states.change(c.courseId, async () => {
      t.advanceClock(60 * 60_000)
    })
    expect(t.mailer.sent).toHaveLength(sent)
    expect((await row(c.courseId))?.publishedAt).toEqual(first)
  })

  it('lets one of two people publishing at once through', async () => {
    const c = await liveCourse()
    await states.unpublish(c.courseId)
    const both = await Promise.all([states.publish(c.courseId), states.publish(c.courseId)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect((await audits(c.courseId)).filter((a) => a === 'course.publish')).toHaveLength(1)
  })
})

describe('what a learner has while the course is a draft', () => {
  it('shows nothing of the draft until it is published, and then all of it', async () => {
    const c = await liveCourse()
    const before = await learnerView(c.enrollmentId)
    await states.unpublish(c.courseId)
    expect(await learnerView(c.enrollmentId)).toEqual(before)

    const copyA = await states.copyOf(c.lessonA)
    const copyText = await states.copyOf(c.textArtefactId)
    await as(writer)('PATCH', `/lessons/${copyA}`, { title: 'First lesson, rewritten' })
    await as(writer)('PATCH', `/artefacts/${copyText}`, { contentJson: words('New words.') })
    const grown = await as(owner)('POST', `/courses/${c.courseId}/lessons`, {
      title: 'Third lesson',
    })
    const third = grown.body.course.lessons.at(-1) as Lesson
    const item = await as(owner)('POST', `/lessons/${third.id}/artefacts`, {
      type: 'text',
      title: 'New reading',
    })
    const reading = item.body.course.lessons.at(-1).artefacts[0].id
    await as(owner)('PATCH', `/artefacts/${reading}`, { contentJson: words('More to read.') })
    await as(owner)('PATCH', `/courses/${c.courseId}`, { title: 'A better title' })
    await as(owner)('PUT', `/courses/${c.courseId}/price`, { priceCents: 7000 })

    // the teacher sees the draft, everywhere in Teach
    const draft = await view(c.courseId)
    expect(draft).toMatchObject({ title: 'A better title', priceCents: 7000, slug: c.slug })
    expect(titles(draft)).toEqual(['First lesson, rewritten', 'Second lesson', 'Third lesson'])
    const listed = (await as(owner)('GET', '/courses')).body.items.find(
      (i: { id: string }) => i.id === c.courseId,
    )
    expect(listed).toMatchObject({ title: 'A better title', priceCents: 7000, lessonCount: 3 })

    // the learner does not: not in the lesson, not in My Learning, not by naming a draft row
    expect(await learnerView(c.enrollmentId)).toEqual(before)
    const mine = (await t.api('GET', '/api/me/enrollments', { token: learner, site })).body.items
    const card = mine.find((i: { id: string }) => i.id === c.enrollmentId)
    expect(card.course).toMatchObject({ title: 'Fixture course', priceCents: 5000, lessonCount: 2 })
    for (const path of [`lessons/${copyA}`, `lessons/${third.id}`])
      expect(
        (await t.api('GET', `/api/me/enrollments/${c.enrollmentId}/${path}`, { token: learner }))
          .status,
      ).toBe(404)
    // and Support reads what the learners have
    await t.grantRole('agent@example.com', 'support_agent')
    const agent = (await t.signIn('agent@example.com', 'support')).token as string
    const support = await t.api('GET', `/api/support/courses/${c.courseId}`, { token: agent })
    expect(support.body.course).toMatchObject({ title: 'Fixture course', status: 'draft' })
    expect(titles(support.body.course)).toEqual(['First lesson', 'Second lesson'])

    expect((await states.publish(c.courseId)).status).toBe(200)
    const after = await learnerView(c.enrollmentId)
    expect(after.course.title).toBe('A better title')
    expect(titles(after)).toEqual(['First lesson, rewritten', 'Second lesson', 'Third lesson'])
    // published rows keep their IDs, and what was added keeps the one it had in the draft
    expect(after.lessons.map((l: Lesson) => l.id)).toEqual([c.lessonA, c.lessonB, third.id])
    expect(await row(c.courseId)).toMatchObject({ priceCents: 7000, slug: c.slug })
  })

  it('keeps progress and quiz attempts, and takes both on while the course is a draft', async () => {
    const c = await liveCourse()
    await states.unpublish(c.courseId)
    const me = `/api/me/enrollments/${c.enrollmentId}`
    const done = await t.api('POST', `${me}/artefacts/${c.textArtefactId}/progress`, {
      token: learner,
      body: { status: 'completed' },
    })
    expect(done.status).toBe(200)
    const attempt = await t.api('POST', `${me}/quizzes/${c.quizId}/attempts`, { token: learner })
    expect(attempt.status).toBe(200)

    const edit = await as(writer)(
      'PUT',
      `/artefacts/${await states.copyOf(c.quizArtefactId)}/quiz`,
      {
        passMarkPercent: 50,
        questions: [question('q1', 'Ready?'), question('q2', 'A second question?')],
      },
    )
    expect(edit.status).toBe(200)
    const lesson = async () =>
      (await t.api('GET', `${me}/lessons/${c.lessonB}`, { token: learner })).body.lesson
    expect((await lesson()).artefacts[0].quiz.questions).toHaveLength(1)

    expect((await states.publish(c.courseId)).status).toBe(200)
    expect((await lesson()).artefacts[0]).toMatchObject({ quizId: c.quizId })
    expect((await lesson()).artefacts[0].quiz.questions).toHaveLength(2)
    const attempts = await t.db.query.quizAttempts.findMany({ where: { quizId: c.quizId } })
    expect(attempts.map((a) => a.id)).toEqual([attempt.body.attempt.id])
    expect((await learnerView(c.enrollmentId)).lessons[0].artefacts[0].progress.status).toBe(
      'completed',
    )
  })

  it('applies deletions, order and prerequisites, between old and new lessons', async () => {
    const c = await liveCourse()
    await states.change(c.courseId, async () => {
      const gate = await as(owner)(
        'PUT',
        `/lessons/${await states.copyOf(c.lessonB)}/prerequisites`,
        {
          prerequisiteIds: [await states.copyOf(c.lessonA)],
        },
      )
      expect(gate.status).toBe(200)
    })
    const gated = async () =>
      (await learnerView(c.enrollmentId)).lessons.map((l: { status: string }) => l.status)
    expect(await gated()).toEqual(['available', 'locked'])

    await states.unpublish(c.courseId)
    const a = await states.copyOf(c.lessonA)
    const b = await states.copyOf(c.lessonB)
    const added: string[] = []
    for (const title of ['Third lesson', 'Fourth lesson']) {
      const res = await as(writer)('POST', `/courses/${c.courseId}/lessons`, { title })
      const id = res.body.course.lessons.at(-1).id as string
      const item = await as(writer)('POST', `/lessons/${id}/artefacts`, {
        type: 'text',
        title: 'Reading',
      })
      await as(writer)('PATCH', `/artefacts/${item.body.course.lessons.at(-1).artefacts[0].id}`, {
        contentJson: words('Text.'),
      })
      added.push(id)
    }
    const [third, fourth] = added as [string, string]
    for (const [lesson, needs] of [
      [b, []],
      [a, [b]],
      [third, [a]],
      [fourth, [third]],
    ] as const)
      expect(
        (await as(writer)('PUT', `/lessons/${lesson}/prerequisites`, { prerequisiteIds: needs }))
          .status,
      ).toBe(200)
    const loop = await as(writer)('PUT', `/lessons/${b}/prerequisites`, {
      prerequisiteIds: [fourth],
    })
    expect(loop.status).toBe(422)
    // a published ID names nothing that can be edited
    expect((await as(writer)('PATCH', `/lessons/${c.lessonA}`, { title: 'No' })).status).toBe(404)
    const order = await as(writer)('PUT', `/courses/${c.courseId}/lessons/order`, {
      ids: [b, a, third, fourth],
    })
    expect(order.status).toBe(200)
    expect(await gated()).toEqual(['available', 'locked'])

    const published = (await states.publish(c.courseId)).body.course as { lessons: Lesson[] }
    expect(published.lessons.map((l) => [l.id, l.prerequisiteIds])).toEqual([
      [c.lessonB, []],
      [c.lessonA, [c.lessonB]],
      [third, [c.lessonA]],
      [fourth, [third]],
    ])

    // and a lesson that is deleted goes for learners when the draft is published, not before
    await states.unpublish(c.courseId)
    await as(owner)('DELETE', `/lessons/${await states.copyOf(c.lessonB)}`)
    expect(titles(await learnerView(c.enrollmentId))).toContain('Second lesson')
    await states.publish(c.courseId)
    expect(titles(await learnerView(c.enrollmentId))).toEqual([
      'First lesson',
      'Third lesson',
      'Fourth lesson',
    ])
    expect(await t.db.query.quizzes.findFirst({ where: { id: c.quizId } })).toBeUndefined()
  })

  it('leaves no draft rows behind, and a round trip with no edits changes nothing', async () => {
    const c = await liveCourse()
    const open = await draftRows()
    const content = () =>
      t.db.query.lessons.findMany({
        where: { courseId: c.courseId, changeSetId: { isNull: true } },
        orderBy: { position: 'asc' },
        with: { artefacts: { with: { quiz: true } }, prerequisites: true },
      })
    const before = await content()
    await states.unpublish(c.courseId)
    // 2 lessons, 2 artefacts, 1 quiz
    expect(await draftRows()).toBe(open + 5)
    await states.publish(c.courseId)
    expect(await draftRows()).toBe(open)
    // not even `updated_at`
    expect(await content()).toEqual(before)
  })

  it('issues a certificate for the published version of an archived course', async () => {
    const c = await liveCourse()
    await states.archive(c.courseId)
    const me = `/api/me/enrollments/${c.enrollmentId}`
    await t.api('POST', `${me}/artefacts/${c.textArtefactId}/progress`, {
      token: learner,
      body: { status: 'completed' },
    })
    const attempt = await t.api('POST', `${me}/quizzes/${c.quizId}/attempts`, { token: learner })
    const submitted = await t.api(
      'POST',
      `${me}/quizzes/${c.quizId}/attempts/${attempt.body.attempt.id}/submit`,
      { token: learner, body: { answers: { q1: 'a' } } },
    )
    expect(submitted.status).toBe(200)
    const after = await learnerView(c.enrollmentId)
    expect(after.completedAt).toBeTruthy()
    expect(after.certificateId).toBeTruthy()
  })
})

describe('the course site and the checkout', () => {
  it('lists and sells a live course only, and keeps its page for the people who have it', async () => {
    const c = await liveCourse()
    await t.signIn('visitor@example.com')
    const visitor = (await t.signIn('visitor@example.com')).token as string
    const listed = async () =>
      (await t.api('GET', '/api/catalog/courses?limit=48', { site })).body.items.some(
        (i: { id: string }) => i.id === c.courseId,
      )
    const buy = () =>
      t.api('POST', `/api/checkout/courses/${c.courseId}`, { token: visitor, site, body: {} })
    const quote = () =>
      t.api('POST', '/api/checkout/quote', { token: visitor, site, body: { courseId: c.courseId } })
    const answers = async () => [
      await listed(),
      (await page(c.slug)).status,
      (await page(c.slug, visitor)).status,
      (await page(c.slug, learner)).status,
      (await quote()).status,
      (await buy()).status,
    ]
    const onSale = [true, 200, 200, 200, 200, 200]
    const offSale = [false, 404, 404, 200, 404, 404]
    await states.unpublish(c.courseId)
    expect(await answers()).toEqual(offSale)
    await states.archive(c.courseId)
    expect(await answers()).toEqual(offSale)
    await states.restore(c.courseId)
    expect(await answers()).toEqual(offSale)
    await states.publish(c.courseId)
    expect(await answers()).toEqual(onSale)
  })

  it('lets someone who was already paying finish, at the price they were shown', async () => {
    const c = await liveCourse({ priceCents: 5000 })
    const token = (await t.signIn('paying@example.com')).token as string
    const started = await t.api('POST', `/api/checkout/courses/${c.courseId}`, {
      token,
      site,
      body: {},
    })
    expect(started.body.kind).toBe('redirect')
    const session: string = started.body.sessionId

    await states.unpublish(c.courseId)
    await as(owner)('PUT', `/courses/${c.courseId}/price`, { priceCents: 9000 })
    expect((await t.stripeWebhook(t.payments.completeCheckout(session))).status).toBe(200)
    const payment = await t.db.query.payments.findFirst({
      where: { stripeCheckoutSessionId: session },
    })
    expect(payment?.amountCents).toBe(5000)
    const theirs = (await t.api('GET', '/api/me/enrollments', { token, site })).body.items
    expect(theirs).toHaveLength(1)
    expect(theirs[0]).toMatchObject({ status: 'active', course: { id: c.courseId } })
  })
})

describe('editing a draft', () => {
  it('edits a course that was never published in place, with no copy', async () => {
    const before = await draftRows()
    const c = await t.createCourse(profileId)
    const res = await as(writer)('PATCH', `/lessons/${c.lessonA}`, { title: 'Renamed' })
    expect(res.status).toBe(200)
    expect(res.body.course.lessons[0]).toMatchObject({ id: c.lessonA, title: 'Renamed' })
    expect(await draftRows()).toBe(before)
    // its address still follows its title; once published it stays
    await as(writer)('PATCH', `/courses/${c.courseId}`, { title: 'A name of its own' })
    expect((await row(c.courseId))?.slug).toMatch(/^a-name-of-its-own/)
  })

  it('writes an edit that meets a publication to one version or refuses it, never to both', async () => {
    const c = await liveCourse()
    await states.unpublish(c.courseId)
    const copy = await states.copyOf(c.lessonA)
    const [published, edited] = await Promise.all([
      states.publish(c.courseId),
      // by the same person: someone else's lock would refuse the publication (draft-lock.test.ts)
      as(owner)('PATCH', `/lessons/${copy}`, { title: 'At the last moment' }),
    ])
    expect(published.status).toBe(200)
    const live = titles(await learnerView(c.enrollmentId))[0]
    expect(live).toBe(edited.status === 200 ? 'At the last moment' : 'First lesson')
  })

  it('keeps the draft through the archive', async () => {
    const c = await liveCourse()
    await states.unpublish(c.courseId)
    await as(owner)('PATCH', `/courses/${c.courseId}`, { title: 'Half done' })
    await as(owner)('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, {
      title: 'Half done too',
    })
    await states.archive(c.courseId)
    await states.restore(c.courseId)
    const draft = await view(c.courseId)
    expect(draft.title).toBe('Half done')
    expect(titles(draft)[0]).toBe('Half done too')
    expect((await row(c.courseId))?.title).toBe('Fixture course')
  })

  it('counts the files of both versions as used, and frees one when neither has it', async () => {
    const c = await t.createCourse(profileId, { status: 'live', videos: 1 })
    await t.makePublishable(c)
    const cover = (await row(c.courseId))?.thumbnailMediaId as string
    const unused = async () =>
      (await as(owner)('GET', '/files?unused=1')).body.items.map((f: { id: string }) => f.id)
    const [next] = await t.db
      .insert(s.mediaAssets)
      .values({
        profileId,
        kind: 'image',
        provider: 'local',
        status: 'ready',
        storageKey: 'public/another-cover.png',
        filename: 'another.png',
        mimeType: 'image/png',
      })
      .returning()
    const nextId = next?.id as string
    expect(await unused()).toContain(nextId)
    await states.unpublish(c.courseId)
    const saved = await as(owner)('PATCH', `/courses/${c.courseId}`, { thumbnailMediaId: nextId })
    expect(saved.body.course.thumbnail.id).toBe(nextId)
    await as(owner)(
      'DELETE',
      `/artefacts/${await states.copyOf(c.videos[0]?.artefactId as string)}`,
    )
    // learners still have the old picture and the video; the draft has the new picture
    for (const id of [cover, nextId, c.videos[0]?.mediaId]) expect(await unused()).not.toContain(id)
    await states.publish(c.courseId)
    expect((await row(c.courseId))?.thumbnailMediaId).toBe(nextId)
    expect(await unused()).toEqual(expect.arrayContaining([cover, c.videos[0]?.mediaId]))
    expect(await unused()).not.toContain(nextId)
  })

  it('deletes an archived or unpublished course nobody is enrolled in, with its copy', async () => {
    const c = await t.createCourse(profileId, { status: 'live' })
    await states.unpublish(c.courseId)
    const withCopy = await draftRows()
    expect((await as(owner)('DELETE', `/courses/${c.courseId}`)).status).toBe(200)
    expect(await draftRows()).toBe(withCopy - 5)
    const held = await liveCourse()
    await states.archive(held.courseId)
    const refused = await as(owner)('DELETE', `/courses/${held.courseId}`)
    expect(refused.body.error.code).toBe('has_enrollments')
  })
})

describe('classes of a course that is not live', () => {
  it('keeps a published class and its learners, and opens its lessons from the published version', async () => {
    const c = await liveCourse()
    const { classId } = await t.createClass(profileId, c.courseId)
    const seat = await t.enrolInClass('seat@example.com', classId)
    const token = (await t.signIn('seat@example.com')).token as string
    const lesson = () => t.api('GET', `/api/me/classes/${seat.id}/lessons/${c.lessonA}`, { token })
    expect((await lesson()).status).toBe(200)
    await states.unpublish(c.courseId)
    await as(owner)('DELETE', `/lessons/${await states.copyOf(c.lessonA)}`)
    expect((await lesson()).status).toBe(200)
    await states.archive(c.courseId)
    expect((await lesson()).status).toBe(200)
    expect((await t.db.query.classes.findFirst({ where: { id: classId } }))?.status).toBe(
      'published',
    )
  })
})

it('gives a course whose copy is missing one, rather than editing what its learners have', async () => {
  const c = await liveCourse()
  await t.db.update(s.courses).set({ status: 'draft' }).where(eq(s.courses.id, c.courseId))
  const added = await as(owner)('POST', `/courses/${c.courseId}/lessons`, { title: 'Third lesson' })
  expect(added.status).toBe(200)
  expect(titles(added.body.course)).toEqual(['First lesson', 'Second lesson', 'Third lesson'])
  expect(titles(await learnerView(c.enrollmentId))).toEqual(['First lesson', 'Second lesson'])
})
