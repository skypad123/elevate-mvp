import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { migrationsFolder } from '../src/migrations-folder'

// The migration that puts organisations on plans (ADR 018), run over the people's and companies'
// profiles that were there when it arrives.

const folders = readdirSync(migrationsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const at = folders.findIndex((name) => name.endsWith('_organisation_plans'))
const run = async (client: PGlite, name: string) =>
  client.exec(readFileSync(join(migrationsFolder, name, 'migration.sql'), 'utf8'))

let client: PGlite
let before: unknown[]
const id = (kind: number, n: number) => `${kind}${n}a1b2c3-0000-4000-8000-000000000000`
const OWNER = id(0, 0)
const MANAGER = id(0, 1)
const ENTITY = id(5, 0)

const profiles = async () =>
  (
    await client.query(
      `select id, type, owner_user_id, display_name, status, site_slug, legal_entity_id,
              commission_bps, applied_at from profiles order by id`,
    )
  ).rows

beforeAll(async () => {
  expect(at).toBeGreaterThan(0)
  client = new PGlite({ extensions: { citext, pg_trgm } })
  for (const name of folders.slice(0, at)) await run(client, name)
  for (const [n, email] of ['owner@example.com', 'manager@example.com'].entries())
    await client.query('insert into users (id, email) values ($1, $2)', [id(0, n), email])
  await client.query(
    `insert into legal_entities (id, uen, legal_name, entity_type)
     values ($1, '201912345K', 'Kiln Pte. Ltd.', 'private_limited')`,
    [ENTITY],
  )
  for (const [n, [type, status, slug, entity]] of (
    [
      ['personal', 'approved', 'mei-lin', null],
      ['corporate', 'approved', 'kiln', ENTITY],
    ] as const
  ).entries())
    await client.query(
      `insert into profiles (id, type, owner_user_id, display_name, status, site_slug, legal_entity_id, commission_bps)
       values ($1, $2, $3, $4, $5, $6, $7, 1200)`,
      [id(1, n), type, OWNER, slug, status, slug, entity],
    )
  await client.query(
    `insert into profiles (id, type, owner_user_id, display_name, status)
     values ($1, 'personal', $2, 'Still closed', 'rejected')`,
    [id(1, 2), MANAGER],
  )
  await client.query(
    `insert into profile_memberships (profile_id, user_id, role) values ($1, $2, 'manager')`,
    [id(1, 1), MANAGER],
  )
  before = await profiles()
  await run(client, folders[at] as string)
})
afterAll(async () => {
  await client.close()
})

describe('organisations that were there before plans', () => {
  it('keeps every one of them as it was', async () => {
    expect(before).toHaveLength(3)
    expect(await profiles()).toEqual(before)
    const members = await client.query('select role from profile_memberships')
    expect(members.rows).toEqual([{ role: 'manager' }])
  })

  it('puts each on the founder plan, which is out and has no price or limit', async () => {
    const plans = await client.query(
      `select name, is_default, profile_id, monthly_price_cents, yearly_price_cents, seats,
              storage_bytes, publish_at is not null as published, discontinue_at from plans`,
    )
    expect(plans.rows).toEqual([
      {
        name: 'Founder',
        is_default: true,
        profile_id: null,
        monthly_price_cents: null,
        yearly_price_cents: null,
        seats: null,
        storage_bytes: null,
        published: true,
        discontinue_at: null,
      },
    ])
    const subscriptions = await client.query(
      `select s.profile_id, p.name, s.ended_at, s.billing_interval, s.started_by
       from subscriptions s join plans p on p.id = s.plan_id order by s.profile_id`,
    )
    expect(subscriptions.rows).toEqual(
      [0, 1, 2].map((n) => ({
        profile_id: id(1, n),
        name: 'Founder',
        ended_at: null,
        billing_interval: null,
        started_by: null,
      })),
    )
  })

  it('lets a person own several, and one without a company be written by an older API', async () => {
    await client.query(
      `insert into profiles (type, owner_user_id, display_name) values ('personal', $1, 'Second')`,
      [OWNER],
    )
    // The new API names no type; the old one still reads the column.
    const { rows } = await client.query(
      `insert into profiles (owner_user_id, display_name, legal_entity_id)
       values ($1, 'Third', null) returning type`,
      [OWNER],
    )
    expect(rows).toEqual([{ type: 'personal' }])
  })

  it('allows one default plan, and one plan at a time for each organisation', async () => {
    await expect(
      client.query(`insert into plans (name, is_default) values ('Another', true)`),
    ).rejects.toThrow()
    await expect(
      client.query(
        `insert into subscriptions (profile_id, plan_id) select $1, id from plans limit 1`,
        [id(1, 0)],
      ),
    ).rejects.toThrow()
  })
})
