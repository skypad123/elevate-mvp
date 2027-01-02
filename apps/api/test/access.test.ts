import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Who reaches which courses and classes (ADR 029). That every route with a course or a class in it
 * answers 404 to someone who was not given it is in `role-routes.test.ts`; here is what a list, a
 * sum, a file link and a picker show, and how someone is given a course or a class.
 */
let t: TestApp
let profileId: string
const DAY = 24 * 60 * 60_000
const ahead = (days: number) => [{ startMs: days * DAY, endMs: days * DAY + 60 * 60_000 }]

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
const group = async (courseId: string) =>
  (await t.db.query.courses.findFirst({ where: { id: courseId } }))?.versionGroupId as string
const mailTo = (who: string) => t.mailer.sent.filter((m) => m.to === `${who}@example.com`)

type Course = Awaited<ReturnType<TestApp['createCourse']>>
let pottery: Course
let baking: Course
let mine: { classId: string }
let other: { classId: string }
let taught: { classId: string }
let memberId: string
let adminId: string

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com', { payable: true })).profile.id
  await t.optIn(profileId)
  pottery = await t.createCourse(profileId, { title: 'Pottery', status: 'live', videos: 1 })
  baking = await t.createCourse(profileId, { title: 'Baking', status: 'live', videos: 1 })
  memberId = (
    await t.addMember(profileId, 'member@example.com', 'member', { courseIds: [pottery.courseId] })
  ).id
  mine = await t.createClass(profileId, pottery.courseId, { name: 'Mine', blocks: ahead(5) })
  other = await t.createClass(profileId, baking.courseId, { name: 'Other', blocks: ahead(6) })
  taught = await t.createClass(profileId, null, {
    name: 'Taught',
    blocks: ahead(7),
    instructorUserId: memberId,
  })
  adminId = (
    await t.addMember(profileId, 'admin@example.com', 'admin', {
      courseIds: [pottery.courseId],
      classIds: [mine.classId],
    })
  ).id
  await t.addMember(profileId, 'superadmin@example.com', 'superadmin', {})
})
afterAll(async () => {
  await t.close()
})

describe('the lists', () => {
  const courses = async (who: string) =>
    (await as(who, 'GET', '/courses')).body.items.map((c: { title: string }) => c.title).sort()
  const classes = async (who: string) =>
    Object.fromEntries(
      (await as(who, 'GET', '/classes')).body.items.map(
        (c: { name: string; viewerRuns: boolean }) => [c.name, c.viewerRuns],
      ),
    )

  it('show the owner and a superadmin everything', async () => {
    for (const who of ['owner', 'superadmin']) {
      expect(await courses(who)).toEqual(['Baking', 'Pottery'])
      expect(await classes(who)).toEqual({ Mine: true, Other: true, Taught: true })
    }
  })

  it('show an admin and a standard member what they were given, and the classes they teach', async () => {
    expect(await courses('admin')).toEqual(['Pottery'])
    expect(await classes('admin')).toEqual({ Mine: true })
    expect(await courses('member')).toEqual(['Pottery'])
    expect(await classes('member')).toEqual({ Taught: false })
  })

  it('show nothing to someone who was given nothing, and everything to come to who has it all', async () => {
    await t.addMember(profileId, 'nothing@example.com', 'admin', {})
    expect(await courses('nothing')).toEqual([])
    expect(await classes('nothing')).toEqual({})
    await t.addMember(profileId, 'all@example.com', 'admin')
    const late = await t.createCourse(profileId, { title: 'Weaving' })
    expect(await courses('all')).toEqual(['Baking', 'Pottery', 'Weaving'])
    expect(await courses('admin')).toEqual(['Pottery'])
    await t.db.delete(s.courses).where(eq(s.courses.id, late.courseId))
  })

  it('let an admin who only teaches a class read it, and not run it', async () => {
    const { classId } = await t.createClass(profileId, null, {
      name: 'Lent',
      status: 'draft',
      instructorUserId: adminId,
      blocks: ahead(9),
    })
    const read = await as('admin', 'GET', `/classes/${classId}`)
    expect(read.body.class).toMatchObject({ viewerIsInstructor: true, viewerRuns: false })
    expect((await as('admin', 'GET', `/classes/${classId}/plan`)).body.plan.editable).toBe(false)
    for (const [method, path, body] of [
      ['PATCH', '', { name: 'Changed' }],
      ['POST', '/publish'],
      ['GET', '/seats'],
      ['GET', '/disputes'],
      ['DELETE', ''],
    ] as const)
      expect((await as('admin', method, `/classes/${classId}${path}`, body)).status, path).toBe(404)
    await t.db.delete(s.classes).where(eq(s.classes.id, classId))
  })
})

