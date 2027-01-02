import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

let t: TestApp
let applicant: string
let agent: string
let admin: string
let applicantId: string
let profileId: string

/** Every Teach route for the teacher sits under their profile, once they have one. */
const teach = (path: string) => `/api/teach/profiles/${profileId}${path}`

const application = {
  ...TERMS,
  displayName: 'Mei Lin Tan',
  headline: 'Ceramicist and studio teacher',
  bio: 'Twelve years of throwing pots and eight years teaching beginners how to read clay with their hands.',
}

beforeAll(async () => {
  t = await createTestApp()
  applicant = (await t.signIn('applicant@example.com', 'teach')).token as string
  await t.grantRole('agent@example.com', 'support_agent')
  await t.grantRole('admin@example.com', 'super_admin')
  agent = (await t.signIn('agent@example.com', 'support')).token as string
  admin = (await t.signIn('admin@example.com', 'support')).token as string
})
afterAll(async () => {
  await t.close()
})

describe('teacher onboarding', () => {
  it('opens the profile at once, with its site and a welcome email', async () => {
    const invalid = await t.api('POST', '/api/teach/apply', {
      token: applicant,
      body: { ...application, bio: 'too short' },
    })
    expect(invalid.status).toBe(400)
    expect(invalid.body.error.details.some((d: { path: string }) => d.path === 'bio')).toBe(true)

    const ok = await t.api('POST', '/api/teach/apply', { token: applicant, body: application })
    expect(ok.status).toBe(200)
    expect(ok.body.profile).toMatchObject({
      status: 'approved',
      payout: null,
      siteSlug: 'mei-lin-tan',
      openedAt: expect.any(String),
    })
    profileId = ok.body.profile.id
    expect(t.mailer.last()).toMatchObject({
      to: 'applicant@example.com',
      subject: 'Welcome to Elevate Teach',
    })

    const me = await t.api('GET', '/api/auth/me', { token: applicant })
    applicantId = me.body.user.id
    expect(me.body.user.roles).toEqual([])
    expect(me.body.user.profiles).toEqual([
      {
        id: profileId,
        displayName: 'Mei Lin Tan',
        status: 'approved',
        role: 'owner',
      },
    ])
    const list = await t.api('GET', '/api/teach/profiles', { token: applicant })
    expect(list.body.items).toEqual(me.body.user.profiles)

    const audit = await t.db.query.auditLog.findMany({ where: { profileId } })
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ action: 'profile.open', actorId: applicantId })

    // the teacher can start a course straight away
    const create = await t.api('POST', teach('/courses'), {
      token: applicant,
      body: { title: 'First bowl', category: 'craft-making' },
    })
    expect(create.status).toBe(200)
  })

  it('lists the organisation for Support, with what it holds, and refuses learners', async () => {
    const helper = await t.addMember(profileId, 'helper@example.com', 'member')
    const live = await t.createCourse(profileId, { status: 'live' })
    await t.db.update(s.courses).set({ enrolCount: 3 }).where(eq(s.courses.id, live.courseId))
    const list = await t.api('GET', '/api/support/profiles', { token: agent })
    expect(list.status).toBe(200)
    expect(list.body.items).toEqual([
      expect.objectContaining({
        id: profileId,
        ownerEmail: 'applicant@example.com',
        status: 'approved',
        siteSlug: 'mei-lin-tan',
        courseCount: 2,
        liveCourseCount: 1,
        enrolCount: 3,
        memberCount: 1,
      }),
    ])
    const detail = await t.api('GET', `/api/support/profiles/${profileId}`, { token: agent })
    expect(detail.body.members.members).toEqual([
      expect.objectContaining({ userId: helper.id, role: 'member' }),
    ])
    // found by profile name from the profiles list and from the people list
    const byName = await t.api('GET', '/api/support/profiles?q=mei%20lin', { token: agent })
    expect(byName.body.items.map((p: { id: string }) => p.id)).toEqual([profileId])
    const search = await t.api('GET', '/api/support/people?q=mei%20lin', { token: agent })
    expect(search.body.items).toHaveLength(1)
    expect(search.body.items[0].profiles[0]).toMatchObject({ id: profileId, role: 'owner' })
    // Support's own staff are listed apart, in its Settings, and not among the people
    const emails = async (role: string) =>
      (await t.api('GET', `/api/support/people?role=${role}`, { token: agent })).body.items
        .map((p: { email: string }) => p.email)
        .sort()
    expect(await emails('staff')).toEqual(['admin@example.com', 'agent@example.com'])
    expect(await emails('non_staff')).toEqual(['applicant@example.com', 'helper@example.com'])
    // someone with a profile is not listed as a learner
    const learners = await t.api('GET', '/api/support/people?role=learner', { token: agent })
    expect(learners.body.items.map((p: { email: string }) => p.email)).not.toContain(
      'applicant@example.com',
    )
    expect((await t.api('GET', '/api/support/people', { token: applicant })).status).toBe(403)
    expect((await t.api('GET', '/api/support/profiles', { token: applicant })).status).toBe(403)
  })

  it('connects Stripe and reflects onboarding completion from the webhook', async () => {
    // Stripe makes one kind of account for a person and another for a company: it is asked first
    const unsaid = await t.api('POST', teach('/stripe/onboarding-link'), { token: applicant })
    expect(unsaid.status).toBe(409)
    expect(unsaid.body.error.code).toBe('payee_needed')
    expect(await t.db.query.payoutAccounts.findFirst({ where: { profileId } })).toBeUndefined()
    const link = await t.api('POST', teach('/stripe/onboarding-link'), {
      token: applicant,
      body: { payee: { kind: 'individual' } },
    })
    expect(link.status).toBe(200)
    expect(link.body.url).toContain('fake-stripe')
    const account = await t.db.query.payoutAccounts.findFirst({ where: { profileId } })
    expect(account).toMatchObject({ businessType: 'individual', status: 'onboarding' })
    expect(account?.stripeAccountId).toBeTruthy()
    // the Stripe account carries our IDs, and the owner is told a link was opened
    expect(t.payments.accounts.get(account?.stripeAccountId as string)).toMatchObject({
      businessType: 'individual',
      metadata: { elevateProfileId: profileId, elevatePayoutAccountId: account?.id },
    })
    expect(t.mailer.last()).toMatchObject({ to: 'applicant@example.com' })
    expect(t.mailer.last()?.subject).toContain('Stripe onboarding')

    const before = await t.api('GET', teach('/stripe/status'), { token: applicant })
    expect(before.body.stripe).toMatchObject({
      connected: true,
      status: 'onboarding',
      chargesEnabled: false,
    })
    expect((await t.api('POST', teach('/stripe/login-link'), { token: applicant })).status).toBe(
      409,
    )

    const hook = await t.stripeWebhook(t.payments.enableAccount(account?.stripeAccountId as string))
    expect(hook.status).toBe(200)
    const after = await t.api('GET', teach('/stripe/status'), { token: applicant })
    expect(after.body.stripe).toMatchObject({
      connected: true,
      status: 'active',
      chargesEnabled: true,
      payoutsEnabled: true,
    })
    const login = await t.api('POST', teach('/stripe/login-link'), { token: applicant })
    expect(login.status).toBe(200)
    expect(t.mailer.last()?.subject).toContain('Stripe dashboard')
    const profile = await t.api('GET', teach('/profile'), { token: applicant })
    expect(profile.body.profile.payout).toMatchObject({ status: 'active', chargesEnabled: true })
    expect(profile.body.profile.actingAsStaff).toBe(false)
  })

  it('only super admins change commission or roles', async () => {
    expect(
      (
        await t.api('PATCH', `/api/support/profiles/${profileId}/commission`, {
          token: agent,
          body: { commissionBps: 1800 },
        })
      ).status,
    ).toBe(403)
    const ok = await t.api('PATCH', `/api/support/profiles/${profileId}/commission`, {
      token: admin,
      body: { commissionBps: 1800 },
    })
    expect(ok.status).toBe(200)
    expect(ok.body.profile.commissionBps).toBe(1800)
    expect(
      (
        await t.api('PATCH', `/api/support/profiles/${profileId}/commission`, {
          token: admin,
          body: { commissionBps: 9000 },
        })
      ).status,
    ).toBe(400)

    const learner = await t.ensureUser('newstaff@example.com')
    const granted = await t.api('POST', `/api/support/people/${learner.id}/roles`, {
      token: admin,
      body: { role: 'support_agent', grant: true },
    })
    expect(granted.status).toBe(200)
    expect(granted.body.person.roles).toContain('support_agent')
    expect(
      (
        await t.api('POST', `/api/support/people/${learner.id}/roles`, {
          token: admin,
          body: { role: 'teacher', grant: true },
        })
      ).status,
    ).toBe(400)
    // the person lists their profiles; the profile page has the teaching detail
    const person = await t.api('GET', `/api/support/people/${applicantId}`, { token: agent })
    expect(person.body.person.profiles).toEqual([
      expect.objectContaining({ id: profileId, status: 'approved', role: 'owner' }),
    ])
    expect(person.body.person.stats).toEqual({ enrollments: 0 })
    const detail = await t.api('GET', `/api/support/profiles/${profileId}`, { token: agent })
    expect(detail.status).toBe(200)
    expect(detail.body.profile).toMatchObject({
      id: profileId,
      commissionBps: 1800,
      owner: { id: applicantId, email: 'applicant@example.com' },
    })
    expect(detail.body.payoutAccounts).toHaveLength(1)
    expect(detail.body.payoutAccounts[0]).toMatchObject({ status: 'active', chargesEnabled: true })
    expect(detail.body.courses.map((c: { status: string }) => c.status).sort()).toEqual([
      'draft',
      'live',
    ])
    expect(detail.body.earnings).toMatchObject({ paymentCount: 0, netCents: 0 })
    const commissionAudit = await t.db.query.auditLog.findMany({ where: { profileId } })
    expect(commissionAudit.map((a) => a.action)).toContain('profile.commission')
  })
})
