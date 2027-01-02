import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestApp, TERMS, type TestApp } from './helpers/test-app'

/**
 * Subscription plans (ADR 018): Support writes them, each organisation is on one, and a plan's
 * seats and storage stop what is new and take nothing away.
 */
let t: TestApp
let root: string
let agent: string
let founderId: string

const GB = 1_000_000_000
const HOUR = 60 * 60_000
const signIn = async (email: string, audience: 'teach' | 'support' = 'teach') =>
  (await t.signIn(email, audience)).token as string
const teach = (profileId: string, path: string) => `/api/teach/profiles/${profileId}${path}`
const plans = (path = '') => `/api/support/plans${path}`
const inHours = (hours: number) => new Date(t.now().getTime() + hours * HOUR).toISOString()

/** An organisation with its owner signed in. */
async function organisation(name: string) {
  const email = `${name}@example.com`
  const { profile } = await t.createProfile(email, { displayName: name })
  return { id: profile.id, email, token: await signIn(email) }
}
type Organisation = Awaited<ReturnType<typeof organisation>>

const create = async (body: Record<string, unknown>) => {
  const res = await t.api('POST', plans(), { token: root, body })
  expect(res.status).toBe(200)
  return res.body.plan as { id: string; status: string; actions: string[] }
}
const act = (id: string, action: string, body: unknown = {}, token = root) =>
  t.api('POST', plans(`/${id}/${action}`), { token, body })
/** A plan that is out now. */
const published = async (body: Record<string, unknown>) => {
  const plan = await create({ monthlyPriceCents: 4900, ...body })
  expect((await act(plan.id, 'publish')).status).toBe(200)
  return plan.id
}
const view = async (o: Organisation) =>
  (await t.api('GET', teach(o.id, '/plan'), { token: o.token })).body.plan
const choose = (o: Organisation, planId: string, billingInterval: string | null = 'monthly') =>
  t.api('PUT', teach(o.id, '/plan'), { token: o.token, body: { planId, billingInterval } })
const assign = (o: Organisation, planId: string, token = root) =>
  t.api('PUT', `/api/support/profiles/${o.id}/plan`, {
    token,
    body: { planId, billingInterval: 'monthly' },
  })
const invite = (o: Organisation, email: string) =>
  t.api('POST', teach(o.id, '/invitations'), { token: o.token, body: { email, role: 'member' } })
const upload = (o: Organisation, sizeBytes: number, filename = 'voice.mp3') =>
  t.api('POST', '/api/media/uploads', {
    token: o.token,
    body: { kind: 'audio', filename, mimeType: 'audio/mpeg', sizeBytes, profileId: o.id },
  })

beforeAll(async () => {
  t = await createTestApp()
  await t.grantRole('root@example.com', 'super_admin')
  await t.grantRole('agent@example.com', 'support_agent')
  root = await signIn('root@example.com', 'support')
  agent = await signIn('agent@example.com', 'support')
  founderId = (await t.db.query.plans.findFirst({ where: { isDefault: true } }))?.id as string
})
afterAll(async () => {
  await t.close()
})

describe('the founder plan', () => {
  it('is what an organisation is on, with no price and no limit until Support sets them', async () => {
    const o = await organisation('founders')
    const plan = await view(o)
    expect(plan).toMatchObject({
      plan: {
        id: founderId,
        name: 'Founder',
        status: 'published',
        custom: false,
        monthlyPriceCents: null,
        yearlyPriceCents: null,
        seats: null,
        storageBytes: null,
      },
      billingInterval: null,
      options: [],
      usage: { seats: { used: 1, limit: null }, storage: { usedBytes: 0, limitBytes: null } },
    })
    expect(plan.history).toMatchObject([{ planName: 'Founder', endedAt: null, startedBy: null }])
    for (const n of [1, 2, 3, 4, 5, 6])
      expect((await invite(o, `f${n}@example.com`)).status).toBe(200)
    expect((await upload(o, 90_000_000)).status).toBe(200)
  })

  it('cannot be discontinued or deleted while new organisations start on it', async () => {
    for (const action of ['discontinue', 'withdraw', 'publish'])
      expect((await act(founderId, action)).body.error.code, action).toBe('plan_status')
    const gone = await t.api('DELETE', plans(`/${founderId}`), { token: root })
    expect(gone.body.error.code).toBe('plan_status')
  })

  it('heals an organisation that an older API made without a plan', async () => {
    const o = await organisation('unplanned')
    await t.db.delete(s.subscriptions).where(eq(s.subscriptions.profileId, o.id))
    expect((await view(o)).plan.id).toBe(founderId)
    await t.db.delete(s.subscriptions).where(eq(s.subscriptions.profileId, o.id))
    expect((await invite(o, 'healed@example.com')).status).toBe(200)
  })
})

