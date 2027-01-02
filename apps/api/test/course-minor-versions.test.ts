import { schema as s } from '@elevate/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Minor versions (ADR 023): a published course gets changes from a draft beside it, and stays on
 * sale and as it was until the draft is published.
 */
let t: TestApp
let profileId: string
let site: string
const who = { owner: '', writer: '', learner: '', visitor: '', agent: '' }
let states: ReturnType<typeof courseStates>

const as =
  (name: keyof typeof who) =>
  (method: string, path: string, body?: unknown, lock?: string | null) =>
    t.api(method, states.teach(path), {
      token: who[name],
      body,
      ...(lock === undefined ? {} : { lock }),
    })
const owner = (method: string, path: string, body?: unknown) => as('owner')(method, path, body)
const row = (courseId: string) => t.db.query.courses.findFirst({ where: { id: courseId } })
const releases = (courseId: string) =>
  t.db.query.courseReleases.findMany({ where: { courseId }, orderBy: { minor: 'asc' } })
const learnerView = async (enrollmentId: string) =>
  (await t.api('GET', `/api/me/enrollments/${enrollmentId}`, { token: who.learner })).body
    .enrollment
const titles = (course: { lessons: Array<{ title: string }> }) => course.lessons.map((l) => l.title)
const publish = (courseId: string, note?: string) =>
  owner('POST', `/courses/${courseId}/publish`, note === undefined ? {} : { note })

/** A live course at v1.0 with a learner on it, and a draft beside it unless told otherwise. */
async function liveCourse(draft = true) {
  const course = await t.createCourse(profileId)
  await t.makePublishable(course)
  expect((await publish(course.courseId)).status).toBe(200)
  const enrollment = await t.enrol('learner@example.com', course.courseId)
  if (draft) expect((await owner('POST', `/courses/${course.courseId}/draft`)).status).toBe(200)
  return { ...course, enrollmentId: enrollment.id }
}

beforeAll(async () => {
  t = await createTestApp()
  const { profile } = await t.createProfile('owner@example.com', { payable: true })
  profileId = profile.id
  site = profile.siteSlug as string
  await t.addMember(profileId, 'writer@example.com', 'member')
  await t.grantRole('agent@example.com', 'support_agent')
  who.owner = (await t.signIn('owner@example.com', 'teach')).token as string
  who.writer = (await t.signIn('writer@example.com', 'teach')).token as string
  who.agent = (await t.signIn('agent@example.com', 'support')).token as string
  who.learner = (await t.signIn('learner@example.com')).token as string
  who.visitor = (await t.signIn('visitor@example.com')).token as string
  states = courseStates(t, profileId, who.owner)
})
afterAll(async () => {
  await t.close()
})

