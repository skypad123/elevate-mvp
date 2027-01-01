import { SITE_HEADER } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * One teacher's site shows nothing of another's (ADR 016). Fern and Omar each have a site, a
 * live course and a class, and Lea learns from both with one email address. Every request here
 * names the site it comes from, as the learner app does.
 */
let t: TestApp
type Side = {
  site: string
  url: string
  profileId: string
  course: Awaited<ReturnType<TestApp['createCourse']>>
  draft: Awaited<ReturnType<TestApp['createCourse']>>
  classId: string
  blockId: string
  enrollmentId: string
  seatId: string
  /** Lea, signed in on this site. */
  token: string
}
let fern: Side
let omar: Side
const LEA = 'lea@example.com'

async function side(name: string, site: string, title: string): Promise<Side> {
  const { profile } = await t.createProfile(`${site}@example.com`, {
    displayName: name,
    siteSlug: site,
    payable: true,
  })
  await t.optIn(profile.id)
  const course = await t.createCourse(profile.id, { title, status: 'live' })
  const draft = await t.createCourse(profile.id, { title: `${title} draft`, status: 'draft' })
  const { classId, blockId } = await t.createClass(profile.id, course.courseId, {
    name: `${title} class`,
  })
  const enrollment = await t.enrol(LEA, course.courseId)
  const seat = await t.enrolInClass(LEA, classId)
  const { token } = await t.signIn(LEA, 'learner', { site })
  return {
    site,
    url: `http://${site}.learner.test`,
    profileId: profile.id,
    course,
    draft,
    classId,
    blockId,
    enrollmentId: enrollment.id,
    seatId: seat.id,
    token: token as string,
  }
}

beforeAll(async () => {
  t = await createTestApp()
  fern = await side('Fern Tan', 'fern-tan', 'Bread with Fern')
  omar = await side('Omar Aziz', 'omar-aziz', 'Clay with Omar')
})
afterAll(async () => {
  await t.close()
})

/** Every test below runs from both sides: `here` is the site the request comes from. */
const bothWays = () =>
  [
    ['fern', () => ({ here: fern, there: omar })],
    ['omar', () => ({ here: omar, there: fern })],
  ] as const