describe('who may do what', () => {
  it('lets every agent read the plans and only a super admin change them', async () => {
    expect((await t.api('GET', plans(), { token: agent })).status).toBe(200)
    expect((await t.api('GET', plans(`/${founderId}`), { token: agent })).status).toBe(200)
    const o = await organisation('roles')
    const calls: Array<[string, string, unknown?]> = [
      ['POST', plans(), { name: 'Mine' }],
      ['PATCH', plans(`/${founderId}`), { seats: 1 }],
      ['DELETE', plans(`/${founderId}`)],
      ...['publish', 'discontinue', 'withdraw', 'resume', 'default'].map(
        (action): [string, string, unknown] => ['POST', plans(`/${founderId}/${action}`), {}],
      ),
      ['PUT', `/api/support/profiles/${o.id}/plan`, { planId: founderId }],
    ]
    for (const [method, path, body] of calls) {
      expect((await t.api(method, path, { token: agent, body })).status, path).toBe(403)
      expect((await t.api(method, path, { token: o.token, body })).status, path).toBe(403)
      expect((await t.api(method, path, { body })).status, path).toBe(401)
    }
    expect((await t.api('GET', plans(), { token: o.token })).status).toBe(403)
  })
})

describe('the life of a plan', () => {
  it('starts as a draft nobody sees, and needs a price before it is published', async () => {
    const o = await organisation('drafts')
    const plan = await create({ name: 'Studio', seats: 5, storageBytes: 50 * GB })
    expect(plan).toMatchObject({ status: 'draft', actions: ['publish', 'delete'] })
    expect((await view(o)).options).toEqual([])
    expect((await choose(o, plan.id)).status).toBe(404)
    expect((await act(plan.id, 'publish')).body.error.code).toBe('plan_price_missing')
    await t.api('PATCH', plans(`/${plan.id}`), {
      token: root,
      body: { monthlyPriceCents: 4900, yearlyPriceCents: 49000 },
    })
    const out = await act(plan.id, 'publish')
    expect(out.body.plan).toMatchObject({ status: 'published' })
    expect((await view(o)).options).toMatchObject([
      { id: plan.id, name: 'Studio', monthlyPriceCents: 4900, seats: 5, custom: false },
    ])
  })

  it('publishes and discontinues itself at the times set, with nothing run in between', async () => {
    const o = await organisation('timed')
    const start = t.now()
    const plan = await create({ name: 'Timed', monthlyPriceCents: 900 })
    expect((await act(plan.id, 'publish', { at: inHours(-1) })).body.error.code).toBe('time_passed')
    const scheduled = await act(plan.id, 'publish', { at: inHours(2) })
    expect(scheduled.body.plan).toMatchObject({ status: 'scheduled', publishAt: inHours(2) })
    const offered = async () =>
      (await view(o)).options.some((option: { id: string }) => option.id === plan.id)
    expect(await offered()).toBe(false)
    expect((await choose(o, plan.id)).status).toBe(404)

    t.advanceClock(2 * HOUR)
    expect(await offered()).toBe(true)
    expect((await act(plan.id, 'discontinue', { at: inHours(3) })).body.plan).toMatchObject({
      status: 'ending',
      actions: ['discontinue', 'resume'],
    })
    expect((await choose(o, plan.id)).status).toBe(200)

    t.advanceClock(3 * HOUR)
    // the organisation on it keeps it; nobody else can move to it
    expect((await view(o)).plan).toMatchObject({ id: plan.id, status: 'discontinued' })
    const late = await organisation('late')
    expect((await choose(late, plan.id)).body.error.code).toBe('plan_discontinued')
    expect((await act(plan.id, 'resume')).body.plan).toMatchObject({ status: 'published' })
    expect((await choose(late, plan.id)).status).toBe(200)
    t.setClock(start)
  })

  it('goes back from scheduled to draft, and a draft nobody was on can be deleted', async () => {
    const plan = await create({ name: 'Mistake', monthlyPriceCents: 900 })
    await act(plan.id, 'publish', { at: inHours(5) })
    expect((await act(plan.id, 'withdraw')).body.plan.status).toBe('draft')
    expect((await t.api('DELETE', plans(`/${plan.id}`), { token: root })).status).toBe(200)
    expect((await t.api('GET', plans(`/${plan.id}`), { token: root })).status).toBe(404)
  })

  it('gives the organisations on it its new terms at once, and keeps what changed', async () => {
    const o = await organisation('edited')
    const planId = await published({ name: 'Edited', seats: 5, yearlyPriceCents: 49000 })
    await choose(o, planId, 'yearly')
    const res = await t.api('PATCH', plans(`/${planId}`), {
      token: root,
      body: { seats: 9, yearlyPriceCents: null },
    })
    expect(res.status).toBe(200)
    // the yearly price is gone, and with it the choice to pay that way
    expect(await view(o)).toMatchObject({ plan: { seats: 9 }, billingInterval: null })
    const unpriced = await t.api('PATCH', plans(`/${planId}`), {
      token: root,
      body: { monthlyPriceCents: null },
    })
    expect(unpriced.body.error.code).toBe('plan_price_missing')
    const detail = await t.api('GET', plans(`/${planId}`), { token: agent })
    expect(detail.body.organisations).toMatchObject([{ id: o.id, seatsUsed: 1 }])
    expect(
      detail.body.changes.find((c: { action: string }) => c.action === 'subscription.change'),
    ).toMatchObject({ organisationName: 'edited', actorEmail: 'edited@example.com' })
    const update = detail.body.changes.find((c: { action: string }) => c.action === 'plan.update')
    expect(update).toMatchObject({
      actorEmail: 'root@example.com',
      metadata: { changes: { seats: { from: 5, to: 9 }, yearlyPriceCents: { from: 49000 } } },
    })
    expect(detail.body.changes.map((c: { action: string }) => c.action).sort()).toEqual([
      'plan.create',
      'plan.publish',
      'plan.update',
      'subscription.change',
    ])
  })

  it('can become the plan new organisations start on', async () => {
    const planId = await published({ name: 'Next start' })
    expect((await act(planId, 'default')).body.plan).toMatchObject({ isDefault: true, actions: [] })
    const opened = await t.api('POST', '/api/teach/apply', {
      token: await signIn('newcomer@example.com'),
      body: {
        ...TERMS,
        displayName: 'Newcomer',
        headline: 'A new teacher here',
        bio: 'Ten years of teaching people to cook at home, with what the market has that day.',
      },
    })
    const held = await t.db.query.subscriptions.findMany({
      where: { profileId: opened.body.profile.id },
    })
    expect(held.map((row) => row.planId)).toEqual([planId])
    // founder is not the default any more, so it could be discontinued now
    const founder = await t.api('GET', plans(`/${founderId}`), { token: root })
    expect(founder.body.plan.actions).toContain('discontinue')
    expect((await act(founderId, 'default')).status).toBe(200)
  })
})

