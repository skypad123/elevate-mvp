import { ANALYTICS_EVENTS, type CertificateVerification, type CertificateView } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { translate } from '@elevate/i18n'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import {
  learnerLocale,
  type StudentNamed,
  studentName,
  studentNameColumns,
} from '../lib/account-settings'
import { listFallbackFonts, renderCertificatePdf } from '../lib/certificate-pdf'
import { certificateToken } from '../lib/crypto'
import { errors } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { profileSiteUrl } from './sites.service'

export type CertificateRow = typeof s.certificates.$inferSelect

/**
 * A class certificate's class, from its snapshot columns: answered only when all four are set,
 * so a row that lacks any of them reads as self-paced. The sessions keep their stored order,
 * earliest first, as `ClassCertificatesService.tryIssue` writes them.
 */
export function classOfCertificate(row: CertificateRow): CertificateView['class'] {
  if (
    row.classId === null ||
    row.className === null ||
    row.classTimeZone === null ||
    row.classSessions === null
  )
    return null
  return { name: row.className, timeZone: row.classTimeZone, sessions: row.classSessions }
}

export class CertificatesService {
  constructor(private readonly deps: Deps) {}

  /**
   * On the learner domain itself, not on the profile's site: a certificate is printed and must
   * still check out if the profile's address changes (ADR 016).
   */
  verifyUrl(token: string): string {
    return `${this.deps.env.LEARNER_URL}/c/${token}`
  }

  pdfUrl(token: string): string {
    return `${this.deps.env.API_URL}/api/certificates/${token}/pdf`
  }

  view(row: CertificateRow): CertificateView {
    return {
      id: row.id,
      token: row.token,
      learnerName: row.learnerName,
      courseTitle: row.courseTitle,
      teacherName: row.teacherName,
      class: classOfCertificate(row),
      issuedAt: row.issuedAt.toISOString(),
      revokedAt: row.revokedAt?.toISOString() ?? null,
      verifyUrl: this.verifyUrl(row.token),
      pdfUrl: this.pdfUrl(row.token),
    }
  }

  /** Issues (once) the certificate for a completed enrollment: PDF to storage, row, email. */
  async issueForEnrollment(enrollmentId: string): Promise<CertificateView> {
    const { db, storage, mailer, env } = this.deps
    const existing = await db.query.certificates.findFirst({ where: { enrollmentId } })
    if (existing) return this.view(existing)
    // Through the learner client: a class enrollment does not earn the self-paced certificate.
    const enrollment = await this.deps.learnerDb.query.enrollments.findFirst({
      where: { id: enrollmentId },
      with: { user: true, course: { with: { profile: true } } },
    })
    if (!enrollment) throw errors.notFound('Enrollment')
    if (!enrollment.completedAt)
      throw errors.conflict('not_complete', 'The course has not been completed yet')

    const token = certificateToken()
    const issuedAt = this.deps.now()
    const learnerName = studentName(enrollment.user)
    const teacherName = enrollment.course.profile.displayName
    const pdf = await renderCertificatePdf(
      {
        learnerName,
        courseTitle: enrollment.course.title,
        teacherName,
        issuedAt,
        verifyUrl: this.verifyUrl(token),
        token,
      },
      { fallbackFonts: await listFallbackFonts(env.CERTIFICATE_FALLBACK_FONTS) },
    )
    const storageKey = `certificates/${enrollmentId}/${token}.pdf`
    await storage.put(storageKey, pdf, 'application/pdf')
    const [row] = await db
      .insert(s.certificates)
      .values({
        enrollmentId,
        token,
        pdfStorageKey: storageKey,
        learnerName,
        courseTitle: enrollment.course.title,
        teacherName,
        issuedAt,
      })
      .onConflictDoNothing()
      .returning()
    const certificate = row ?? (await db.query.certificates.findFirst({ where: { enrollmentId } }))
    if (!certificate) throw new Error('failed to issue certificate')
    await trackEvent(this.deps, {
      userId: enrollment.userId,
      name: ANALYTICS_EVENTS.certificateIssued,
      properties: { courseId: enrollment.courseId, certificateId: certificate.id },
    })
    await recordAudit(this.deps, {
      actorId: null,
      action: 'certificate.issue',
      entityType: 'certificate',
      entityId: certificate.id,
      metadata: { enrollmentId },
    })
    // In the account's language, like every learner email (ADR 010).
    const lang = learnerLocale(enrollment.user) ?? 'en'
    const course = enrollment.course.title
    await mailer.send(
      simpleEmail({
        to: enrollment.user.email,
        locale: lang,
        title: translate(lang, 'email.certificate.title', { course }),
        paragraphs: [
          translate(lang, 'email.certificate.congrats', {
            name: learnerName,
            course,
            teacher: teacherName,
          }),
          translate(lang, 'email.certificate.verify', { url: this.verifyUrl(token) }),
        ],
        cta: {
          href: `${await profileSiteUrl(this.deps, enrollment.course.profileId)}/learn/${enrollmentId}/certificate`,
          label: translate(lang, 'email.certificate.button'),
        },
      }),
    )
    return this.view(certificate)
  }

