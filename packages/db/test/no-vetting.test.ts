import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { siteSlugProblem } from '@elevate/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that ends Support's vetting (ADR 017), run over profiles, courses and payout
// accounts that were waiting for a decision when it arrives.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_no_vetting'))
const run = async (client: PGlite, name: string) =>
  client.exec(readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8'))

let client: PGlite
/** The first eight digits differ, as they do in real IDs: an address can be made from them. */
const id = (kind: number, n: number) => `${kind}${n}a1b2c3-0000-4000-8000-000000000000`

const PROFILES = [
  ['Fern Tan', 'approved', 'fern-tan'],
  // waiting, with no address asked for, under a name that is taken
  ['Fern Tan', 'applied', null],
  ['Fern  Tan', 'applied', null],
  ['Nora Lim', 'applied', null],
  ['Kai Ong', 'applied', 'kai-paints'],
  ['陈老师', 'applied', null],
  ['Support', 'applied', null],
  ['Refused', 'rejected', null],
] as const
const COURSES = ['draft', 'pending_review', 'rejected', 'live'] as const
/** Company accounts: [charges enabled, what Support recorded so far, oldest first]. */
const ACCOUNTS = [
  [true, []],
  [true, [false]],
  [true, [false, true]],
  [false, []],
] as const

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await run(client, name)
  for (const [i, [name, status, slug]] of PROFILES.entries()) {
    await client.query('insert into users (id, email) values ($1, $2)', [
      id(0, i),
      `u${i}@example.com`,
    ])
    await client.query(
      `insert into profiles (id, type, owner_user_id, display_name, status, site_slug)
       values ($1, 'personal', $2, $3, $4, $5)`,
      [id(1, i), id(0, i), name, status, slug],
    )
  }
  for (const [i, status] of COURSES.entries())
    await client.query(
      `insert into courses (id, profile_id, title, slug, category, status, rejection_reason)
       values ($1, $2, 'A course', $3, 'craft-making', $4, 'An old note')`,
      [id(2, i), id(1, 0), `course-${i}`, status],
    )
  for (const [i, [charges, decisions]] of ACCOUNTS.entries()) {
    const matched = decisions.at(-1) === true
    await client.query(
      `insert into payout_accounts (id, profile_id, business_type, status, charges_enabled, name_verified_at)
       values ($1, $2, 'company', $3, $4, $5)`,
      [
        id(3, i),
        id(1, i),
        matched ? 'active' : 'onboarding',
        charges,
        matched ? '2026-12-02T00:00:00Z' : null,
      ],
    )
    for (const [n, match] of decisions.entries())
      await client.query(
        `insert into audit_log (action, entity_type, entity_id, metadata, created_at)
         values ('payout_account.name_check', 'payout_account', $1, $2, $3)`,
        [id(3, i), JSON.stringify({ match }), `2026-12-0${n + 1}T00:00:00Z`],
      )
  }
  await run(client, folders[at] as string)
})
afterAll(async () => {
  await client.close()
})

describe('what was waiting when vetting ended', () => {
  it('opens every waiting profile at an address of its own, and leaves a refused one closed', async () => {
    const { rows } = await client.query<{ status: string; site_slug: string | null }>(
      'select status, site_slug from profiles order by id',
    )
    expect(rows.map((r) => r.status)).toEqual([...Array(7).fill('approved'), 'rejected'])
    const slugs = rows.map((r) => r.site_slug)
    expect(slugs[0]).toBe('fern-tan')
    expect(slugs[3]).toBe('nora-lim')
    expect(slugs[4]).toBe('kai-paints')
    expect(slugs[7]).toBeNull()
    const open = slugs.slice(0, 7) as string[]
    expect(new Set(open).size).toBe(7)
    for (const slug of open) expect(siteSlugProblem(slug), slug).toBeNull()
  })

  it('gives courses back to their teacher, and publishes none', async () => {
    const { rows } = await client.query<{ status: string; rejection_reason: string }>(
      'select status, rejection_reason from courses order by id',
    )
    expect(rows.map((r) => r.status)).toEqual(['draft', 'draft', 'draft', 'live'])
    // the old note is kept in the database
    expect(rows[2]?.rejection_reason).toBe('An old note')
  })

  it('lets a waiting company be paid, but not one whose name was recorded as another’s', async () => {
    const { rows } = await client.query<{ status: string; mismatch: boolean; activated: boolean }>(
      `select status, name_mismatch_at is not null as mismatch, activated_at is not null as activated
       from payout_accounts order by id`,
    )
    expect(rows).toEqual([
      { status: 'active', mismatch: false, activated: true },
      { status: 'onboarding', mismatch: true, activated: false },
      { status: 'active', mismatch: false, activated: false },
      { status: 'onboarding', mismatch: false, activated: false },
    ])
  })
})