describe('what someone makes', () => {
  it('is theirs, with every later version, and theirs alone among the admins', async () => {
    const body = { title: 'Glazing', category: 'craft-making' }
    const made = await as('admin', 'POST', '/courses', body)
    expect(made.status).toBe(200)
    const { id, versionGroupId } = made.body.course
    expect((await as('admin', 'GET', `/courses/${id}`)).status).toBe(200)
    expect((await as('nothing', 'GET', `/courses/${id}`)).status).toBe(404)
    expect((await as('member', 'POST', '/courses', body)).status).toBe(403)
    // Deleting the only version forgets who had it.
    expect((await as('admin', 'DELETE', `/courses/${id}`)).status).toBe(200)
    expect(await t.db.query.memberCourses.findMany({ where: { versionGroupId } })).toEqual([])
  })

  it('holds for a class too', async () => {
    const body = {
      name: 'Made by the admin',
      category: 'design',
      priceCents: 5000,
      seats: 5,
      delivery: 'remote',
      instructorUserId: memberId,
      blocks: [{ name: 'One', durationMinutes: 60 }],
    }
    const made = await as('admin', 'POST', '/classes', body)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const id = made.body.class.id
    expect((await as('admin', 'PATCH', `/classes/${id}`, { name: 'Renamed' })).status).toBe(200)
    expect((await as('nothing', 'GET', `/classes/${id}`)).status).toBe(404)
    // A course that they were not given cannot be linked, and the picker says who can teach.
    const link = (courseIds: string[]) =>
      as('admin', 'PUT', `/classes/${id}/courses`, { courseIds })
    expect((await link([baking.courseId])).status).toBe(404)
    expect((await link([pottery.courseId])).status).toBe(200)
    // One that somebody else linked stays when they add theirs.
    await t.db.insert(s.classCourses).values({ classId: id, courseId: baking.courseId })
    expect((await link([baking.courseId, pottery.courseId])).status).toBe(200)
    const people = (await as('admin', 'GET', '/instructors')).body.items
    expect(people.map((p: { userId: string }) => p.userId)).toContain(memberId)
    expect((await as('admin', 'DELETE', `/classes/${id}`)).status).toBe(200)
  })
})

describe('class templates', () => {
  it('are shared by everyone who sets classes up, with only the classes each of them runs', async () => {
    const made = await as('owner', 'POST', `/classes/${other.classId}/template`, { name: 'Shared' })
    const templateId = made.body.template.id as string
    for (const { classId } of [mine, other])
      await t.db.update(s.classes).set({ templateId }).where(eq(s.classes.id, classId))

    const listed = async (who: string) =>
      (await as(who, 'GET', '/class-templates')).body.items.find(
        (item: { id: string }) => item.id === templateId,
      )
    expect((await listed('owner')).classes).toBe(2)
    expect((await listed('admin')).classes).toBe(1)
    const names = async (who: string) =>
      (await as(who, 'GET', `/class-templates/${templateId}`)).body.template.classes.map(
        (c: { name: string }) => c.name,
      )
    expect((await names('owner')).sort()).toEqual(['Mine', 'Other'])
    expect(await names('admin')).toEqual(['Mine'])
    expect((await as('member', 'GET', '/class-templates')).status).toBe(403)

    // The template holds a course that the admin was not given. It stays, and a class made from the
    // template comes with it, but the admin cannot put it on another template.
    const courses = (ids: string[], id = templateId) =>
      as('admin', 'PUT', `/class-templates/${id}/courses`, { courseIds: ids })
    expect((await courses([baking.courseId, pottery.courseId])).status).toBe(200)
    const body = {
      name: 'From the template',
      category: 'design',
      priceCents: 5000,
      seats: 5,
      delivery: 'remote',
      instructorUserId: memberId,
      courseIds: [baking.courseId],
      blocks: [{ name: 'One', durationMinutes: 60 }],
    }
    expect((await as('admin', 'POST', '/classes', body)).status).toBe(404)
    const from = await as('admin', 'POST', '/classes', { ...body, templateId })
    expect(from.status, JSON.stringify(from.body)).toBe(200)
    await as('admin', 'DELETE', `/classes/${from.body.class.id}`)
    const second = await as('owner', 'POST', `/classes/${mine.classId}/template`, { name: 'Two' })
    expect((await courses([baking.courseId], second.body.template.id)).status).toBe(404)
  })
})

