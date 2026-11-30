import { DISPUTE_WINDOW_MS } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Logger } from '../src/lib/logger'
import {
  ClassCertificatesService,
  classCertificatesRunLock,
} from '../src/services/class-certificates.service'
import { advisoryRunLock, ReleaseService } from '../src/services/release.service'
import {
  attend,
  type CertificateClass,
  type CertificateLearner,
  certificateClass,
  certificateEmails,
  certificateLearner,
  completeAll,
  earn,
  recordingLogger,
} from './helpers/class-certificates'
import { cancelClass, refundSeat } from './helpers/class-learning'
import { attendance, DAY, HOUR, MINUTE } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The certificates task (docs/designs/scheduled-classes-materials.md, "Progress, completion and
 * the certificate"; D16, S22, S29, S45): `run`, `candidates`, the lock, the log lines the alarm
 * reads, and the dev-only route that runs it inside the API. Each case has a fresh app.
 */
let t: TestApp

beforeEach(async () => {
  t = await createTestApp()
})
afterEach(async () => {
  await t.close()
})

type Options = ConstructorParameters<typeof ClassCertificatesService>[1]

const service = (log: Logger = t.deps.log, options: Options = {}) =>
  new ClassCertificatesService({ ...t.deps, log }, options)

/** One run at the test clock. */
const run = (log?: Logger, options?: Options) => service(log, options).run(t.now())

const rowsOf = (enrollmentId: string) =>
  t.db.query.certificates.findMany({ where: { enrollmentId } })

const enrollmentOf = (enrollmentId: string) =>
  t.db.query.enrollments.findFirst({ where: { id: enrollmentId } })

const events = (lines: { data?: Record<string, unknown> }[]) =>
  lines.map((l) => l.data?.event).filter((e) => e !== undefined)

const finishedLines = (lines: { data?: Record<string, unknown> }[]) =>
  lines.filter((l) => l.data?.event === 'class_certificates_run_finished')

/** A row issued by a `tryIssue` whose `put` (or `send`) fails once. */
async function unfinished(learner: CertificateLearner, what: 'put' | 'send'): Promise<void> {
  const spy =
    what === 'put'
      ? vi.spyOn(t.storage, 'put').mockRejectedValueOnce(new Error('storage down'))
      : vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new Error('mail down'))
  const result = await service().tryIssue(learner.enrollmentId, t.now())
  spy.mockRestore()
  expect(result).toMatchObject({ status: 'issued', unfinished: true })
}

/** Two learners who have both earned the certificate, the clock one minute past the end. */
async function twoEligible(fixture: CertificateClass) {
  const first = await certificateLearner(t, fixture)
  const second = await certificateLearner(t, fixture)
  await earn(t, first, fixture)
  await earn(t, second, fixture)
  return [first, second] as const
}

/** CUJ 6: block 0 by check-in, block 1 by an open manual mark, the lessons complete. */
async function markedByHand(fixture: CertificateClass, learner: CertificateLearner) {
  await attend(t, learner, fixture, 0)
  const mark = await attend(t, learner, fixture, 1, 'manual_mark')
  await completeAll(t, learner, fixture)
  return mark
}

const pastMark = (mark: { createdAt: Date }) =>
  new Date(mark.createdAt.getTime() + DISPUTE_WINDOW_MS + MINUTE)

