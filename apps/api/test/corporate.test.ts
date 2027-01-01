import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * A company opens a profile on its own and nobody reviews it (ADR 017): its owner completes company
 * Stripe onboarding, and its courses can be bought once Stripe allows charges. Support can compare
 * the two legal names afterwards, and a mismatch stops the payments.
 */
let t: TestApp
let founder: string
let agent: string
/** The corporate profile the founder opens in the second test. */
let company: string

const UEN = '201912345K'
const teach = (path: string, profileId = company) => `/api/teach/profiles/${profileId}${path}`
const support = (path: string, profileId = company) => `/api/support/profiles/${profileId}${path}`
const signIn = async (email: string, audience: 'teach' | 'support' | 'learner' = 'teach') =>
  (await t.signIn(email, audience)).token as string
const mailTo = (to: string) => t.mailer.sent.filter((m) => m.to === to)

/** Uploads a file and finishes the upload, the way the browser does. */
async function upload(token: string, kind: 'document' | 'image' = 'document') {
  const file =
    kind === 'document'
      ? { kind, filename: 'business-profile.pdf', mimeType: 'application/pdf' }
      : { kind, filename: 'logo.png', mimeType: 'image/png' }
  const created = await t.api('POST', '/api/media/uploads', {
    token,
    body: { ...file, sizeBytes: 10 },
  })
  const id = created.body.asset.id as string
  const row = await t.db.query.mediaAssets.findFirst({ where: { id } })
  await t.storage.put(row?.storageKey as string, new Uint8Array([1]), file.mimeType)
  await t.api('POST', `/api/media/assets/${id}/complete`, { token })
  return id
}

const application = (overrides: Record<string, unknown> = {}) => ({
  uen: UEN,
  legalName: 'Kiln Collective Pte. Ltd.',
  entityType: 'private_limited',
  displayName: 'Kiln Collective',
  headline: 'Ceramics classes by a working studio',
  bio: 'A studio in Jalan Bahar that has taught wheel throwing to beginners since 2019.',
  ...overrides,
})

const payoutAccount = async (profileId = company) =>
  t.db.query.payoutAccounts.findFirst({ where: { profileId } })

async function checkout(courseId: string, email: string) {
  return t.api('POST', `/api/checkout/courses/${courseId}`, {
    token: await signIn(email, 'learner'),
    body: {},
  })
}

beforeAll(async () => {
  t = await createTestApp()
  await t.grantRole('agent@example.com', 'support_agent')
  founder = await signIn('founder@example.com')
  agent = await signIn('agent@example.com', 'support')
})
afterAll(async () => {
  await t.close()
})