describe.each(bothWays())('on the site of %s', (_name, sides) => {
  it('shows whose site it is', async () => {
    const { here } = sides()
    const r = await t.api('GET', '/api/catalog/site', { site: here.site })
    expect(r.status).toBe(200)
    expect(r.body.site.slug).toBe(here.site)
    expect(Object.keys(r.body.site).sort()).toEqual([
      'avatarUrl',
      'bio',
      'displayName',
      'headline',
      'logoUrl',
      'slug',
    ])
  })

  it('lists only its own courses, in every sort and page', async () => {
    const { here } = sides()
    for (const query of ['', '?sort=popular', '?limit=1', '?category=craft-making']) {
      const r = await t.api('GET', `/api/catalog/courses${query}`, { site: here.site })
      expect(r.body.items.map((c: { id: string }) => c.id)).toEqual([here.course.courseId])
      expect(r.body.nextCursor).toBeNull()
    }
    const categories = await t.api('GET', '/api/catalog/categories', { site: here.site })
    expect(categories.body.items).toEqual([
      expect.objectContaining({ slug: 'craft-making', count: 1 }),
    ])
  })

  it('finds nothing of the other teacher in search', async () => {
    const { here, there } = sides()
    const search = async (q: string) =>
      (
        await t.api('GET', `/api/catalog/courses?q=${encodeURIComponent(q)}`, { site: here.site })
      ).body.items.map((c: { id: string }) => c.id)
    expect(await search('with')).toEqual([here.course.courseId])
    for (const q of ['Bread', 'Clay', 'Fern Tan', 'Omar Aziz', '%', there.site])
      expect(await search(q)).not.toContain(there.course.courseId)
  })

  it("answers a direct link to the other teacher's course as one that does not exist", async () => {
    const { here, there } = sides()
    const own = await t.api('GET', `/api/catalog/courses/${here.course.slug}`, { site: here.site })
    expect(own.status).toBe(200)
    const unknown = await t.api('GET', '/api/catalog/courses/no-such-course', { site: here.site })
    for (const token of [undefined, here.token]) {
      const r = await t.api('GET', `/api/catalog/courses/${there.course.slug}`, {
        site: here.site,
        token,
      })
      expect(r.status).toBe(404)
      expect(r.body.error).toMatchObject({
        code: unknown.body.error.code,
        message: unknown.body.error.message,
      })
    }
  })

  it('lists only its own courses and classes in My Learning', async () => {
    const { here } = sides()
    const learning = await t.api('GET', '/api/me/enrollments', {
      site: here.site,
      token: here.token,
    })
    expect(learning.body.items.map((e: { id: string }) => e.id)).toEqual([here.enrollmentId])
    const classes = await t.api('GET', '/api/me/classes', { site: here.site, token: here.token })
    expect(classes.body.items.map((c: { enrollmentId: string }) => c.enrollmentId)).toEqual([
      here.seatId,
    ])
  })

  it("does not open the other teacher's enrollment, seat, block or checkout", async () => {
    const { here, there } = sides()
    const { textArtefactId, quizId, lessonA, courseId } = there.course
    const routes: Array<[string, string, unknown?]> = [
      ['GET', `/api/me/enrollments/${there.enrollmentId}`],
      ['GET', `/api/me/enrollments/${there.enrollmentId}/lessons/${lessonA}`],
      ['GET', `/api/me/enrollments/${there.enrollmentId}/certificate`],
      [
        'POST',
        `/api/me/enrollments/${there.enrollmentId}/artefacts/${textArtefactId}/progress`,
        { status: 'completed' },
      ],
      ['POST', `/api/me/enrollments/${there.enrollmentId}/quizzes/${quizId}/attempts`],
      ['GET', `/api/me/classes/${there.seatId}`],
      ['GET', `/api/me/classes/${there.seatId}/lessons/${lessonA}`],
      ['GET', `/api/me/classes/${there.seatId}/certificate`],
      ['POST', `/api/me/classes/${there.seatId}/withdraw`],
      ['GET', `/api/me/classes/blocks/${there.blockId}`],
      ['POST', `/api/me/classes/blocks/${there.blockId}/check-in`, { code: '123456' }],
      ['POST', '/api/checkout/quote', { courseId }],
      ['POST', `/api/checkout/courses/${courseId}`, {}],
      ['GET', `/api/checkout/classes/${there.classId}`],
      ['POST', `/api/checkout/classes/${there.classId}`, { termsVersion: 'any' }],
    ]
    for (const [method, path, body] of routes) {
      const r = await t.api(method, path, { site: here.site, token: here.token, body })
      expect(r.status, `${method} ${path}`).toBe(404)
      expect(r.body.error.code, `${method} ${path}`).toBe('not_found')
    }
    // the same reads work where they belong, so the 404s are the site's doing
    for (const [method, path] of routes.slice(0, 2)) {
      const r = await t.api(method, path, { site: there.site, token: there.token })
      expect(r.status, `${method} ${path}`).toBe(200)
    }
    const seat = await t.api('GET', `/api/me/classes/${there.seatId}`, {
      site: there.site,
      token: there.token,
    })
    expect(seat.status).toBe(200)
  })

  it('is signed out for a session of the other site', async () => {
    const { here, there } = sides()
    for (const path of ['/api/me/enrollments', '/api/auth/me', '/api/me/classes']) {
      const r = await t.api('GET', path, { site: here.site, token: there.token })
      expect(r.status).toBe(401)
      expect(r.body.error.code).toBe('invalid_session')
    }
    // and without the header the session still stands for its own site only
    const own = await t.api('GET', '/api/me/enrollments', { site: null, token: there.token })
    expect(own.body.items.map((e: { id: string }) => e.id)).toEqual([there.enrollmentId])
  })

  it('emails a sign-in link to this address, which works here and nowhere else', async () => {
    const { here, there } = sides()
    const email = `new-on-${here.site}@example.com`
    const asked = await t.api('POST', '/api/auth/magic-link', {
      site: here.site,
      body: { email, audience: 'learner', redirectPath: `/course/${here.course.slug}` },
    })
    expect(asked.status).toBe(200)
    const mail = t.mailer.last()
    const link = new URL(mail?.text.match(/https?:\/\/\S+/)?.[0] ?? '')
    expect(link.origin).toBe(here.url)
    expect(mail?.html).not.toContain(there.url)
    const token = link.searchParams.get('token')
    const { code } = asked.body.dev

    for (const site of [there.site, null]) {
      const byLink = await t.api('POST', '/api/auth/verify', { site, body: { token } })
      expect(byLink.body.error.code).toBe('link_invalid')
      const byCode = await t.api('POST', '/api/auth/verify', { site, body: { email, code } })
      expect(byCode.body.error.code).toBe('link_invalid')
    }
    const used = await t.api('POST', '/api/auth/verify', { site: here.site, body: { token } })
    expect(used.status).toBe(200)
    const session = await t.db.query.sessions.findFirst({
      where: { user: { email } },
      orderBy: { createdAt: 'desc' },
    })
    expect(session).toMatchObject({ audience: 'learner', profileId: here.profileId })
  })

  it('returns from checkout to this address, and settles the payment only here', async () => {
    const { here, there } = sides()
    const email = `buyer-on-${here.site}@example.com`
    const { token } = await t.signIn(email, 'learner', { site: here.site })
    const started = await t.api('POST', `/api/checkout/courses/${here.course.courseId}`, {
      site: here.site,
      token,
      body: {},
    })
    expect(started.body.kind).toBe('redirect')
    const { sessionId } = started.body
    const session = t.payments.sessions.get(sessionId)
    expect(new URL(session?.successUrl ?? '').origin).toBe(here.url)
    expect(new URL(session?.cancelUrl ?? '').origin).toBe(here.url)

    t.mailer.sent.length = 0
    await t.stripeWebhook(t.payments.completeCheckout(sessionId))
    const receipt = t.mailer.sent.find((m) => m.to === email)
    expect(receipt?.text).toContain(`${here.url}/learn/`)
    expect(receipt?.text).not.toContain(there.url)

    const sync = `/api/checkout/sessions/${sessionId}/sync`
    expect((await t.api('GET', sync, { site: here.site, token })).body.status).toBe('paid')
    const elsewhere = await t.signIn(email, 'learner', { site: there.site })
    const r = await t.api('GET', sync, { site: there.site, token: elsewhere.token })
    expect(r.status).toBe(404)
  })

  it('returns from class checkout to this address', async () => {
    const { here } = sides()
    const { classId } = await t.createClass(here.profileId, here.course.courseId, {
      blocks: [{ startMs: 14 * 86_400_000, endMs: 14 * 86_400_000 + 3_600_000 }],
    })
    const { sessionId } = await t.buySeat(`seat-on-${here.site}@example.com`, classId, {
      pay: false,
    })
    const session = t.payments.sessions.get(sessionId)
    expect(new URL(session?.successUrl ?? '').origin).toBe(here.url)
    expect(new URL(session?.cancelUrl ?? '').origin).toBe(here.url)
  })
})