describe('a custom plan', () => {
  it('is seen and chosen only by its organisation', async () => {
    const [mine, other] = [await organisation('tailored'), await organisation('onlooker')]
    const planId = await published({ name: 'Tailored', profileId: mine.id })
    const find = async (o: Organisation) =>
      (await view(o)).options.find((option: { id: string }) => option.id === planId)
    expect(await find(mine)).toMatchObject({ custom: true })
    expect(await find(other)).toBeUndefined()
    expect((await choose(other, planId)).status).toBe(404)
    // Support cannot put another organisation on it either
    expect((await assign(other, planId)).status).toBe(404)
    expect((await act(planId, 'default')).body.error.code).toBe('plan_status')
    expect((await choose(mine, planId)).status).toBe(200)
    // who it is for is settled once it is out
    const moved = await t.api('PATCH', plans(`/${planId}`), {
      token: root,
      body: { profileId: null },
    })
    expect(moved.body.error.code).toBe('plan_published')
  })
})

describe('changing the plan', () => {
  it('is the owner’s and the superadmins’, asks how they would pay, and charges nobody', async () => {
    const o = await organisation('mover')
    await t.addMember(o.id, 'mover-admin@example.com', 'admin')
    await t.addMember(o.id, 'mover-superadmin@example.com', 'superadmin')
    const admin = await signIn('mover-admin@example.com')
    const superadmin = await signIn('mover-superadmin@example.com')
    const planId = await published({ name: 'Mover', yearlyPriceCents: 50000 })
    const asAdmin = await t.api('PUT', teach(o.id, '/plan'), {
      token: admin,
      body: { planId, billingInterval: 'monthly' },
    })
    expect(asAdmin.status).toBe(403)
    expect((await t.api('GET', teach(o.id, '/plan'), { token: admin })).status).toBe(403)
    expect((await t.api('GET', teach(o.id, '/plan'), { token: superadmin })).status).toBe(200)

    expect((await choose(o, planId, null)).body.error.code).toBe('billing_interval')
    const moved = await choose(o, planId, 'yearly')
    expect(moved.status).toBe(200)
    expect(moved.body.plan).toMatchObject({ plan: { name: 'Mover' }, billingInterval: 'yearly' })
    expect(moved.body.plan.history).toMatchObject([
      { planName: 'Mover', endedAt: null, startedBy: 'mover@example.com' },
      { planName: 'Founder', endedAt: expect.any(String) },
    ])
    // paying another way for the same plan is a change too; the same choice again is none
    expect((await choose(o, planId, 'monthly')).body.plan.billingInterval).toBe('monthly')
    await choose(o, planId, 'monthly')
    const audit = await t.db.query.auditLog.findMany({
      where: { profileId: o.id, action: 'subscription.change' },
    })
    expect(audit).toHaveLength(2)
    expect(t.payments.sessions.size).toBe(0)
  })

  it('is done by Support too, and the owner is told', async () => {
    const o = await organisation('assigned')
    const planId = await published({ name: 'Assigned' })
    expect((await assign(o, planId)).status).toBe(200)
    const mail = t.mailer.sent.filter((m) => m.to === o.email).at(-1)
    expect(mail?.subject).toBe('assigned is now on the Assigned plan')
    expect(mail?.html).toContain(`/p/${o.id}/settings?section=plan`)
    // the organisation is not told which member of staff it was
    expect((await view(o)).history[0]).toMatchObject({ planName: 'Assigned', startedBy: null })
    const list = await t.api('GET', `/api/support/profiles?planId=${planId}`, { token: agent })
    expect(list.body.items).toMatchObject([{ id: o.id, plan: { id: planId, name: 'Assigned' } }])
  })
})