describe('a company opens a profile', () => {
  it('checks the UEN before anything is created', async () => {
    const send = (body: unknown) =>
      t.api('POST', '/api/teach/apply/corporate', { token: founder, body })
    const field = (res: { body: { error: { details: Array<{ path: string }> } } }) =>
      res.body.error.details.map((d) => d.path)

    const badUen = await send(application({ uen: '12345678A' }))
    expect(badUen.status).toBe(400)
    expect(field(badUen)).toEqual(['uen'])
    // a company's number is not an LLP's
    const wrongKind = await send(application({ entityType: 'llp' }))
    expect(field(wrongKind)).toEqual(['uen'])
    expect(await t.db.query.legalEntities.findMany()).toEqual([])
    expect(await t.db.query.profiles.findMany()).toEqual([])
  })

  it('creates the profile and its legal entity together, open at once', async () => {
    const res = await t.api('POST', '/api/teach/apply/corporate', {
      token: founder,
      // typed in lower case with spaces around it
      body: application({ uen: ' 201912345k ' }),
    })
    expect(res.status).toBe(200)
    company = res.body.profile.id
    expect(res.body.profile).toMatchObject({
      type: 'corporate',
      status: 'approved',
      displayName: 'Kiln Collective',
      siteUrl: 'http://kiln-collective.learner.test',
      payout: null,
      legalEntity: {
        uen: UEN,
        legalName: 'Kiln Collective Pte. Ltd.',
        entityType: 'private_limited',
        checkStatus: 'pending',
        rejectionReason: null,
      },
    })
    const welcome = mailTo('founder@example.com').at(-1)
    expect(welcome?.subject).toBe('Welcome to Elevate Teach')
    expect(welcome?.text).toContain('Kiln Collective Pte. Ltd.')
    const me = await t.api('GET', '/api/auth/me', { token: founder })
    expect(me.body.user.profiles).toMatchObject([
      { id: company, type: 'corporate', status: 'approved', role: 'owner' },
    ])

    // the same person can also have a personal profile: the two are separate
    const personal = await t.api('POST', '/api/teach/apply', {
      token: founder,
      body: {
        displayName: 'Founder Fong',
        headline: 'Potter and studio founder',
        bio: 'Founder of a ceramics studio, teaching beginners how to centre clay since 2015.',
      },
    })
    expect(personal.status).toBe(200)
    expect(personal.body.profile).toMatchObject({ type: 'personal', legalEntity: null })
  })

  it('shows Support the organisation with its type and its company', async () => {
    const list = await t.api('GET', '/api/support/profiles', { token: agent })
    const byType = Object.fromEntries(list.body.items.map((i: { type: string }) => [i.type, i]))
    expect(list.body.items).toHaveLength(2)
    expect(byType.personal).toMatchObject({ uen: null, legalName: null })
    expect(byType.corporate).toMatchObject({
      id: company,
      uen: UEN,
      legalName: 'Kiln Collective Pte. Ltd.',
    })
    // a company is found by its UEN and by its legal name
    for (const q of ['201912345', 'kiln collective pte']) {
      const found = await t.api('GET', `/api/support/profiles?q=${encodeURIComponent(q)}`, {
        token: agent,
      })
      expect(
        found.body.items.map((i: { id: string }) => i.id),
        q,
      ).toEqual([company])
    }
    const detail = await t.api('GET', support(''), { token: agent })
    expect(detail.body.legalEntity).toMatchObject({
      uen: UEN,
      checkStatus: 'pending',
      checkedBy: null,
      registryDocument: null,
    })
  })

  it('refuses a UEN that another profile already holds', async () => {
    const rival = await signIn('rival@example.com')
    const res = await t.api('POST', '/api/teach/apply/corporate', {
      token: rival,
      body: application({ legalName: 'Another Company Pte. Ltd.' }),
    })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('uen_in_use')
  })

  it('keeps a registry document from before for Support alone', async () => {
    const documentId = await upload(founder)
    const read = async (token: string) =>
      (await t.api('GET', `/api/media/assets/${documentId}/playback`, { token })).status
    expect(await read(founder)).toBe(200)
    await t.db
      .update(s.legalEntities)
      .set({ registryDocumentMediaId: documentId })
      .where(eq(s.legalEntities.uen, UEN))
    expect(await read(founder)).toBe(403)
    expect(await read(agent)).toBe(200)
    const detail = await t.api('GET', support(''), { token: agent })
    expect(detail.body.legalEntity.registryDocument).toMatchObject({ id: documentId })
  })
})

describe('a company that Support had refused', () => {
  it('is opened by its owner, and by nobody else', async () => {
    const reason = 'The legal name on the application does not match the business profile.'
    await t.db
      .update(s.profiles)
      .set({ status: 'rejected', reviewNote: reason })
      .where(eq(s.profiles.id, company))
    await t.db
      .update(s.legalEntities)
      .set({ checkStatus: 'rejected', rejectionReason: reason })
      .where(eq(s.legalEntities.uen, UEN))
    const open = (token: string, body: unknown) =>
      t.api('PUT', teach('/apply/corporate'), { token, body })
    // someone outside the profile cannot, and platform staff acting in Teach cannot
    expect((await open(await signIn('rival@example.com'), application())).status).toBe(404)
    await t.grantRole('root@example.com', 'super_admin')
    expect((await open(await signIn('root@example.com'), application())).status).toBe(403)

    // a UEN that belongs to another profile cannot be taken on the way
    const other = await t.createProfile('elsewhere@example.com', { type: 'corporate' })
    const theirs = await t.db.query.legalEntities.findFirst({
      where: { id: other.profile.legalEntityId as string },
    })
    const taken = await open(founder, application({ uen: theirs?.uen }))
    expect(taken.body.error.code).toBe('uen_in_use')

    const res = await open(founder, application({ legalName: 'Kiln Collective Private Limited' }))
    expect(res.status).toBe(200)
    expect(res.body.profile).toMatchObject({
      id: company,
      status: 'approved',
      reviewNote: null,
      // the address it had is still its own
      siteSlug: 'kiln-collective',
      legalEntity: {
        uen: UEN,
        legalName: 'Kiln Collective Private Limited',
        checkStatus: 'pending',
        rejectionReason: null,
      },
    })
    const late = await open(founder, application())
    expect(late.status).toBe(409)
    expect(late.body.error.code).toBe('already_open')
  })
})