describe('a draft beside a live course', () => {
  it('is seen by nobody but the teachers, and the course stays on sale', async () => {
    const c = await liveCourse(false)
    const { classId } = await t.createClass(profileId, c.courseId)
    const seat = await t.enrolInClass('seat@example.com', classId)
    const seatToken = (await t.signIn('seat@example.com')).token as string
    const seen = async () => ({
      mine: await learnerView(c.enrollmentId),
      page: (await t.api('GET', `/api/catalog/courses/${c.slug}`, { site, token: who.visitor }))
        .body,
      listed: (await t.api('GET', '/api/catalog/courses?limit=48', { site })).body.items.find(
        (i: { id: string }) => i.id === c.courseId,
      ),
      quote: (
        await t.api('POST', '/api/checkout/quote', {
          token: who.visitor,
          site,
          body: { courseId: c.courseId },
        })
      ).body,
      class: (await t.api('GET', `/api/me/classes/${seat.id}`, { token: seatToken })).body,
      support: (await t.api('GET', `/api/support/courses/${c.courseId}`, { token: who.agent })).body
        .course.lessons,
    })
    const before = await seen()
    expect(before.listed).toBeDefined()

    const opened = await as('writer')('POST', `/courses/${c.courseId}/draft`)
    expect(opened.body.course).toMatchObject({ status: 'live', showing: 'draft' })
    const lesson = await states.copyOf(c.lessonA)
    expect((await as('writer')('PATCH', `/lessons/${lesson}`, { title: 'Rewritten' })).status).toBe(
      200,
    )
    await owner('POST', `/courses/${c.courseId}/lessons`, { title: 'Added' })
    await owner('PATCH', `/courses/${c.courseId}`, { title: 'Another title' })
    await owner('PUT', `/courses/${c.courseId}/price`, { priceCents: 9900 })

    expect(await seen()).toEqual(before)
    // the teacher reads either version
    const draft = (await owner('GET', `/courses/${c.courseId}`)).body.course
    expect(draft).toMatchObject({ title: 'Another title', priceCents: 9900, showing: 'draft' })
    expect(titles(draft)).toEqual(['Rewritten', 'Second lesson', 'Added'])
    const published = (await owner('GET', `/courses/${c.courseId}?version=published`)).body.course
    expect(published).toMatchObject({ title: 'Fixture course', showing: 'published' })
    expect(titles(published)).toEqual(['First lesson', 'Second lesson'])
    // and the list names the course as it is on sale
    const listed = (await owner('GET', '/courses')).body.items.find(
      (i: { id: string }) => i.id === c.courseId,
    )
    expect(listed).toMatchObject({ title: 'Fixture course', lessonCount: 2, hasDraft: true })
  })

  it('is opened once, whoever asks again', async () => {
    const c = await liveCourse()
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Kept' })
    const both = await Promise.all([
      owner('POST', `/courses/${c.courseId}/draft`),
      as('writer')('POST', `/courses/${c.courseId}/draft`),
    ])
    for (const res of both) expect(titles(res.body.course)[0]).toBe('Kept')
  })

  it('is needed before a live course can be edited', async () => {
    const c = await liveCourse(false)
    const edit = await owner('PATCH', `/courses/${c.courseId}`, { title: 'No draft' })
    expect([edit.status, edit.body.error.code]).toEqual([409, 'course_live'])
    const never = await t.createCourse(profileId)
    const res = await owner('POST', `/courses/${never.courseId}/draft`)
    expect([res.status, res.body.error.code]).toEqual([409, 'not_published'])
  })

  it('is edited by one person at a time', async () => {
    const c = await liveCourse()
    const lock = (await as('writer')('POST', `/courses/${c.courseId}/lock`, {})).body.token
    expect((await owner('GET', `/courses/${c.courseId}`)).body.course.lock).not.toBeNull()
    expect(
      (await as('owner')('PATCH', `/courses/${c.courseId}`, { title: 'Mine' }, null)).body.error
        .code,
    ).toBe('draft_locked')
    for (const [method, path] of [
      ['POST', 'publish'],
      ['DELETE', 'draft'],
    ] as const)
      expect(
        (await owner(method, `/courses/${c.courseId}/${path}`, method === 'POST' ? {} : undefined))
          .body.error.code,
        path,
      ).toBe('draft_locked')
    expect(
      (await as('writer')('PATCH', `/courses/${c.courseId}`, { title: 'Theirs' }, lock)).status,
    ).toBe(200)
  })

  it('survives a hold, which does not wait for whoever edits it', async () => {
    const c = await liveCourse()
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Half done' })
    await as('writer')('POST', `/courses/${c.courseId}/lock`, {})
    expect((await states.hold(c.courseId)).body.course).toMatchObject({
      status: 'on_hold',
      showing: 'draft',
    })
    expect(titles((await owner('GET', `/courses/${c.courseId}`)).body.course)[0]).toBe('Half done')
    expect(titles(await learnerView(c.enrollmentId))[0]).toBe('First lesson')
  })
})

