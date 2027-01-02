import type { Locale, MembershipRole } from '@elevate/core'
import {
  codePeriod,
  DRAFT_LOCK_HEADER,
  draftLockIsActive,
  ORGANISATION_TERMS_VERSION,
  REFUND_TERMS_VERSION,
  SITE_HEADER,
  siteUrl,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { createPgliteDb } from '@elevate/db/pglite'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { createApp } from '../../src/app'
import type { Deps } from '../../src/deps'
import { loadEnv } from '../../src/env'
import { EVERYTHING } from '../../src/lib/access'
import { codesFor, newBlockSecret } from '../../src/lib/class-code'
import { hmacHex } from '../../src/lib/crypto'
import { silentLogger } from '../../src/lib/logger'
import { FakeMailer } from '../../src/providers/mailer'
import { FakePaymentsProvider, type PaymentsWebhookEvent } from '../../src/providers/payments'
import { FakeStorage } from '../../src/providers/storage'
import { FakeVideoProvider } from '../../src/providers/video'
import { ClassSalesService } from '../../src/services/class-sales.service'
import { TermsService } from '../../src/services/terms.service'

/** What the organisation form sends besides its fields: it accepts the terms (ADR 024). */
export const TERMS = { termsVersion: ORGANISATION_TERMS_VERSION, locale: 'en' } as const

export type ApiResponse<T = unknown> = { status: number; body: T; res: Response }

export async function createTestApp(overrides: Record<string, string> = {}) {
  const env = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'pglite://memory',
    SESSION_SECRET: 'test-secret-test-secret-test-secret',
    DEV_ENDPOINTS_ENABLED: 'true',
    API_URL: 'http://api.test',
    LEARNER_URL: 'http://learner.test',
    TEACH_URL: 'http://teach.test',
    SUPPORT_URL: 'http://support.test',
    CLASSES: 'true',
    CLASS_SALES: 'true',
    ...overrides,
  })
  // The whole suite runs as the API's restricted database user, so a missing grant fails a test.
  const { db, learnerDb, client } = await createPgliteDb({ apiRole: 'elevate_api' })
  // The migration publishes the founder plan at the real time; the suite's clock is before that.
  await db
    .update(s.plans)
    .set({ publishAt: new Date(0) })
    .where(eq(s.plans.isDefault, true))
  const mailer = new FakeMailer()
  const storage = new FakeStorage(env.API_URL)
  const video = new FakeVideoProvider()
  const payments = new FakePaymentsProvider()
  let clock = new Date('2026-11-08T04:00:00.000Z')
  const deps: Deps = {
    env,
    db,
    learnerDb,
    mailer,
    storage,
    video,
    payments,
    log: silentLogger,
    now: () => clock,
  }
  const app = createApp(deps)

  const hash = (value: string) => hmacHex(env.SESSION_SECRET, value)
  const UUID_IN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

  /** The profile a learner route's path or body is about, or null when it names none. */
  async function profileBehind(path: string, body: unknown): Promise<string | null> {
    const at = path.replace(/^\/api/, '').split('?')[0] ?? ''
    const id = UUID_IN.exec(at)?.[0]
    const course = async (where: { id: string } | { slug: string }) =>
      (await db.query.courses.findFirst({ where, columns: { profileId: true } }))?.profileId ?? null
    if (at.startsWith('/catalog/courses/'))
      return course({ slug: decodeURIComponent(at.slice('/catalog/courses/'.length)) })
    if (at === '/checkout/quote') {
      const { courseId } = (body ?? {}) as { courseId?: unknown }
      return typeof courseId === 'string' && UUID_IN.test(courseId)
        ? course({ id: courseId })
        : null
    }
    if (at.startsWith('/checkout/sessions/')) {
      const sessionId = decodeURIComponent(at.split('/')[3] ?? '')
      const held = await db.query.enrollments.findFirst({
        where: { stripeCheckoutSessionId: sessionId },
        columns: { courseId: true },
        with: { class: { columns: { profileId: true } } },
      })
      if (held?.class) return held.class.profileId
      const courseId = held?.courseId ?? payments.sessions.get(sessionId)?.metadata.courseId
      return courseId ? course({ id: courseId }) : null
    }
    if (!id) return null
    if (at.startsWith('/checkout/courses/')) return course({ id })
    if (at.startsWith('/checkout/classes/') || at.startsWith('/catalog/classes/')) {
      const found = await db.query.classes.findFirst({ where: { id } })
      return found?.profileId ?? null
    }
    if (at.startsWith('/me/classes/blocks/')) {
      const found = await db.query.classBlocks.findFirst({ where: { id }, with: { class: true } })
      return found?.class.profileId ?? null
    }
    if (at.startsWith('/me/classes/attendance/')) {
      const found = await db.query.attendanceEvents.findFirst({
        where: { id },
        with: { class: true },
      })
      return found?.class.profileId ?? null
    }
    if (at.startsWith('/me/')) {
      const found = await db.query.enrollments.findFirst({
        where: { id },
        columns: { id: true },
        with: {
          course: { columns: { profileId: true } },
          class: { columns: { profileId: true } },
        },
      })
      return (found?.class ?? found?.course)?.profileId ?? null
    }
    return null
  }

  /** The first approved profile with a live course, else any approved one, else a fixture one. */
  async function anySite(): Promise<{ id: string; siteSlug: string | null }> {
    const approved = await db.query.profiles.findMany({
      where: { status: 'approved' },
      columns: { id: true, siteSlug: true },
      with: { courses: { where: { status: 'live' }, columns: { id: true }, limit: 1 } },
      orderBy: { appliedAt: 'asc', id: 'asc' },
    })
    const known = approved.find((p) => p.courses.length > 0) ?? approved[0]
    if (known) return known
    const { profile } = await createProfile('site-owner@fixture.test', {
      displayName: 'Fixture Site',
    })
    return profile
  }

  /**
   * The site a learner would be on for a request that names none. A learner session is moved to
   * that site, as if they had signed in there: a person has one session per site.
   */
  async function rightSite(
    method: string,
    path: string,
    body: unknown,
    token?: string,
  ): Promise<string | null> {
    const session = token
      ? await db.query.sessions.findFirst({ where: { tokenHash: hash(token) } })
      : undefined
    const learnerRoute = /^\/api\/(catalog|checkout|me\/enrollments|me\/classes)\b/.test(path)
    let profileId = learnerRoute ? await profileBehind(path, body) : null
    if (method === 'POST' && path === '/api/auth/verify') {
      const input = (body ?? {}) as { token?: string; email?: string }
      const link = input.token
        ? await db.query.magicLinks.findFirst({ where: { tokenHash: hash(input.token) } })
        : input.email
          ? await db.query.magicLinks.findFirst({
              where: { email: input.email },
              orderBy: { createdAt: 'desc' },
            })
          : undefined
      profileId = link?.profileId ?? null
      if (!profileId) return null
    }
    const signsIn =
      path === '/api/auth/magic-link' &&
      (body as { audience?: string } | undefined)?.audience === 'learner'
    if (!learnerRoute && !signsIn && !profileId) return null
    if (!profileId && session?.userId && learnerRoute) {
      const latest = await db.query.enrollments.findFirst({
        where: { userId: session.userId },
        orderBy: { createdAt: 'desc' },
        with: {
          course: { columns: { profileId: true } },
          class: { columns: { profileId: true } },
        },
      })
      profileId = (latest?.class ?? latest?.course)?.profileId ?? null
    }
    const profile = profileId
      ? await db.query.profiles.findFirst({
          where: { id: profileId },
          columns: { id: true, siteSlug: true },
        })
      : await anySite()
    if (!profile?.siteSlug) return null
    if (session?.audience === 'learner' && session.profileId !== profile.id)
      await db
        .update(s.sessions)
        .set({ profileId: profile.id })
        .where(eq(s.sessions.id, session.id))
    return profile.siteSlug
  }

  /**
   * The lock that an edit of a course needs (ADR 022), held for one request, so that a test that is
   * not about locks reads as before. Someone else's lock is left alone, and the request is refused.
   */
  async function lockFor(method: string, path: string, token?: string) {
    const release = async () => {}
    const none: { token: string | null; release: () => Promise<void> } = { token: null, release }
    const [, kind, id = '', rest = ''] =
      /^\/api\/teach\/profiles\/[^/]+\/(courses|lessons|artefacts)\/([^/]+)(\/.*)?$/.exec(path) ??
      []
    if (!token || method === 'GET' || UUID_IN.exec(id)?.[0] !== id) return none
    if (
      kind === 'courses' &&
      !(method === 'PATCH' || /^\/(price|lessons|prerequisites)/.test(rest))
    )
      return none
    const artefact =
      kind === 'artefacts' ? await db.query.artefacts.findFirst({ where: { id } }) : undefined
    const lessonId = kind === 'lessons' ? id : artefact?.lessonId
    const lesson = lessonId
      ? await db.query.lessons.findFirst({ where: { id: lessonId } })
      : undefined
    const courseId = kind === 'courses' ? id : lesson?.courseId
    const course = courseId
      ? await db.query.courses.findFirst({ where: { id: courseId } })
      : undefined
    const session = await db.query.sessions.findFirst({ where: { tokenHash: hash(token) } })
    if (!session?.userId || !course) return none
    const held =
      (await db.query.courseDraftLocks.findFirst({ where: { courseId: course.id } })) ?? null
    if (draftLockIsActive(held, clock))
      return held.userId === session.userId ? { token: held.token, release } : none
    const lock = {
      userId: session.userId,
      token: crypto.randomUUID() as string,
      acquiredAt: clock,
      renewedAt: clock,
    }
    await db
      .insert(s.courseDraftLocks)
      .values({ courseId: course.id, ...lock })
      .onConflictDoUpdate({ target: s.courseDraftLocks.courseId, set: lock })
    return {
      token: lock.token,
      release: async () => {
        await db.delete(s.courseDraftLocks).where(eq(s.courseDraftLocks.token, lock.token))
      },
    }
  }

  // biome-ignore lint/suspicious/noExplicitAny: test helper returns loosely typed JSON on purpose
  async function api<T = any>(
    method: string,
    path: string,
    options: {
      body?: unknown
      token?: string
      headers?: Record<string, string>
      /**
       * The course site the request comes from, by its address; null sends none. Left out, a
       * learner request is sent from the site of the profile it is about (`rightSite`), so a
       * test that is not about sites reads as before. A test of what a site shows names one.
       */
      site?: string | null
      /**
       * The token of the course's draft lock; null sends none. Left out, an edit of a course takes
       * the lock for itself (`lockFor`).
       */
      lock?: string | null
    } = {},
  ): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = { ...options.headers }
    const lock =
      options.lock === undefined
        ? await lockFor(method, path, options.token)
        : { token: options.lock, release: async () => {} }
    if (lock.token) headers[DRAFT_LOCK_HEADER] = lock.token
    const site =
      options.site === undefined
        ? await rightSite(method, path, options.body, options.token)
        : options.site
    if (site) headers[SITE_HEADER] = site
    if (options.body !== undefined) headers['content-type'] = 'application/json'
    if (options.token) headers.authorization = `Bearer ${options.token}`
    const res = await app.request(path, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
    await lock.release()
    const text = await res.text()
    let body: unknown = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = text
    }
    return { status: res.status, body: body as T, res }
  }

  /**
   * Signs in by code. `opts` is the device's language, sent as the learner app sends it, and the
   * course site to sign in on, by its address.
   */
  async function signIn(
    email: string,
    audience: 'learner' | 'teach' | 'support' = 'learner',
    opts: { locale?: Locale; localeChosen?: boolean; site?: string } = {},
  ) {
    const requested = await api('POST', '/api/auth/magic-link', {
      body: { email, audience, locale: opts.locale },
      site: opts.site,
    })
    if (requested.status !== 200)
      throw new Error(`magic link request failed: ${JSON.stringify(requested.body)}`)
    const code = requested.body.dev.code as string
    const verified = await api('POST', '/api/auth/verify', {
      body: { email, code, locale: opts.locale, localeChosen: opts.localeChosen },
      site: opts.site,
    })
    return {
      status: verified.status,
      body: verified.body,
      token: verified.body?.token as string | undefined,
    }
  }

  async function ensureUser(email: string, name?: string) {
    const existing = await db.query.users.findFirst({ where: { email } })
    if (existing) return existing
    const [created] = await db
      .insert(s.users)
      .values({ email, name: name ?? null })
      .returning()
    if (!created) throw new Error('failed to create user')
    return created
  }

  async function grantRole(email: string, role: 'support_agent' | 'super_admin') {
    const user = await ensureUser(email)
    await db.insert(s.userRoles).values({ userId: user.id, role }).onConflictDoNothing()
    return user
  }

  /**
   * Gives a profile an active payout account on the fake Stripe, with charges enabled: the state
   * a profile reaches after onboarding. Returns the payout account row.
   */
  async function makePayable(profileId: string) {
    const profile = await db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true },
    })
    if (!profile) throw new Error(`no profile ${profileId}`)
    const [account] = await db
      .insert(s.payoutAccounts)
      .values({ profileId, businessType: profile.legalEntityId ? 'company' : 'individual' })
      .returning()
    if (!account) throw new Error('failed to create payout account')
    const { accountId } = await payments.createConnectedAccount({
      businessType: account.businessType,
      profileId,
      payoutAccountId: account.id,
      email: profile.owner.email,
      displayName: profile.displayName,
    })
    payments.enableAccount(accountId)
    const [active] = await db
      .update(s.payoutAccounts)
      .set({
        stripeAccountId: accountId,
        status: 'active',
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: true,
        activatedAt: clock,
      })
      .where(eq(s.payoutAccounts.id, account.id))
      .returning()
    if (!active) throw new Error('failed to activate payout account')
    return active
  }

  /**
   * An organisation owned by `email`, written straight to the database, on the default plan. It is
   * open unless told otherwise; the closed states are what Support's review left before ADR 017.
   * `company` gives it a registered company, and `payable` an active payout account.
   */
  async function createProfile(
    email: string,
    options: {
      displayName?: string
      company?: boolean
      status?: 'applied' | 'approved' | 'rejected'
      payable?: boolean
      /** The course site's address; made up when left out, and none before approval. */
      siteSlug?: string
      /** False leaves the owner still to accept the organisation terms (ADR 024). */
      terms?: boolean
    } = {},
  ) {
    const user = await ensureUser(email)
    const status = options.status ?? 'approved'
    const displayName = options.displayName ?? 'Test Teacher'
    let legalEntityId: string | null = null
    if (options.company) {
      const [entity] = await db
        .insert(s.legalEntities)
        .values({
          uen: `2019${String(++companyCounter).padStart(5, '0')}K`,
          legalName: `${displayName} Pte. Ltd.`,
          entityType: 'private_limited',
          checkStatus: status === 'rejected' ? 'rejected' : 'pending',
        })
        .returning()
      if (!entity) throw new Error('failed to create legal entity')
      legalEntityId = entity.id
    }
    const [profile] = await db
      .insert(s.profiles)
      .values({
        ownerUserId: user.id,
        displayName,
        legalEntityId,
        siteSlug:
          options.siteSlug ?? (status === 'approved' ? `fixture-site-${++siteCounter}` : null),
        status,
      })
      .returning()
    if (!profile) throw new Error('failed to create profile')
    const founder = await db.query.plans.findFirst({ where: { isDefault: true } })
    if (!founder) throw new Error('no default plan')
    await db
      .insert(s.subscriptions)
      .values({ profileId: profile.id, planId: founder.id, startedAt: clock })
    if (options.terms !== false) {
      await new TermsService(deps).record(db, profile.id, user.id, { locale: 'en' })
    }
    const payoutAccount = options.payable ? await makePayable(profile.id) : null
    return { user, profile, payoutAccount }
  }

  /**
   * Makes `email` a member of a profile, written straight to the database. Without `access` they have
   * every course, and an admin every class, as the members from before ADR 029 do.
   */
  async function addMember(
    profileId: string,
    email: string,
    role: MembershipRole,
    access?: { courseIds?: string[]; classIds?: string[] },
  ) {
    const user = await ensureUser(email)
    const userId = user.id
    const all = access === undefined
    await db
      .insert(s.profileMemberships)
      .values({ profileId, userId, role, allCourses: all, allClasses: all && role === 'admin' })
    for (const courseId of access?.courseIds ?? []) {
      const course = await db.query.courses.findFirst({ where: { id: courseId } })
      if (!course) throw new Error('no such course')
      const { versionGroupId } = course
      await db.insert(s.memberCourses).values({ profileId, userId, versionGroupId })
    }
    for (const classId of access?.classIds ?? [])
      await db.insert(s.memberClasses).values({ profileId, userId, classId })
    return user
  }

  /** An active enrolment for `email` in a course, written straight to the database. */
  async function enrol(email: string, courseId: string) {
    const user = await ensureUser(email)
    const [enrollment] = await db
      .insert(s.enrollments)
      .values({ userId: user.id, courseId, status: 'active', enrolledAt: clock })
      .returning()
    if (!enrollment) throw new Error('failed to enrol')
    return enrollment
  }

  let siteCounter = 0
  let courseCounter = 0
  let companyCounter = 0
  let videoCounter = 0
  let documentCounter = 0

  /**
   * A ready Mux video of the profile, with no item, written straight to the database. Returns its
   * media ID.
   */
  async function createVideoMedia(
    profileId: string,
    { seconds = 60, previewFetches = 0 }: { seconds?: number; previewFetches?: number } = {},
  ) {
    const n = ++videoCounter
    const [media] = await db
      .insert(s.mediaAssets)
      .values({
        profileId,
        kind: 'video',
        provider: 'mux',
        status: 'ready',
        playbackId: `pb_fixture_${n}`,
        durationSeconds: seconds,
        previewFetches,
        filename: `fixture-video-${n}.mp4`,
        mimeType: 'video/mp4',
      })
      .returning()
    if (!media) throw new Error('failed to create video media')
    return media.id
  }

  /**
   * A PDF of the profile, written straight to the test storage and the database: by default ready,
   * with the bytes `%PDF-1.4` and a line feed. Returns its media ID.
   */
  async function createDocumentMedia(
    profileId: string,
    options: { bytes?: Uint8Array; status?: 'pending' | 'ready'; filename?: string } = {},
  ): Promise<string> {
    const n = ++documentCounter
    const key = `document/fixture/${n}.pdf`
    const bytes = options.bytes ?? new TextEncoder().encode('%PDF-1.4\n')
    await storage.put(key, bytes, 'application/pdf')
    const [media] = await db
      .insert(s.mediaAssets)
      .values({
        profileId,
        kind: 'document',
        provider: 'local',
        status: options.status ?? 'ready',
        storageKey: key,
        filename: options.filename ?? `fixture-${n}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: bytes.byteLength,
      })
      .returning()
    if (!media) throw new Error('failed to create document media')
    return media.id
  }

  /**
   * A course with two lessons, a text artefact in the first and a quiz in the second, written
   * straight to the database. Enough content for every builder route to have something to act on.
   *
   * `videos: 1` adds a video item to the first lesson, and `videos: 2` one to the second lesson
   * too, each after the item already there, with its own ready Mux video of `videoSeconds`.
   */
  async function createCourse(
    profileId: string,
    options: {
      title?: string
      status?: 'draft' | 'live' | 'archived'
      priceCents?: number
      videos?: 0 | 1 | 2
      videoSeconds?: number
    } = {},
  ) {
    const status = options.status ?? 'draft'
    const title = options.title ?? 'Fixture course'
    const [course] = await db
      .insert(s.courses)
      .values({
        profileId,
        title,
        slug: `fixture-course-${++courseCounter}-${Math.random().toString(36).slice(2, 8)}`,
        category: 'craft-making',
        status,
        priceCents: options.priceCents ?? 5000,
        ...(status === 'draft' ? {} : { publishedAt: clock }),
      })
      .returning()
    if (!course) throw new Error('failed to create course')
    const [lessonA, lessonB] = await db
      .insert(s.lessons)
      .values([
        { courseId: course.id, title: 'First lesson', position: 0 },
        { courseId: course.id, title: 'Second lesson', position: 1 },
      ])
      .returning()
    if (!lessonA || !lessonB) throw new Error('failed to create lessons')
    const [text] = await db
      .insert(s.artefacts)
      .values({
        lessonId: lessonA.id,
        type: 'text',
        title: 'Read this',
        position: 0,
        contentJson: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Some words.' }] }],
        },
      })
      .returning()
    const [quizArtefact] = await db
      .insert(s.artefacts)
      .values({ lessonId: lessonB.id, type: 'quiz', title: 'Check yourself', position: 0 })
      .returning()
    if (!text || !quizArtefact) throw new Error('failed to create artefacts')
    const [quiz] = await db
      .insert(s.quizzes)
      .values({ artefactId: quizArtefact.id, questionsJson: [] })
      .returning()
    if (!quiz) throw new Error('failed to create quiz')
    const videos: Array<{ artefactId: string; mediaId: string }> = []
    for (const [index, lessonId] of [lessonA.id, lessonB.id]
      .slice(0, options.videos ?? 0)
      .entries()) {
      const mediaId = await createVideoMedia(profileId, { seconds: options.videoSeconds ?? 60 })
      const [item] = await db
        .insert(s.artefacts)
        .values({
          lessonId,
          type: 'video',
          title: `Fixture video ${index + 1}`,
          position: 1,
          mediaAssetId: mediaId,
          durationSeconds: options.videoSeconds ?? 60,
        })
        .returning()
      if (!item) throw new Error('failed to create video item')
      videos.push({ artefactId: item.id, mediaId })
    }
    return {
      videos,
      courseId: course.id,
      slug: course.slug,
      lessonA: lessonA.id,
      lessonB: lessonB.id,
      textArtefactId: text.id,
      quizArtefactId: quizArtefact.id,
      quizId: quiz.id,
    }
  }

  /** Gives a fixture course what its checklist still asks for, so that its teacher can publish it. */
  async function makePublishable(course: { courseId: string; quizId: string }) {
    const row = await db.query.courses.findFirst({ where: { id: course.courseId } })
    if (!row) throw new Error('no such course')
    const [cover] = await db
      .insert(s.mediaAssets)
      .values({
        profileId: row.profileId,
        kind: 'image',
        provider: 'local',
        status: 'ready',
        storageKey: `public/fixture-cover-${row.id}.png`,
        filename: 'cover.png',
        mimeType: 'image/png',
      })
      .returning()
    await db
      .update(s.courses)
      .set({
        summary: 'A fixture course that is ready to go on its course site.',
        descriptionJson: {
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'What you will learn.' }] },
          ],
        },
        thumbnailMediaId: cover?.id,
      })
      .where(eq(s.courses.id, row.id))
    await db
      .update(s.quizzes)
      .set({
        questionsJson: [
          {
            id: 'q1',
            prompt: 'Ready?',
            options: [
              { id: 'a', text: 'Yes', correct: true },
              { id: 'b', text: 'No', correct: false },
            ],
          },
        ],
      })
      .where(eq(s.quizzes.id, course.quizId))
  }

  let classCounter = 0

  /**
   * A class of the profile, written straight to the database: published, in person, with its
   * venue position set and one block open at the test clock, taught by the profile's owner,
   * unless told otherwise. Each block is given as offsets in milliseconds from the test clock.
   * Returns the class and block IDs, blocks in order.
   *
   * It is linked to `courseId` and costs what that course does, unless told otherwise; with null it
   * stands alone. Unless `plan: false`, the first live lesson of a linked course goes in its first
   * block.
   */
  async function createClass(
    profileId: string,
    courseId: string | null,
    options: {
      name?: string
      priceCents?: number
      status?: 'draft' | 'published'
      delivery?: 'in_person' | 'remote'
      instructorUserId?: string
      venueAddress?: string | null
      /** Null leaves the venue position unset. */
      venue?: { lat: number; lng: number; accuracyM: number; radiusM?: number } | null
      blocks?: { startMs: number; endMs: number }[]
      seats?: number
      /** Plans the course's first live lesson in the first block; default true. */
      plan?: boolean
    } = {},
  ) {
    const profile = await db.query.profiles.findFirst({ where: { id: profileId } })
    if (!profile) throw new Error(`no profile ${profileId}`)
    const course = courseId
      ? await db.query.courses.findFirst({ where: { id: courseId } })
      : undefined
    const delivery = options.delivery ?? 'in_person'
    const status = options.status ?? 'published'
    const venue =
      options.venue === undefined
        ? delivery === 'in_person'
          ? { lat: 1.29, lng: 103.85, accuracyM: 10 }
          : null
        : options.venue
    const [row] = await db
      .insert(s.classes)
      .values({
        profileId,
        name: options.name ?? `Fixture class ${++classCounter}`,
        category: course?.category ?? 'design',
        priceCents: options.priceCents ?? course?.priceCents ?? 5000,
        delivery,
        venueAddress:
          options.venueAddress === undefined
            ? delivery === 'in_person'
              ? '1 Fixture Road'
              : null
            : options.venueAddress,
        ...(venue
          ? {
              venueLat: venue.lat,
              venueLng: venue.lng,
              venueAccuracyM: venue.accuracyM,
              venueRadiusM: venue.radiusM ?? 200,
              venueSetAt: clock,
            }
          : {}),
        instructorUserId: options.instructorUserId ?? profile.ownerUserId,
        seats: options.seats ?? 20,
        status,
        publishedAt: status === 'published' ? clock : null,
      })
      .returning()
    if (!row) throw new Error('failed to create class')
    if (courseId) await db.insert(s.classCourses).values({ classId: row.id, courseId })
    const spans = options.blocks ?? [{ startMs: -30 * 60_000, endMs: 3 * 60 * 60_000 }]
    const blocks = spans.length
      ? await db
          .insert(s.classBlocks)
          .values(
            spans.map((span, position) => ({
              classId: row.id,
              position,
              startsAt: new Date(clock.getTime() + span.startMs),
              endsAt: new Date(clock.getTime() + span.endMs),
              codeSecret: newBlockSecret(),
            })),
          )
          .returning()
      : []
    const blockIds = blocks.sort((a, b) => a.position - b.position).map((b) => b.id)
    const firstBlock = blockIds[0]
    if (options.plan !== false && firstBlock && courseId) {
      const [first] = await db
        .select({ id: s.liveLessons.id })
        .from(s.liveLessons)
        .where(eq(s.liveLessons.courseId, courseId))
        .orderBy(asc(s.liveLessons.position), asc(s.liveLessons.createdAt))
        .limit(1)
      if (first?.id) {
        await db.insert(s.classPlanLessons).values({
          classId: row.id,
          lessonId: first.id,
          blockId: firstBlock,
          createdBy: profile.ownerUserId,
          createdAt: clock,
          updatedAt: clock,
        })
      }
    }
    return { classId: row.id, blockIds, blockId: blockIds[0] as string }
  }

  /** The owner of the class's profile, who the fixtures below record as the writer. */
  async function classOwner(classId: string): Promise<string> {
    const found = await db.query.classes.findFirst({
      where: { id: classId },
      columns: { id: true },
      with: { profile: { columns: { ownerUserId: true } } },
    })
    if (!found) throw new Error(`no class ${classId}`)
    return found.profile.ownerUserId
  }

  /**
   * Plan rows, written straight to the database. A lesson that already has a row in the class (the
   * default row of `createClass` included) is moved to the given set; a lesson not listed keeps
   * its row. So a fixture that needs a lesson left out of the plan makes its class with
   * `plan: false`. An empty list writes nothing.
   */
  async function planLessons(
    classId: string,
    rows: { lessonId: string; blockId: string | null }[],
  ): Promise<void> {
    if (rows.length === 0) return
    const createdBy = await classOwner(classId)
    for (const row of rows) {
      await db
        .insert(s.classPlanLessons)
        .values({
          classId,
          lessonId: row.lessonId,
          blockId: row.blockId,
          createdBy,
          createdAt: clock,
          updatedAt: clock,
        })
        .onConflictDoUpdate({
          target: [s.classPlanLessons.classId, s.classPlanLessons.lessonId],
          set: { blockId: row.blockId, updatedAt: clock },
        })
    }
  }

  /** A file on a class, last in its set, written straight to the database. Returns its ID. */
  async function classFile(
    classId: string,
    blockId: string | null,
    mediaAssetId: string,
    title = 'Fixture file',
  ): Promise<string> {
    const createdBy = await classOwner(classId)
    const inSet = await db
      .select({ position: s.classFiles.position })
      .from(s.classFiles)
      .where(
        and(
          eq(s.classFiles.classId, classId),
          blockId === null ? isNull(s.classFiles.blockId) : eq(s.classFiles.blockId, blockId),
        ),
      )
    const position = inSet.length ? Math.max(...inSet.map((f) => f.position)) + 1 : 0
    const [file] = await db
      .insert(s.classFiles)
      .values({
        classId,
        blockId,
        mediaAssetId,
        title,
        position,
        createdBy,
        createdAt: clock,
        updatedAt: clock,
      })
      .returning()
    if (!file) throw new Error('failed to add the class file')
    return file.id
  }

  /** A remote class's joining details, written straight to the database. */
  async function joiningDetails(
    classId: string,
    url: string,
    note: string | null = null,
  ): Promise<void> {
    const updatedBy = await classOwner(classId)
    await db
      .insert(s.classJoiningDetails)
      .values({ classId, url, note, updatedAt: clock, updatedBy })
  }

  /** An active class enrollment for `email` in a class, written straight to the database. */
  async function enrolInClass(email: string, classId: string) {
    const user = await ensureUser(email)
    const found = await db.query.classes.findFirst({ where: { id: classId } })
    if (!found) throw new Error(`no class ${classId}`)
    const [enrollment] = await db
      .insert(s.enrollments)
      .values({
        userId: user.id,
        classId,
        status: 'active',
        enrolledAt: clock,
      })
      .returning()
    if (!enrollment) throw new Error('failed to enrol in the class')
    return enrollment
  }

  /**
   * Opts a profile in to class sales as its owner would, through the service: the account is
   * switched to manual payouts on the fake Stripe and the opening amounts are written. A profile
   * with no payout account is first made payable.
   */
  async function optIn(profileId: string) {
    const profile = await db.query.profiles.findFirst({
      where: { id: profileId },
      with: { payoutAccount: true },
    })
    if (!profile) throw new Error(`no profile ${profileId}`)
    if (!profile.payoutAccount) await makePayable(profileId)
    const status = await new ClassSalesService(deps).start({
      role: 'owner',
      profileId,
      userId: profile.ownerUserId,
      profileStatus: profile.status,
      access: EVERYTHING,
    })
    if (status.payoutMode !== 'manual') throw new Error(`opting in left ${status.payoutMode}`)
    return status
  }

  /** One session per learner for `buySeat`: sign-in codes are limited per address. */
  const seatTokens = new Map<string, string>()
  async function learnerToken(email: string) {
    const known = seatTokens.get(email)
    if (known) return known
    const { token } = await signIn(email)
    if (!token) throw new Error(`could not sign in ${email}`)
    seatTokens.set(email, token)
    return token
  }

  /**
   * Starts a class checkout for `email` and pays it through the fake provider, delivering Stripe's
   * webhook. `pay: false` stops after the reservation. Returns the session, the enrollment and,
   * once paid, the payment.
   */
  async function buySeat(
    email: string,
    classId: string,
    options: {
      promoCode?: string
      locale?: Locale
      method?: 'card' | 'paynow'
      pay?: boolean
      /** Stripe's time for the payment. */
      paidAt?: Date
      /** Stripe's fee on the charge, as fulfilment reads it; null leaves it to be filled later. */
      stripeFeeCents?: number | null
    } = {},
  ) {
    const token = await learnerToken(email)
    const started = await api('POST', `/api/checkout/classes/${classId}`, {
      token,
      body: {
        termsVersion: REFUND_TERMS_VERSION,
        ...(options.promoCode ? { promoCode: options.promoCode } : {}),
        ...(options.locale ? { locale: options.locale } : {}),
      },
    })
    if (started.status !== 200 || started.body.kind !== 'redirect')
      throw new Error(`class checkout failed: ${started.status} ${JSON.stringify(started.body)}`)
    const sessionId = started.body.sessionId as string
    const user = await ensureUser(email)
    const enrollment = await db.query.enrollments.findFirst({ where: { userId: user.id, classId } })
    if (!enrollment) throw new Error('class checkout left no enrollment')
    if (options.pay === false)
      return { token, sessionId, enrollmentId: enrollment.id, payment: null }
    if (options.stripeFeeCents !== undefined)
      payments.setStripeFee(sessionId, options.stripeFeeCents)
    const event = payments.completeCheckout(sessionId, options.method ?? 'card', options.paidAt)
    const hook = await stripeWebhook(event)
    if (hook.status !== 200) throw new Error(`webhook failed: ${JSON.stringify(hook.body)}`)
    const payment = await db.query.payments.findFirst({
      where: { stripeCheckoutSessionId: sessionId },
    })
    return { token, sessionId, enrollmentId: enrollment.id, payment: payment ?? null }
  }

  /** The code a block shows at `at` (default: the test clock): the typed one, or the link's. */
  async function validCodeFor(blockId: string, at?: Date, kind: 'typed' | 'link' = 'typed') {
    const block = await db.query.classBlocks.findFirst({ where: { id: blockId } })
    if (!block) throw new Error(`no block ${blockId}`)
    return codesFor(block.codeSecret, codePeriod(at ?? clock))[kind]
  }

  /** Delivers an event to the Stripe webhook route, signed the way the fake provider accepts. */
  async function stripeWebhook(event: PaymentsWebhookEvent) {
    const res = await app.request('/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': 'fake-valid' },
      body: JSON.stringify(event),
    })
    const text = await res.text()
    let body: unknown = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = text
    }
    // biome-ignore lint/suspicious/noExplicitAny: test helper returns loosely typed JSON on purpose
    return { status: res.status, body: body as any }
  }

  return {
    app,
    db,
    client,
    mailer,
    storage,
    video,
    payments,
    deps,
    api,
    signIn,
    ensureUser,
    grantRole,
    createProfile,
    makePublishable,
    createCourse,
    createVideoMedia,
    createDocumentMedia,
    addMember,
    enrol,
    createClass,
    planLessons,
    classFile,
    joiningDetails,
    enrolInClass,
    validCodeFor,
    makePayable,
    optIn,
    buySeat,
    learnerToken,
    /** Where a profile's learners are sent, as emails and checkout build it. */
    siteOf: async (profileId: string) => {
      const found = await db.query.profiles.findFirst({ where: { id: profileId } })
      if (!found?.siteSlug) throw new Error(`no site for ${profileId}`)
      return siteUrl(env.LEARNER_URL, found.siteSlug)
    },
    stripeWebhook,
    now: () => clock,
    setClock: (date: Date) => {
      clock = date
    },
    advanceClock: (ms: number) => {
      clock = new Date(clock.getTime() + ms)
    },
    close: () => client.close(),
  }
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>
