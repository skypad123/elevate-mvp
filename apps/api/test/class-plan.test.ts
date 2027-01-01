import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * A class's plan of lessons, through the Teach routes (docs/designs/scheduled-classes-materials.md,
 * "The plan and class files"; D1, D2, D8, D19, S3, S44, S47). Every case makes its own class, with
 * blocks given as offsets from the test clock: a block with a negative start has started.
 */
let t: TestApp
let profileId: string
let courseId: string
let lessonA: string
let lessonB: string
let writerId: string
let owner: string
let writer: string
let base: string

const ID = '00000000-0000-4000-8000-000000000000'
const HOUR = 60 * 60_000
const DAY = 24 * HOUR
/** Started an hour ago, ends in an hour. */
const NOW = { startMs: -HOUR, endMs: HOUR }
/** Started and ended earlier today. */
const EARLIER = { startMs: -4 * HOUR, endMs: -3 * HOUR }
const TOMORROW = { startMs: DAY, endMs: DAY + HOUR }
const LATER = { startMs: 2 * DAY, endMs: 2 * DAY + HOUR }

type Lesson = { id: string }
type PlanSet = { blockId: string | null; started: boolean; lessons: Lesson[] }

const SOME_TEXT = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Some words.' }] }],
}

beforeAll(async () => {
  t = await createTestApp()
  profileId = (await t.createProfile('owner@example.com')).profile.id
  const course = await t.createCourse(profileId, { status: 'live' })
  courseId = course.courseId
  lessonA = course.lessonA
  lessonB = course.lessonB
  writerId = (await t.addMember(profileId, 'writer@example.com', 'writer')).id
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
  base = `/api/teach/profiles/${profileId}/classes`
})
afterAll(async () => {
  await t.close()
})

let seats = 0

/** A class of the shared course with no plan row; a draft unless told otherwise. */
const newClass = (options: Parameters<TestApp['createClass']>[2] = {}) =>
  t.createClass(profileId, courseId, { plan: false, status: 'draft', ...options })

const getPlan = (classId: string, token = owner) =>
  t.api('GET', `${base}/${classId}/plan`, { token })

const putPlan = (
  classId: string,
  lessons: { lessonId: string; blockId: string | null }[],
  token = owner,
) => t.api('PUT', `${base}/${classId}/plan/lessons`, { token, body: { lessons } })

const planRows = (classId: string) => t.db.query.classPlanLessons.findMany({ where: { classId } })

/** Each lesson's set, by lesson id. */
const setsOf = async (classId: string) =>
  Object.fromEntries((await planRows(classId)).map((row) => [row.lessonId, row.blockId]))

const audits = (action: string, classId: string) =>
  t.db.query.auditLog.findMany({ where: { action, entityId: classId } })

const seat = (classId: string) => t.enrolInClass(`plan-seat-${++seats}@example.com`, classId)

const cancel = (classId: string) =>
  t.db
    .update(s.classes)
    .set({ status: 'cancelled', cancelledAt: t.now(), cancelReason: 'The teacher is unwell.' })
    .where(eq(s.classes.id, classId))

const ids = (lessons: Lesson[]) => lessons.map((l) => l.id)

function expectRefused(
  res: { status: number; body: { error: { code: string } } },
  status: number,
  code: string,
) {
  expect(res.status).toBe(status)
  expect(res.body.error.code).toBe(code)
}