describe('moving a learner', () => {
  it('offers and takes only a class that the admin runs', async () => {
    const seat = await t.enrolInClass('mover@example.com', mine.classId)
    const path = `/classes/${mine.classId}/learners/${seat.id}`
    const targets = async (who: string) =>
      (await as(who, 'GET', `${path}/move-targets`)).body.items.map(
        (c: { className: string }) => c.className,
      )
    expect((await targets('owner')).sort()).toEqual(['Other', 'Taught'])
    expect(await targets('admin')).toEqual([])
    const moved = await as('admin', 'POST', `${path}/move`, { toClassId: other.classId })
    expect(moved.status).toBe(404)
  })
})

describe('the money', () => {
  it('is, for an admin, that of their courses and classes, and nothing of the organisation’s', async () => {
    const account = await t.db.query.payoutAccounts.findFirst({ where: { profileId } })
    const learner = await t.ensureUser('buyer@example.com')
    const sale = async (what: { courseId: string } | { classId: string }, amountCents: number) => {
      const [enrollment] = await t.db
        .insert(s.enrollments)
        .values({ userId: learner.id, status: 'active', enrolledAt: t.now(), ...what })
        .returning()
      await t.db.insert(s.payments).values({
        userId: learner.id,
        enrollmentId: enrollment?.id as string,
        profileId,
        payoutAccountId: account?.id as string,
        stripeCheckoutSessionId: `cs_access_${amountCents}`,
        listPriceCents: amountCents,
        amountCents,
        stripeFeeEstimateCents: 0,
        commissionCents: 0,
        applicationFeeCents: 0,
        teacherNetCents: amountCents,
        platformNetCents: 0,
        paidAt: t.now(),
        ...what,
      })
    }
    await sale({ courseId: pottery.courseId }, 1000)
    await sale({ courseId: baking.courseId }, 2000)
    await sale({ classId: mine.classId }, 4000)
    await sale({ classId: other.classId }, 8000)

    const earnings = async (who: string) => (await as(who, 'GET', '/earnings')).body.earnings
    const whole = await earnings('superadmin')
    expect(whole).toMatchObject({ scope: 'organisation', stripe: { connected: true } })
    expect(whole.totals.grossCents).toBe(15000)
    expect(whole.heldCents).toBe(12000)

    const given = await earnings('admin')
    expect(given).toMatchObject({
      scope: 'given',
      stripe: { connected: false, chargesEnabled: false, payoutsEnabled: false },
      heldCents: 0,
      heldClasses: [],
      payouts: [],
      debtCents: 0,
    })
    expect(given.totals.grossCents).toBe(5000)
    expect(given.months.at(-1).grossCents).toBe(5000)
    expect(given.courses.map((c: { title: string }) => c.title)).toEqual(['Pottery'])
    expect(given.classes.map((c: { name: string }) => c.name)).toEqual(['Mine'])
    expect(given.recent).toHaveLength(2)
    // Every course and every class is still not the organisation's own money.
    const all = await earnings('all')
    expect(all.totals.grossCents).toBe(15000)
    expect(all).toMatchObject({ scope: 'given', heldCents: 0 })
    expect((await earnings('nothing')).totals.grossCents).toBe(0)

    const one = (who: string, id: string) => as(who, 'GET', `/earnings/courses/${id}`)
    expect((await one('admin', pottery.courseId)).status).toBe(200)
    expect((await one('admin', baking.courseId)).status).toBe(404)
    expect((await as('admin', 'GET', '/earnings/reconcile')).status).toBe(403)
  })

  it('is not in what the organisation’s page tells an admin or a standard member', async () => {
    const profile = async (who: string) => (await as(who, 'GET', '/profile')).body.profile
    expect((await profile('superadmin')).payout).not.toBeNull()
    expect(await profile('admin')).toMatchObject({ payout: null, legalEntity: null })
    expect((await profile('admin')).commissionBps).toBeGreaterThan(0)
    expect(await profile('member')).toMatchObject({
      payout: null,
      legalEntity: null,
      commissionBps: null,
    })
  })
})

