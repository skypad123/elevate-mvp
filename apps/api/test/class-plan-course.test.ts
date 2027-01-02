import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The audit entry each class gets when a lesson it plans is deleted
 * (docs/designs/scheduled-classes-materials.md, "When the course changes"; D10, CUJ 10), on the two
 * paths there are: a delete in a course that was never published, and the publishing of a draft
 * without the lesson (ADR 021). Each case uses its own course, so one case's deletion does not reach
 * another.
 */
let t: TestApp
let profileId: string
let ownerId: string
let owner: string
let writer: string
let states: ReturnType<typeof courseStates>

const HOUR = 60 * 60_000
const TOMORROW = { startMs: 24 * HOUR, endMs: 25 * HOUR }

beforeAll(async () => {
  t = await createTestApp()
  const created = await t.createProfile('owner@example.com', { payable: true })
  profileId = created.profile.id
  ownerId = created.user.id
  await t.addMember(profileId, 'writer@example.com', 'writer')
  owner = (await t.signIn('owner@example.com', 'teach')).token as string
  writer = (await t.signIn('writer@example.com', 'teach')).token as string
  states = courseStates(t, profileId, owner)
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

const liveCourse = async () => {
  const course = await t.createCourse(profileId, { status: 'live' })
  await t.makePublishable(course)
  return course
}

describe('deleting a lesson of a course that was published', () => {
  it('writes one entry per class that plans it when the draft is published, and the plan rows go', async () => {
    const course = await liveCourse()
    const one = await newClass(course.courseId)
    const two = await newClass(course.courseId)
    const three = await newClass(course.courseId)
    await t.planLessons(one.classId, [{ lessonId: course.lessonA, blockId: one.blockId }])
    await t.planLessons(two.classId, [{ lessonId: course.lessonA, blockId: null }])
    await t.planLessons(three.classId, [{ lessonId: course.lessonB, blockId: three.blockId }])
    const detail = async () =>
      (await t.api('GET', teach(`/classes/${one.classId}`), { token: owner })).body.class.plan

    // a writer deletes it from the draft: the classes are as they were
    await states.unpublish(course.courseId)
    expect((await deleteLesson(await states.copyOf(course.lessonA), writer)).status).toBe(200)
    expect(await deleted(one.classId)).toEqual([])
    expect(await planRowsOf(course.lessonA)).toHaveLength(2)
    expect(await detail()).toMatchObject({ lessons: 1, courseLessons: 2 })

    // the owner publishes, and is the actor of the entries
    expect((await states.publish(course.courseId)).status).toBe(200)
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
        metadata: { lessonId: course.lessonA, title: 'First lesson', blockId, via: 'publish' },
      })
    }
    expect(await deleted(three.classId)).toEqual([])
    expect(await planRowsOf(course.lessonA)).toEqual([])
    expect(await detail()).toMatchObject({ lessons: 0, courseLessons: 1 })
  })

  it('writes nothing for a lesson no class plans, or one added to the draft and deleted again', async () => {
    const course = await liveCourse()
    const c = await newClass(course.courseId)
    await t.planLessons(c.classId, [{ lessonId: course.lessonB, blockId: c.blockId }])
    const before = (await allDeleted()).length
    await states.change(course.courseId, async () => {
      const added = await t.api('POST', teach(`/courses/${course.courseId}/lessons`), {
        token: writer,
        body: { title: 'Added and taken back' },
      })
      const id = added.body.course.lessons.at(-1).id
      expect((await deleteLesson(id, writer)).status).toBe(200)
      expect((await deleteLesson(await states.copyOf(course.lessonA))).status).toBe(200)
    })
    expect(await allDeleted()).toHaveLength(before)
    expect(await planRowsOf(course.lessonB)).toHaveLength(1)
  })
})

describe('deleting a lesson of a course that was never published', () => {
  it('writes the entry at once, for a draft class', async () => {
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