describe('reading and saving the plan', () => {
  it('shows an empty plan: three sets, "before the class" first, both lessons unplanned', async () => {
    const c = await newClass({ blocks: [TOMORROW, LATER] })
    const res = await getPlan(c.classId)
    expect(res.status).toBe(200)
    const plan = res.body.plan
    expect(plan.sets.map((set: PlanSet) => set.blockId)).toEqual([null, ...c.blockIds])
    for (const set of plan.sets) expect(set.lessons).toEqual([])
    expect(ids(plan.unplannedLessons)).toEqual([lessonA, lessonB])
    expect(plan).toMatchObject({
      classId: c.classId,
      courseId,
      coverage: { planned: 0, course: 2 },
      editable: true,
      filesCount: 0,
      maxFiles: 50,
    })
  })

  it('saves lessons into their sets, and writes nothing when the same plan is sent again', async () => {
    const c = await newClass({ blocks: [TOMORROW, LATER] })
    const body = [
      { lessonId: lessonA, blockId: c.blockIds[0] as string },
      { lessonId: lessonB, blockId: null },
    ]
    const saved = await putPlan(c.classId, body)
    expect(saved.status).toBe(200)
    const [before, first] = saved.body.plan.sets as PlanSet[]
    expect(ids(before?.lessons ?? [])).toEqual([lessonB])
    expect(ids(first?.lessons ?? [])).toEqual([lessonA])
    expect(saved.body.plan.coverage.planned).toBe(2)
    expect(saved.body.plan.unplannedLessons).toEqual([])
    const rows = await planRows(c.classId)

    t.advanceClock(60_000)
    expect((await putPlan(c.classId, body)).status).toBe(200)
    const again = await planRows(c.classId)
    expect(again.map((r) => [r.lessonId, r.updatedAt.getTime()]).sort()).toEqual(
      rows.map((r) => [r.lessonId, r.updatedAt.getTime()]).sort(),
    )
    expect(await audits('class.plan_changed', c.classId)).toHaveLength(1)
  })

  it('on a draft, writes only what changed and records the counts', async () => {
    const c = await newClass({ blocks: [TOMORROW, LATER] })
    const [first, second] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [
      { lessonId: lessonA, blockId: first },
      { lessonId: lessonB, blockId: first },
    ])
    const res = await putPlan(c.classId, [{ lessonId: lessonA, blockId: second }])
    expect(res.status).toBe(200)
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: second })
    const entries = await audits('class.plan_changed', c.classId)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.metadata).toEqual({ added: 0, moved: 1, removed: 1 })
  })

  it('refuses a lesson of another course, and a lesson that is only in the draft', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const other = await t.createCourse(profileId, { status: 'live' })
    const foreign = await putPlan(c.classId, [{ lessonId: other.lessonA, blockId: null }])
    expectRefused(foreign, 422, 'lesson_not_in_course')
    expect(foreign.body.error.details).toEqual({ lessonIds: [other.lessonA] })

    const states = courseStates(t, profileId, owner)
    expect((await states.unpublish(courseId)).status).toBe(200)
    const added = await t.api(
      'POST',
      `/api/teach/profiles/${profileId}/courses/${courseId}/lessons`,
      {
        token: writer,
        body: { title: 'Only in the draft' },
      },
    )
    expect(added.status).toBe(200)
    const draft = added.body.course.lessons.at(-1)
    const drafted = await putPlan(c.classId, [
      { lessonId: lessonA, blockId: null },
      { lessonId: draft.id, blockId: null },
    ])
    expectRefused(drafted, 422, 'lesson_not_in_course')
    expect(drafted.body.error.details).toEqual({ lessonIds: [draft.id] })
    expect(await planRows(c.classId)).toEqual([])
    // the published lessons can still be planned, and the other cases want the course on sale
    const published = await putPlan(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])
    expect(published.status).toBe(200)
    await t.db.update(s.courses).set({ status: 'live' }).where(eq(s.courses.id, courseId))
  })

  it('refuses a block of another class, a lesson listed twice, and a cancelled class', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    const other = await newClass({ blocks: [TOMORROW] })
    expect((await putPlan(c.classId, [{ lessonId: lessonA, blockId: other.blockId }])).status).toBe(
      404,
    )
    const twice = await putPlan(c.classId, [
      { lessonId: lessonA, blockId: null },
      { lessonId: lessonA, blockId: c.blockId },
    ])
    expect(twice.status).toBe(400)
    await cancel(c.classId)
    expectRefused(
      await putPlan(c.classId, [{ lessonId: lessonA, blockId: null }]),
      409,
      'class_cancelled',
    )
    expect(await planRows(c.classId)).toEqual([])
  })
})

