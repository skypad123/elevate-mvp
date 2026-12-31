import { schema as s } from '@elevate/db'
import { translate } from '@elevate/i18n'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ClassJoiningService } from '../src/services/class-joining.service'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * A remote class's joining details (docs/designs/scheduled-classes-materials.md, "Joining details
 * and change emails"; S10, S11, S34). The fixture is that of `class-plan.test.ts`, with a payable
 * profile that sells classes, so a published class with a future block is on sale and the course
 * page lists it. Classes keep `createClass`'s default plan. The link is a string no other fixture
 * holds, so a search of every answer, email and audit row for it finds only the routes that may
 * carry it.
 */
let t: TestApp
let profileId: string
let course: Awaited<ReturnType<TestApp['createCourse']>>
let writerId: string
let owner: string
let writer: string
let otherWriter: string
let staff: string
let agent: string
let base: string

const LINK = 'https://meet.example.com/room-7Q'
const HOUR = 60 * 60_000
const DAY = 24 * HOUR
const TOMORROW = { startMs: DAY, endMs: DAY + HOUR }

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  await t.optIn(profileId)
  course = await t.createCourse(profileId, { status: 'live' })
  writerId = (await t.addMember(profileId, 'writer@example.com', 'writer')).id
  await t.addMember(profileId, 'other-writer@example.com', 'writer')
  await t.grantRole('root@example.com', 'super_admin')
  await t.grantRole('agent@example.com', 'support_agent')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
  otherWriter = (await t.signIn('other-writer@example.com', 'teach')).token as string
  staff = (await t.signIn('root@example.com', 'teach')).token as string
  agent = (await t.signIn('agent@example.com', 'support')).token as string
  base = `/api/teach/profiles/${profileId}/classes`
})
afterAll(async () => {
  await t.close()
})

let learners = 0

/** A remote class taught by the writer: published, with a future block, unless told otherwise. */
const remoteClass = (options: Parameters<TestApp['createClass']>[2] = {}) =>
  t.createClass(profileId, course.courseId, {
    delivery: 'remote',
    instructorUserId: writerId,
    blocks: [TOMORROW],
    ...options,
  })

const getJoining = (classId: string, token = owner) =>
  t.api('GET', `${base}/${classId}/joining-details`, { token })

const putJoining = (classId: string, body: unknown, token = owner) =>
  t.api('PUT', `${base}/${classId}/joining-details`, { token, body })

const audits = (action: string, classId: string) =>
  t.db.query.auditLog.findMany({ where: { action, entityId: classId } })

/** A seat for a new learner; `zh` sets the learner's account language to Chinese. */
async function seat(classId: string, locale: 'en' | 'zh' = 'en') {
  const enrollment = await t.enrolInClass(`joining-learner-${++learners}@example.com`, classId)
  if (locale === 'zh') {
    await t.db.update(s.users).set({ locale: 'zh' }).where(eq(s.users.id, enrollment.userId))
  }
  const user = await t.db.query.users.findFirst({ where: { id: enrollment.userId } })
  return { enrollment, email: user?.email as string }
}

const mailsTo = (email: string) => t.mailer.sent.filter((m) => m.to === email)

const cancel = (classId: string) =>
  t.db
    .update(s.classes)
    .set({ status: 'cancelled', cancelledAt: t.now(), cancelReason: 'The teacher is unwell.' })
    .where(eq(s.classes.id, classId))

const detailOf = async (classId: string) =>
  (await t.api('GET', `${base}/${classId}`, { token: owner })).body.class

