import {
  ANALYTICS_EVENTS,
  CLASS_TIME_ZONE,
  DISPUTE_WINDOW_MS,
  instantToZoned,
  type Locale,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { intlLocale, translate } from '@elevate/i18n'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classCertificateEmail } from '../src/emails/class-certificate'
import { renderCertificatePdf } from '../src/lib/certificate-pdf'
import { ClassCertificatesService } from '../src/services/class-certificates.service'
import {
  attend,
  type CertificateClass,
  type CertificateLearner,
  certificateClass,
  certificateEmails,
  certificateLearner,
  completeAll,
  earn,
} from './helpers/class-certificates'
import { cancelClass, completeLessons, refundSeat, seatPath } from './helpers/class-learning'
import { DAY, MINUTE } from './helpers/selling'
import { createTestApp, type TestApp } from './helpers/test-app'

/**
 * The class certificate (docs/designs/scheduled-classes-materials.md, "Progress, completion and
 * the certificate"; D3, D11, D12, D13; S13, S14, S15, S22, S23, S27, S28, S45): `tryIssue` and
 * `finish`, the learner certificate route, the other callers that issue (a progress write and the
 * class page), and the email. Each case has a fresh app.
 *
 * The PDF module is mocked with every export the original, and `renderCertificatePdf` a spy that
 * calls the original: a case can read a render's arguments, and every PDF is still made.
 */
vi.mock('../src/lib/certificate-pdf', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/lib/certificate-pdf')>()
  return { ...original, renderCertificatePdf: vi.fn(original.renderCertificatePdf) }
})

const render = vi.mocked(renderCertificatePdf)

let t: TestApp
let fixture: CertificateClass
let learner: CertificateLearner
let issuer: ClassCertificatesService

beforeEach(async () => {
  render.mockClear()
  t = await createTestApp()
  fixture = await certificateClass(t)
  learner = await certificateLearner(t, fixture)
  issuer = new ClassCertificatesService(t.deps)
})
afterEach(async () => {
  await t.close()
})

const route = (enrollmentId = learner.enrollmentId, token = learner.token, app = t) =>
  app.api('GET', seatPath(enrollmentId, '/certificate'), { token })

const rowsOf = (enrollmentId = learner.enrollmentId, app = t) =>
  app.db.query.certificates.findMany({ where: { enrollmentId } })

const rowOf = async (enrollmentId = learner.enrollmentId) => {
  const [row] = await rowsOf(enrollmentId)
  if (!row) throw new Error('no certificate row')
  return row
}

const emails = (who: CertificateLearner = learner, locale: Locale = 'en') =>
  certificateEmails(t, who, fixture, locale)

const issueAudits = () => t.db.query.auditLog.findMany({ where: { action: 'certificate.issue' } })

const past = (ms = MINUTE) => new Date(fixture.lastEndsAt.getTime() + ms)

/** Writes completed progress on lesson A's text artefact through the seat. */
const writeText = (who: CertificateLearner = learner) =>
  t.api('POST', seatPath(who.enrollmentId, `/artefacts/${fixture.textArtefactId}/progress`), {
    token: who.token,
    body: { status: 'completed' },
  })

/** The block as the Teach route takes it, as `class-schedule.test.ts` makes it. */
const asInput = (block: { id: string; startsAt: Date; endsAt: Date }) => {
  const from = instantToZoned(block.startsAt, CLASS_TIME_ZONE)
  const to = instantToZoned(block.endsAt, CLASS_TIME_ZONE)
  return { id: block.id, date: from.date, startTime: from.time, endTime: to.time }
}

const sessionsOf = (blocks: { startsAt: Date; endsAt: Date }[]) =>
  blocks.map((b) => ({ startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() }))

/** A row left without its email by a `tryIssue` whose send failed once. */
async function issueWithoutEmail() {
  const send = vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new Error('mail down'))
  const result = await issuer.tryIssue(learner.enrollmentId, t.now())
  send.mockRestore()
  expect(result).toMatchObject({ status: 'issued', unfinished: true })
  return result
}