describe('what a draft changes', () => {
  it('comes with the draft, row by row, and is logged with the version', async () => {
    const c = await liveCourse()
    const copy = await states.copyOf(c.lessonA)
    await as('writer')('PATCH', `/lessons/${copy}`, { title: 'Fixed' })
    await owner('PUT', `/courses/${c.courseId}/price`, { priceCents: 7700 })
    const draft = (await owner('GET', `/courses/${c.courseId}`)).body.course
    const changes = {
      added: [],
      details: [],
      price: { from: 5000, to: 7700 },
      order: false,
      prerequisites: false,
    }
    expect(draft.changes).toEqual({
      ...changes,
      changed: [{ id: copy, kind: 'lesson', title: 'Fixed' }],
    })
    expect(draft.draft.startedBy).toEqual(expect.any(String))
    const published = (await owner('GET', `/courses/${c.courseId}?version=published`)).body.course
    expect(published).toMatchObject({ changes: null, draft: null })

    const done = (await publish(c.courseId)).body.course
    expect(done.versions[0].releases).toMatchObject([
      { minor: 1, changes: { ...changes, changed: [{ kind: 'lesson', title: 'Fixed' }] } },
      { minor: 0, changes: null },
    ])
    // the draft's rows are gone, so the log names none of them
    expect(done.versions[0].releases[0].changes.changed[0]).not.toHaveProperty('id')
  })
})

describe('publishing a minor version', () => {
  it('gives it to the learners, numbers it and logs it with its note', async () => {
    const c = await liveCourse()
    const me = `/api/me/enrollments/${c.enrollmentId}`
    await t.api('POST', `${me}/artefacts/${c.textArtefactId}/progress`, {
      token: who.learner,
      body: { status: 'completed' },
    })
    const sent = t.mailer.sent.length
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Fixed' })
    await owner('PUT', `/courses/${c.courseId}/price`, { priceCents: 7700 })
    const done = await publish(c.courseId, '  Fixed a typo ')
    expect(done.status).toBe(200)
    expect(done.body.course).toMatchObject({
      status: 'live',
      showing: 'published',
      version: { major: 1, minor: 1 },
    })
    expect(await row(c.courseId)).toMatchObject({ priceCents: 7700, minor: 1, slug: c.slug })
    const after = await learnerView(c.enrollmentId)
    expect(titles(after)[0]).toBe('Fixed')
    expect(after.lessons[0].artefacts[0].progress.status).toBe('completed')
    expect((await releases(c.courseId)).map((r) => [r.major, r.minor, r.note])).toEqual([
      [1, 0, null],
      [1, 1, 'Fixed a typo'],
    ])
    expect((await releases(c.courseId)).every((r) => r.publishedBy !== null)).toBe(true)
    expect(t.mailer.sent).toHaveLength(sent)
  })

  it('needs a draft that changes something', async () => {
    const none = await liveCourse(false)
    expect((await publish(none.courseId)).body.error.code).toBe('already_live')
    const c = await liveCourse()
    const same = await publish(c.courseId)
    expect([same.status, same.body.error.code]).toEqual([409, 'nothing_changed'])
    // taking new learners again is no new version, and leaves the draft beside it
    await states.hold(c.courseId)
    expect((await publish(c.courseId)).body.error.code).toBe('nothing_changed')
    expect((await states.resume(c.courseId)).body.course).toMatchObject({
      status: 'live',
      showing: 'draft',
    })
    expect(await releases(c.courseId)).toHaveLength(1)
  })

  it('lets one of two people through', async () => {
    const c = await liveCourse()
    await owner('POST', `/courses/${c.courseId}/lessons`, { title: 'Empty' })
    expect((await publish(c.courseId)).body.error.code).toBe('not_ready')
    const added = (await owner('GET', `/courses/${c.courseId}`)).body.course.lessons.at(-1).id
    await owner('DELETE', `/lessons/${added}`)
    await owner('PATCH', `/courses/${c.courseId}`, { summary: 'A new summary for the course.' })
    const both = await Promise.all([publish(c.courseId), publish(c.courseId)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect(await releases(c.courseId)).toHaveLength(2)
  })

  it('is for an owner or a manager', async () => {
    const c = await liveCourse()
    expect((await as('writer')('POST', `/courses/${c.courseId}/publish`, {})).status).toBe(403)
    expect((await as('writer')('DELETE', `/courses/${c.courseId}/draft`)).status).toBe(403)
  })

  it('says first what it will change', async () => {
    const c = await liveCourse()
    const changes = async () => (await owner('GET', `/courses/${c.courseId}/draft`)).body.changes
    const nothing = {
      version: { major: 1, minor: 1 },
      added: [],
      changed: [],
      details: [],
      price: null,
      order: false,
      prerequisites: false,
      replaces: null,
    }
    expect(await changes()).toEqual(nothing)
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Renamed' })
    await owner('PATCH', `/artefacts/${await states.copyOf(c.textArtefactId)}`, {
      contentJson: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'New words.' }] }],
      },
    })
    await owner('POST', `/courses/${c.courseId}/lessons`, { title: 'Added' })
    await owner('PATCH', `/courses/${c.courseId}`, { summary: 'Another summary.' })
    await owner('PUT', `/courses/${c.courseId}/price`, { priceCents: 1200 })
    const before = (await row(c.courseId))?.priceCents
    const found = await changes()
    expect(found).toMatchObject({
      added: [{ kind: 'lesson', title: 'Added' }],
      details: ['summary'],
      price: { from: before, to: 1200 },
    })
    expect(found.changed.map((x: { kind: string }) => x.kind)).toEqual(['lesson', 'text'])
  })
})

