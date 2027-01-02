import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { courseStates } from './helpers/course-states'
import { seller } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Class templates (ADR 028): a class planned once, without dates, and started many times. Each case
 * makes the organisation it needs.
 */
let t: TestApp
beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

type Row = Record<string, unknown> & { id: string }
type PlanSet = {
  blockId: string | null
  lessons: { id: string; title: string }[]
  files: { id: string; title: string; position: number }[]
}

async function organisation() {
  const sell = await seller(t)
  const token = (await t.signIn(sell.email, 'teach')).token as string
  const ownerId = (await t.ensureUser(sell.email)).id
  const base = `/api/teach/profiles/${sell.profileId}`
  const call = (method: string, path: string, body?: unknown) =>
    t.api(method, `${base}${path}`, { token, body })
  const course = async (title: string) => {
    const made = await t.createCourse(sell.profileId, { status: 'live', title })
    await t.makePublishable(made)
    return made
  }
  return {
    ...sell,
    token,
    ownerId,
    call,
    course,
    pdf: () => t.createDocumentMedia(sell.profileId),
    states: courseStates(t, sell.profileId, token),
    newTemplate: async (body: Record<string, unknown> = {}) => {
      const res = await call('POST', '/class-templates', {
        name: 'Wheel basics, five Saturdays',
        description: 'Bring an apron.',
        category: 'craft-making',
        priceCents: 32000,
        seats: 8,
        delivery: 'in_person',
        venueAddress: '12 Jalan Besar',
        instructorUserId: ownerId,
        sessions: [{ name: 'Centring', durationMinutes: 180 }, { name: 'Pulling walls' }, {}],
        ...body,
      })
      expect(res.status, JSON.stringify(res.body)).toBe(200)
      return res.body.template
    },
    newClass: (body: Record<string, unknown> = {}) =>
      call('POST', '/classes', {
        name: 'Wheel basics, March',
        category: 'craft-making',
        priceCents: 32000,
        delivery: 'remote',
        seats: 8,
        instructorUserId: ownerId,
        blocks: [{}],
        ...body,
      }),
  }
}
type Organisation = Awaited<ReturnType<typeof organisation>>

const code = (res: { status: number; body: { error?: { code: string } } }) => [
  res.status,
  res.body.error?.code,
]
/** What each set holds, as the titles of its lessons and its files. */
const held = (plan: { sets: PlanSet[] }) =>
  plan.sets.map((set) => [...set.lessons.map((l) => l.title), ...set.files.map((f) => f.title)])
const planOf = async (org: Organisation, path: string) =>
  (await org.call('GET', `${path}/plan`)).body.plan
const lessonTitle = async (id: string) =>
  (await t.db.query.lessons.findFirst({ where: { id } }))?.title as string