describe('not earned', () => {
  async function expectNotEarned() {
    const result = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(result.status).toBe('not_earned')
    expect(await rowsOf()).toEqual([])
    expect(emails()).toEqual([])
    return result
  }

  it('waits for the class to end', async () => {
    await attend(t, learner, fixture, 0)
    await attend(t, learner, fixture, 1)
    await completeAll(t, learner, fixture)
    t.setClock(new Date(fixture.lastEndsAt.getTime() - MINUTE))
    await expectNotEarned()
  })

  it('needs every block attended', async () => {
    await attend(t, learner, fixture, 0)
    await completeAll(t, learner, fixture)
    t.setClock(past())
    await expectNotEarned()
  })

  it('waits for an open manual mark to settle', async () => {
    await attend(t, learner, fixture, 0)
    const mark = await attend(t, learner, fixture, 1, 'manual_mark')
    await completeAll(t, learner, fixture)
    t.setClock(past())
    await expectNotEarned()
    t.setClock(new Date(mark.createdAt.getTime() + DISPUTE_WINDOW_MS + MINUTE))
    const result = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(result.status).toBe('issued')
  })

  it('never counts a mark the learner disputed, even when upheld (S13)', async () => {
    await attend(t, learner, fixture, 0)
    const block1 = fixture.blocks[1] as CertificateClass['blocks'][number]
    t.setClock(new Date(block1.startsAt.getTime() + 10 * MINUTE))
    const owner = (await t.signIn(fixture.ownerEmail, 'teach')).token as string
    const classPath = `/api/teach/profiles/${fixture.profileId}/classes/${fixture.classId}`
    const marked = await t.api(
      'POST',
      `${classPath}/blocks/${block1.id}/learners/${learner.enrollmentId}/manual-mark`,
      { token: owner, body: { reasonCode: 'phone_not_working', idDocumentType: 'nric' } },
    )
    expect(marked.status).toBe(200)
    const markEvent = await t.db.query.attendanceEvents.findFirst({
      where: { enrollmentId: learner.enrollmentId, type: 'manual_mark' },
    })
    if (!markEvent) throw new Error('no manual mark')
    const disputed = await t.api('POST', `/api/me/classes/attendance/${markEvent.id}/dispute`, {
      token: learner.token,
      body: { reason: 'Not me.' },
    })
    expect(disputed.status).toBe(200)
    const disputeEvent = await t.db.query.attendanceEvents.findFirst({
      where: { enrollmentId: learner.enrollmentId, type: 'dispute' },
    })
    if (!disputeEvent) throw new Error('no dispute')
    const decided = await t.api('POST', `${classPath}/disputes/${disputeEvent.id}/decision`, {
      token: owner,
      body: { decision: 'upheld', reason: 'Seen in the room.' },
    })
    expect(decided.status).toBe(200)
    await completeAll(t, learner, fixture)
    t.setClock(past(8 * DAY))
    await expectNotEarned()
  })

  it('issues once a block the learner missed is removed (D12, CUJ 12)', async () => {
    fixture = await certificateClass(t, { days: [1, 2, 3] })
    learner = await certificateLearner(t, fixture)
    await attend(t, learner, fixture, 0)
    await attend(t, learner, fixture, 2)
    await completeAll(t, learner, fixture)
    t.setClock(past())
    await expectNotEarned()

    const owner = (await t.signIn(fixture.ownerEmail, 'teach')).token as string
    const kept = [fixture.blocks[0], fixture.blocks[2]] as CertificateClass['blocks']
    const res = await t.api(
      'PATCH',
      `/api/teach/profiles/${fixture.profileId}/classes/${fixture.classId}`,
      {
        token: owner,
        body: { blocks: kept.map(asInput), removalReason: 'The venue was closed that day' },
      },
    )
    expect(res.status).toBe(200)
    const result = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(result.status).toBe('issued')
    expect((await rowOf()).classSessions).toEqual(sessionsOf(kept))
  })

  it('needs every planned lesson complete', async () => {
    await attend(t, learner, fixture, 0)
    await attend(t, learner, fixture, 1)
    await completeLessons(t, learner.enrollmentId, [fixture.lessonA])
    t.setClock(past())
    await expectNotEarned()
  })

  it('is not earned in a cancelled class', async () => {
    await earn(t, learner, fixture)
    await cancelClass(t, fixture.classId)
    await expectNotEarned()
  })

  it('is not earned by a seat that is not active', async () => {
    await earn(t, learner, fixture)
    await refundSeat(t, learner.enrollmentId)
    await expectNotEarned()
  })
})