describe('a run', () => {
  it('issues an eligible seat with no row', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + HOUR))
    expect(await run()).toEqual({
      status: 'finished',
      completionsRecorded: 1,
      certificatesIssued: 1,
      certificatesFinished: 0,
      failed: 0,
      capped: false,
    })
    const [row] = await rowsOf(learner.enrollmentId)
    expect(row?.pdfStorageKey).toBeTruthy()
    expect(t.storage.objects.has(row?.pdfStorageKey as string)).toBe(true)
    expect(certificateEmails(t, learner, fixture)).toHaveLength(1)
  })

  it('issues after a manual mark’s 7 days (CUJ 6)', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    const mark = await markedByHand(fixture, learner)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + HOUR))
    expect(await run()).toMatchObject({ status: 'finished', certificatesIssued: 0 })
    expect(await rowsOf(learner.enrollmentId)).toEqual([])
    t.setClock(pastMark(mark))
    expect(await run()).toMatchObject({ status: 'finished', certificatesIssued: 1 })
  })

  it('records a completion alone', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await attend(t, learner, fixture, 0)
    await completeAll(t, learner, fixture)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + MINUTE))
    expect(await run()).toMatchObject({
      status: 'finished',
      completionsRecorded: 1,
      certificatesIssued: 0,
      failed: 0,
    })
    expect((await enrollmentOf(learner.enrollmentId))?.completedAt).not.toBeNull()
  })

  it('leaves a class that ended before the look-back to the page (S22)', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + 9 * DAY))
    expect(await run()).toEqual({
      status: 'finished',
      completionsRecorded: 0,
      certificatesIssued: 0,
      certificatesFinished: 0,
      failed: 0,
      capped: false,
    })
    expect(await rowsOf(learner.enrollmentId)).toEqual([])
    expect((await enrollmentOf(learner.enrollmentId))?.completedAt).toBeNull()
  })

  it('finds a seat marked by hand late, past the look-back of the class’s end (S22)', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await attend(t, learner, fixture, 0)
    await completeAll(t, learner, fixture)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + 3 * DAY))
    const mark = await attendance(
      t,
      learner,
      fixture.classId,
      fixture.blockIds[1] as string,
      'manual_mark',
    )
    t.setClock(pastMark(mark))
    expect(t.now().getTime() - fixture.lastEndsAt.getTime()).toBeGreaterThan(8 * DAY)
    expect(await run()).toMatchObject({ status: 'finished', certificatesIssued: 1 })
  })

  it('finishes unfinished rows, whatever the seat’s state now', async () => {
    const fixture = await certificateClass(t)
    const [first, second] = await twoEligible(fixture)
    await unfinished(first, 'put')
    await unfinished(second, 'send')
    await refundSeat(t, first.enrollmentId)
    await refundSeat(t, second.enrollmentId)
    t.setClock(new Date(t.now().getTime() + 30 * DAY))
    expect(await run()).toMatchObject({
      status: 'finished',
      certificatesFinished: 2,
      certificatesIssued: 0,
      failed: 0,
    })
    for (const learner of [first, second]) {
      const [row] = await rowsOf(learner.enrollmentId)
      expect(row?.pdfStorageKey).toBeTruthy()
      expect(row?.emailedAt).not.toBeNull()
      expect(certificateEmails(t, learner, fixture)).toHaveLength(1)
    }
  })

  it('does not take a revoked row with no email', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    await unfinished(learner, 'send')
    await t.db
      .update(s.certificates)
      .set({ revokedAt: t.now() })
      .where(eq(s.certificates.enrollmentId, learner.enrollmentId))
    const { ids } = await service().candidates(t.now())
    expect(ids).not.toContain(learner.enrollmentId)
  })

  it('does not take a seat of a cancelled class', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    await cancelClass(t, fixture.classId)
    expect((await service().candidates(t.now())).ids).toEqual([])
  })

  it('does not take a refunded seat', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    await refundSeat(t, learner.enrollmentId)
    expect((await service().candidates(t.now())).ids).toEqual([])
  })

  it('counts a seat that throws and goes on to the next', async () => {
    const fixture = await certificateClass(t)
    const [first] = await twoEligible(fixture)
    const { log, lines } = recordingLogger()
    const issuer = service(log)
    const original = issuer.tryIssue.bind(issuer)
    issuer.tryIssue = (enrollmentId, now) =>
      enrollmentId === first.enrollmentId
        ? Promise.reject(new Error('this seat is broken'))
        : original(enrollmentId, now)
    expect(await issuer.run(t.now())).toMatchObject({
      status: 'finished',
      failed: 1,
      certificatesIssued: 1,
    })
    const warns = lines.filter((l) => l.level === 'warn')
    expect(warns).toHaveLength(1)
    expect(warns[0]?.data?.enrollmentId).toBe(first.enrollmentId)
    expect(finishedLines(lines)).toHaveLength(1)
  })

  it('counts an email that fails, and the next run sends it', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    const send = vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new Error('mail down'))
    expect(await run()).toMatchObject({ certificatesIssued: 1, failed: 1 })
    send.mockRestore()
    expect(await run()).toMatchObject({ certificatesFinished: 1, failed: 0 })
    expect(certificateEmails(t, learner, fixture)).toHaveLength(1)
  })

  it('stops at the cap', async () => {
    const fixture = await certificateClass(t)
    const [first, second] = await twoEligible(fixture)
    const count = async () =>
      (await rowsOf(first.enrollmentId)).length + (await rowsOf(second.enrollmentId)).length
    expect(await run(undefined, { cap: 1 })).toMatchObject({ status: 'finished', capped: true })
    expect(await count()).toBe(1)
    expect(await run(undefined, { cap: 2 })).toMatchObject({ status: 'finished', capped: false })
    expect(await count()).toBe(2)
  })

  it('takes the unfinished rows first', async () => {
    const fixture = await certificateClass(t)
    const [first, second] = await twoEligible(fixture)
    await unfinished(first, 'send')
    expect(await run(undefined, { cap: 1 })).toMatchObject({
      status: 'finished',
      certificatesFinished: 1,
      certificatesIssued: 0,
      capped: true,
    })
    expect(await rowsOf(second.enrollmentId)).toEqual([])
  })
})

