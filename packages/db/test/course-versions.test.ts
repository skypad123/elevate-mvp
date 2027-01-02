import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that gives courses versions (ADR 023), run over a live course and a draft.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_course_versions'))
const run = async (client: PGlite, name: string) =>
  client.exec(readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8'))

let client: PGlite
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const USER = id(1)
const PROFILE = id(2)
const LIVE = id(3)
const DRAFT = id(4)
const rows = async (sql: string) => (await client.query<Record<string, unknown>>(sql)).rows
const course = (n: number, group: string, major: number, status: string, published: string) =>
  client.exec(`insert into courses
    (id, profile_id, title, slug, category, status, published_at, version_group_id, major)
    values ('${id(n)}', '${PROFILE}', 'T', 'c${n}', 'craft-making', '${status}', ${published}, '${group}', ${major})`)

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await run(client, name)
  await client.exec(`
    insert into users (id, email) values ('${USER}', 'owner@example.com');
    insert into profiles (id, owner_user_id, display_name, status, site_slug)
      values ('${PROFILE}', '${USER}', 'Fern Tan', 'approved', 'fern-tan');
    insert into courses (id, profile_id, title, slug, category, status, published_at) values
      ('${LIVE}', '${PROFILE}', 'Live', 'live', 'craft-making', 'live', '2026-12-01T00:00:00Z'),
      ('${DRAFT}', '${PROFILE}', 'Draft', 'draft', 'craft-making', 'draft', null);
  `)
  await run(client, folders[at] as string)
})
afterAll(async () => {
  await client.close()
})

describe('courses from before versions', () => {
  it('are each the first version of a course of their own', async () => {
    const all = await rows('select id, major, minor, version_group_id from courses order by id')
    expect(all.map((c) => [c.id, c.major, c.minor])).toEqual([
      [LIVE, 1, 0],
      [DRAFT, 1, 0],
    ])
    expect(new Set(all.map((c) => c.version_group_id)).size).toBe(2)
  })
  it('have a release in the log if they were ever published', async () => {
    expect(
      await rows('select course_id, major, minor, note, published_by from course_releases'),
    ).toEqual([{ course_id: LIVE, major: 1, minor: 0, note: null, published_by: null }])
    expect(
      await rows(`select 1 as same from course_releases r join courses c on c.id = r.course_id
        where r.published_at = c.published_at`),
    ).toHaveLength(1)
  })
})

describe('the versions of one course', () => {
  it('are at most one live, one not published yet, and one for each number', async () => {
    const group = id(50)
    await course(10, group, 1, 'live', 'now()')
    await expect(course(11, group, 2, 'live', 'now()')).rejects.toThrow(/one_live/)
    await expect(course(11, group, 1, 'draft', 'now()')).rejects.toThrow(/major/)
    await course(11, group, 2, 'draft', 'null')
    await expect(course(12, group, 3, 'draft', 'null')).rejects.toThrow(/one_unpublished/)
    await client.exec(`update courses set status = 'replaced' where id = '${id(10)}'`)
    await client.exec(
      `update courses set status = 'live', published_at = now() where id = '${id(11)}'`,
    )
    expect(
      await rows(`select status from courses where version_group_id = '${group}' order by major`),
    ).toEqual([{ status: 'replaced' }, { status: 'live' }])
  })
})