describe('a template', () => {
  it('holds a class with no dates, and is edited as it is used', async () => {
    const org = await organisation()
    const made = await org.newTemplate()
    expect(made).toMatchObject({
      name: 'Wheel basics, five Saturdays',
      priceCents: 32000,
      seats: 8,
      venueAddress: '12 Jalan Besar',
      instructor: { userId: org.ownerId },
      courses: [],
      classes: [],
      lessons: 0,
      files: 0,
      nextStartsAt: null,
    })
    expect(made.sessions.map((x: Row) => [x.name, x.durationMinutes])).toEqual([
      ['Centring', 180],
      ['Pulling walls', null],
      [null, null],
    ])

    // one file in each of two sessions; the second session goes, and the order turns around
    const path = `/class-templates/${made.id}`
    const [first, second, third] = made.sessions.map((x: Row) => x.id)
    for (const [title, blockId] of [
      ['Before', null],
      ['Centring notes', first],
      ['Walls notes', second],
    ])
      expect(
        (await org.call('POST', `${path}/files`, { title, blockId, mediaAssetId: await org.pdf() }))
          .status,
      ).toBe(200)
    const edited = await org.call('PATCH', path, {
      venueAddress: '',
      instructorUserId: null,
      sessions: [{ id: third }, { name: 'Glazing', durationMinutes: 90 }, { id: first }],
    })
    expect(edited.status).toBe(200)
    const after = edited.body.template
    expect(after).toMatchObject({ venueAddress: null, instructor: null, files: 3 })
    expect(after.sessions.map((x: Row) => [x.name, x.durationMinutes])).toEqual([
      [null, null],
      ['Glazing', 90],
      ['Centring', 180],
    ])
    expect(held(await planOf(org, path))).toEqual([
      ['Before', 'Walls notes'],
      [],
      [],
      ['Centring notes'],
    ])
    expect(code(await org.call('PATCH', path, { sessions: [{ id: second }] }))).toEqual([
      404,
      'not_found',
    ])

    const list = (await org.call('GET', '/class-templates')).body.items
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: made.id, files: 3, lessons: 0, classes: 0 })
  })

  it('takes lessons of its courses and ready PDFs only, each file once', async () => {
    const org = await organisation()
    const [linked, other] = [await org.course('Throwing'), await org.course('Glazes')]
    const made = await org.newTemplate({ courseIds: [linked.courseId] })
    const path = `/class-templates/${made.id}`
    const [session] = made.sessions as Row[]
    const put = (lessons: unknown[]) => org.call('PUT', `${path}/plan/lessons`, { lessons })
    expect(code(await put([{ lessonId: other.lessonA, blockId: null }]))).toEqual([
      422,
      'lesson_not_in_course',
    ])
    const ok = await put([
      { lessonId: linked.lessonA, blockId: session?.id },
      { lessonId: linked.lessonB, blockId: null },
    ])
    expect(ok.status).toBe(200)
    const [a, b] = [await lessonTitle(linked.lessonA), await lessonTitle(linked.lessonB)]
    expect(held(ok.body.plan)).toEqual([[b], [a], [], []])

    const file = await org.pdf()
    const add = (mediaAssetId: string, blockId: string | null = null) =>
      org.call('POST', `${path}/files`, { mediaAssetId, blockId, title: 'Sheet' })
    const added = await add(file)
    expect(added.status).toBe(200)
    expect(code(await add(file))).toEqual([409, 'file_already_on_class'])
    expect((await add(await t.createVideoMedia(org.profileId))).status).toBe(400)
    const stranger = await organisation()
    expect((await add(await stranger.pdf())).status).toBe(404)

    // The file is in use for as long as a template has it.
    expect(code(await org.call('DELETE', `/files/${file}`))).toEqual([409, 'file_in_use'])
    const fileId = added.body.plan.sets[0].files[0].id
    const moved = await org.call('PATCH', `${path}/files/${fileId}`, { blockId: session?.id })
    expect(held(moved.body.plan)).toEqual([[b], [a, 'Sheet'], [], []])
    expect((await org.call('DELETE', `${path}/files/${fileId}`)).status).toBe(200)
    expect((await org.call('DELETE', `/files/${file}`)).status).toBe(200)

    // A course it is linked to is not deleted under it; unlinking takes the lessons along.
    await t.db
      .update(s.courses)
      .set({ status: 'draft', publishedAt: null })
      .where(eq(s.courses.id, linked.courseId))
    expect(code(await org.call('DELETE', `/courses/${linked.courseId}`))).toEqual([
      409,
      'has_class_templates',
    ])
    const swapped = await org.call('PUT', `${path}/courses`, { courseIds: [other.courseId] })
    expect(swapped.body.template).toMatchObject({ lessons: 0, missingLessons: [] })
    expect(swapped.body.template.courses.map((c: Row) => c.id)).toEqual([other.courseId])
  })

  it('belongs to one organisation', async () => {
    const org = await organisation()
    const other = await organisation()
    const made = await org.newTemplate()
    const path = `/class-templates/${made.id}`
    for (const [method, rest, body] of [
      ['GET', '', undefined],
      ['PATCH', '', { name: 'Taken over' }],
      ['DELETE', '', undefined],
      ['GET', '/plan', undefined],
      ['PUT', '/courses', { courseIds: [] }],
    ] as const)
      expect((await other.call(method, `${path}${rest}`, body)).status).toBe(404)
    expect((await other.newClass({ templateId: made.id })).status).toBe(404)
    const course = await org.course('Theirs')
    expect(
      (
        await other.call('POST', '/class-templates', {
          name: 'Linked across',
          category: 'design',
          priceCents: 0,
          seats: 1,
          delivery: 'remote',
          courseIds: [course.courseId],
          sessions: [{}],
        })
      ).status,
    ).toBeGreaterThanOrEqual(404)
  })
})