describe('the lock and the log lines', () => {
  it('refuses a run while the lock is held', async () => {
    const held = await classCertificatesRunLock(t.db)()
    if (!held) throw new Error('the lock was not taken')
    const { log, lines } = recordingLogger()
    expect(await run(log)).toEqual({ status: 'locked' })
    expect(events(lines)).toEqual(['class_certificates_run_locked'])
    await held.release()
    expect(await run()).toMatchObject({ status: 'finished' })
  })

  it('keeps its lock apart from the release job’s', async () => {
    const release = await advisoryRunLock(t.db)()
    if (!release) throw new Error('the release lock was not taken')
    expect(await run()).toMatchObject({ status: 'finished' })
    await release.release()

    const held = await classCertificatesRunLock(t.db)()
    if (!held) throw new Error('the lock was not taken')
    expect(await new ReleaseService(t.deps).run(t.now())).toMatchObject({ status: 'finished' })
    await held.release()
  })

  it('writes one finished line with the five counts', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    await earn(t, learner, fixture)
    const { log, lines } = recordingLogger()
    await run(log)
    const finished = finishedLines(lines)
    expect(finished).toHaveLength(1)
    expect(Object.keys(finished[0]?.data ?? {}).sort()).toEqual(
      [
        'event',
        'completionsRecorded',
        'certificatesIssued',
        'certificatesFinished',
        'failed',
        'capped',
      ].sort(),
    )
  })

  it('writes the finished line when there is no candidate', async () => {
    const { log, lines } = recordingLogger()
    expect(await run(log)).toEqual({
      status: 'finished',
      completionsRecorded: 0,
      certificatesIssued: 0,
      certificatesFinished: 0,
      failed: 0,
      capped: false,
    })
    expect(finishedLines(lines)).toHaveLength(1)
  })

  it('rejects when the candidates cannot be read, and releases the lock', async () => {
    const { log, lines } = recordingLogger()
    const issuer = service(log)
    issuer.candidates = () => Promise.reject(new Error('database down'))
    await expect(issuer.run(t.now())).rejects.toThrow('database down')
    expect(finishedLines(lines)).toEqual([])
    expect(await run()).toMatchObject({ status: 'finished' })
  })
})

describe('POST /dev/class-certificates-run', () => {
  it('runs the task inside the API at the time given', async () => {
    const fixture = await certificateClass(t)
    const learner = await certificateLearner(t, fixture)
    const mark = await markedByHand(fixture, learner)
    t.setClock(new Date(fixture.lastEndsAt.getTime() + MINUTE))
    const res = await t.api('POST', '/api/dev/class-certificates-run', {
      body: { now: pastMark(mark).toISOString() },
    })
    expect(res.status).toBe(200)
    expect(res.body.run).toMatchObject({ status: 'finished', certificatesIssued: 1 })
    expect(
      (await t.api('POST', '/api/dev/class-certificates-run', { body: { now: 'tomorrow' } }))
        .status,
    ).toBe(400)
    expect((await t.api('POST', '/api/dev/class-certificates-run')).status).toBe(200)
  })

  it('is not there when the dev endpoints setting is off', async () => {
    const off = await createTestApp({ DEV_ENDPOINTS_ENABLED: 'false' })
    try {
      // An eligible seat, so that a run would have written a row. With the dev endpoints off a
      // sign-in answers no code, so the seat is written without one.
      const fixture = await certificateClass(off)
      const email = 'cert-learner-dev-off@example.com'
      await off.ensureUser(email, 'Grace Lim')
      const enrollment = await off.enrolInClass(email, fixture.classId)
      const learner = { email, userId: enrollment.userId, enrollmentId: enrollment.id, token: '' }
      await earn(off, learner, fixture)
      const res = await off.api('POST', '/api/dev/class-certificates-run', { body: {} })
      expect(res.status).toBe(404)
      expect(await off.db.$count(s.certificates)).toBe(0)
    } finally {
      await off.close()
    }
  })
})