describe('earned', () => {
  beforeEach(async () => {
    await earn(t, learner, fixture)
  })

  it('issues the row with the class snapshot', async () => {
    const now = t.now()
    const result = await issuer.tryIssue(learner.enrollmentId, now)
    expect(result).toMatchObject({
      status: 'issued',
      completionRecorded: true,
      finished: false,
      unfinished: false,
    })
    const rows = await rowsOf()
    expect(rows).toHaveLength(1)
    const row = rows[0] as (typeof rows)[number]
    expect(row).toMatchObject({
      classId: fixture.classId,
      className: 'Saturday wheel',
      classTimeZone: 'Asia/Singapore',
      classSessions: sessionsOf(fixture.blocks),
      teacherName: 'Daniel Goh',
      learnerName: 'Grace Lim',
      courseTitle: 'Saturday wheel',
      issuedAt: now,
    })
    expect(row.pdfStorageKey).toBeTruthy()
    expect(t.storage.objects.has(row.pdfStorageKey as string)).toBe(true)
    expect(row.emailedAt).not.toBeNull()
  })

  it('writes one audit row and one analytics event', async () => {
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const audits = await issueAudits()
    expect(audits).toHaveLength(1)
    expect(audits[0]?.actorId).toBeNull()
    expect(audits[0]?.metadata).toEqual({
      enrollmentId: learner.enrollmentId,
      classId: fixture.classId,
    })
    const events = await t.db.query.analyticsEvents.findMany({
      where: { name: ANALYTICS_EVENTS.certificateIssued },
    })
    expect(events).toHaveLength(1)
    expect(events[0]?.properties).toMatchObject({ classId: fixture.classId })
  })

  it('sends one email to the learner', async () => {
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const sent = emails()
    expect(sent).toHaveLength(1)
    expect(sent[0]?.subject).toBe(
      translate('en', 'email.classCertificate.title', { className: 'Saturday wheel' }),
    )
  })

  it('sends the email in the account’s language', async () => {
    const zh = await certificateLearner(t, fixture, { locale: 'zh' })
    await earn(t, zh, fixture)
    await issuer.tryIssue(zh.enrollmentId, t.now())
    const sent = emails(zh, 'zh')
    expect(sent).toHaveLength(1)
    expect(sent[0]?.text).toContain(
      translate('zh', 'email.classCertificate.congrats', {
        name: 'Grace Lim',
        className: 'Saturday wheel',
        course: 'Wheel throwing',
        teacher: 'Daniel Goh',
      }),
    )
  })

  it('renders the PDF with the class and the verify link', async () => {
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const row = await rowOf()
    expect(render).toHaveBeenCalledTimes(1)
    const [input] = render.mock.calls[0] ?? []
    expect(input).toMatchObject({
      class: { name: 'Saturday wheel', timeZone: 'Asia/Singapore' },
      verifyUrl: `http://learner.test/c/${row.token}`,
      token: row.token,
    })
    expect(input?.class?.sessions).toHaveLength(2)
  })

  it('passes the configured fallback fonts to the renderer', async () => {
    const other = await createTestApp({ CERTIFICATE_FALLBACK_FONTS: '/fonts/one.ttf' })
    try {
      const otherFixture = await certificateClass(other)
      const chen = await certificateLearner(other, otherFixture, { name: '陈美玲' })
      await earn(other, chen, otherFixture)
      render.mockClear()
      const result = await new ClassCertificatesService(other.deps).tryIssue(
        chen.enrollmentId,
        other.now(),
      )
      expect(result.status).toBe('issued')
      const [input, options] = render.mock.calls[0] ?? []
      expect(input?.learnerName).toBe('陈美玲')
      expect(options?.fallbackFonts?.[0]).toBe('/fonts/one.ttf')
    } finally {
      await other.close()
    }
  })

  it('answers exists on a second call, and issues once', async () => {
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const again = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(again).toMatchObject({ status: 'exists', finished: false })
    expect(await rowsOf()).toHaveLength(1)
    expect(emails()).toHaveLength(1)
    expect(await issueAudits()).toHaveLength(1)
  })

  it('issues once for two calls at once', async () => {
    const results = await Promise.all([
      issuer.tryIssue(learner.enrollmentId, t.now()),
      issuer.tryIssue(learner.enrollmentId, t.now()),
    ])
    expect(results.map((r) => r.status).sort()).toEqual(['exists', 'issued'])
    expect(await rowsOf()).toHaveLength(1)
    expect(emails()).toHaveLength(1)
    expect(await issueAudits()).toHaveLength(1)
  })
})