describe('a class from a template', () => {
  it('starts with the material of each session it keeps, and is then on its own', async () => {
    const org = await organisation()
    const course = await org.course('Throwing')
    const extra = await org.course('Glazes')
    const made = await org.newTemplate({ courseIds: [course.courseId, extra.courseId] })
    const path = `/class-templates/${made.id}`
    const [one, two, three] = made.sessions.map((x: Row) => x.id) as string[]
    await org.call('PUT', `${path}/plan/lessons`, {
      lessons: [
        { lessonId: course.lessonA, blockId: one },
        { lessonId: course.lessonB, blockId: two },
        { lessonId: extra.lessonA, blockId: three },
      ],
    })
    for (const [title, blockId] of [
      ['Before', null],
      ['Sheet 3', three],
    ])
      await org.call('POST', `${path}/files`, { title, blockId, mediaAssetId: await org.pdf() })

    // The third session comes first, the second one is left out, one is added, and so is a course less.
    const res = await org.newClass({
      templateId: made.id,
      courseIds: [course.courseId],
      blocks: [
        { templateSessionId: one, date: '2026-11-21', startTime: '10:00', endTime: '13:00' },
        { templateSessionId: three, date: '2026-11-14', startTime: '10:00', endTime: '13:00' },
        { name: 'Extra', date: '2026-11-28', startTime: '10:00', endTime: '13:00' },
      ],
    })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const id = res.body.class.id as string
    expect(res.body.class.status).toBe('draft')
    const a = await lessonTitle(course.lessonA)
    const plan = await planOf(org, `/classes/${id}`)
    expect(held(plan)).toEqual([['Before'], ['Sheet 3'], [a], []])

    // The template is used; the class is published; then the template changes and goes.
    expect((await org.call('POST', `/classes/${id}/publish`)).status).toBe(200)
    const used = (await org.call('GET', path)).body.template
    expect(used.classes.map((c: Row) => c.id)).toEqual([id])
    expect(used.nextStartsAt).toBe('2026-11-14T02:00:00.000Z')
    expect((await org.call('GET', '/class-templates')).body.items[0]).toMatchObject({
      classes: 1,
      nextStartsAt: '2026-11-14T02:00:00.000Z',
      lessons: 3,
      files: 2,
    })
    await org.call('PUT', `${path}/plan/lessons`, { lessons: [] })
    expect((await org.call('DELETE', path)).status).toBe(200)
    expect((await org.call('GET', path)).status).toBe(404)
    expect(held(await planOf(org, `/classes/${id}`))).toEqual([['Before'], ['Sheet 3'], [a], []])
    expect((await t.db.query.classes.findFirst({ where: { id } }))?.templateId).toBeNull()
  })
})