describe('an address with no site', () => {
  const learnerRoutes = [
    '/api/catalog/site',
    '/api/catalog/courses',
    '/api/catalog/categories',
    '/api/catalog/courses/anything',
  ]

  it.each([
    ['none sent', null],
    ['unknown', 'nobody-here'],
    ['reserved', 'teach'],
    ['not an address', '../fern-tan'],
  ])('answers site_not_found: %s', async (_what, site) => {
    for (const path of learnerRoutes) {
      const r = await t.api('GET', path, { site })
      expect(r.status, path).toBe(404)
      expect(r.body.error.code, path).toBe('site_not_found')
    }
    const mails = t.mailer.sent.length
    const signIn = await t.api('POST', '/api/auth/magic-link', {
      site,
      body: { email: 'nowhere@example.com', audience: 'learner' },
    })
    expect(signIn.status).toBe(404)
    expect(signIn.body.error.code).toBe('site_not_found')
    expect(t.mailer.sent).toHaveLength(mails)
  })

  it('has no site for a profile that is still closed', async () => {
    const { profile } = await t.createProfile('waiting@example.com', {
      status: 'rejected',
      siteSlug: 'waiting-room',
    })
    const ask = () => t.api('GET', '/api/catalog/site', { site: 'waiting-room' })
    expect((await ask()).body.error.code).toBe('site_not_found')
    const { token } = await t.signIn('waiting@example.com', 'teach')
    const mine = await t.api('GET', `/api/teach/profiles/${profile.id}/profile`, { token })
    expect(mine.body.profile).toMatchObject({ siteSlug: 'waiting-room', siteUrl: null })
  })

  it('signs out a learner session from before course sites', async () => {
    const { token } = await t.signIn('old-session@example.com', 'learner', { site: 'fern-tan' })
    const user = await t.ensureUser('old-session@example.com')
    await t.db.update(s.sessions).set({ profileId: null }).where(eq(s.sessions.userId, user.id))
    const r = await t.api('GET', '/api/me/enrollments', { token, site: 'fern-tan' })
    expect(r.status).toBe(401)
  })

  it("shows an unpublished course only to the profile's own people, on its own site", async () => {
    const path = `/api/catalog/courses/${fern.draft.slug}`
    expect((await t.api('GET', path, { site: 'fern-tan', token: fern.token })).status).toBe(404)
    const owner = await t.signIn('fern-tan@example.com', 'learner', { site: 'fern-tan' })
    expect((await t.api('GET', path, { site: 'fern-tan', token: owner.token })).status).toBe(200)
    const away = await t.signIn('fern-tan@example.com', 'learner', { site: 'omar-aziz' })
    expect((await t.api('GET', path, { site: 'omar-aziz', token: away.token })).status).toBe(404)
  })
})

