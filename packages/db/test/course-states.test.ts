import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that ends live editing (ADR 021), run over a live course with a writer's edits
// waiting for approval, and a draft.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_course_states'))
const run = async (client: PGlite, name: string) =>
  client.exec(readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8'))

let client: PGlite
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const [USER, PROFILE, LIVE, DRAFT, SET, LESSON, COPY, ADDED, ITEM, ITEM_COPY] = Array.from(
  { length: 10 },
  (_, n) => id(n + 1),
) as [string, string, string, string, string, string, string, string, string, string]

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await run(client, name)
  await client.exec(`
    insert into users (id, email) values ('${USER}', 'owner@example.com');
    insert into profiles (id, owner_user_id, display_name, status, site_slug)
      values ('${PROFILE}', '${USER}', 'Fern Tan', 'approved', 'fern-tan');
    insert into courses (id, profile_id, title, slug, category, status, published_at) values
      ('${LIVE}', '${PROFILE}', 'Live', 'live', 'craft-making', 'live', now()),
      ('${DRAFT}', '${PROFILE}', 'Draft', 'draft', 'craft-making', 'draft', null);
    insert into course_change_sets (id, course_id, opened_at_snapshot) values ('${SET}', '${LIVE}', now());
    insert into lessons (id, course_id, title) values ('${LESSON}', '${LIVE}', 'As learners have it');
    insert into lessons (id, course_id, title, change_set_id, source_id, copied_from_live) values
      ('${COPY}', '${LIVE}', 'As the writer has it', '${SET}', '${LESSON}', true),
      ('${ADDED}', '${LIVE}', 'Added by the writer', '${SET}', null, false);
    insert into lesson_prerequisites (lesson_id, prerequisite_lesson_id, change_set_id)
      values ('${ADDED}', '${COPY}', '${SET}');
    insert into artefacts (id, lesson_id, type, title) values ('${ITEM}', '${LESSON}', 'quiz', 'Quiz');
    insert into artefacts (id, lesson_id, type, title, change_set_id, source_id, copied_from_live)
      values ('${ITEM_COPY}', '${COPY}', 'quiz', 'Quiz', '${SET}', '${ITEM}', true);
    insert into quizzes (artefact_id) values ('${ITEM}');
    insert into quizzes (artefact_id, change_set_id) values ('${ITEM_COPY}', '${SET}');
  `)
  await run(client, folders[at] as string)
})
afterAll(async () => {
  await client.close()
})

const rows = async (sql: string) => (await client.query<Record<string, unknown>>(sql)).rows

describe('what was there when live editing ended', () => {
  it('throws away edits that waited for approval, and keeps what learners have', async () => {
    expect(await rows('select id, title from lessons')).toEqual([
      { id: LESSON, title: 'As learners have it' },
    ])
    expect(await rows('select id from artefacts')).toEqual([{ id: ITEM }])
    expect(await rows('select artefact_id from quizzes')).toEqual([{ artefact_id: ITEM }])
    expect(await rows('select * from lesson_prerequisites')).toEqual([])
    expect(
      await rows(
        'select status, details, decided_at is not null as decided from course_change_sets',
      ),
    ).toEqual([{ status: 'discarded', details: {}, decided: true }])
  })

  it('leaves every course in the state it was in, and lets one be archived', async () => {
    expect(await rows('select id, status from courses order by id')).toEqual([
      { id: LIVE, status: 'live' },
      { id: DRAFT, status: 'draft' },
    ])
    await client.exec(`update courses set status = 'archived' where id = '${DRAFT}'`)
    expect(await rows(`select status from courses where id = '${DRAFT}'`)).toEqual([
      { status: 'archived' },
    ])
  })
})