describe('failures in finish', () => {
  beforeEach(async () => {
    await earn(t, learner, fixture)
  })

  it('answers issued when the PDF cannot be stored, and the next call finishes', async () => {
    const put = vi.spyOn(t.storage, 'put').mockRejectedValueOnce(new Error('storage down'))
    const result = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(result).toMatchObject({ status: 'issued', unfinished: true })
    expect(await rowOf()).toMatchObject({ pdfStorageKey: null, emailedAt: null })
    expect(emails()).toEqual([])

    const next = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(next).toMatchObject({ status: 'exists', finished: true, unfinished: false })
    const row = await rowOf()
    expect(t.storage.objects.has(row.pdfStorageKey as string)).toBe(true)
    expect(emails()).toHaveLength(1)
    put.mockRestore()
  })

  it('releases the email claim when the send fails, and the next call sends', async () => {
    await issueWithoutEmail()
    const row = await rowOf()
    expect(row.pdfStorageKey).toBeTruthy()
    expect(row.emailedAt).toBeNull()
    expect(emails()).toEqual([])
    await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(emails()).toHaveLength(1)
    expect((await rowOf()).emailedAt).not.toBeNull()
  })

  it('leaves a revoked row as it is', async () => {
    await issueWithoutEmail()
    await t.db
      .update(s.certificates)
      .set({ revokedAt: t.now() })
      .where(eq(s.certificates.enrollmentId, learner.enrollmentId))
    const result = await issuer.tryIssue(learner.enrollmentId, t.now())
    expect(result.finished).toBe(false)
    expect(emails()).toEqual([])
    expect((await rowOf()).emailedAt).toBeNull()
  })
})