describe('which origins may call the API in production', () => {
  it('allows the three portals and one name under the learner domain', async () => {
    const app = createApp({
      ...t.deps,
      env: { ...t.deps.env, isProd: true, LEARNER_URL: 'https://learn.example.com' },
    })
    const allowed = async (origin: string) =>
      (
        await app.request('/api/catalog/site', {
          method: 'OPTIONS',
          headers: {
            origin,
            'access-control-request-method': 'GET',
            'access-control-request-headers': SITE_HEADER,
          },
        })
      ).headers
    for (const origin of [
      'https://learn.example.com',
      'https://fern-tan.learn.example.com',
      t.deps.env.TEACH_URL,
      t.deps.env.SUPPORT_URL,
    ]) {
      const headers = await allowed(origin)
      expect(headers.get('access-control-allow-origin'), origin).toBe(origin)
      expect(headers.get('access-control-allow-headers')).toContain(SITE_HEADER)
    }
    for (const origin of [
      'https://evil.test',
      'https://learn.example.com.evil.test',
      'http://fern-tan.learn.example.com',
      'https://a.b.learn.example.com',
    ])
      expect((await allowed(origin)).get('access-control-allow-origin'), origin).toBeNull()
  })
})

describe('choosing an address', () => {
  const application = {
    displayName: 'Nora Lim',
    headline: 'Watercolour for people who cannot draw',
    bio: 'Nora has painted for twenty years and taught beginners for ten of them, in small groups.',
  }
  let support: string
  beforeAll(async () => {
    await t.grantRole('agent-sites@example.com', 'support_agent')
    support = (await t.signIn('agent-sites@example.com', 'support')).token as string
  })
  const apply = async (email: string, body: object) => {
    const token = (await t.signIn(email, 'teach')).token as string
    const r = await t.api('POST', '/api/teach/apply', { token, body: { ...application, ...body } })
    return { token, r }
  }
  it('takes the one asked for, and the site is up at once', async () => {
    const { token, r } = await apply('nora@example.com', { siteSlug: ' Nora-Paints ' })
    expect(r.status).toBe(200)
    expect(r.body.profile).toMatchObject({
      status: 'approved',
      siteSlug: 'nora-paints',
      siteUrl: 'http://nora-paints.learner.test',
    })
    expect(t.mailer.last()?.text).toContain('http://nora-paints.learner.test')
    const site = await t.api('GET', '/api/catalog/site', { site: 'nora-paints' })
    expect(site.body.site.displayName).toBe('Nora Lim')
    const listed = await t.api('GET', '/api/support/profiles?q=Nora', { token: support })
    expect(listed.body.items[0].siteSlug).toBe('nora-paints')

    // another teacher cannot take it
    const rival = await apply('rival@example.com', { siteSlug: 'nora-paints' })
    expect(rival.r.status).toBe(409)
    expect(rival.r.body.error.code).toBe('site_address_taken')
    // nor can the same person, for a second organisation
    const again = await t.api('POST', '/api/teach/apply', {
      token,
      body: { ...application, siteSlug: 'nora-paints' },
    })
    expect(again.body.error.code).toBe('site_address_taken')
  })

  it('refuses names that are not addresses or belong to Elevate', async () => {
    for (const siteSlug of ['ab', 'nora lim', 'teach', 'elevate-official', 'x'.repeat(41)]) {
      const { r } = await apply(`bad-${siteSlug.length}@example.com`, { siteSlug })
      expect(r.status, siteSlug).toBe(400)
    }
  })

  it('makes one from the name when none was asked for, numbered when it is taken', async () => {
    const slugs: string[] = []
    for (const n of [1, 2]) {
      const { r } = await apply(`kai-${n}@example.com`, { displayName: 'Kai Ong' })
      slugs.push(r.body.profile.siteSlug)
    }
    expect(slugs).toEqual(['kai-ong', 'kai-ong-2'])
  })

  it('asks the teacher for one when the name gives none', async () => {
    const { r } = await apply('zh-teacher@example.com', { displayName: '陈老师' })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('site_address_needed')
    const user = await t.ensureUser('zh-teacher@example.com')
    expect(await t.db.query.profiles.findFirst({ where: { ownerUserId: user.id } })).toBeUndefined()
    const { r: chosen } = await apply('zh-teacher@example.com', {
      displayName: '陈老师',
      siteSlug: 'chen-laoshi',
    })
    expect(chosen.body.profile.siteSlug).toBe('chen-laoshi')
  })

  it('lets only Support move an approved site, on the record', async () => {
    const { profile } = await t.createProfile('mover@example.com', { siteSlug: 'old-address' })
    const teach = (await t.signIn('mover@example.com', 'teach')).token as string
    const path = `/api/support/profiles/${profile.id}/site-address`
    const body = { siteSlug: 'new-address' }
    expect((await t.api('PATCH', path, { token: teach, body })).status).toBe(403)
    // the teacher's own profile route ignores it
    await t.api('PATCH', `/api/teach/profiles/${profile.id}/profile`, { token: teach, body })
    expect((await t.api('GET', '/api/catalog/site', { site: 'old-address' })).status).toBe(200)

    const moved = await t.api('PATCH', path, { token: support, body })
    expect(moved.body.profile.siteUrl).toBe('http://new-address.learner.test')
    expect((await t.api('GET', '/api/catalog/site', { site: 'old-address' })).status).toBe(404)
    expect((await t.api('GET', '/api/catalog/site', { site: 'new-address' })).status).toBe(200)
    const audit = await t.db.query.auditLog.findFirst({
      where: { action: 'profile.site_address', entityId: profile.id },
    })
    expect(audit?.metadata).toEqual({ from: 'old-address', to: 'new-address' })
  })
})

