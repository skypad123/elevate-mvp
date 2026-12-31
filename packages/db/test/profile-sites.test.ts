import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { siteSlugProblem } from '@elevate/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that gives every approved profile a course site, run over profiles that were
// there before it: the migrations up to it, then the rows, then it.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_profile_sites'))
const run = async (client: PGlite, name: string) =>
  client.exec(readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8'))

let client: PGlite
const slugs = new Map<string, string | null>()
const before = [
  ['Fern Tan', 'approved'],
  ['Fern  Tan!', 'approved'],
  ['Kiln & Co Studio', 'approved'],
  ['Teach', 'approved'],
  ['Elevate Official', 'approved'],
  ['陈老师', 'approved'],
  ['Jo', 'approved'],
  ['A name that is far too long for an address on the web, by some way', 'approved'],
  ['Still Waiting', 'applied'],
] as const

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await run(client, name)
  for (const [i, [name, status]] of before.entries()) {
    const id = `00000000-0000-4000-8000-0000000000${10 + i}`
    await client.query('insert into users (id, email) values ($1, $2)', [id, `u${i}@example.com`])
    await client.query(
      `insert into profiles (type, owner_user_id, display_name, status) values ('personal', $1, $2, $3)`,
      [id, name, status],
    )
  }
  await run(client, folders[at] as string)
  const { rows } = await client.query<{ display_name: string; site_slug: string | null }>(
    'select display_name, site_slug from profiles',
  )
  for (const row of rows) slugs.set(row.display_name, row.site_slug)
})
afterAll(async () => {
  await client.close()
})

describe('the addresses given to profiles that already exist', () => {
  it('uses the name where it can', () => {
    expect([slugs.get('Fern Tan'), slugs.get('Fern  Tan!')]).toContain('fern-tan')
    expect(slugs.get('Kiln & Co Studio')).toBe('kiln-co-studio')
  })

  it('gives every approved profile its own allowed address, and no other profile one', () => {
    const given = before.filter(([, s]) => s === 'approved').map(([name]) => slugs.get(name))
    expect(new Set(given).size).toBe(given.length)
    for (const slug of given) expect(siteSlugProblem(slug as string), slug as string).toBeNull()
    expect(slugs.get('Still Waiting')).toBeNull()
  })

  it('is then required of an approved profile, in the right form and once', async () => {
    const set = (slug: string | null, name = 'Fern Tan') =>
      client.query('update profiles set site_slug = $1 where display_name = $2', [slug, name])
    await expect(set(null)).rejects.toThrow('profiles_approved_has_site')
    await expect(set('Not An Address')).rejects.toThrow('profiles_site_slug_format')
    await expect(set('kiln-co-studio')).rejects.toThrow('profiles_site_slug_key')
  })
})
