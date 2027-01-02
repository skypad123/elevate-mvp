import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that puts courses on hold (ADR 025), run over a course in every state there was.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_course_on_hold'))
const sqlOf = (name: string) => readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8')

let client: PGlite
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const rows = async (sql: string) => (await client.query<Record<string, unknown>>(sql)).rows
const course = (n: number, group: number, major: number, status: string, published: string) =>
  client.exec(`insert into courses
    (id, profile_id, title, slug, category, status, published_at, version_group_id, major)
    values ('${id(n)}', '${id(2)}', 'T', 'c${n}', 'craft-making', '${status}', ${published}, '${id(group)}', ${major})`)

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await client.exec(sqlOf(name))
  await client.exec(`
    insert into users (id, email) values ('${id(1)}', 'owner@example.com');
    insert into profiles (id, owner_user_id, display_name, status, site_slug)
      values ('${id(2)}', '${id(1)}', 'Fern Tan', 'approved', 'fern-tan');
  `)
  await course(10, 50, 1, 'draft', 'null')
  await course(11, 51, 1, 'draft', 'now()')
  await course(12, 52, 1, 'live', 'now()')
  await course(13, 53, 1, 'archived', 'now()')
  await course(14, 54, 1, 'replaced', 'now()')
  await course(15, 54, 2, 'live', 'now()')
  // As the migrator does it: every pending migration in one transaction.
  await client.exec(`begin; ${sqlOf(folders[at] as string)} commit;`)
})
afterAll(async () => {
  await client.close()
})

describe('a course from before', () => {
  it('is on hold if it was published and off sale, and else as it was', async () => {
    expect(await rows('select status from courses order by id')).toEqual(
      ['draft', 'on_hold', 'live', 'archived', 'replaced', 'live'].map((status) => ({ status })),
    )
  })
  it('leaves a new one a draft', async () => {
    await client.exec(`insert into courses (id, profile_id, title, slug, category)
      values ('${id(20)}', '${id(2)}', 'T', 'c20', 'craft-making')`)
    expect(await rows(`select status from courses where id = '${id(20)}'`)).toEqual([
      { status: 'draft' },
    ])
  })
})

describe('the published versions of one course', () => {
  it('are all replaced but one, on hold or not', async () => {
    await expect(course(16, 51, 2, 'live', 'now()')).rejects.toThrow(/one_current/)
    await expect(course(16, 52, 2, 'on_hold', 'now()')).rejects.toThrow(/one_current/)
    await course(16, 51, 2, 'draft', 'null')
  })
})