describe("a company is paid once Stripe allows it, unless its name is another company's", () => {
  let courseId: string
  let stripeAccountId: string

  it('opens a company Stripe account, which can be paid as soon as Stripe enables charges', async () => {
    courseId = (await t.createCourse(company, { status: 'live' })).courseId
    const link = await t.api('POST', teach('/stripe/onboarding-link'), { token: founder })
    expect(link.status).toBe(200)
    const account = await payoutAccount()
    stripeAccountId = account?.stripeAccountId as string
    expect(account).toMatchObject({ businessType: 'company', status: 'onboarding' })
    expect(t.payments.accounts.get(stripeAccountId)?.businessType).toBe('company')

    const early = await checkout(courseId, 'buyer-one@example.com')
    expect(early.status).toBe(409)
    expect(early.body.error.code).toBe('teacher_not_payable')

    // Stripe finishes onboarding and enables charges: nobody at Elevate has to confirm anything
    const hook = await t.stripeWebhook(t.payments.enableAccount(stripeAccountId))
    expect(hook.body.outcome).toBe('applied')
    expect(await payoutAccount()).toMatchObject({ status: 'active', chargesEnabled: true })
    const status = await t.api('GET', teach('/stripe/status'), { token: founder })
    expect(status.body.stripe).toMatchObject({
      status: 'active',
      businessType: 'company',
      chargesEnabled: true,
      nameMismatch: false,
    })
    const started = await checkout(courseId, 'buyer-one@example.com')
    expect(started.status).toBe(200)
    expect(started.body.kind).toBe('redirect')
    const session = t.payments.sessions.get(started.body.sessionId)
    expect(session?.destinationAccountId).toBe(stripeAccountId)
    expect(session?.metadata).toMatchObject({ elevateProfileId: company })
  })

  it('shows Support the two legal names side by side', async () => {
    t.payments.setLegalName(stripeAccountId, 'KILN COLLECTIVE PRIVATE LIMITED')
    const res = await t.api('GET', support('/payout-account/name-check'), { token: agent })
    expect(res.status).toBe(200)
    expect(res.body.nameCheck).toMatchObject({
      stripeAccountId,
      stripeLegalName: 'KILN COLLECTIVE PRIVATE LIMITED',
      entityLegalName: 'Kiln Collective Private Limited',
      uen: UEN,
      status: 'active',
      chargesEnabled: true,
      nameMismatchAt: null,
      nameVerifiedAt: null,
      nameVerifiedBy: null,
      lastDecision: null,
    })
    expect(res.body.nameCheck.dashboardUrl).toContain(stripeAccountId)
    // the owner cannot read it, and cannot decide it
    const asOwner = await t.api('GET', support('/payout-account/name-check'), { token: founder })
    expect(asOwner.status).toBe(403)
  })

  it('stops the payments on a mismatch, and tells the owner why', async () => {
    const decide = (body: unknown) =>
      t.api('POST', support('/payout-account/name-check'), { token: agent, body })
    // a mismatch needs a note
    expect((await decide({ match: false, source: 'api' })).status).toBe(400)
    const note = 'The Stripe account is in the name of a different company.'
    const res = await decide({ match: false, source: 'api', note })
    expect(res.status).toBe(200)
    expect(res.body.nameCheck).toMatchObject({ status: 'onboarding', nameVerifiedAt: null })
    expect(res.body.nameCheck.nameMismatchAt).toEqual(expect.any(String))
    const told = await t.api('GET', teach('/stripe/status'), { token: founder })
    expect(told.body.stripe).toMatchObject({ status: 'onboarding', nameMismatch: true })
    // Stripe saying again that charges are allowed does not lift it
    await t.stripeWebhook(t.payments.enableAccount(stripeAccountId))
    expect(await payoutAccount()).toMatchObject({ status: 'onboarding', chargesEnabled: true })
    // the next person to open the check sees what was decided, by whom, and the note that was sent
    const reread = await t.api('GET', support('/payout-account/name-check'), { token: agent })
    expect(reread.body.nameCheck.lastDecision).toMatchObject({
      match: false,
      source: 'api',
      stripeLegalName: 'KILN COLLECTIVE PRIVATE LIMITED',
      note,
      decidedBy: 'agent@example.com',
    })
    const email = mailTo('founder@example.com').at(-1)
    expect(email?.subject).toContain('does not match')
    expect(email?.text).toContain(note)
    const audit = await t.db.query.auditLog.findMany({
      where: { profileId: company, action: 'payout_account.name_check' },
    })
    expect(audit.at(-1)?.metadata).toMatchObject({
      match: false,
      source: 'api',
      stripeLegalName: 'KILN COLLECTIVE PRIVATE LIMITED',
      entityLegalName: 'Kiln Collective Private Limited',
      note,
    })
    expect((await checkout(courseId, 'buyer-one@example.com')).body.error.code).toBe(
      'teacher_not_payable',
    )
  })

  it('lets the company sell again when Support records a match', async () => {
    const res = await t.api('POST', support('/payout-account/name-check'), {
      token: agent,
      body: { match: true, source: 'api' },
    })
    expect(res.status).toBe(200)
    expect(res.body.nameCheck).toMatchObject({
      status: 'active',
      nameVerifiedBy: 'agent@example.com',
      lastDecision: { match: true, source: 'api', note: null },
    })
    expect(res.body.nameCheck.nameVerifiedAt).toEqual(expect.any(String))
    expect(mailTo('founder@example.com').at(-1)?.subject).toBe('Kiln Collective can be paid again')
    const view = await t.api('GET', teach('/profile'), { token: founder })
    expect(view.body.profile.payout).toMatchObject({
      status: 'active',
      businessType: 'company',
      nameMismatch: false,
    })
    const detail = await t.api('GET', support(''), { token: agent })
    expect(detail.body.payoutAccounts).toMatchObject([
      { businessType: 'company', status: 'active', nameVerifiedBy: 'agent@example.com' },
    ])

    expect((await checkout(courseId, 'buyer-two@example.com')).status).toBe(200)
  })

  it('stops selling again if Stripe withdraws charges or Support finds another name on the account', async () => {
    await t.stripeWebhook(t.payments.disableAccount(stripeAccountId))
    expect(await payoutAccount()).toMatchObject({ status: 'onboarding', chargesEnabled: false })
    expect((await checkout(courseId, 'buyer-two@example.com')).body.error.code).toBe(
      'teacher_not_payable',
    )
    // charges come back, and nothing else is needed
    await t.stripeWebhook(t.payments.enableAccount(stripeAccountId))
    expect(await payoutAccount()).toMatchObject({ status: 'active' })

    // the company changes its details in Stripe, and Support records that they no longer match
    const res = await t.api('POST', support('/payout-account/name-check'), {
      token: agent,
      body: {
        match: false,
        source: 'dashboard',
        stripeLegalName: 'Another Studio Pte. Ltd.',
        note: 'The account now shows a different company name.',
      },
    })
    expect(res.body.nameCheck).toMatchObject({ status: 'onboarding', nameVerifiedAt: null })
    expect((await checkout(courseId, 'buyer-two@example.com')).body.error.code).toBe(
      'teacher_not_payable',
    )
  })
})

