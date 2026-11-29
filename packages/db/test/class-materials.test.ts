import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPgliteDb, type PgliteDb } from '../src/pglite'
import { certificates } from '../src/schema'

// The foreign-key rules of the class-materials tables (docs/designs/scheduled-classes-materials.md),
// checked against the in-memory database running as the API's database role, so every statement
// here also checks that the role may write these tables with no new grant.

let client: PGlite
let db: PgliteDb

const ids = {
  user: '00000000-0000-4000-8000-000000000001',
  profile: '00000000-0000-4000-8000-000000000002',
  course: '00000000-0000-4000-8000-000000000003',
}

type ClassTable = 'class_blocks' | 'class_plan_lessons' | 'class_files' | 'class_joining_details'

async function addClass(blocks: number): Promise<{ classId: string; blockIds: string[] }> {
  const classId = randomUUID()
  await client.query(
    `insert into classes (id, profile_id, course_id, name, delivery, instructor_user_id, seats)
     values ($1, $2, $3, 'Class', 'remote', $4, 10)`,
    [classId, ids.profile, ids.course, ids.user],
  )
  const blockIds: string[] = []
  for (let i = 0; i < blocks; i++) {
    const blockId = randomUUID()
    await client.query(
      `insert into class_blocks (id, class_id, position, starts_at, ends_at, code_secret)
       values ($1, $2, $3::int, now() + $3::int * interval '1 day',
               now() + $3::int * interval '1 day' + interval '1 hour', 'secret')`,
      [blockId, classId, i],
    )
    blockIds.push(blockId)
  }
  return { classId, blockIds }
}

async function addLesson(): Promise<string> {
  const lessonId = randomUUID()
  await client.query(`insert into lessons (id, course_id, title) values ($1, $2, 'L')`, [
    lessonId,
    ids.course,
  ])
  return lessonId
}

async function addAsset(): Promise<string> {
  const assetId = randomUUID()
  await client.query(
    `insert into media_assets (id, profile_id, kind, provider, status, filename, mime_type)
     values ($1, $2, 'document', 'local', 'ready', 'a.pdf', 'application/pdf')`,
    [assetId, ids.profile],
  )
  return assetId
}

async function plan(classId: string, lessonId: string, blockId: string | null): Promise<void> {
  await client.query(
    'insert into class_plan_lessons (class_id, lesson_id, block_id) values ($1, $2, $3)',
    [classId, lessonId, blockId],
  )
}

async function file(classId: string, assetId: string, blockId: string | null): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into class_files (class_id, media_asset_id, block_id, title) values ($1, $2, $3, 'F')
     returning id`,
    [classId, assetId, blockId],
  )
  return (rows[0] as { id: string }).id
}

async function addSeat(classId: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into enrollments (user_id, course_id, class_id, status) values ($1, $2, $3, 'active')
     returning id`,
    [ids.user, ids.course, classId],
  )
  return (rows[0] as { id: string }).id
}

async function countFor(table: ClassTable, classId: string): Promise<number> {
  const { rows } = await client.query<{ n: number }>(
    `select count(*)::int as n from ${table} where class_id = $1`,
    [classId],
  )
  return (rows[0] as { n: number }).n
}

/** A `restrict` refusal: Postgres versions differ between `23001` and `23503` for it. */
async function integrity(statement: string, params: unknown[]): Promise<void> {
  await expect(client.query(statement, params)).rejects.toMatchObject({
    code: expect.stringMatching(/^23(001|503)$/),
  })
}

async function unique(statement: string, params: unknown[]): Promise<void> {
  await expect(client.query(statement, params)).rejects.toMatchObject({ code: '23505' })
}

beforeAll(async () => {
  ;({ client, db } = await createPgliteDb({ apiRole: 'elevate_api' }))
  // Everything below runs as `elevate_api`.
  await client.query(`insert into users (id, email) values ($1, 'learner@example.com')`, [ids.user])
  await client.query(
    `insert into profiles (id, type, owner_user_id, display_name) values ($1, 'personal', $2, 'P')`,
    [ids.profile, ids.user],
  )
  await client.query(
    `insert into courses (id, profile_id, title, slug, category) values ($1, $2, 'C', 'c', 'x')`,
    [ids.course, ids.profile],
  )
})

afterAll(async () => {
  await client?.close()
})

