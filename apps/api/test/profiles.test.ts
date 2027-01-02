import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

let t: TestApp

const application = {
  ...TERMS,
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
  it('opens one each time the form is sent: a person may own several, each on the founder plan', async () => {
    const token = (await t.signIn('hana@example.com', 'teach')).token as string
    const first = await t.api('POST', '/api/teach/apply', { token, body: application })
    const second = await t.api('POST', '/api/teach/apply', {
      token,
      body: { ...application, displayName: 'Hana Studio' },
    })
    expect([first.status, second.status]).toEqual([200, 200])
    expect(second.body.profile.id).not.toBe(first.body.profile.id)
    // the address is unique, so the same form sent twice by mistake opens nothing
    const again = await t.api('POST', '/api/teach/apply', {
      token,
      body: { ...application, siteSlug: 'hana-studio' },
    })
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('site_address_taken')

    const user = await t.ensureUser('hana@example.com')
    const rows = await t.db.query.profiles.findMany({
      where: { ownerUserId: user.id },
      with: { subscriptions: { with: { plan: true } } },
      orderBy: { siteSlug: 'asc' },
    })
    expect(rows).toMatchObject([
      { displayName: 'Hana Sato', status: 'approved', legalEntityId: null },
      { displayName: 'Hana Studio', status: 'approved', legalEntityId: null },
    ])
    for (const row of rows)
      expect(row.subscriptions).toMatchObject([
        { endedAt: null, startedBy: null, plan: { name: 'Founder', isDefault: true } },
      ])
    const me = await t.api('GET', '/api/auth/me', { token })
    expect(me.body.user.profiles).toHaveLength(2)
    // nothing tells a person's organisation from a company's
    for (const profile of me.body.user.profiles) expect(profile).not.toHaveProperty('type')
  })

  it('refuses a profile with no owner', async () => {
    const orphan = await refusal(
      t.db.insert(s.profiles).values({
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

    const opened = await t.api('PUT', `/api/teach/profiles/${profile.id}/apply`, {
      token,
      body: application,
    })
    expect(opened.status).toBe(200)
    // the same organisation, opened in place
    expect(opened.body.profile).toMatchObject({
      id: profile.id,
      status: 'approved',
      reviewNote: null,
      siteSlug: 'hana-sato-2',
    })
    expect((await create()).status).toBe(200)
    const late = await t.api('PUT', `/api/teach/profiles/${profile.id}/apply`, {
      token,
      body: application,
    })
    expect(late.body.error.code).toBe('already_open')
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