describe('seats', () => {
  it('counts the owner, members and open invitations, and stops the next invitation', async () => {
    const o = await organisation('seated')
    await t.addMember(o.id, 'seated-writer@example.com', 'member')
    await choose(o, await published({ name: 'Three seats', seats: 3 }))
    const first = await invite(o, 'third@example.com')
    expect(first.status).toBe(200)
    const full = await invite(o, 'fourth@example.com')
    expect(full.status).toBe(409)
    expect(full.body.error).toMatchObject({ code: 'seat_limit', details: { used: 3, limit: 3 } })
    const members = await t.api('GET', teach(o.id, '/members'), { token: o.token })
    expect(members.body.seats).toMatchObject({ used: 3, limit: 3, people: 2, invitations: 1 })

    // sending the open invitation again takes no new seat, and it can still be accepted
    const invitationId = first.body.invitation.id
    const resent = await t.api('POST', teach(o.id, `/invitations/${invitationId}/resend`), {
      token: o.token,
    })
    expect(resent.status).toBe(200)
    // withdrawing it frees the seat
    await t.api('DELETE', teach(o.id, `/invitations/${resent.body.invitation.id}`), {
      token: o.token,
    })
    expect((await invite(o, 'fourth@example.com')).status).toBe(200)
  })

  it('takes nobody away from an organisation that is over, and lets its people work', async () => {
    const o = await organisation('crowded')
    await t.addMember(o.id, 'crowded-one@example.com', 'admin')
    await t.addMember(o.id, 'crowded-two@example.com', 'member')
    const sent = await invite(o, 'crowded-three@example.com')
    expect((await choose(o, await published({ name: 'One seat', seats: 1 }))).status).toBe(200)
    expect((await view(o)).usage.seats).toMatchObject({ used: 4, limit: 1 })
    const admin = await signIn('crowded-one@example.com')
    const course = await t.api('POST', teach(o.id, '/courses'), {
      token: admin,
      body: { title: 'Still working', category: 'craft-making' },
    })
    expect(course.status).toBe(200)
    // an invitation that was open when the plan changed still works
    const link = t.mailer.sent
      .filter((m) => m.to === 'crowded-three@example.com')
      .at(-1)
      ?.text.match(/invitations\/([\w-]+)/)?.[1]
    expect(sent.status).toBe(200)
    const accepted = await t.api('POST', `/api/teach/invitations/${link}/accept`, {
      token: await signIn('crowded-three@example.com'),
    })
    expect(accepted.status).toBe(200)
    expect((await invite(o, 'crowded-four@example.com')).body.error.code).toBe('seat_limit')
  })

  it('gives the last seat to one of two invitations sent at once', async () => {
    const o = await organisation('racing')
    await choose(o, await published({ name: 'Two seats', seats: 2 }))
    const both = await Promise.all([
      invite(o, 'race-a@example.com'),
      invite(o, 'race-b@example.com'),
    ])
    expect(both.map((res) => res.status).sort()).toEqual([200, 409])
  })
})