describe('a file', () => {
  const read = async (who: string, mediaId: string) =>
    (await t.api('GET', `/api/media/assets/${mediaId}/playback`, { token: await token(who) }))
      .status

  it('opens for who was given a course or class that it is on', async () => {
    const potteryVideo = pottery.videos[0]?.mediaId as string
    const bakingVideo = baking.videos[0]?.mediaId as string
    for (const who of ['owner', 'superadmin', 'all']) {
      expect(await read(who, potteryVideo), who).toBe(200)
      expect(await read(who, bakingVideo), who).toBe(200)
    }
    for (const who of ['admin', 'member']) {
      expect(await read(who, potteryVideo), who).toBe(200)
      expect(await read(who, bakingVideo), who).toBe(403)
    }
    expect(await read('nothing', potteryVideo)).toBe(403)

    const handout = await t.createDocumentMedia(profileId)
    await t.classFile(taught.classId, null, handout)
    expect(await read('member', handout)).toBe(200)
    expect(await read('admin', handout)).toBe(403)
  })

  it('cannot be put on someone’s own course to open it', async () => {
    const item = pottery.videos[0]?.artefactId
    await as('owner', 'POST', `/courses/${pottery.courseId}/draft`)
    const view = (await as('member', 'GET', `/courses/${pottery.courseId}`)).body.course
    const copy = view.lessons
      .flatMap((l: { artefacts: { id: string; sourceId: string }[] }) => l.artefacts)
      .find((a: { sourceId: string }) => a.sourceId === item)
    const put = (mediaAssetId: string) =>
      as('member', 'PATCH', `/artefacts/${copy.id}`, { mediaAssetId })
    expect((await put(baking.videos[0]?.mediaId as string)).status).toBe(404)
    // What they uploaded themselves can be, and nobody else opens it before.
    const own = await t.createVideoMedia(profileId)
    await t.db.update(s.mediaAssets).set({ uploaderId: memberId }).where(eq(s.mediaAssets.id, own))
    expect(await read('admin', own)).toBe(403)
    expect((await put(own)).status).toBe(200)
    expect(await read('admin', own)).toBe(200)
    await as('owner', 'DELETE', `/courses/${pottery.courseId}/draft`)
  })
})