describe('the class-materials tables', () => {
  it('a lesson is in one set at most', async () => {
    const { classId, blockIds } = await addClass(2)
    const lessonId = await addLesson()
    await plan(classId, lessonId, blockIds[0] as string)
    await unique(
      'insert into class_plan_lessons (class_id, lesson_id, block_id) values ($1, $2, $3)',
      [classId, lessonId, blockIds[1]],
    )
  })

  it("a block deleted alone leaves its rows in 'before the class'", async () => {
    const { classId, blockIds } = await addClass(2)
    const [block0, block1] = blockIds as [string, string]
    const lessonId = await addLesson()
    const assetId = await addAsset()
    await plan(classId, lessonId, block0)
    const fileId = await file(classId, assetId, block1)

    const first = await client.query('delete from class_blocks where id = $1', [block0])
    expect(first.affectedRows).toBe(1)
    const planAfterFirst = await client.query<{ block_id: string | null }>(
      'select block_id from class_plan_lessons where class_id = $1',
      [classId],
    )
    expect(planAfterFirst.rows).toEqual([{ block_id: null }])

    const moved = await client.query(
      'update class_plan_lessons set block_id = $1 where class_id = $2',
      [block1, classId],
    )
    expect(moved.affectedRows).toBe(1)
    const placed = await client.query('update class_files set position = 1 where id = $1', [fileId])
    expect(placed.affectedRows).toBe(1)

    const second = await client.query('delete from class_blocks where id = $1', [block1])
    expect(second.affectedRows).toBe(1)
    const planAfterSecond = await client.query<{ block_id: string | null }>(
      'select block_id from class_plan_lessons where class_id = $1',
      [classId],
    )
    expect(planAfterSecond.rows).toEqual([{ block_id: null }])
    const files = await client.query<{ block_id: string | null; position: number }>(
      'select block_id, position from class_files where id = $1',
      [fileId],
    )
    expect(files.rows).toEqual([{ block_id: null, position: 1 }])
    expect(await countFor('class_blocks', classId)).toBe(0)

    const plansDeleted = await client.query('delete from class_plan_lessons where class_id = $1', [
      classId,
    ])
    expect(plansDeleted.affectedRows).toBe(1)
    const filesDeleted = await client.query('delete from class_files where class_id = $1', [
      classId,
    ])
    expect(filesDeleted.affectedRows).toBe(1)
  })

  it('an asset appears once per class, and stays while a file uses it', async () => {
    const a = await addClass(1)
    const b = await addClass(0)
    const assetId = await addAsset()
    await file(a.classId, assetId, null)
    await unique(
      `insert into class_files (class_id, media_asset_id, block_id, title) values ($1, $2, $3, 'F')`,
      [a.classId, assetId, a.blockIds[0]],
    )
    await file(b.classId, assetId, null)
    await integrity('delete from media_assets where id = $1', [assetId])
  })

  it('deleting a draft class takes its blocks, plan, files and joining details', async () => {
    const { classId, blockIds } = await addClass(1)
    const block = blockIds[0] as string
    const lessonId = await addLesson()
    const assetId = await addAsset()
    await plan(classId, lessonId, block)
    await file(classId, assetId, block)
    await client.query(
      `insert into class_joining_details (class_id, url) values ($1, 'https://example.com/j')`,
      [classId],
    )

    // The statement `ClassesService.remove` runs.
    const deleted = await client.query(`delete from classes where id = $1 and status = 'draft'`, [
      classId,
    ])
    expect(deleted.affectedRows).toBe(1)
    for (const table of [
      'class_blocks',
      'class_plan_lessons',
      'class_files',
      'class_joining_details',
    ] as const) {
      expect(await countFor(table, classId)).toBe(0)
    }
    const lesson = await client.query('select id from lessons where id = $1', [lessonId])
    expect(lesson.rows).toHaveLength(1)
    const asset = await client.query('select id from media_assets where id = $1', [assetId])
    expect(asset.rows).toHaveLength(1)
  })

  it('a plan row goes with its lesson', async () => {
    const { classId, blockIds } = await addClass(1)
    const lessonId = await addLesson()
    await plan(classId, lessonId, blockIds[0] as string)
    const deleted = await client.query('delete from lessons where id = $1', [lessonId])
    expect(deleted.affectedRows).toBe(1)
    expect(await countFor('class_plan_lessons', classId)).toBe(0)
    expect(await countFor('class_blocks', classId)).toBe(1)
  })

  it('a class certificate records its sessions', async () => {
    const { classId } = await addClass(1)
    const enrollmentId = await addSeat(classId)
    const [row] = await db
      .insert(certificates)
      .values({
        enrollmentId,
        token: randomUUID(),
        learnerName: 'L',
        courseTitle: 'C',
        teacherName: 'P',
      })
      .returning({ id: certificates.id })
    const certificateId = (row as { id: string }).id
    const columns = {
      classId: true,
      className: true,
      classTimeZone: true,
      classSessions: true,
      emailedAt: true,
    } as const

    const before = await db.query.certificates.findFirst({
      where: { id: certificateId },
      columns,
    })
    expect(before).toEqual({
      classId: null,
      className: null,
      classTimeZone: null,
      classSessions: null,
      emailedAt: null,
    })

    const sessions = [
      { startsAt: '2027-01-05T01:00:00.000Z', endsAt: '2027-01-05T03:00:00.000Z' },
      { startsAt: '2027-01-12T01:00:00.000Z', endsAt: '2027-01-12T03:00:00.000Z' },
    ]
    const emailedAt = new Date('2027-01-13T00:00:00.000Z')
    await db
      .update(certificates)
      .set({
        classId,
        className: 'Class',
        classTimeZone: 'Asia/Singapore',
        classSessions: sessions,
        emailedAt,
      })
      .where(eq(certificates.id, certificateId))

    const after = await db.query.certificates.findFirst({
      where: { id: certificateId },
      columns,
      with: { class: { columns: { id: true } } },
    })
    expect(after?.classSessions).toEqual(sessions)
    expect(after?.emailedAt).toEqual(emailedAt)
    expect(after?.classId).toBe(classId)
    expect(after?.className).toBe('Class')
    expect(after?.classTimeZone).toBe('Asia/Singapore')
    expect(after?.class).toEqual({ id: classId })
  })

  it('a class that a certificate names cannot be deleted', async () => {
    const x = await addClass(0)
    const y = await addClass(0)
    const enrollmentId = await addSeat(y.classId)
    await client.query(
      `insert into certificates
         (enrollment_id, token, learner_name, course_title, teacher_name, class_id, class_name,
          class_time_zone, class_sessions)
       values ($1, $2, 'L', 'C', 'P', $3, 'Class', 'Asia/Singapore', '[]'::jsonb)`,
      [enrollmentId, randomUUID(), x.classId],
    )
    // X has no block and no seat, so only the certificate's foreign key can refuse the delete.
    await integrity('delete from classes where id = $1', [x.classId])
  })
})