describe('the roles behind a person’s settings', () => {
  it('name only the site the learner session is for', async () => {
    for (const [here, there] of [
      [fern, omar],
      [omar, fern],
    ] as const) {
      const r = await t.api('GET', '/api/me/roles', { site: here.site, token: here.token })
      expect(r.status).toBe(200)
      expect(r.body.roles).toEqual({
        student: [
          {
            profileId: here.profileId,
            displayName: expect.any(String),
            settingsUrl: `${here.url}/profile?tab=student`,
          },
        ],
        teaching: [],
        support: null,
      })
      expect(JSON.stringify(r.body)).not.toContain(there.site)
    }
  })

  it('name every site, organisation and staff role in a portal, for that person alone', async () => {
    const lea = (await t.signIn(LEA, 'teach')).token as string
    const r = await t.api('GET', '/api/me/roles', { token: lea })
    expect(r.body.roles.student.map((x: { profileId: string }) => x.profileId).sort()).toEqual(
      [fern.profileId, omar.profileId].sort(),
    )
    expect(r.body.roles.support).toBeNull()

    const owner = (await t.signIn('fern-tan@example.com', 'teach')).token as string
    const teacher = await t.api('GET', '/api/me/roles', { token: owner })
    expect(teacher.body.roles.student).toEqual([])
    expect(teacher.body.roles.teaching).toEqual([
      expect.objectContaining({
        id: fern.profileId,
        role: 'owner',
        settingsUrl: expect.stringMatching(
          `/p/${fern.profileId}/settings\\?tab=teaching&section=details$`,
        ),
      }),
    ])

    const agent = (await t.signIn('agent-sites@example.com', 'support')).token as string
    const staff = await t.api('GET', '/api/me/roles', { token: agent })
    expect(staff.body.roles.support.role).toBe('support_agent')
    expect((await t.api('GET', '/api/me/roles')).status).toBe(401)
  })
})

describe('what stays on Elevate itself', () => {
  it('verifies a certificate on the learner domain, with no site', async () => {
    const enrollment = await t.db.query.enrollments.findFirst({ where: { id: fern.enrollmentId } })
    await t.db
      .update(s.enrollments)
      .set({ completedAt: t.now() })
      .where(eq(s.enrollments.id, fern.enrollmentId))
    expect(enrollment).toBeTruthy()
    t.mailer.sent.length = 0
    const r = await t.api('GET', `/api/me/enrollments/${fern.enrollmentId}/certificate`, {
      site: fern.site,
      token: fern.token,
    })
    const { token, verifyUrl } = r.body.certificate
    expect(verifyUrl).toBe(`http://learner.test/c/${token}`)
    expect(t.mailer.last()?.text).toContain(`${fern.url}/learn/${fern.enrollmentId}/certificate`)
    const verified = await t.api('GET', `/api/certificates/verify/${token}`, { site: null })
    expect(verified.status).toBe(200)
  })
})