describe('saving a class as a template', () => {
  it('copies all but the dates, the joining link and the learners, and leaves the class alone', async () => {
    const org = await organisation()
    const course = await org.course('Throwing')
    const res = await org.newClass({
      courseIds: [course.courseId],
      description: 'Bring an apron.',
      blocks: [
        { name: 'One', date: '2026-11-14', startTime: '10:00', endTime: '13:00' },
        { name: 'Two', date: '2026-11-21', startTime: '10:00', endTime: '12:00' },
      ],
    })
    const made = res.body.class
    const at = `/classes/${made.id}`
    await org.call('PUT', `${at}/plan/lessons`, {
      lessons: [{ lessonId: course.lessonA, blockId: made.blocks[1].id }],
    })
    await org.call('POST', `${at}/files`, {
      title: 'Sheet',
      blockId: null,
      mediaAssetId: await org.pdf(),
    })
    const before = (await org.call('GET', at)).body.class
    const saved = await org.call('POST', `${at}/template`, { name: 'Two Saturdays' })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const template = saved.body.template
    expect(template).toMatchObject({
      name: 'Two Saturdays',
      description: 'Bring an apron.',
      priceCents: 32000,
      seats: 8,
      delivery: 'remote',
      instructor: { userId: org.ownerId },
      lessons: 1,
      files: 1,
      classes: [],
      missingLessons: [],
    })
    expect(template.sessions.map((x: Row) => [x.name, x.durationMinutes])).toEqual([
      ['One', 180],
      ['Two', 120],
    ])
    expect(held(await planOf(org, `/class-templates/${template.id}`))).toEqual([
      ['Sheet'],
      [],
      [await lessonTitle(course.lessonA)],
    ])
    expect((await org.call('GET', at)).body.class).toEqual(before)
  })

  it('goes on to the newest version of a course, and leaves out one that is archived', async () => {
    const org = await organisation()
    const [course, old] = [await org.course('Throwing'), await org.course('Old one')]
    const made = (await org.newClass({ courseIds: [course.courseId, old.courseId] })).body.class
    await org.call('PUT', `/classes/${made.id}/plan/lessons`, {
      lessons: [
        { lessonId: course.lessonA, blockId: made.blocks[0].id },
        { lessonId: old.lessonA, blockId: made.blocks[0].id },
      ],
    })
    const next = (await org.call('POST', `/courses/${course.courseId}/major-version`)).body.course
    expect((await org.states.publish(next.id)).status).toBe(200)
    expect((await org.call('POST', `/courses/${old.courseId}/archive`)).status).toBe(200)
    const { template } = (await org.call('POST', `/classes/${made.id}/template`, { name: 'Again' }))
      .body
    expect(template.courses.map((c: Row) => c.id)).toEqual([next.id])
    expect(template.lessons).toBe(1)
    expect(template.missingLessons).toEqual([
      {
        title: await lessonTitle(old.lessonA),
        courseTitle: 'Old one',
        sessionId: template.sessions[0].id,
      },
    ])
  })
})

describe('a new version of a linked course', () => {
  it('takes the template along, and names the lessons it no longer has', async () => {
    const org = await organisation()
    const course = await org.course('Throwing')
    const made = await org.newTemplate({ courseIds: [course.courseId] })
    const path = `/class-templates/${made.id}`
    const [one, two] = made.sessions as Row[]
    await org.call('PUT', `${path}/plan/lessons`, {
      lessons: [
        { lessonId: course.lessonA, blockId: one?.id },
        { lessonId: course.lessonB, blockId: two?.id },
      ],
    })
    const klass = (await org.newClass({ courseIds: [course.courseId] })).body.class
    const [a, b] = [await lessonTitle(course.lessonA), await lessonTitle(course.lessonB)]

    const next = (await org.call('POST', `/courses/${course.courseId}/major-version`)).body.course
    const copies = await t.db.query.lessons.findMany({ where: { courseId: next.id } })
    const copyOf = (id: string) => copies.find((l) => l.originId === id)?.id as string
    expect((await org.call('DELETE', `/lessons/${copyOf(course.lessonB)}`)).status).toBe(200)
    // nothing moves before the version is published
    expect((await org.call('GET', path)).body.template.courses[0].id).toBe(course.courseId)
    expect((await org.states.publish(next.id)).status).toBe(200)

    const after = (await org.call('GET', path)).body.template
    expect(after.courses.map((c: Row) => c.id)).toEqual([next.id])
    expect(after).toMatchObject({
      lessons: 1,
      missing: 1,
      missingLessons: [{ title: b, courseTitle: 'Throwing', sessionId: two?.id }],
    })
    const plan = await planOf(org, path)
    expect(held(plan)).toEqual([[], [a], [], []])
    expect(plan.sets[1].lessons[0].id).toBe(copyOf(course.lessonA))
    const seen = await org.call('PATCH', path, { missingSeen: true })
    expect(seen.body.template).toMatchObject({ missing: 0, missingLessons: [] })

    // A class keeps the version it was linked to.
    const still = (await org.call('GET', `/classes/${klass.id}`)).body.class
    expect(still.courses.map((c: Row) => c.id)).toEqual([course.courseId])
  })
})