describe('the route', () => {
  it('issues an earned certificate', async () => {
    await earn(t, learner, fixture)
    const res = await route()
    expect(res.status).toBe(200)
    const { certificate } = res.body
    expect(certificate.class).toEqual({
      name: 'Saturday wheel',
      timeZone: 'Asia/Singapore',
      sessions: sessionsOf(fixture.blocks),
    })
    expect(certificate.verifyUrl).toBe(`http://learner.test/c/${certificate.token}`)
    expect(certificate.pdfUrl).toBe(`http://api.test/api/certificates/${certificate.token}/pdf`)
    expect(await rowsOf()).toHaveLength(1)
  })

  it('answers 404 when it is not earned', async () => {
    await attend(t, learner, fixture, 0)
    await completeAll(t, learner, fixture)
    t.setClock(past())
    const res = await route()
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('not_found')
  })

  it('answers 404 for another learner, and for a self-paced enrollment', async () => {
    await earn(t, learner, fixture)
    const other = await certificateLearner(t, fixture)
    expect((await route(learner.enrollmentId, other.token)).status).toBe(404)
    const selfPaced = await t.enrol(learner.email, fixture.courseId)
    expect((await route(selfPaced.id)).status).toBe(404)
    expect(await rowsOf()).toEqual([])
  })

  it('answers 404 with CLASSES off, and writes no row', async () => {
    const off = await createTestApp({ CLASSES: 'false' })
    try {
      const offFixture = await certificateClass(off)
      const offLearner = await certificateLearner(off, offFixture)
      await earn(off, offLearner, offFixture)
      const res = await route(offLearner.enrollmentId, offLearner.token, off)
      expect(res.status).toBe(404)
      expect(await off.db.$count(s.certificates)).toBe(0)
    } finally {
      await off.close()
    }
  })

  it('still answers after a refund and a cancellation, and stays valid (D13, S27)', async () => {
    await earn(t, learner, fixture)
    await issuer.tryIssue(learner.enrollmentId, t.now())
    await refundSeat(t, learner.enrollmentId)
    await cancelClass(t, fixture.classId)
    const res = await route()
    expect(res.status).toBe(200)
    const token = res.body.certificate.token as string
    const verify = await t.api('GET', `/api/certificates/verify/${token}`)
    expect(verify.body.valid).toBe(true)
  })

  it('keeps the class as recorded at issue (D13)', async () => {
    await earn(t, learner, fixture)
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const { token } = await rowOf()
    await t.db.update(s.classes).set({ name: 'Renamed' }).where(eq(s.classes.id, fixture.classId))
    const moved = fixture.blocks[0] as CertificateClass['blocks'][number]
    await t.db
      .update(s.classBlocks)
      .set({ startsAt: new Date(moved.startsAt.getTime() + 30 * MINUTE) })
      .where(eq(s.classBlocks.id, moved.id))
    const verify = await t.api('GET', `/api/certificates/verify/${token}`)
    expect(verify.body.certificate.class).toEqual({
      name: 'Saturday wheel',
      timeZone: 'Asia/Singapore',
      sessions: sessionsOf(fixture.blocks),
    })
  })

  it('answers while storage is down, and serves the PDF once it is back', async () => {
    await earn(t, learner, fixture)
    const put = vi.spyOn(t.storage, 'put').mockRejectedValueOnce(new Error('storage down'))
    await issuer.tryIssue(learner.enrollmentId, t.now())
    expect((await rowOf()).pdfStorageKey).toBeNull()
    put.mockRejectedValue(new Error('storage down'))
    const down = await route()
    expect(down.status).toBe(200)
    const token = down.body.certificate.token as string
    expect((await t.app.request(`/api/certificates/${token}/pdf`)).status).toBe(404)

    put.mockRestore()
    expect((await route()).status).toBe(200)
    const pdf = await t.app.request(`/api/certificates/${token}/pdf`)
    expect(pdf.status).toBe(200)
    expect(pdf.headers.get('content-type')).toBe('application/pdf')
    const bytes = new Uint8Array(await pdf.arrayBuffer())
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
  })

  it('answers while the mailer is down', async () => {
    await earn(t, learner, fixture)
    await issueWithoutEmail()
    const send = vi.spyOn(t.mailer, 'send').mockRejectedValue(new Error('mail down'))
    const res = await route()
    expect(res.status).toBe(200)
    expect((await rowOf()).emailedAt).toBeNull()
    send.mockRestore()
  })

  it('reprints under a changed name and keeps the class', async () => {
    await earn(t, learner, fixture)
    await issuer.tryIssue(learner.enrollmentId, t.now())
    const before = await rowOf()
    await t.api('PATCH', '/api/me', { token: learner.token, body: { name: 'Grace Lim Mei Ling' } })
    const res = await route()
    expect(res.status).toBe(200)
    expect(res.body.certificate.learnerName).toBe('Grace Lim Mei Ling')
    expect(await rowOf()).toMatchObject({
      classId: before.classId,
      className: before.className,
      classSessions: before.classSessions,
    })
    expect(
      await t.db.query.auditLog.findMany({ where: { action: 'certificate.reprint' } }),
    ).toHaveLength(1)
    const [input] = render.mock.calls.at(-1) ?? []
    expect(input?.learnerName).toBe('Grace Lim Mei Ling')
    expect(input?.class).toEqual({
      name: 'Saturday wheel',
      timeZone: 'Asia/Singapore',
      sessions: sessionsOf(fixture.blocks),
    })
  })

  it('answers the certificate as stored when a reprint fails', async () => {
    await earn(t, learner, fixture)
    await issuer.tryIssue(learner.enrollmentId, t.now())
    await t.api('PATCH', '/api/me', { token: learner.token, body: { name: 'Grace Lim Mei Ling' } })
    const put = vi.spyOn(t.storage, 'put').mockRejectedValueOnce(new Error('storage down'))
    const res = await route()
    expect(res.status).toBe(200)
    expect(res.body.certificate.learnerName).toBe('Grace Lim')
    put.mockRestore()
  })
})

