import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that lets a class stand on its own (ADR 027), run over a class that was sold.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_standalone_classes'))
const sqlOf = (name: string) => readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8')

let client: PGlite
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const rows = async (sql: string) => (await client.query<Record<string, unknown>>(sql)).rows

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await client.exec(sqlOf(name))
  await client.exec(`
    insert into users (id, email) values ('${id(1)}', 'owner@example.com'), ('${id(3)}', 'learner@example.com');
    insert into profiles (id, owner_user_id, display_name, status, site_slug)
      values ('${id(2)}', '${id(1)}', 'Fern Tan', 'approved', 'fern-tan');
    insert into payout_accounts (id, profile_id, business_type) values ('${id(4)}', '${id(2)}', 'individual');
    insert into media_assets (id, kind, status, provider, filename, mime_type, profile_id)
      values ('${id(5)}', 'image', 'ready', 's3', 'bowl.jpg', 'image/jpeg', '${id(2)}');
    insert into courses (id, profile_id, title, slug, summary, category, price_cents, thumbnail_media_id, status, published_at)
      values ('${id(10)}', '${id(2)}', 'Wheel throwing', 'wheel', 'Make a bowl.', 'craft-making', 24000, '${id(5)}', 'live', now());
    insert into classes (id, profile_id, course_id, name, delivery, instructor_user_id, seats, status)
      values ('${id(20)}', '${id(2)}', '${id(10)}', 'March weekends', 'remote', '${id(1)}', 12, 'published');
    insert into class_blocks (id, class_id, position, starts_at, ends_at, code_secret)
      values ('${id(21)}', '${id(20)}', 0, '2027-03-06T01:30:00Z', '2027-03-06T04:30:00Z', 's');
    insert into enrollments (id, user_id, course_id, class_id, status)
      values ('${id(30)}', '${id(3)}', '${id(10)}', '${id(20)}', 'active'),
             ('${id(31)}', '${id(3)}', '${id(10)}', null, 'active');
    insert into payments (id, enrollment_id, user_id, course_id, class_id, profile_id, payout_account_id,
        stripe_checkout_session_id, list_price_cents, amount_cents, stripe_fee_estimate_cents,
        commission_cents, application_fee_cents, teacher_net_cents)
      values ('${id(40)}', '${id(30)}', '${id(3)}', '${id(10)}', '${id(20)}', '${id(2)}', '${id(4)}', 'cs_1', 24000, 24000, 866, 1200, 2066, 21934),
             ('${id(41)}', '${id(31)}', '${id(3)}', '${id(10)}', null, '${id(2)}', '${id(4)}', 'cs_2', 24000, 24000, 866, 1200, 2066, 21934);
  `)
  // As the migrator does it: every pending migration in one transaction.
  await client.exec(`begin; ${sqlOf(folders[at] as string)} commit;`)
})
afterAll(async () => {
  await client.close()
})

describe('a class from before', () => {
  it('has a copy of what it took from its course, and that course as its one link', async () => {
    expect(
      await rows(
        'select name, description, category, price_cents, thumbnail_media_id, on_hold_at, status from classes',
      ),
    ).toEqual([
      {
        name: 'March weekends',
        description: 'Make a bowl.',
        category: 'craft-making',
        price_cents: 24000,
        thumbnail_media_id: id(5),
        on_hold_at: null,
        status: 'published',
      },
    ])
    expect(await rows('select class_id, course_id, position from class_courses')).toEqual([
      { class_id: id(20), course_id: id(10), position: 0 },
    ])
  })
  it('keeps its sessions, which now have a planned length', async () => {
    expect(
      await rows(
        "select name, duration_minutes, starts_at = '2027-03-06T01:30:00Z' as same from class_blocks",
      ),
    ).toEqual([{ name: null, duration_minutes: 180, same: true }])
  })
  it('has seats and payments for the class alone, and leaves the course its own', async () => {
    const of = (course: unknown, cls: unknown) => ({ course_id: course, class_id: cls })
    for (const table of ['enrollments', 'payments'])
      expect(await rows(`select course_id, class_id from ${table} order by id`)).toEqual([
        of(null, id(20)),
        of(id(10), null),
      ])
  })
})

describe('the database after it', () => {
  it('takes an enrollment for a course or for a class, never both or neither', async () => {
    const insert = (course: string, cls: string) =>
      client.exec(
        `insert into enrollments (user_id, course_id, class_id) values ('${id(1)}', ${course}, ${cls})`,
      )
    await expect(insert('null', 'null')).rejects.toThrow(/course_or_class/)
    await expect(insert(`'${id(10)}'`, `'${id(20)}'`)).rejects.toThrow(/course_or_class/)
  })
  it('takes a session with no date, and none with half of one', async () => {
    const insert = (position: number, start: string, end: string) =>
      client.exec(
        `insert into class_blocks (class_id, position, starts_at, ends_at, code_secret)
         values ('${id(20)}', ${position}, ${start}, ${end}, 's')`,
      )
    await insert(1, 'null', 'null')
    await expect(insert(2, 'now()', 'null')).rejects.toThrow(/both_times_or_neither/)
  })
})
