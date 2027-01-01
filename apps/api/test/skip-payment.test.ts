import { REFUND_TERMS_VERSION } from '@elevate/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadEnv } from '../src/env'
import { skipsPayment } from '../src/lib/payout'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * Enrolling without a payment on a development machine where Stripe is not connected
 * (`skipsPayment` in `src/lib/payout.ts`), and that nothing else can reach it.
 */
const DAY = 86_400_000
const DEVELOPMENT = { NODE_ENV: 'development', DEV_ENDPOINTS_ENABLED: 'true', LOG_LEVEL: 'silent' }

async function shop(t: TestApp, payable: boolean) {
  const { profile } = await t.createProfile(`owner-${payable}@example.com`, { payable })
  const course = await t.createCourse(profile.id, {
    status: 'live',
    priceCents: 50_000,
    title: `Course ${payable}`,
  })
  const { classId } = await t.createClass(profile.id, course.courseId, {
    blocks: [{ startMs: 14 * DAY, endMs: 14 * DAY + 3_600_000 }],
  })
  return { ...course, classId, profileId: profile.id }
}
const quote = (t: TestApp, courseId: string, token: string, promoCode?: string) =>
  t.api('POST', '/api/checkout/quote', { token, body: { courseId, promoCode } })
const buy = (t: TestApp, courseId: string, token: string) =>
  t.api('POST', `/api/checkout/courses/${courseId}`, { token, body: {} })
const book = (t: TestApp, classId: string, token: string) =>
  t.api('POST', `/api/checkout/classes/${classId}`, {
    token,
    body: { termsVersion: REFUND_TERMS_VERSION },
  })

describe('on a development machine', () => {
  let t: TestApp
  beforeAll(async () => {
    t = await createTestApp(DEVELOPMENT)
  })
  afterAll(() => t.close())

  it('enrols in a paid course of a teacher Stripe cannot pay, with no payment', async () => {
    const { courseId, slug } = await shop(t, false)
    const token = await t.learnerToken('course@example.com')
    expect((await quote(t, courseId, token)).body).toMatchObject({
      paymentSkipped: true,
      quote: { amountCents: 50_000, isFree: false },
    })
    const bought = await buy(t, courseId, token)
    expect(bought.status, JSON.stringify(bought.body)).toBe(200)
    expect(bought.body.kind).toBe('enrolled')
    const learning = await t.api('GET', '/api/me/enrollments', { token })
    expect(learning.body.items).toMatchObject([
      { id: bought.body.enrollmentId, status: 'active', course: { slug } },
    ])
    expect(await t.db.query.payments.findMany()).toEqual([])
    expect(t.payments.sessions.size).toBe(0)
    expect((await buy(t, courseId, token)).body.error.code).toBe('already_enrolled')
  })

  it('gives a class seat the same way, and still counts seats', async () => {
    const { profile } = await t.createProfile('class-owner@example.com')
    const course = await t.createCourse(profile.id, { status: 'live', priceCents: 50_000 })
    const { classId } = await t.createClass(profile.id, course.courseId, {
      seats: 1,
      blocks: [{ startMs: 14 * DAY, endMs: 14 * DAY + 3_600_000 }],
    })
    const token = await t.learnerToken('seat@example.com')
    const page = await t.api('GET', `/api/checkout/classes/${classId}`, { token })
    expect(page.body).toMatchObject({ quote: { paymentSkipped: true }, class: { seatsLeft: 1 } })
    const booked = await book(t, classId, token)
    expect(booked.body.kind, JSON.stringify(booked.body)).toBe('enrolled')
    const seat = await t.api('GET', `/api/me/classes/${booked.body.enrollmentId}`, { token })
    expect(seat.status).toBe(200)
    expect((await book(t, classId, token)).body.error.code).toBe('already_in_class')
    const late = await t.learnerToken('late@example.com')
    expect((await book(t, classId, late)).body.error.code).toBe('class_full')
    expect(await t.db.query.payments.findMany()).toEqual([])
    const withdrawn = await t.api('POST', `/api/me/classes/${booked.body.enrollmentId}/withdraw`, {
      token,
      body: {},
    })
    expect(withdrawn.body.error.code).toBe('seat_has_no_payment')
  })

  it('still sends a learner to Stripe for a teacher Stripe can pay', async () => {
    const { courseId, classId, profileId } = await shop(t, true)
    const token = await t.learnerToken('paying@example.com')
    expect((await quote(t, courseId, token)).body.paymentSkipped).toBe(false)
    expect((await buy(t, courseId, token)).body.kind).toBe('redirect')
    // Not opted in to class sales: the class is refused as ever
    expect((await book(t, classId, token)).body.error.details.reason).toBe('profile_not_opted_in')
    await t.optIn(profileId)
    expect((await book(t, classId, token)).body.kind).toBe('redirect')
  })
})

describe('anywhere else', () => {
  const base = { DATABASE_URL: 'x', SESSION_SECRET: 'test-secret-test-secret' }

  it.each([
    ['a deployed server', { NODE_ENV: 'production', DEV_ENDPOINTS_ENABLED: 'true' }],
    ['a server without the dev endpoints', { ...DEVELOPMENT, DEV_ENDPOINTS_ENABLED: 'false' }],
  ])('refuses the course and the class on %s', async (_name, env) => {
    // Signing in reads the code from the dev answer, so the setting is applied after it
    const t = await createTestApp(DEVELOPMENT)
    try {
      const { courseId, classId } = await shop(t, false)
      const token = await t.learnerToken('learner@example.com')
      expect((await quote(t, courseId, token)).body.paymentSkipped).toBe(true)
      t.deps.env.skipUnconnectedPayments = loadEnv({ ...base, ...env }).skipUnconnectedPayments
      expect((await quote(t, courseId, token)).body.paymentSkipped).toBe(false)
      expect((await buy(t, courseId, token)).body.error.code).toBe('teacher_not_payable')
      expect((await book(t, classId, token)).body.error.code).toBe('class_not_on_sale')
      expect(await t.db.query.enrollments.findMany({ where: { status: 'active' } })).toEqual([])
    } finally {
      await t.close()
    }
  })

  it('needs both settings, whatever Stripe says', () => {
    const unconfigured = { driver: 'unconfigured' } as Parameters<
      typeof skipsPayment
    >[0]['payments']
    const skips = (env: Record<string, string>) =>
      skipsPayment({ env: loadEnv({ ...base, ...env }), payments: unconfigured }, null)
    expect(skips(DEVELOPMENT)).toBe(true)
    expect(skips({})).toBe(false)
    expect(skips({ NODE_ENV: 'development' })).toBe(false)
    expect(skips({ NODE_ENV: 'test', DEV_ENDPOINTS_ENABLED: 'true' })).toBe(false)
    expect(skips({ NODE_ENV: 'production', DEV_ENDPOINTS_ENABLED: 'true' })).toBe(false)
  })
})