describe('the name check', () => {
  it('can be recorded before Stripe enables charges, and does not replace them', async () => {
    const early = await t.createProfile('early@example.com', {
      displayName: 'Early Bird',
      type: 'corporate',
    })
    const owner = await signIn('early@example.com')
    const id = early.profile.id
    // before Stripe onboarding has started there is no account to check
    const none = await t.api('GET', support('/payout-account/name-check', id), { token: agent })
    expect(none.body.error.code).toBe('no_payout_account')

    await t.api('POST', teach('/stripe/onboarding-link', id), { token: owner })
    const account = await payoutAccount(id)
    const acct = account?.stripeAccountId as string
    // Stripe has no legal name yet, so the check cannot be recorded as read from the API
    const fromApi = await t.api('POST', support('/payout-account/name-check', id), {
      token: agent,
      body: { match: true, source: 'api' },
    })
    expect(fromApi.status).toBe(409)
    expect(fromApi.body.error.code).toBe('no_stripe_name')
    // read in the Stripe dashboard instead, which means typing in the name that was read
    const unnamed = await t.api('POST', support('/payout-account/name-check', id), {
      token: agent,
      body: { match: true, source: 'dashboard' },
    })
    expect(unnamed.status).toBe(400)
    expect(unnamed.body.error.details).toMatchObject([{ path: 'stripeLegalName' }])
    // recorded, but charges are not enabled yet
    const fromDashboard = await t.api('POST', support('/payout-account/name-check', id), {
      token: agent,
      body: { match: true, source: 'dashboard', stripeLegalName: 'EARLY BIRD PTE. LTD.' },
    })
    expect(fromDashboard.body.nameCheck).toMatchObject({ status: 'onboarding' })
    expect(fromDashboard.body.nameCheck.nameVerifiedAt).toEqual(expect.any(String))
    const audit = await t.db.query.auditLog.findMany({
      where: { profileId: id, action: 'payout_account.name_check' },
    })
    expect(audit.at(-1)?.metadata).toMatchObject({
      match: true,
      source: 'dashboard',
      stripeLegalName: 'EARLY BIRD PTE. LTD.',
    })

    // Stripe enables charges. The webhook has not arrived, and the status poll activates it.
    t.payments.enableAccount(acct)
    const status = await t.api('GET', teach('/stripe/status', id), { token: owner })
    expect(status.body.stripe).toMatchObject({ status: 'active', nameMismatch: false })
    expect((await payoutAccount(id))?.activatedAt).toBeInstanceOf(Date)
  })

  it('is only for a company with a Stripe account, and only for Support', async () => {
    const personal = await t.createProfile('solo@example.com', { payable: true })
    const res = await t.api('GET', support('/payout-account/name-check', personal.profile.id), {
      token: agent,
    })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('not_corporate')
    for (const token of [founder, await signIn('solo@example.com')]) {
      const refused = await t.api('POST', support('/payout-account/name-check'), {
        token,
        body: { match: true, source: 'dashboard' },
      })
      expect(refused.status).toBe(403)
    }
    expect((await t.api('GET', support('/payout-account/name-check'))).status).toBe(401)
  })

  it('leaves a person with a personal and a company profile holding two separate accounts', async () => {
    // the founder's personal profile opens its own account: an individual one
    const mine = await t.db.query.profiles.findMany({
      where: { ownerUserId: (await t.ensureUser('founder@example.com')).id },
    })
    const personal = mine.find((p) => p.type === 'personal')
    const ownerNow = await signIn('founder@example.com')
    const link = await t.api('POST', teach('/stripe/onboarding-link', personal?.id), {
      token: ownerNow,
    })
    expect(link.status).toBe(200)
    const individual = await payoutAccount(personal?.id)
    const corporate = await payoutAccount()
    expect(individual?.businessType).toBe('individual')
    expect(corporate?.businessType).toBe('company')
    expect(individual?.stripeAccountId).not.toBe(corporate?.stripeAccountId)
    await t.stripeWebhook(t.payments.enableAccount(individual?.stripeAccountId as string))
    expect(await payoutAccount(personal?.id)).toMatchObject({ status: 'active' })
  })
})