describe('moving things in a draft', () => {
  const note = { type: 'text', title: 'Extra' }
  const doc = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'More words.' }] }],
  }

  it('puts a published item in another lesson when it is published, with its progress', async () => {
    const c = await liveCourse(false)
    const read = `/api/me/enrollments/${c.enrollmentId}/artefacts/${c.textArtefactId}/progress`
    const done = await t.api('POST', read, { token: who.learner, body: { status: 'completed' } })
    expect(done.status).toBe(200)
    await owner('POST', `/courses/${c.courseId}/draft`)
    const [from, to, item] = await Promise.all(
      [c.lessonA, c.lessonB, c.textArtefactId].map(states.copyOf),
    )
    const added = await owner('POST', `/lessons/${from}/artefacts`, note)
    const extra = added.body.course.lessons[0].artefacts.at(-1).id
    await owner('PATCH', `/artefacts/${extra}`, { contentJson: doc })

    const moved = await owner('PUT', `/artefacts/${item}/lesson`, { lessonId: to })
    expect(moved.status).toBe(200)
    const [first, second] = moved.body.course.lessons
    expect(titles({ lessons: first.artefacts })).toEqual(['Extra'])
    expect(titles({ lessons: second.artefacts })).toEqual(['Check yourself', 'Read this'])
    expect(moved.body.course.changes.order).toBe(true)
    // learners still have it where it was
    expect(titles({ lessons: (await learnerView(c.enrollmentId)).lessons[0].artefacts })).toEqual([
      'Read this',
    ])
    expect((await publish(c.courseId)).status).toBe(200)
    const lessons = (await learnerView(c.enrollmentId)).lessons
    expect(lessons[1].artefacts.at(-1)).toMatchObject({
      id: c.textArtefactId,
      progress: { status: 'completed' },
    })
  })

  it('stays inside the draft of one course', async () => {
    const c = await liveCourse()
    const other = await t.createCourse(profileId)
    const item = await states.copyOf(c.textArtefactId)
    for (const lessonId of [other.lessonA, c.lessonB]) {
      const res = await owner('PUT', `/artefacts/${item}/lesson`, { lessonId })
      expect(res.status, 'another course, and the published lesson').toBe(404)
    }
  })

  it('does not let a new lesson take a published item with it when it is deleted', async () => {
    const c = await liveCourse()
    const added = await owner('POST', `/courses/${c.courseId}/lessons`, { title: 'Added' })
    const lesson = added.body.course.lessons.at(-1).id
    const item = await states.copyOf(c.textArtefactId)
    await owner('PUT', `/artefacts/${item}/lesson`, { lessonId: lesson })
    const res = await owner('DELETE', `/lessons/${lesson}`)
    expect([res.status, res.body.error.code]).toEqual([409, 'needs_major_version'])
    await owner('PUT', `/artefacts/${item}/lesson`, { lessonId: await states.copyOf(c.lessonA) })
    expect((await owner('DELETE', `/lessons/${lesson}`)).status).toBe(200)
  })

  it('sets every prerequisite at once, and refuses a loop as a whole', async () => {
    const c = await liveCourse()
    const [a, b] = await Promise.all([c.lessonA, c.lessonB].map(states.copyOf))
    const paths = (links: unknown) =>
      owner('PUT', `/courses/${c.courseId}/prerequisites`, { links })
    const waitsFor = (body: { course: { lessons: Array<{ prerequisiteIds: string[] }> } }) =>
      body.course.lessons.map((l) => l.prerequisiteIds)
    const link = { lessonId: b, prerequisiteId: a }
    expect(waitsFor((await paths([link, link])).body)).toEqual([[], [a]])
    const loop = await paths([link, { lessonId: a, prerequisiteId: b }])
    expect([loop.status, loop.body.error.code]).toEqual([422, 'prerequisite_cycle'])
    expect((await paths([{ lessonId: b, prerequisiteId: c.lessonA }])).status).toBe(422)
    // The other way round in one step, which one lesson at a time would pass through a loop
    const turned = await paths([{ lessonId: a, prerequisiteId: b }])
    expect(waitsFor(turned.body)).toEqual([[b], []])
    expect(waitsFor((await paths([])).body)).toEqual([[], []])
  })
})