describe('storage', () => {
  it('stops an upload that does not fit, and nothing else', async () => {
    const o = await organisation('stored')
    await choose(o, await published({ name: 'Small disk', storageBytes: 100_000_000 }))
    expect((await upload(o, 60_000_000)).status).toBe(200)
    const tooMuch = await upload(o, 50_000_000)
    expect(tooMuch.status).toBe(409)
    expect(tooMuch.body.error).toMatchObject({
      code: 'storage_limit',
      details: { usedBytes: 60_000_000, limitBytes: 100_000_000, fileBytes: 50_000_000 },
    })
    expect((await upload(o, 40_000_000)).status).toBe(200)
    expect((await view(o)).usage.storage).toMatchObject({
      usedBytes: 100_000_000,
      kinds: [{ kind: 'audio', files: 2, bytes: 100_000_000 }],
    })
    // a person's own picture is not the organisation's
    const own = await t.api('POST', '/api/media/uploads', {
      token: o.token,
      body: { kind: 'image', filename: 'me.png', mimeType: 'image/png', sizeBytes: 5_000_000 },
    })
    expect(own.status).toBe(200)
    // an upload that never finished stops counting after a day
    await t.db
      .update(s.mediaAssets)
      .set({ createdAt: new Date(t.now().getTime() - 25 * HOUR) })
      .where(eq(s.mediaAssets.profileId, o.id))
    expect((await view(o)).usage.storage.usedBytes).toBe(0)
  })

  it('lists the files, largest first, and deletes one that nothing uses', async () => {
    const o = await organisation('tidy')
    const course = await t.createCourse(o.id)
    const [big, small] = [await t.createDocumentMedia(o.id), await t.createVideoMedia(o.id)]
    await t.db.update(s.mediaAssets).set({ sizeBytes: 9_000_000 }).where(eq(s.mediaAssets.id, big))
    await t.db
      .update(s.mediaAssets)
      .set({ sizeBytes: 2_000_000 })
      .where(eq(s.mediaAssets.id, small))
    const added = await t.api('POST', teach(o.id, `/lessons/${course.lessonA}/artefacts`), {
      token: o.token,
      body: { type: 'video', title: 'Handout' },
    })
    const handout = added.body.course.lessons[0].artefacts.find(
      (a: { title: string }) => a.title === 'Handout',
    )
    const put = await t.api('PATCH', teach(o.id, `/artefacts/${handout.id}`), {
      token: o.token,
      body: { mediaAssetId: small },
    })
    expect(put.status).toBe(200)
    const list = async (query = '') =>
      (await t.api('GET', teach(o.id, `/files${query}`), { token: o.token })).body
    const files = (await list()).items
    expect(files[0]).toMatchObject({ id: big, sizeBytes: 9_000_000, inUse: false })
    expect(files.find((f: { id: string }) => f.id === small)).toMatchObject({ inUse: true })
    expect((await list('?unused=1')).items.map((f: { id: string }) => f.id)).not.toContain(small)
    // one page at a time
    const first = await list('?limit=1')
    const second = await list(`?limit=1&cursor=${first.nextCursor}`)
    expect([first.items[0].id, second.items[0].id]).toEqual([big, small])

    const remove = (id: string, by = o) =>
      t.api('DELETE', teach(by.id, `/files/${id}`), { token: by.token })
    expect((await remove(small)).body.error.code).toBe('file_in_use')
    // another organisation's file is not there
    expect((await remove(big, await organisation('nosy'))).status).toBe(404)
    const before = (await view(o)).usage.storage.usedBytes
    expect((await remove(big)).status).toBe(200)
    expect((await view(o)).usage.storage.usedBytes).toBe(before - 9_000_000)
    const audit = await t.db.query.auditLog.findMany({
      where: { profileId: o.id, action: 'media.delete' },
    })
    expect(audit).toMatchObject([{ entityId: big, metadata: { sizeBytes: 9_000_000 } }])
  })
})