describe('saving and reading', () => {
  it('answers null before a save, and the saved view after', async () => {
    const c = await remoteClass({ status: 'draft' })
    const before = await getJoining(c.classId)
    expect(before.status).toBe(200)
    expect(before.body).toEqual({ joining: null })
    const saved = await putJoining(c.classId, { url: LINK, note: 'Mute on entry.' })
    expect(saved.status).toBe(200)
    expect(saved.body.joining).toEqual({
      url: LINK,
      note: 'Mute on entry.',
      updatedAt: t.now().toISOString(),
      updatedByName: 'owner@example.com',
    })
    expect((await getJoining(c.classId)).body).toEqual(saved.body)
  })

  it('refuses a link that is not https, a missing link, an in-person class and a cancelled one', async () => {
    const c = await remoteClass({ status: 'draft' })
    expect((await putJoining(c.classId, { url: 'http://meet.example.com/room' })).status).toBe(400)
    expect((await putJoining(c.classId, { note: 'No link' })).status).toBe(400)
    const inPerson = await t.createClass(profileId, course.courseId, { status: 'draft' })
    const local = await putJoining(inPerson.classId, { url: LINK })
    expect(local.status).toBe(422)
    expect(local.body.error).toMatchObject({
      code: 'class_not_remote',
      message: 'Only a remote class has joining details.',
    })
    await cancel(c.classId)
    const cancelled = await putJoining(c.classId, { url: LINK })
    expect(cancelled.status).toBe(409)
    expect(cancelled.body.error.code).toBe('class_cancelled')
    expect(
      await t.db.query.classJoiningDetails.findMany({ where: { classId: c.classId } }),
    ).toEqual([])
  })

  it('lets managers and the assigned instructor read, and nobody else', async () => {
    const c = await remoteClass({ status: 'draft' })
    expect((await getJoining(c.classId, owner)).status).toBe(200)
    expect((await getJoining(c.classId, writer)).status).toBe(200)
    expect((await getJoining(c.classId, staff)).status).toBe(403)
    expect((await getJoining(c.classId, otherWriter)).status).toBe(404)
    expect((await putJoining(c.classId, { url: LINK }, writer)).status).toBe(403)

    const company = (await t.createProfile('boss@example.com', { type: 'corporate' })).profile.id
    await t.addMember(company, 'manager@example.com', 'manager')
    const manager = (await t.signIn('manager@example.com', 'teach')).token as string
    const theirCourse = await t.createCourse(company, { status: 'live' })
    const theirs = await t.createClass(company, theirCourse.courseId, {
      status: 'draft',
      delivery: 'remote',
      blocks: [TOMORROW],
    })
    const read = await t.api(
      'GET',
      `/api/teach/profiles/${company}/classes/${theirs.classId}/joining-details`,
      { token: manager },
    )
    expect(read.status).toBe(200)
  })
})

describe('telling the seats', () => {
  it('emails every active seat on the first save of a published class, in each learner’s language', async () => {
    const c = await remoteClass({ name: 'Evening class online' })
    const en = await seat(c.classId)
    const zh = await seat(c.classId, 'zh')
    t.mailer.sent.length = 0
    const res = await putJoining(c.classId, { url: LINK, note: 'Mute on entry.' })
    expect(res.status).toBe(200)
    for (const [learner, locale] of [
      [en, 'en'],
      [zh, 'zh'],
    ] as const) {
      const mails = mailsTo(learner.email)
      expect(mails).toHaveLength(1)
      const mail = mails[0]
      expect(mail?.subject).toBe(
        translate(locale, 'email.classDetailsChanged.title', { className: 'Evening class online' }),
      )
      expect(mail?.text).toContain(translate(locale, 'email.classDetailsChanged.joining'))
      expect(mail?.html).toContain(`${await t.siteOf(profileId)}/class/${learner.enrollment.id}`)
    }
    expect((await audits('class.details_changed', c.classId)).map((e) => e.metadata)).toEqual([
      { fields: ['joining'], seats: 2 },
    ])
    expect(
      (await audits('class.joining_details_changed', c.classId)).map((e) => e.metadata),
    ).toEqual([{ first: true, urlChanged: true, noteChanged: true }])
  })

  it('tells nobody on a draft, nor on a published class with no active seat', async () => {
    const draft = await remoteClass({ status: 'draft' })
    await seat(draft.classId)
    const empty = await remoteClass()
    t.mailer.sent.length = 0
    for (const c of [draft, empty]) {
      expect((await putJoining(c.classId, { url: LINK })).status).toBe(200)
      expect(await audits('class.details_changed', c.classId)).toEqual([])
      expect(
        (await audits('class.joining_details_changed', c.classId)).map((e) => e.metadata),
      ).toEqual([{ first: true, urlChanged: true, noteChanged: false }])
    }
    expect(t.mailer.sent).toEqual([])
  })

  it('writes nothing for the same details, and emails again for a new note alone', async () => {
    const c = await remoteClass()
    const learner = await seat(c.classId)
    expect((await putJoining(c.classId, { url: LINK })).status).toBe(200)
    t.mailer.sent.length = 0
    t.advanceClock(60_000)
    const same = await putJoining(c.classId, { url: LINK, note: '' })
    expect(same.status).toBe(200)
    expect(t.mailer.sent).toEqual([])
    expect(await audits('class.joining_details_changed', c.classId)).toHaveLength(1)
    expect(await audits('class.details_changed', c.classId)).toHaveLength(1)

    expect((await putJoining(c.classId, { url: LINK, note: 'Bring a pen.' })).status).toBe(200)
    expect(mailsTo(learner.email)).toHaveLength(1)
    const changes = (await audits('class.joining_details_changed', c.classId)).map(
      (e) => e.metadata,
    )
    expect(changes).toHaveLength(2)
    expect(changes).toContainEqual({ first: false, urlChanged: false, noteChanged: true })
    expect(await audits('class.details_changed', c.classId)).toHaveLength(2)
  })
})

