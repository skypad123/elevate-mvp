import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

/**
 * An organisation is not a person's or a company's (ADR 018). Who is paid is asked when payments are
 * set up, and a company then gives its UEN and legal name. Its courses can be bought once Stripe
 * allows charges. Support can compare the two legal names afterwards, and a mismatch stops the
 * payments.
 */
let t: TestApp
let founder: string
let agent: string
/** The organisation the founder opens first. */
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

const FORM = {
  ...TERMS,
  displayName: 'Kiln Collective',
  headline: 'Ceramics classes by a working studio',
  bio: 'A studio in Jalan Bahar that has taught wheel throwing to beginners since 2019.',
}
/** What the owner answers to "who gets paid?" when it is a company. */
const payee = (overrides: Record<string, unknown> = {}) => ({
  kind: 'company',
  uen: UEN,
  legalName: 'Kiln Collective Private Limited',
  entityType: 'private_limited',
  ...overrides,
})
const connect = (token: string, body: unknown, profileId = company) =>
  t.api('POST', teach('/stripe/onboarding-link', profileId), { token, body })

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

describe('a company says who it is when payments are set up', () => {
  it('opens like any other organisation, with nothing asked about a company', async () => {
    const res = await t.api('POST', '/api/teach/apply', { token: founder, body: FORM })
    expect(res.status).toBe(200)
    company = res.body.profile.id
    expect(res.body.profile).toMatchObject({
      status: 'approved',
      displayName: 'Kiln Collective',
      siteUrl: 'http://kiln-collective.learner.test',
      payout: null,
      legalEntity: null,
    })
    expect(res.body.profile).not.toHaveProperty('type')
    expect(mailTo('founder@example.com').at(-1)?.subject).toBe('Welcome to Elevate Teach')
  })

  it('checks the UEN before anything is created', async () => {
    const field = (res: { body: { error: { details: Array<{ path: string }> } } }) =>
      res.body.error.details.map((d) => d.path)
    const badUen = await connect(founder, { payee: payee({ uen: '12345678A' }) })
    expect(badUen.status).toBe(400)
    expect(field(badUen)).toEqual(['payee.uen'])
    // a company's number is not an LLP's
    expect(field(await connect(founder, { payee: payee({ entityType: 'llp' }) }))).toEqual([
      'payee.uen',
    ])
    expect(await t.db.query.legalEntities.findMany()).toEqual([])
    expect(await payoutAccount()).toBeUndefined()
  })

  it('refuses a UEN that another organisation already holds, and creates nothing', async () => {
    const other = await t.createProfile('elsewhere@example.com', { company: true })
    const theirs = await t.db.query.legalEntities.findFirst({
      where: { id: other.profile.legalEntityId as string },
    })
    const res = await connect(founder, { payee: payee({ uen: theirs?.uen }) })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('uen_in_use')
    expect(await payoutAccount()).toBeUndefined()
    expect(t.payments.accounts.size).toBe(0)
  })
})

describe("a company is paid once Stripe allows it, unless its name is another company's", () => {
  let courseId: string
  let stripeAccountId: string

  it('opens a company Stripe account, which can be paid as soon as Stripe enables charges', async () => {
    courseId = (await t.createCourse(company, { status: 'live' })).courseId
    // typed in lower case with spaces around it
    const link = await connect(founder, { payee: payee({ uen: ' 201912345k ' }) })
    expect(link.status).toBe(200)
    const account = await payoutAccount()
    stripeAccountId = account?.stripeAccountId as string
    expect(account).toMatchObject({ businessType: 'company', status: 'onboarding' })
    expect(t.payments.accounts.get(stripeAccountId)?.businessType).toBe('company')
    const view = await t.api('GET', teach('/profile'), { token: founder })
    expect(view.body.profile.legalEntity).toMatchObject({
      uen: UEN,
      legalName: 'Kiln Collective Private Limited',
      entityType: 'private_limited',
    })
    const created = await t.db.query.auditLog.findMany({
      where: { profileId: company, action: 'payout_account.create' },
    })
    expect(created.map((entry) => entry.metadata)).toMatchObject([
      { businessType: 'company', uen: UEN },
    ])
    // asked once: another answer later changes nothing
    expect((await connect(founder, { payee: { kind: 'individual' } })).status).toBe(200)
    expect(await payoutAccount()).toMatchObject({ id: account?.id, businessType: 'company' })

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

  it('shows Support the company, and finds it by its UEN and its legal name', async () => {
    const detail = await t.api('GET', support(''), { token: agent })
    expect(detail.body.legalEntity).toMatchObject({
      uen: UEN,
      checkStatus: 'pending',
      checkedBy: null,
      registryDocument: null,
    })
    for (const q of ['201912345', 'kiln collective priv']) {
      const found = await t.api('GET', `/api/support/profiles?q=${encodeURIComponent(q)}`, {
        token: agent,
      })
      expect(found.body.items, q).toMatchObject([
        { id: company, uen: UEN, legalName: 'Kiln Collective Private Limited' },
      ])
    }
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
      company: true,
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
    expect(res.body.error.code).toBe('not_company')
    for (const token of [founder, await signIn('solo@example.com')]) {
      const refused = await t.api('POST', support('/payout-account/name-check'), {
        token,
        body: { match: true, source: 'dashboard' },
      })
      expect(refused.status).toBe(403)
    }
    expect((await t.api('GET', support('/payout-account/name-check'))).status).toBe(401)
  })

  it('lets one person be paid as themselves in one organisation and as a company in another', async () => {
    const mine = await t.createProfile('founder@example.com', { displayName: 'Founder Fong' })
    const ownerNow = await signIn('founder@example.com')
    const link = await connect(ownerNow, { payee: { kind: 'individual' } }, mine.profile.id)
    expect(link.status).toBe(200)
    const individual = await payoutAccount(mine.profile.id)
    const corporate = await payoutAccount()
    expect(individual?.businessType).toBe('individual')
    expect(corporate?.businessType).toBe('company')
    expect(individual?.stripeAccountId).not.toBe(corporate?.stripeAccountId)
  })

  it('does not ask an organisation whose company is known, and lets it be a person instead', async () => {
    // from before the split went: its form asked for the company
    const known = await t.createProfile('known@example.com', { company: true })
    const owner = await signIn('known@example.com')
    expect((await connect(owner, undefined, known.profile.id)).status).toBe(200)
    expect(await payoutAccount(known.profile.id)).toMatchObject({ businessType: 'company' })
    const changed = await t.createProfile('changed@example.com', { company: true })
    const other = await signIn('changed@example.com')
    await connect(other, { payee: { kind: 'individual' } }, changed.profile.id)
    expect(await payoutAccount(changed.profile.id)).toMatchObject({ businessType: 'individual' })
    const view = await t.api('GET', teach('/profile', changed.profile.id), { token: other })
    expect(view.body.profile.legalEntity).toBeNull()
  })
})
