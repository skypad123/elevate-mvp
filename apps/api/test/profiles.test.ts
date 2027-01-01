import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

let t: TestApp

const application = {
  displayName: 'Hana Sato',
  headline: 'Ikebana teacher and florist',
  bio: 'Fifteen years arranging flowers for hotels and eight years teaching the Sogetsu school to complete beginners.',
}

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(async () => {
  await t.close()
})

/** The database's own answer to a statement: resolves to the error message, or null if it ran. */
async function refusal(statement: Promise<unknown>): Promise<string | null> {
  try {
    await statement
    return null
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause
    return cause?.message ?? (error as Error).message
  }
}

describe('profiles', () => {
  it('gives a person one personal profile, however often they send the form', async () => {
    const token = (await t.signIn('hana@example.com', 'teach')).token as string
    const first = await t.api('POST', '/api/teach/apply', { token, body: application })
    const second = await t.api('POST', '/api/teach/apply', {
      token,
      body: { ...application, headline: 'Ikebana teacher, florist and author' },
    })
    expect(first.status).toBe(200)
    expect(second.status).toBe(409)
    expect(second.body.error.code).toBe('profile_exists')

    const user = await t.ensureUser('hana@example.com')
    const rows = await t.db.query.profiles.findMany({ where: { ownerUserId: user.id } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      type: 'personal',
      status: 'approved',
      headline: application.headline,
    })

    // the database enforces it too, not only the service
    const duplicate = await refusal(
      t.db
        .insert(s.profiles)
        .values({ type: 'personal', ownerUserId: user.id, displayName: 'Second personal' }),
    )
    expect(duplicate).toContain('profiles_one_personal_per_owner')
  })

  it('lets one person own a corporate profile beside their personal one', async () => {
    const user = await t.ensureUser('hana@example.com')
    // a corporate profile is a registered company: the database refuses one without it,
    // and refuses a personal profile that claims one
    const bare = await refusal(
      t.db
        .insert(s.profiles)
        .values({ type: 'corporate', ownerUserId: user.id, displayName: 'Hana Studio Pte Ltd' }),
    )
    expect(bare).toContain('profiles_corporate_has_legal_entity')
    const [entity] = await t.db
      .insert(s.legalEntities)
      .values({
        uen: '202012345K',
        legalName: 'Hana Studio Pte. Ltd.',
        entityType: 'private_limited',
      })
      .returning()
    const stranger = await t.ensureUser('not-a-company@example.com')
    const mislabelled = await refusal(
      t.db.insert(s.profiles).values({
        type: 'personal',
        ownerUserId: stranger.id,
        displayName: 'Not a company',
        legalEntityId: entity?.id,
      }),
    )
    expect(mislabelled).toContain('profiles_corporate_has_legal_entity')
    const added = await refusal(
      t.db.insert(s.profiles).values({
        type: 'corporate',
        ownerUserId: user.id,
        displayName: 'Hana Studio Pte Ltd',
        legalEntityId: entity?.id,
      }),
    )
    expect(added).toBeNull()
    const token = (await t.signIn('hana@example.com', 'teach')).token as string
    const me = await t.api('GET', '/api/auth/me', { token })
    expect(me.body.user.profiles.map((p: { type: string }) => p.type)).toEqual([
      'personal',
      'corporate',
    ])
  })

  it('refuses a profile with no owner', async () => {
    const orphan = await refusal(
      t.db.insert(s.profiles).values({
        type: 'personal',
        displayName: 'Nobody',
        // The type forbids this; the cast is the point of the test.
        ownerUserId: null as unknown as string,
      }),
    )
    expect(orphan).toContain('owner_user_id')
    expect(orphan).toContain('null')
  })

  it('refuses to delete a user who owns a profile', async () => {
    const { user, profile } = await t.createProfile('owner-to-delete@example.com')
    const blocked = await refusal(t.db.delete(s.users).where(eq(s.users.id, user.id)))
    expect(blocked).toContain('profiles_owner_user_id_users_id_fkey')
    expect(await t.db.query.profiles.findFirst({ where: { id: profile.id } })).toBeTruthy()
    // a user who owns nothing can still be deleted
    const plain = await t.ensureUser('plain-learner@example.com')
    expect(await refusal(t.db.delete(s.users).where(eq(s.users.id, plain.id)))).toBeNull()
  })

  it('opens a profile that Support had refused when its owner sends the form again', async () => {
    const { profile } = await t.createProfile('retry@example.com', { status: 'rejected' })
    await t.db
      .update(s.profiles)
      .set({ reviewNote: 'Please link a longer teaching sample.', siteSlug: null })
      .where(eq(s.profiles.id, profile.id))
    const token = (await t.signIn('retry@example.com', 'teach')).token as string
    const course = { title: 'Not yet', category: 'craft-making' }
    const create = () =>
      t.api('POST', `/api/teach/profiles/${profile.id}/courses`, { token, body: course })
    expect((await create()).status).toBe(403)

    const opened = await t.api('POST', '/api/teach/apply', { token, body: application })
    expect(opened.status).toBe(200)
    // the same profile: a person has one personal profile
    expect(opened.body.profile).toMatchObject({
      id: profile.id,
      status: 'approved',
      reviewNote: null,
      siteSlug: 'hana-sato-2',
    })
    expect((await create()).status).toBe(200)
  })

  it('records a change of display name, with the old and new names', async () => {
    const { profile } = await t.createProfile('rename@example.com', { displayName: 'Old Name' })
    const token = (await t.signIn('rename@example.com', 'teach')).token as string
    const path = `/api/teach/profiles/${profile.id}/profile`
    const renamed = await t.api('PATCH', path, { token, body: { displayName: 'New Name' } })
    expect(renamed.status).toBe(200)
    expect(renamed.body.profile.displayName).toBe('New Name')
    // a change that leaves the name alone is not a rename
    await t.api('PATCH', path, { token, body: { headline: 'A headline long enough' } })
    const audit = await t.db.query.auditLog.findMany({ where: { profileId: profile.id } })
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({
      action: 'profile.rename',
      entityType: 'profile',
      entityId: profile.id,
      metadata: { from: 'Old Name', to: 'New Name' },
    })
  })
})