describe('started sets (S3)', () => {
  it('keeps a lesson in a started block from moving to a block that has not started, or leaving', async () => {
    const c = await newClass({ blocks: [NOW, TOMORROW] })
    const [started, future] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: started }])
    const moved = await putPlan(c.classId, [{ lessonId: lessonA, blockId: future }])
    expectRefused(moved, 409, 'plan_set_started')
    expect(moved.body.error.details).toEqual({ lessonIds: [lessonA] })
    const left = await putPlan(c.classId, [{ lessonId: lessonB, blockId: future }])
    expectRefused(left, 409, 'plan_set_started')
    expect(left.body.error.details).toEqual({ lessonIds: [lessonA] })
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: started })
  })

  it('treats "before the class" as started once a seat is active', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: null }])
    await seat(c.classId)
    const moved = await putPlan(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])
    expectRefused(moved, 409, 'plan_set_started')
    expect(moved.body.error.details).toEqual({ lessonIds: [lessonA] })
    expectRefused(await putPlan(c.classId, []), 409, 'plan_set_started')
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: null })
  })

  it('moves a lesson between started sets', async () => {
    const c = await newClass({ blocks: [EARLIER, NOW, TOMORROW] })
    const [earlier, now] = c.blockIds as [string, string]
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: earlier }])
    await seat(c.classId)
    expect((await putPlan(c.classId, [{ lessonId: lessonA, blockId: now }])).status).toBe(200)
    expect((await putPlan(c.classId, [{ lessonId: lessonA, blockId: null }])).status).toBe(200)
    expect((await putPlan(c.classId, [{ lessonId: lessonA, blockId: earlier }])).status).toBe(200)
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: earlier })

    // with no active seat, "before the class" has not started
    const quiet = await newClass({ blocks: [NOW, TOMORROW] })
    await t.planLessons(quiet.classId, [{ lessonId: lessonA, blockId: quiet.blockId }])
    expectRefused(
      await putPlan(quiet.classId, [{ lessonId: lessonA, blockId: null }]),
      409,
      'plan_set_started',
    )
  })

  it('moves a lesson from a set that has not started to any set, or out of the plan', async () => {
    const c = await newClass({ blocks: [NOW, TOMORROW, LATER] })
    const [now, tomorrow, later] = c.blockIds as [string, string, string]
    await t.planLessons(c.classId, [
      { lessonId: lessonA, blockId: tomorrow },
      { lessonId: lessonB, blockId: null },
    ])
    const steps = [
      [
        { lessonId: lessonA, blockId: later },
        { lessonId: lessonB, blockId: now },
      ],
      [
        { lessonId: lessonA, blockId: now },
        { lessonId: lessonB, blockId: now },
      ],
    ]
    for (const body of steps) expect((await putPlan(c.classId, body)).status).toBe(200)
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: now, [lessonB]: now })

    const other = await newClass({ blocks: [TOMORROW] })
    await t.planLessons(other.classId, [
      { lessonId: lessonA, blockId: other.blockId },
      { lessonId: lessonB, blockId: null },
    ])
    expect((await putPlan(other.classId, [])).status).toBe(200)
    expect(await planRows(other.classId)).toEqual([])
  })

  it('adds a lesson with no row to any set, a started one included', async () => {
    const c = await newClass({ blocks: [NOW, TOMORROW] })
    await seat(c.classId)
    const res = await putPlan(c.classId, [
      { lessonId: lessonA, blockId: c.blockId },
      { lessonId: lessonB, blockId: null },
    ])
    expect(res.status).toBe(200)
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: c.blockId, [lessonB]: null })
  })

  it('marks each set started as the rules do, and a cancelled class as not editable', async () => {
    const c = await newClass({ blocks: [NOW, TOMORROW] })
    const started = async () =>
      ((await getPlan(c.classId)).body.plan.sets as PlanSet[]).map((set) => set.started)
    expect(await started()).toEqual([false, true, false])
    await seat(c.classId)
    expect(await started()).toEqual([true, true, false])
    expect((await getPlan(c.classId)).body.plan.editable).toBe(true)
    await cancel(c.classId)
    expect((await getPlan(c.classId)).body.plan.editable).toBe(false)
  })
})

describe('the minimum (D19, S44)', () => {
  it('lets a draft save any plan, the empty one included', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])
    expect((await putPlan(c.classId, [])).status).toBe(200)
    const both = [
      { lessonId: lessonA, blockId: null },
      { lessonId: lessonB, blockId: null },
    ]
    expect((await putPlan(c.classId, both)).status).toBe(200)
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: null, [lessonB]: null })
  })

  it('keeps a lesson in a block of a published class', async () => {
    const c = await newClass({ status: 'published', blocks: [TOMORROW, LATER] })
    await t.planLessons(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])
    const below = await putPlan(c.classId, [{ lessonId: lessonA, blockId: null }])
    expectRefused(below, 409, 'plan_below_minimum')
    expect(below.body.error.message).toBe(
      'A published class needs at least one lesson in a block. Keep a lesson in a block, or add one.',
    )
    expect(await setsOf(c.classId)).toEqual({ [lessonA]: c.blockId })
    expect(await audits('class.plan_changed', c.classId)).toEqual([])
    const kept = await putPlan(c.classId, [
      { lessonId: lessonA, blockId: c.blockId },
      { lessonId: lessonB, blockId: null },
    ])
    expect(kept.status).toBe(200)
  })

  it('refuses a published class with no plan rows anything but a lesson in a block', async () => {
    const c = await newClass({ status: 'published', blocks: [TOMORROW, LATER] })
    const before = [
      { lessonId: lessonA, blockId: null },
      { lessonId: lessonB, blockId: null },
    ]
    expectRefused(await putPlan(c.classId, before), 409, 'plan_below_minimum')
    expectRefused(await putPlan(c.classId, []), 409, 'plan_below_minimum')
    expect(await planRows(c.classId)).toEqual([])
    expect((await putPlan(c.classId, [{ lessonId: lessonA, blockId: c.blockId }])).status).toBe(200)
  })
})