describe('where the link goes', () => {
  it('is in no email, no audit row, and no answer but the joining details', async () => {
    const c = await remoteClass({ name: 'Linkless search class' })
    const learner = await seat(c.classId)
    t.mailer.sent.length = 0
    expect((await putJoining(c.classId, { url: LINK, note: 'A note' })).status).toBe(200)
    expect(t.mailer.sent.length).toBeGreaterThan(0)
    for (const mail of t.mailer.sent) {
      expect(mail.html).not.toContain(LINK)
      expect(mail.text).not.toContain(LINK)
    }
    for (const row of await t.db.query.auditLog.findMany()) {
      expect(JSON.stringify(row.metadata ?? null)).not.toContain(LINK)
    }

    const learnerToken = await t.learnerToken(learner.email)
    const support = '/api/support'
    const answers: [string, string, string][] = [
      [`${support}/classes?q=${encodeURIComponent('Linkless search')}`, agent, 'support search'],
      [`${support}/classes/${c.classId}`, agent, 'support class'],
      [`${support}/classes/${c.classId}/blocks/${c.blockId}`, agent, 'support block'],
      [`${support}/audit-log`, agent, 'support audit log'],
      [`/api/catalog/courses/${course.slug}`, learnerToken, 'catalog'],
      [`/api/checkout/classes/${c.classId}`, learnerToken, 'checkout'],
      [`${base}/${c.classId}`, owner, 'teach class'],
    ]
    for (const [path, token, what] of answers) {
      const res = await t.api('GET', path, { token })
      expect(res.status, what).toBe(200)
      expect(JSON.stringify(res.body), what).not.toContain('meet.example.com')
    }
    // the class is on sale, so the course page and the search do list it
    const catalog = await t.api('GET', `/api/catalog/courses/${course.slug}`)
    expect(JSON.stringify(catalog.body)).toContain(c.classId)
    const search = await t.api('GET', `${support}/classes?q=Linkless`, { token: agent })
    expect(JSON.stringify(search.body)).toContain(c.classId)
    expect((await detailOf(c.classId)).joiningDetailsSet).toBe(true)
  })
})

describe('for a learner', () => {
  it('answers the details only for an active seat of a remote class that is not cancelled', async () => {
    const service = new ClassJoiningService(t.deps)
    const rowOf = async (classId: string) => {
      const row = await t.db.query.classes.findFirst({ where: { id: classId } })
      if (!row) throw new Error(`no class ${classId}`)
      return row
    }
    const c = await remoteClass()
    await t.joiningDetails(c.classId, LINK, 'A note')
    expect(await service.forLearner(await rowOf(c.classId), true)).toEqual({
      url: LINK,
      note: 'A note',
    })
    expect(await service.forLearner(await rowOf(c.classId), false)).toBeNull()

    const bare = await remoteClass()
    expect(await service.forLearner(await rowOf(bare.classId), true)).toBeNull()

    const inPerson = await t.createClass(profileId, course.courseId, { blocks: [TOMORROW] })
    // a row left over from when it was remote
    await t.joiningDetails(inPerson.classId, LINK)
    expect(await service.forLearner(await rowOf(inPerson.classId), true)).toBeNull()

    await cancel(c.classId)
    expect(await service.forLearner(await rowOf(c.classId), true)).toBeNull()
  })
})

describe('the delivery and publishing', () => {
  it('keeps the details of a draft that changes to in person, and shows them again when it is remote', async () => {
    const c = await remoteClass({ status: 'draft' })
    const saved = (await putJoining(c.classId, { url: LINK, note: 'A note' })).body
    const toInPerson = await t.api('PATCH', `${base}/${c.classId}`, {
      token: owner,
      body: { delivery: 'in_person', venueAddress: '1 Clay Street' },
    })
    expect(toInPerson.status).toBe(200)
    expect(toInPerson.body.class.joiningDetailsSet).toBe(false)
    expect(
      await t.db.query.classJoiningDetails.findFirst({ where: { classId: c.classId } }),
    ).toBeDefined()
    const back = await t.api('PATCH', `${base}/${c.classId}`, {
      token: owner,
      body: { delivery: 'remote' },
    })
    expect(back.status).toBe(200)
    expect(back.body.class.joiningDetailsSet).toBe(true)
    expect((await getJoining(c.classId)).body).toEqual(saved)
  })

  it('publishes a remote class with no details (S10)', async () => {
    const c = await remoteClass({ status: 'draft' })
    const res = await t.api('POST', `${base}/${c.classId}/publish`, { token: owner })
    expect(res.status).toBe(200)
    expect(res.body.class).toMatchObject({ status: 'published', joiningDetailsSet: false })
  })
})
