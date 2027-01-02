import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The audit entry each class gets when a lesson it plans is deleted
 * (docs/designs/scheduled-classes-materials.md, "When the course changes"; D10, CUJ 10). Only a
 * course that was never published loses a lesson (ADR 023). Each case uses its own course, so one
 * case's deletion does not reach another.
 */
let t: TestApp
let profileId: string
let owner: string
let writer: string
let states: ReturnType<typeof courseStates>

const HOUR = 60 * 60_000
const TOMORROW = { startMs: 24 * HOUR, endMs: 25 * HOUR }

beforeAll(async () => {
  t = await createTestApp()
  const created = await t.createProfile('owner@example.com', { payable: true })
  profileId = created.profile.id
  await t.addMember(profileId, 'writer@example.com', 'member')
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

describe('a lesson of a course that was published', () => {
  it('stays in the plans of its classes, and one the draft added can be taken back', async () => {
    const course = await liveCourse()
    const c = await newClass(course.courseId)
    await t.planLessons(c.classId, [{ lessonId: course.lessonA, blockId: c.blockId }])
    const before = (await allDeleted()).length
    await states.change(course.courseId, async () => {
      const added = await t.api('POST', teach(`/courses/${course.courseId}/lessons`), {
        token: writer,
        body: { title: 'Added and taken back' },
      })
      const id = added.body.course.lessons.at(-1).id
      expect((await deleteLesson(id, writer)).status).toBe(200)
      const refused = await deleteLesson(await states.copyOf(course.lessonA))
      expect([refused.status, refused.body.error.code]).toEqual([409, 'needs_major_version'])
      await t.api('PATCH', teach(`/courses/${course.courseId}`), {
        token: writer,
        body: { title: 'Renamed' },
      })
    })
    expect(await allDeleted()).toHaveLength(before)
    expect(await planRowsOf(course.lessonA)).toHaveLength(1)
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
