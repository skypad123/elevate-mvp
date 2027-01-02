import { schema as s } from '@elevate/db'
import { seedDatabase } from '@elevate/db/seed'
import { asc, eq, isNotNull } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { datedOnly } from '../src/lib/class-blocks'
import { linkedCourses, planCounts } from '../src/services/class-courses'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The demo seed's class (docs/designs/scheduled-classes-attendance.md, entry 2.19): one published
 * class with 20 class enrollments, nothing new on a second run, testers added without renaming
 * anyone, a fresh class once the last has ended, and nothing at all with `classes` off; and a
 * plan with one lesson in each block (docs/designs/scheduled-classes-materials.md, D19).
 */
let t: TestApp
// 2026-11-08 12:00 in Singapore.
const NOW = new Date('2026-11-08T04:00:00.000Z')

const seed = (options: { classes?: boolean; classLearnerEmails?: string[]; now?: Date }) =>
  seedDatabase(t.db, {
    superAdminEmail: 'admin@test.local',
    mode: 'demo',
    storage: null,
    ...options,
  })

const demoClasses = () =>
  t.db.query.classes.findMany({
    where: { name: { like: 'Demo class %' } },
    orderBy: { createdAt: 'asc' },
    with: { blocks: { orderBy: { position: 'asc' } }, enrollments: true },
  })

/** The class's plan rows. */
const planRows = (classId: string) =>
  t.db.select().from(s.classPlanLessons).where(eq(s.classPlanLessons.classId, classId))

/** The course's live lessons' IDs, in course order. */
const liveLessonIds = async (courseId: string) =>
  (
    await t.db
      .select({ id: s.liveLessons.id })
      .from(s.liveLessons)
      .where(eq(s.liveLessons.courseId, courseId))
      .orderBy(asc(s.liveLessons.position), asc(s.liveLessons.createdAt))
  ).map((l) => l.id as string)

/** Each block's plan row's lesson, blocks in order; null for a block with no row. */
async function lessonPerBlock(c: { id: string; blocks: { id: string }[] }) {
  const rows = await planRows(c.id)
  return c.blocks.map((b) => rows.find((r) => r.blockId === b.id)?.lessonId ?? null)
}

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