  async forEnrollment(user: SessionUser, enrollmentId: string): Promise<CertificateView> {
    const enrollment = await this.deps.learnerDb.query.enrollments.findFirst({
      where: { id: enrollmentId },
      with: { certificate: true, user: { columns: studentNameColumns } },
    })
    if (!enrollment || enrollment.userId !== user.id) throw errors.notFound('Enrollment')
    if (enrollment.certificate)
      return this.refreshName(user, enrollment.certificate, enrollment.user)
    if (enrollment.completedAt) return this.issueForEnrollment(enrollmentId)
    throw errors.notFound('Certificate')
  }

  /**
   * The PDF snapshots the learner's name at issue time. If they add or correct their name
   * later, reprint under the same token so every verify link and QR code stays valid.
   */
  async refreshName(
    actor: SessionUser,
    certificate: CertificateRow,
    learner: StudentNamed,
  ): Promise<CertificateView> {
    const learnerName = studentName(learner)
    if (certificate.revokedAt || learnerName === certificate.learnerName)
      return this.view(certificate)
    const pdf = await renderCertificatePdf(
      {
        learnerName,
        courseTitle: certificate.courseTitle,
        teacherName: certificate.teacherName,
        issuedAt: certificate.issuedAt,
        verifyUrl: this.verifyUrl(certificate.token),
        token: certificate.token,
        class: classOfCertificate(certificate),
      },
      { fallbackFonts: await listFallbackFonts(this.deps.env.CERTIFICATE_FALLBACK_FONTS) },
    )
    const storageKey =
      certificate.pdfStorageKey ??
      `certificates/${certificate.enrollmentId}/${certificate.token}.pdf`
    await this.deps.storage.put(storageKey, pdf, 'application/pdf')
    const [updated] = await this.deps.db
      .update(s.certificates)
      .set({ learnerName, pdfStorageKey: storageKey })
      .where(eq(s.certificates.id, certificate.id))
      .returning()
    await recordAudit(this.deps, {
      actorId: actor.id,
      action: 'certificate.reprint',
      entityType: 'certificate',
      entityId: certificate.id,
      metadata: { from: certificate.learnerName, to: learnerName },
    })
    return this.view(updated ?? { ...certificate, learnerName, pdfStorageKey: storageKey })
  }

  async verify(token: string): Promise<CertificateVerification> {
    const row = await this.deps.db.query.certificates.findFirst({
      where: { token },
      with: {
        enrollment: {
          with: {
            course: { columns: { slug: true, profileId: true } },
            class: { columns: { id: true, profileId: true, status: true, onHoldAt: true } },
          },
        },
      },
    })
    if (!row) return { valid: false, reason: 'not_found' }
    if (row.revokedAt)
      return { valid: false, reason: 'revoked', revokedAt: row.revokedAt.toISOString() }
    return {
      valid: true,
      certificate: this.view(row),
      pageUrl: await this.pageOf(row.enrollment),
    }
  }

  /** The page of the course or class a certificate is for; null for a class with no page now. */
  private async pageOf(enrollment: {
    course: { slug: string; profileId: string } | null
    class: { id: string; profileId: string; status: string; onHoldAt: Date | null } | null
  }): Promise<string | null> {
    const { course, class: cls } = enrollment
    if (course) return `${await profileSiteUrl(this.deps, course.profileId)}/course/${course.slug}`
    if (cls?.status !== 'published' || cls.onHoldAt !== null) return null
    return `${await profileSiteUrl(this.deps, cls.profileId)}/classes/${cls.id}`
  }

  async pdf(
    token: string,
  ): Promise<{ body: ReadableStream<Uint8Array>; size: number; filename: string }> {
    const row = await this.deps.db.query.certificates.findFirst({ where: { token } })
    if (!row || row.revokedAt || !row.pdfStorageKey) throw errors.notFound('Certificate')
    const object = await this.deps.storage.get(row.pdfStorageKey)
    if (!object) throw errors.notFound('Certificate file')
    return {
      body: object.body,
      size: object.size,
      filename: `elevate-certificate-${row.token}.pdf`,
    }
  }
}