describe('giving and taking', () => {
  const change = (who: string, userId: string, body: unknown) =>
    as(who, 'PATCH', `/members/${userId}`, body)

  it('goes with the invitation, which can change until it is taken', async () => {
    const access = {
      courseGroupIds: [await group(pottery.courseId)],
      classIds: [mine.classId],
    }
    const invited = { email: 'later@example.com', role: 'admin', access }
    const sent = await as('superadmin', 'POST', '/invitations', invited)
    expect(sent.status).toBe(200)
    expect(sent.body.invitation.access).toMatchObject({
      courses: [{ title: 'Pottery' }],
      classes: [{ name: 'Mine' }],
    })
    expect(mailTo('later').at(-1)?.text).toContain('Courses you can open: "Pottery".')
    const unknown = { ...invited, email: 'x@example.com', access: { classIds: [profileId] } }
    expect((await as('owner', 'POST', '/invitations', unknown)).status).toBe(404)

    const changed = await as('superadmin', 'PATCH', `/invitations/${sent.body.invitation.id}`, {
      access: { allClasses: true, courseGroupIds: [await group(baking.courseId)] },
    })
    expect(changed.body.invitations[0].access).toMatchObject({
      allClasses: true,
      courses: [{ title: 'Baking' }],
      classes: [],
    })
    const link = sent.body.dev.link.split('/').at(-1)
    const accepted = await t.api('POST', `/api/teach/invitations/${link}/accept`, {
      token: await token('later'),
    })
    expect(accepted.status).toBe(200)
    expect((await as('later', 'GET', `/courses/${baking.courseId}`)).status).toBe(200)
    expect((await as('later', 'GET', `/courses/${pottery.courseId}`)).status).toBe(404)
    expect((await as('later', 'GET', `/classes/${other.classId}`)).status).toBe(200)
  })

  it('is told once, recorded, and ends the editing of a course that is taken away', async () => {
    const draft = await t.createCourse(profileId, { title: 'Sculpture' })
    const groupId = await group(draft.courseId)
    const potteryId = await group(pottery.courseId)
    const before = mailTo('member').length
    const body = { role: 'member', access: { courseGroupIds: [groupId, potteryId] } }
    const given = await change('superadmin', memberId, body)
    expect(given.status).toBe(200)
    expect(mailTo('member')).toHaveLength(before + 1)
    // Saving the same again changes nothing and tells no one.
    await change('superadmin', memberId, body)
    expect(mailTo('member')).toHaveLength(before + 1)

    expect((await as('member', 'POST', `/courses/${draft.courseId}/lock`, {})).status).toBe(200)
    const listed = (await as('owner', 'GET', '/members')).body.members.find(
      (m: { userId: string }) => m.userId === memberId,
    )
    expect(listed).toMatchObject({
      editing: { title: 'Sculpture' },
      teaches: [{ name: 'Taught', sessions: 1 }],
      access: { courses: [{ title: 'Pottery' }, { title: 'Sculpture' }], classes: [] },
    })
    await change('owner', memberId, { role: 'member', access: { courseGroupIds: [potteryId] } })
    expect(await t.db.query.courseDraftLocks.findFirst({ where: { userId: memberId } })).toBe(
      undefined,
    )
    expect((await as('member', 'GET', `/courses/${draft.courseId}`)).status).toBe(404)
    const audit = await t.db.query.auditLog.findMany({
      where: { profileId, action: 'member.access', entityId: memberId },
    })
    expect(audit).toHaveLength(2)
  })

  it('keeps nothing that the new role does not use', async () => {
    const user = await t.addMember(profileId, 'turner@example.com', 'admin', {
      courseIds: [pottery.courseId],
      classIds: [mine.classId],
    })
    const access = { courseGroupIds: [await group(pottery.courseId)], classIds: [mine.classId] }
    await change('owner', user.id, { role: 'member', access })
    expect((await as('turner', 'GET', `/courses/${pottery.courseId}`)).status).toBe(200)
    expect((await as('turner', 'GET', `/classes/${mine.classId}`)).status).toBe(404)
    await change('owner', user.id, { role: 'superadmin', access })
    expect(await t.db.query.memberCourses.findMany({ where: { userId: user.id } })).toEqual([])
    expect((await as('turner', 'GET', `/courses/${baking.courseId}`)).status).toBe(200)
    await change('owner', user.id, { role: 'admin' })
    expect((await as('turner', 'GET', `/courses/${baking.courseId}`)).status).toBe(404)
  })

  it('works from the course’s page as well', async () => {
    const path = `/courses/${baking.courseId}/people`
    const seen = (await as('owner', 'GET', path)).body.people
    expect(seen.everything.map((p: { role: string }) => p.role)).toEqual(['owner', 'superadmin'])
    const person = (id: string, from = seen) =>
      from.people.find((p: { userId: string }) => p.userId === id)
    expect(person(memberId)).toMatchObject({ has: false, every: false })
    const keep = seen.people
      .filter((p: { has: boolean }) => p.has)
      .map((p: { userId: string }) => p.userId)
    const set = await as('superadmin', 'PUT', path, { userIds: [...keep, memberId] })
    expect(person(memberId, set.body.people)).toMatchObject({ has: true })
    expect((await as('member', 'GET', `/courses/${baking.courseId}`)).status).toBe(200)
    // An admin of the course is told who has it, and not who else there is.
    const later = (await as('later', 'GET', path)).body.people.people
    expect(later.every((p: { has: boolean }) => p.has)).toBe(true)
    expect((await as('later', 'PUT', path, { userIds: [] })).status).toBe(403)
    expect((await as('owner', 'PUT', path, { userIds: [profileId] })).status).toBe(404)
    await as('owner', 'PUT', path, { userIds: keep })
    expect((await as('member', 'GET', `/courses/${baking.courseId}`)).status).toBe(404)
  })
})

describe('the code', () => {
  const src = join(import.meta.dirname, '../src')
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('.ts'),
  )
  const naming = (pattern: RegExp) =>
    files.filter((f) => pattern.test(readFileSync(join(src, f), 'utf8')))

  it('writes what people were given in one file', () => {
    expect(naming(/s\.member(Courses|Classes)\b/)).toEqual(['services/member-access.service.ts'])
  })

  it('never looks a course or a class up by the actor’s organisation alone', () => {
    // `lib/access.ts` makes every such filter. A template is for everyone who sets classes up.
    const alone = files.flatMap((f) =>
      [
        ...readFileSync(join(src, f), 'utf8').matchAll(
          /query\.(courses|classes)\.find\w+\(\{\s*where: \{[^}]*profileId: actor\.profileId/g,
        ),
      ].map(() => f),
    )
    expect(alone).toEqual([])
  })
})