describe('the course and the class', () => {
  it('counts a lesson added to the course once it is published, and leaves it out of the plan', async () => {
    // Its own course, so the new lesson reaches no other case.
    const course = await t.createCourse(profileId, { status: 'live' })
    await t.makePublishable(course)
    await t.makePayable(profileId)
    const states = courseStates(t, profileId, owner)
    const c = await t.createClass(profileId, course.courseId, {
      plan: false,
      status: 'draft',
      blocks: [TOMORROW],
    })
    await t.planLessons(c.classId, [{ lessonId: course.lessonA, blockId: c.blockId }])
    const detailOf = async () =>
      (await t.api('GET', `${base}/${c.classId}`, { token: owner })).body.class.plan
    expect((await getPlan(c.classId)).body.plan.coverage).toEqual({ planned: 1, course: 2 })
    expect(await detailOf()).toEqual({ lessons: 1, courseLessons: 2, files: 0 })

    await states.change(course.courseId, async () => {
      const added = await t.api('POST', states.teach(`/courses/${course.courseId}/lessons`), {
        token: owner,
        body: { title: 'Added by the owner' },
      })
      const lessonId = added.body.course.lessons.at(-1).id
      const item = await t.api('POST', states.teach(`/lessons/${lessonId}/artefacts`), {
        token: owner,
        body: { type: 'text', title: 'Something to read' },
      })
      const itemId = item.body.course.lessons.at(-1).artefacts[0].id
      await t.api('PATCH', states.teach(`/artefacts/${itemId}`), {
        token: owner,
        body: { contentJson: SOME_TEXT },
      })
      expect(await detailOf()).toEqual({ lessons: 1, courseLessons: 2, files: 0 })
    })
    const lesson = await t.db.query.lessons.findFirst({
      where: { courseId: course.courseId, title: 'Added by the owner' },
    })
    expect(lesson?.changeSetId).toBeNull()
    const plan = (await getPlan(c.classId)).body.plan
    expect(plan.coverage).toEqual({ planned: 1, course: 3 })
    expect(ids(plan.unplannedLessons)).toContain(lesson?.id)
    expect(await detailOf()).toEqual({ lessons: 1, courseLessons: 3, files: 0 })
  })

  it('clears a draft’s plan when its course changes, and keeps its file', async () => {
    const c = await newClass({ blocks: [TOMORROW] })
    await t.planLessons(c.classId, [
      { lessonId: lessonA, blockId: c.blockId },
      { lessonId: lessonB, blockId: null },
    ])
    const fileId = await t.classFile(c.classId, null, await t.createDocumentMedia(profileId))
    const other = await t.createCourse(profileId, { status: 'live' })
    const res = await t.api('PATCH', `${base}/${c.classId}`, {
      token: owner,
      body: { courseId: other.courseId },
    })
    expect(res.status).toBe(200)
    expect(await planRows(c.classId)).toEqual([])
    const files = await t.db.query.classFiles.findMany({ where: { classId: c.classId } })
    expect(files.map((f) => f.id)).toEqual([fileId])
  })
})

describe('who may read and change the plan', () => {
  it('lets a writer read the plan of a class they instruct, and nothing more', async () => {
    const theirs = await newClass({ blocks: [TOMORROW], instructorUserId: writerId })
    const notTheirs = await newClass({ blocks: [TOMORROW] })
    expect((await getPlan(theirs.classId, writer)).status).toBe(200)
    expect((await getPlan(notTheirs.classId, writer)).status).toBe(404)
    const put = await putPlan(theirs.classId, [{ lessonId: lessonA, blockId: null }], writer)
    expect(put.status).toBe(403)
    expect(await planRows(theirs.classId)).toEqual([])
  })

  it('serves none of the seven routes with CLASSES off', async () => {
    const off = await createTestApp({ CLASSES: 'false' })
    try {
      const id = (await off.createProfile('owner@example.com')).profile.id
      const course = await off.createCourse(id, { status: 'live' })
      const { classId } = await off.createClass(id, course.courseId)
      const token = (await off.signIn('owner@example.com', 'teach')).token as string
      const path = `/api/teach/profiles/${id}/classes/${classId}`
      const routes: [string, string, unknown?][] = [
        ['GET', `${path}/plan`],
        ['PUT', `${path}/plan/lessons`, { lessons: [] }],
        ['POST', `${path}/files`, { mediaAssetId: ID, blockId: null, title: 'Worksheet' }],
        ['PATCH', `${path}/files/${ID}`, { title: 'Renamed' }],
        ['DELETE', `${path}/files/${ID}`],
        ['GET', `${path}/joining-details`],
        ['PUT', `${path}/joining-details`, { url: 'https://example.com/room' }],
      ]
      for (const [method, route, body] of routes) {
        const res = await off.api(method, route, { token, body })
        expect(res.status, `${method} ${route}`).toBe(404)
      }
    } finally {
      await off.close()
    }
  })
})