describe('the demo class', () => {
  it('creates one published class with three blocks and 20 class enrollments', async () => {
    await seed({ classes: true, now: NOW })
    const [demo, ...more] = await demoClasses()
    expect(more).toEqual([])
    expect(demo).toMatchObject({
      name: 'Demo class 2026-11-08',
      status: 'published',
      delivery: 'in_person',
      seats: 30,
      timeZone: 'Asia/Singapore',
    })
    const writer = await t.db.query.users.findFirst({ where: { email: 'writer@example.com' } })
    expect(demo?.instructorUserId).toBe(writer?.id)
    expect(
      datedOnly(demo?.blocks ?? []).map((b) => [b.startsAt.toISOString(), b.endsAt.toISOString()]),
    ).toEqual([
      ['2026-11-08T01:00:00.000Z', '2026-11-08T09:00:00.000Z'],
      ['2026-11-09T01:00:00.000Z', '2026-11-09T09:00:00.000Z'],
      ['2026-11-10T01:00:00.000Z', '2026-11-10T09:00:00.000Z'],
    ])
    expect(new Set(demo?.blocks.map((b) => b.codeSecret)).size).toBe(3)
    expect(demo?.enrollments).toHaveLength(20)
    expect(demo?.enrollments.every((e) => e.status === 'active')).toBe(true)
    const courses = (await linkedCourses(t.db, [demo?.id as string])).get(demo?.id as string)
    expect(courses?.map((c) => c.status)).toEqual(['live'])
    expect(demo?.priceCents).toBeGreaterThan(0)
    // the demo learner's self-paced Sourdough enrollment is still the only self-paced one
    const learner = await t.db.query.users.findFirst({ where: { email: 'learner@example.com' } })
    const own = await t.db.query.enrollments.findMany({
      where: { userId: learner?.id, classId: { isNull: true } },
    })
    expect(own).toHaveLength(1)
  })

  it('plans one lesson in each block', async () => {
    const [demo] = await demoClasses()
    if (!demo) throw new Error('no demo class')
    const [course] = (await linkedCourses(t.db, [demo.id])).get(demo.id) ?? []
    if (!course) throw new Error('the demo class is linked to no course')
    const lessons = await liveLessonIds(course.id)
    expect(lessons).toHaveLength(4)
    const rows = await planRows(demo.id)
    expect(rows).toHaveLength(3)
    expect(await lessonPerBlock(demo)).toEqual(lessons.slice(0, 3))
    expect(rows.some((r) => r.lessonId === lessons[3])).toBe(false)

    const profile = await t.db.query.profiles.findFirst({ where: { id: demo.profileId } })
    expect(rows.every((r) => r.createdBy === profile?.ownerUserId)).toBe(true)

    expect((await planCounts(t.db, [demo.id])).get(demo.id)).toEqual({
      lessons: 3,
      files: 0,
      byCourse: new Map([[course.id, { lessons: lessons.length, planned: 3 }]]),
    })

    // a demo class that exists with no plan row is planned on the next run
    await t.db.delete(s.classPlanLessons).where(eq(s.classPlanLessons.classId, demo.id))
    await seed({ classes: true, now: NOW })
    expect(await planRows(demo.id)).toHaveLength(3)
    expect(await lessonPerBlock(demo)).toEqual(lessons.slice(0, 3))
  })

  it('creates no class and no enrollment on a second run the same day', async () => {
    await seed({ classes: true, now: new Date(NOW.getTime() + 60 * 60_000) })
    const classes = await demoClasses()
    expect(classes).toHaveLength(1)
    expect(classes[0]?.enrollments).toHaveLength(20)
    expect(await planRows(classes[0]?.id as string)).toHaveLength(3)
  })

  it('adds a tester’s address without renaming an existing user', async () => {
    await t.db.insert(s.users).values({ email: 'tester@example.com', name: 'Real Tester' })
    await seed({
      classes: true,
      classLearnerEmails: ['tester@example.com', 'new-tester@example.com'],
      now: NOW,
    })
    const [demo] = await demoClasses()
    expect(demo?.enrollments).toHaveLength(22)
    const tester = await t.db.query.users.findFirst({ where: { email: 'tester@example.com' } })
    expect(tester?.name).toBe('Real Tester')
    const fresh = await t.db.query.users.findFirst({ where: { email: 'new-tester@example.com' } })
    expect(fresh).toBeDefined()
  })

  it('creates a second class once the last block has ended', async () => {
    const later = new Date('2026-11-11T04:00:00.000Z')
    await seed({ classes: true, now: later })
    const classes = await demoClasses()
    expect(classes.map((c) => c.name)).toEqual(['Demo class 2026-11-08', 'Demo class 2026-11-11'])
    expect(classes[1]?.enrollments).toHaveLength(20)
    const fresh = classes[1]
    if (!fresh) throw new Error('no second class')
    expect(await planRows(fresh.id)).toHaveLength(3)
    expect((await lessonPerBlock(fresh)).every((lessonId) => lessonId !== null)).toBe(true)
    // the first class kept its enrollments
    expect(classes[0]?.enrollments).toHaveLength(22)
  })
})

describe('with classes off', () => {
  it('creates no class data', async () => {
    const off = await createTestApp()
    try {
      await seedDatabase(off.db, {
        superAdminEmail: 'admin@test.local',
        mode: 'demo',
        storage: null,
      })
      expect(await off.db.query.classes.findMany()).toEqual([])
      expect(
        await off.db.select().from(s.enrollments).where(isNotNull(s.enrollments.classId)),
      ).toEqual([])
    } finally {
      await off.close()
    }
  })
})
