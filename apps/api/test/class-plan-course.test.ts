import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The audit entry each class gets when a lesson it plans is deleted
 * (docs/designs/scheduled-classes-materials.md, "When the course changes"; D10, CUJ 10), through
 * the two Teach paths: the owner's own delete, and a writer's removal once the owner approves it.
 * Each case uses its own course, so one case's deletion does not reach another.
 */
let t: TestApp
let profileId: string
let ownerId: string
let owner: string
let writer: string

const HOUR = 60 * 60_000
const TOMORROW = { startMs: 24 * HOUR, endMs: 25 * HOUR }

beforeAll(async () => {
  t = await createTestApp()
  const created = await t.createProfile('owner@example.com')
  profileId = created.profile.id
  ownerId = created.user.id
  await t.addMember(profileId, 'writer@example.com', 'writer')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
})
afterAll(async () => {
  await t.close()
})

const teach = (path: string) => `/api/teach/profiles/${profileId}${path}`

const newClass = (courseId: string, options: Parameters<TestApp['createClass']>[2] = {}) =>
  t.createClass(profileId, courseId, { plan: false, blocks: [TOMORROW], ...options })

const deleted = (classId: string) =>
  t.db.query.auditLog.findMany({
    where: { action: 'class.plan_lesson_deleted', entityId: classId },
  })

const allDeleted = () =>
  t.db.query.auditLog.findMany({ where: { action: 'class.plan_lesson_deleted' } })

const planRowsOf = (lessonId: string) =>
  t.db.query.classPlanLessons.findMany({ where: { lessonId } })

const deleteLesson = (lessonId: string, token = owner) =>
  t.api('DELETE', teach(`/lessons/${lessonId}`), { token })

describe('the owner deletes a lesson', () => {
  it('writes one entry per class that plans it, and the plan rows go', async () => {
    const course = await t.createCourse(profileId, { status: 'live' })
    const one = await newClass(course.courseId)
    const two = await newClass(course.courseId)
    const three = await newClass(course.courseId)
    await t.planLessons(one.classId, [{ lessonId: course.lessonA, blockId: one.blockId }])
    await t.planLessons(two.classId, [{ lessonId: course.lessonA, blockId: null }])
    await t.planLessons(three.classId, [{ lessonId: course.lessonB, blockId: three.blockId }])
    const detail = async () =>
      (await t.api('GET', teach(`/classes/${one.classId}`), { token: owner })).body.class.plan
    expect(await detail()).toMatchObject({ lessons: 1, courseLessons: 2 })

    expect((await deleteLesson(course.lessonA)).status).toBe(200)
    for (const [c, blockId] of [
      [one, one.blockId],
      [two, null],
    ] as const) {
      const rows = await deleted(c.classId)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        actorId: ownerId,
        entityType: 'class',
        entityId: c.classId,
        profileId,
        metadata: { lessonId: course.lessonA, title: 'First lesson', blockId, via: 'course_edit' },
      })
    }
    expect(await deleted(three.classId)).toEqual([])
    expect(await planRowsOf(course.lessonA)).toEqual([])
    expect(await detail()).toMatchObject({ lessons: 0, courseLessons: 1 })
  })

  it('writes nothing for a lesson no class plans', async () => {
    const course = await t.createCourse(profileId, { status: 'live' })
    const c = await newClass(course.courseId)
    await t.planLessons(c.classId, [{ lessonId: course.lessonB, blockId: c.blockId }])
    const before = (await allDeleted()).length
    expect((await deleteLesson(course.lessonA)).status).toBe(200)
    expect(await allDeleted()).toHaveLength(before)
  })

  it('writes the entry for a draft class on a course that is not live', async () => {
    const course = await t.createCourse(profileId)
    const c = await newClass(course.courseId, { status: 'draft' })
    await t.planLessons(c.classId, [{ lessonId: course.lessonA, blockId: c.blockId }])
    expect((await deleteLesson(course.lessonA)).status).toBe(200)
    const rows = await deleted(c.classId)
    expect(rows.map((r) => r.metadata)).toEqual([
      { lessonId: course.lessonA, title: 'First lesson', blockId: c.blockId, via: 'course_edit' },
    ])
  })
})

describe('a writer removes a lesson in a change set', () => {
  it('writes the entries when the owner approves, with the owner as actor', async () => {
    const course = await t.createCourse(profileId, { status: 'live' })
    const one = await newClass(course.courseId)
    const two = await newClass(course.courseId)
    await t.planLessons(one.classId, [{ lessonId: course.lessonB, blockId: one.blockId }])
    await t.planLessons(two.classId, [{ lessonId: course.lessonB, blockId: null }])
    expect((await deleteLesson(course.lessonB, writer)).status).toBe(200)
    expect(await deleted(one.classId)).toEqual([])
    expect(await deleted(two.classId)).toEqual([])
    expect(await planRowsOf(course.lessonB)).toHaveLength(2)

    const approved = await t.api('POST', teach(`/courses/${course.courseId}/change-set/approve`), {
      token: owner,
    })
    expect(approved.status).toBe(200)
    for (const [c, blockId] of [
      [one, one.blockId],
      [two, null],
    ] as const) {
      const rows = await deleted(c.classId)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        actorId: ownerId,
        profileId,
        metadata: { lessonId: course.lessonB, title: 'Second lesson', blockId, via: 'change_set' },
      })
    }
    expect(await planRowsOf(course.lessonB)).toEqual([])
  })

  it('writes nothing when the owner discards the change set', async () => {
    const course = await t.createCourse(profileId, { status: 'live' })
    const c = await newClass(course.courseId)
    await t.planLessons(c.classId, [{ lessonId: course.lessonB, blockId: c.blockId }])
    expect((await deleteLesson(course.lessonB, writer)).status).toBe(200)
    const discarded = await t.api('POST', teach(`/courses/${course.courseId}/change-set/discard`), {
      token: owner,
    })
    expect(discarded.status).toBe(200)
    expect(await deleted(c.classId)).toEqual([])
    expect(await planRowsOf(course.lessonB)).toHaveLength(1)
  })

  it('writes nothing for a lesson the writer added and removed again', async () => {
    const course = await t.createCourse(profileId, { status: 'live' })
    const c = await newClass(course.courseId)
    await t.planLessons(c.classId, [{ lessonId: course.lessonA, blockId: c.blockId }])
    const before = (await allDeleted()).length
    const added = await t.api('POST', teach(`/courses/${course.courseId}/lessons`), {
      token: writer,
      body: { title: 'Added and taken back' },
    })
    expect(added.status).toBe(200)
    const draft = await t.db.query.lessons.findFirst({
      where: { courseId: course.courseId, title: 'Added and taken back' },
    })
    expect(draft?.changeSetId).not.toBeNull()
    expect((await deleteLesson(draft?.id as string, writer)).status).toBe(200)
    expect(await allDeleted()).toHaveLength(before)
    expect(await planRowsOf(course.lessonA)).toHaveLength(1)
  })
})