describe('what a minor version may not do', () => {
  it('removes nothing that is published, and may remove what the draft added', async () => {
    const c = await liveCourse()
    for (const path of [
      `/lessons/${await states.copyOf(c.lessonA)}`,
      `/artefacts/${await states.copyOf(c.quizArtefactId)}`,
    ]) {
      const res = await owner('DELETE', path)
      expect([res.status, res.body.error.code]).toEqual([409, 'needs_major_version'])
    }
    const added = await owner('POST', `/lessons/${await states.copyOf(c.lessonA)}/artefacts`, {
      type: 'text',
      title: 'Extra',
    })
    const extra = added.body.course.lessons[0].artefacts.at(-1).id
    expect((await owner('DELETE', `/artefacts/${extra}`)).status).toBe(200)
  })

  it('is checked again on publishing, which then changes nothing', async () => {
    const c = await liveCourse()
    await owner('PATCH', `/courses/${c.courseId}`, { title: 'Another title' })
    const { eq } = await import('drizzle-orm')
    const copy = await states.copyOf(c.lessonB)
    await t.db.delete(s.lessons).where(eq(s.lessons.id, copy))
    const res = await publish(c.courseId)
    expect([res.status, res.body.error.code]).toEqual([409, 'needs_major_version'])
    expect(await row(c.courseId)).toMatchObject({ title: 'Fixture course', minor: 0 })
    expect(titles(await learnerView(c.enrollmentId))).toHaveLength(2)
  })
})

describe('discarding a draft', () => {
  it('leaves the published version and its learners as they were', async () => {
    const c = await liveCourse()
    const before = await learnerView(c.enrollmentId)
    await owner('PATCH', `/lessons/${await states.copyOf(c.lessonA)}`, { title: 'Never mind' })
    const res = await owner('DELETE', `/courses/${c.courseId}/draft`)
    expect(res.body.course).toMatchObject({ status: 'live', showing: 'published', lock: null })
    expect(titles(res.body.course)[0]).toBe('First lesson')
    expect(await learnerView(c.enrollmentId)).toEqual(before)
    const again = await owner('DELETE', `/courses/${c.courseId}/draft`)
    expect([again.status, again.body.error.code]).toEqual([409, 'no_draft'])
    const audit = await t.db.query.auditLog.findMany({
      where: { entityId: c.courseId, action: 'course.draft_discarded' },
    })
    expect(audit).toHaveLength(1)
  })

  it('waits until an archived course is restored', async () => {
    const c = await liveCourse()
    await states.archive(c.courseId)
    const archived = await owner('DELETE', `/courses/${c.courseId}/draft`)
    expect([archived.status, archived.body.error.code]).toEqual([409, 'course_archived'])
    await states.restore(c.courseId)
    const res = await owner('DELETE', `/courses/${c.courseId}/draft`)
    expect(res.body.course).toMatchObject({ status: 'on_hold', showing: 'published', draft: null })
  })
})