describe('the other callers', () => {
  it('issues on a progress write', async () => {
    await attend(t, learner, fixture, 0)
    await attend(t, learner, fixture, 1)
    await completeLessons(t, learner.enrollmentId, [fixture.lessonB])
    t.setClock(past())
    expect((await writeText()).status).toBe(200)
    expect(await rowsOf()).toHaveLength(1)
    expect(emails()).toHaveLength(1)
  })

  it('tries again on a later write', async () => {
    await attend(t, learner, fixture, 0)
    const mark = await attend(t, learner, fixture, 1, 'manual_mark')
    await completeLessons(t, learner.enrollmentId, [fixture.lessonB])
    t.setClock(past())
    expect((await writeText()).status).toBe(200)
    expect(await rowsOf()).toEqual([])
    t.setClock(new Date(mark.createdAt.getTime() + DISPUTE_WINDOW_MS + MINUTE))
    expect((await writeText()).status).toBe(200)
    expect(await rowsOf()).toHaveLength(1)
  })

  it('does not fail the write when the issue throws', async () => {
    await attend(t, learner, fixture, 0)
    await attend(t, learner, fixture, 1)
    await completeLessons(t, learner.enrollmentId, [fixture.lessonB])
    t.setClock(past())
    const spy = vi
      .spyOn(ClassCertificatesService.prototype, 'tryIssue')
      .mockRejectedValueOnce(new Error('down'))
    expect((await writeText()).status).toBe(200)
    expect(await rowsOf()).toEqual([])
    spy.mockRestore()
  })

  it('issues from the class page outside the task’s look-back (S22)', async () => {
    await earn(t, learner, fixture)
    t.setClock(past(20 * DAY))
    const res = await t.api('GET', seatPath(learner.enrollmentId), { token: learner.token })
    expect(res.status).toBe(200)
    expect(res.body.class.materials.certificate.issued.token).toBeTruthy()
    expect(await rowsOf()).toHaveLength(1)
  })

  it('finishes an unfinished certificate on a read of the class page (S45)', async () => {
    await earn(t, learner, fixture)
    await issueWithoutEmail()
    const row = await rowOf()
    expect(row.pdfStorageKey).toBeTruthy()
    expect(row.emailedAt).toBeNull()
    expect(emails()).toEqual([])
    const res = await t.api('GET', seatPath(learner.enrollmentId), { token: learner.token })
    expect(res.status).toBe(200)
    expect(res.body.class.materials.certificate.issued.token).toBe(row.token)
    expect(emails()).toHaveLength(1)
    expect((await rowOf()).emailedAt).not.toBeNull()
    await t.api('GET', seatPath(learner.enrollmentId), { token: learner.token })
    expect(emails()).toHaveLength(1)
  })

  it('finishes an unfinished certificate on a progress write', async () => {
    await earn(t, learner, fixture)
    await issueWithoutEmail()
    expect((await writeText()).status).toBe(200)
    expect(emails()).toHaveLength(1)
    expect((await rowOf()).emailedAt).not.toBeNull()
  })
})

