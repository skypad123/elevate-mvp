import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that renames the roles and stores what each person was given (ADR 029), run over an
// organisation with a manager, a writer and an invitation to each role.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_member_access'))
const sqlOf = (name: string) => readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8')

let client: PGlite
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const rows = async (sql: string) => (await client.query<Record<string, unknown>>(sql)).rows

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await client.exec(sqlOf(name))
  await client.exec(`
    insert into users (id, email) values
      ('${id(1)}', 'owner@example.com'), ('${id(2)}', 'manager@example.com'), ('${id(3)}', 'writer@example.com');
    insert into profiles (id, owner_user_id, display_name, status, site_slug)
      values ('${id(9)}', '${id(1)}', 'Fern Tan', 'approved', 'fern-tan');
    insert into profile_memberships (profile_id, user_id, role) values
      ('${id(9)}', '${id(2)}', 'manager'), ('${id(9)}', '${id(3)}', 'writer');
    insert into profile_invitations (profile_id, email, role, token_hash, expires_at) values
      ('${id(9)}', 'a@example.com', 'manager', 'a', now()), ('${id(9)}', 'b@example.com', 'writer', 'b', now());
  `)
  // As the migrator does it: every pending migration in one transaction.
  await client.exec(`begin; ${sqlOf(folders[at] as string)} commit;`)
})
afterAll(async () => {
  await client.close()
})

it('turns managers into admins and writers into members, who keep every course', async () => {
  expect(
    await rows('select role, all_courses, all_classes from profile_memberships order by user_id'),
  ).toEqual([
    { role: 'admin', all_courses: true, all_classes: true },
    { role: 'member', all_courses: true, all_classes: false },
  ])
})

it('does the same for the invitations that are still open', async () => {
  const none = { courseGroupIds: [], classIds: [] }
  expect(await rows('select role, access from profile_invitations order by email')).toEqual([
    { role: 'admin', access: { allCourses: true, allClasses: true, ...none } },
    { role: 'member', access: { allCourses: true, allClasses: false, ...none } },
  ])
})

it('gives a new person nothing until it is chosen, and forgets what they had when they leave', async () => {
  await client.exec(`
    insert into users (id, email) values ('${id(4)}', 'new@example.com');
    insert into profile_memberships (profile_id, user_id, role) values ('${id(9)}', '${id(4)}', 'superadmin');
    insert into member_courses values ('${id(9)}', '${id(4)}', '${id(50)}');
  `)
  expect(
    await rows(
      `select all_courses, all_classes from profile_memberships where user_id = '${id(4)}'`,
    ),
  ).toEqual([{ all_courses: false, all_classes: false }])
  await client.exec(`delete from profile_memberships where user_id = '${id(4)}'`)
  expect(await rows('select * from member_courses')).toEqual([])
})