describe('the email', () => {
  const ENROLLMENT = '11111111-1111-4111-8111-111111111111'
  const VERIFY = 'http://learner.test/c/0123456789ABCDEFGHJK'
  const session = (startsAt: string, endsAt: string) => ({ startsAt, endsAt })
  const twoDays = [
    session('2027-03-02T17:00:00.000Z', '2027-03-02T19:00:00.000Z'),
    session('2027-03-10T02:00:00.000Z', '2027-03-10T04:00:00.000Z'),
  ]
  const build = (
    locale: Locale,
    cls: {
      hadLessons?: boolean
      name?: string
      sessions?: { startsAt: string; endsAt: string }[]
    } = {},
  ) =>
    classCertificateEmail({
      to: 'grace@example.com',
      locale,
      learnerUrl: 'http://learner.test',
      enrollmentId: ENROLLMENT,
      learnerName: 'Grace Lim',
      teacher: 'Daniel Goh',
      hadLessons: cls.hadLessons ?? true,
      class: {
        name: cls.name ?? 'Saturday wheel',
        timeZone: 'Asia/Singapore',
        sessions: cls.sessions ?? twoDays,
      },
      verifyUrl: VERIFY,
    })
  const day = (locale: Locale, iso: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone: 'Asia/Singapore',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso))

  it.each(['en', 'zh'] as const)('words the subject and paragraphs in %s', (locale) => {
    const mail = build(locale)
    expect(mail.subject).toBe(
      translate(locale, 'email.classCertificate.title', { className: 'Saturday wheel' }),
    )
    expect(mail.text).toContain(
      translate(locale, 'email.classCertificate.congrats', {
        name: 'Grace Lim',
        className: 'Saturday wheel',
        course: 'Wheel throwing',
        teacher: 'Daniel Goh',
      }),
    )
    expect(mail.text).toContain(translate(locale, 'email.certificate.verify', { url: VERIFY }))
  })

  it.each(['en', 'zh'] as const)('gives both dates in the class’s time zone in %s', (locale) => {
    const mail = build(locale)
    const start = day(locale, '2027-03-02T17:00:00.000Z')
    const end = day(locale, '2027-03-10T04:00:00.000Z')
    expect(mail.text).toContain(translate(locale, 'email.classCertificate.dates', { start, end }))
    if (locale === 'en') expect(start).toBe('3 March 2027')
  })

  it('gives one date when every session is on one day', () => {
    const sessions = [
      session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z'),
      session('2027-03-03T06:00:00.000Z', '2027-03-03T08:00:00.000Z'),
    ]
    const mail = build('en', { sessions })
    const date = day('en', '2027-03-03T02:00:00.000Z')
    expect(mail.text).toContain(translate('en', 'email.classCertificate.date', { date }))
    expect(mail.text).not.toContain(
      translate('en', 'email.classCertificate.dates', { start: date, end: date }),
    )
  })

  it('escapes a class name in the HTML part and keeps it whole in the text part', () => {
    const mail = build('en', { name: '<b>Wheel</b>' })
    expect(mail.html).toContain('&lt;b&gt;Wheel&lt;/b&gt;')
    expect(mail.html).not.toContain('<b>Wheel</b>')
    expect(mail.text).toContain('<b>Wheel</b>')
  })

  it('links the button to the class certificate screen', () => {
    const mail = build('en')
    expect(mail.html).toContain(`href="http://learner.test/class/${ENROLLMENT}/certificate"`)
  })
})
