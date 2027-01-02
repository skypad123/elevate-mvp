import {
  ANALYTICS_EVENTS,
  type CertificateView,
  CLASS_CERTIFICATE_LOOKBACK_MS,
  CLASS_CERTIFICATE_RUN_CAP,
  classCertificateEarned,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, desc, eq, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm'
import pg from 'pg'
import type { Deps } from '../deps'
import { classCertificateEmail } from '../emails/class-certificate'
import {
  learnerLocale,
  learnerLocaleColumns,
  studentName,
  studentNameColumns,
} from '../lib/account-settings'
import { listFallbackFonts, renderCertificatePdf } from '../lib/certificate-pdf'
import { certificateToken } from '../lib/crypto'
import { errors } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'
import { trackEvent } from './audit.service'
import {
  type CertificateRow,
  CertificatesService,
  classOfCertificate,
} from './certificates.service'
import { ClassAccessService } from './class-access.service'
import { planCounts } from './class-courses'
import { ClassLearningService } from './class-learning.service'
import type { RunLock, TakeRunLock } from './release.service'
import type { Tx } from './seat-refunds.service'
import { profileSiteUrl } from './sites.service'

/**
 * The advisory lock key one certificates run holds, one above the release job's, so that two
 * certificates runs cannot overlap and neither program's lock refuses the other.
 */
export const CLASS_CERTIFICATES_LOCK_KEY = 7_310_258_422

/** The databases this process is running a certificates run in; PGlite has one session. */
const running = new WeakSet<object>()

/**
 * The certificates task's run lock: a copy of the release job's `advisoryRunLock` with this
 * task's key and a `WeakSet` of its own. On node-postgres it is held on one connection checked
 * out of the pool for the whole run; PGlite has one session, in which the advisory lock is
 * re-entrant, so within one process a second run is also refused while the first runs.
 */
export function classCertificatesRunLock(db: Deps['db']): TakeRunLock {
  return async () => {
    if (running.has(db)) return null
    running.add(db)
    try {
      // Drizzle keeps the driver's client on the database object; its types leave it off `AnyDb`.
      const client = (db as unknown as { $client?: unknown }).$client
      if (client instanceof pg.Pool) {
        const session = await client.connect()
        try {
          const { rows } = await session.query<{ locked: boolean }>(
            'select pg_try_advisory_lock($1) as locked',
            [CLASS_CERTIFICATES_LOCK_KEY],
          )
          if (!rows[0]?.locked) {
            session.release()
            running.delete(db)
            return null
          }
        } catch (error) {
          session.release()
          throw error
        }
        return {
          release: async () => {
            try {
              await session.query('select pg_advisory_unlock($1)', [CLASS_CERTIFICATES_LOCK_KEY])
            } finally {
              session.release()
              running.delete(db)
            }
          },
        }
      }
      const session = db as unknown as {
        execute: (query: SQL) => Promise<{ rows: Record<string, unknown>[] }>
      }
      const result = await session.execute(
        sql`select pg_try_advisory_lock(${CLASS_CERTIFICATES_LOCK_KEY}) as locked`,
      )
      if (!result.rows[0]?.locked) {
        running.delete(db)
        return null
      }
      return {
        release: async () => {
          try {
            await session.execute(sql`select pg_advisory_unlock(${CLASS_CERTIFICATES_LOCK_KEY})`)
          } finally {
            running.delete(db)
          }
        },
      }
    } catch (error) {
      running.delete(db)
      throw error
    }
  }
}

/**
 * What one `tryIssue` did. `certificate` is null only for `not_earned`. `finished` is true when
 * this call stored a PDF or sent the email for a row that existed before the call; `unfinished`
 * when the row is left without a PDF or an email because a step of `finish` failed in this call.
 */
export type IssueResult = {
  status: 'not_earned' | 'issued' | 'exists'
  certificate: CertificateRow | null
  completionRecorded: boolean
  finished: boolean
  unfinished: boolean
}

export type RunResult =
  | { status: 'locked' }
  | {
      status: 'finished'
      completionsRecorded: number
      certificatesIssued: number
      certificatesFinished: number
      failed: number
      capped: boolean
    }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * The class certificate (docs/designs/scheduled-classes-materials.md, "Progress, completion and
 * the certificate"): its issuer and the home of the certificates task's run. `tryIssue` is the
 * only code that inserts a certificate with a class. A failure to make the PDF or to send the
 * email is logged and never stops an issued certificate being answered (S45); the next call or
 * the next run finishes it.
 *
 * The file changes no attendance row and sets no enrollment's class. It reads no lesson:
 * completion is recorded by `ClassLearningService`.
 */
export class ClassCertificatesService {
  private readonly access: ClassAccessService
  private readonly learning: ClassLearningService
  private readonly certificates: CertificatesService
  private readonly takeLock: TakeRunLock
  private readonly cap: number

  constructor(
    private readonly deps: Deps,
    options: { lock?: TakeRunLock; cap?: number } = {},
  ) {
    this.access = new ClassAccessService(deps)
    // No `onCompleted` here, so recording completion from this service cannot call back into it.
    this.learning = new ClassLearningService(deps)
    this.certificates = new CertificatesService(deps)
    this.takeLock = options.lock ?? classCertificatesRunLock(deps.db)
    this.cap = options.cap ?? CLASS_CERTIFICATE_RUN_CAP
  }

  // ── Issuing ───────────────────────────────────────────────────────────────

  /**
   * Issues a seat's class certificate when it is earned, and finishes one that lacks its PDF or
   * email. An existing row is answered whatever the seat's state is now (D13, S27).
   */
  async tryIssue(enrollmentId: string, now: Date): Promise<IssueResult> {
    const { db } = this.deps
    const existing = await db.query.certificates.findFirst({ where: { enrollmentId } })
    if (existing) {
      const done = await this.finish(existing)
      return {
        status: 'exists',
        certificate: done.row,
        completionRecorded: false,
        finished: done.finished,
        unfinished: done.unfinished,
      }
    }

    const { recorded } = await this.learning.recordCompletion(enrollmentId)
    const notEarned: IssueResult = {
      status: 'not_earned',
      certificate: null,
      completionRecorded: recorded,
      finished: false,
      unfinished: false,
    }

    // A test without a lock first, so a seat that has not earned it takes none.
    const facts = await this.access.forSeat(enrollmentId, { now })
    if (!classCertificateEarned(facts.input).earned) return notEarned

    // The snapshot: the name printed, and the teacher, which is the class's profile (S15).
    const user = await db.query.users.findFirst({
      where: { id: facts.seat.userId },
      columns: studentNameColumns,
    })
    const profile = await db.query.profiles.findFirst({
      where: { id: facts.classRow.profileId },
      columns: { displayName: true },
    })
    if (!user || !profile) throw errors.notFound('Class')

    const inserted = await db.transaction(async (tx) => {
      // The class first, then the enrollment, as every transaction that locks both does (ADR 013).
      await tx
        .select({ id: s.classes.id })
        .from(s.classes)
        .where(eq(s.classes.id, facts.classRow.id))
        .for('update')
      const [seat] = await tx
        .select({ classId: s.enrollments.classId })
        .from(s.enrollments)
        .where(eq(s.enrollments.id, enrollmentId))
        .for('update')
      // The seat was moved: the next call reads its new class.
      if (seat?.classId !== facts.classRow.id) return null
      const again = await this.access.forSeat(enrollmentId, { tx: tx as unknown as Tx, now })
      if (!classCertificateEarned(again.input).earned) return null
      const [row] = await tx
        .insert(s.certificates)
        .values({
          enrollmentId,
          token: certificateToken(),
          pdfStorageKey: null,
          learnerName: studentName(user),
          // What was completed is the class, whatever courses it was linked to (ADR 027).
          courseTitle: again.classRow.name,
          teacherName: profile.displayName,
          issuedAt: now,
          // The four class columns are written together, here only; a row lacking any of them
          // reads as self-paced.
          classId: again.classRow.id,
          className: again.classRow.name,
          classTimeZone: again.classRow.timeZone,
          classSessions: again.blocks.map((b) => ({
            startsAt: b.startsAt.toISOString(),
            endsAt: b.endsAt.toISOString(),
          })),
          emailedAt: null,
        })
        .onConflictDoNothing()
        .returning()
      if (row) {
        // In this transaction, not through `recordAudit`, which writes outside it.
        await tx.insert(s.auditLog).values({
          actorId: null,
          action: 'certificate.issue',
          entityType: 'certificate',
          entityId: row.id,
          profileId: null,
          metadata: { enrollmentId, classId: again.classRow.id },
        })
      }
      return { row: row ?? null }
    })
    if (inserted === null) return notEarned

    if (inserted.row) {
      await trackEvent(this.deps, {
        userId: facts.seat.userId,
        name: ANALYTICS_EVENTS.certificateIssued,
        properties: {
          classId: inserted.row.classId,
          certificateId: inserted.row.id,
        },
      })
    }

    const row = inserted.row ?? (await db.query.certificates.findFirst({ where: { enrollmentId } }))
    if (!row) throw new Error('failed to issue class certificate')
    const done = await this.finish(row)
    if (inserted.row) {
      return {
        status: 'issued',
        certificate: done.row,
        completionRecorded: recorded,
        finished: false,
        unfinished: done.unfinished,
      }
    }
    return {
      status: 'exists',
      certificate: done.row,
      completionRecorded: recorded,
      finished: done.finished,
      unfinished: done.unfinished,
    }
  }

  /**
   * Stores a class certificate's PDF and sends its one email, whichever is still owed. It never
   * throws, and it answers the row as it stands afterwards. The email waits for the PDF, so the
   * link the learner follows finds one.
   */
  private async finish(
    row: CertificateRow,
  ): Promise<{ row: CertificateRow; finished: boolean; unfinished: boolean }> {
    const cls = classOfCertificate(row)
    if (row.revokedAt || !cls) return { row, finished: false, unfinished: false }
    const { db, storage, mailer, env } = this.deps
    let current = row
    let finished = false
    const fields = () => ({ certificateId: row.id, enrollmentId: row.enrollmentId })

    if (current.pdfStorageKey === null) {
      try {
        const pdf = await renderCertificatePdf(
          {
            learnerName: row.learnerName,
            courseTitle: row.courseTitle,
            teacherName: row.teacherName,
            issuedAt: row.issuedAt,
            verifyUrl: this.certificates.verifyUrl(row.token),
            token: row.token,
            class: cls,
          },
          { fallbackFonts: await listFallbackFonts(env.CERTIFICATE_FALLBACK_FONTS) },
        )
        const key = `certificates/${row.enrollmentId}/${row.token}.pdf`
        await storage.put(key, pdf, 'application/pdf')
        await db
          .update(s.certificates)
          .set({ pdfStorageKey: key })
          .where(and(eq(s.certificates.id, row.id), isNull(s.certificates.pdfStorageKey)))
        current = { ...current, pdfStorageKey: key }
        finished = true
      } catch (error) {
        this.deps.log.warn('class certificate PDF not stored', {
          ...fields(),
          error: messageOf(error),
        })
        return { row: current, finished, unfinished: true }
      }
    }

    if (current.emailedAt === null) {
      const emailedAt = this.deps.now()
      let claimed: { id: string } | undefined
      try {
        const rows = await db
          .update(s.certificates)
          .set({ emailedAt })
          .where(and(eq(s.certificates.id, row.id), isNull(s.certificates.emailedAt)))
          .returning({ id: s.certificates.id })
        claimed = rows[0]
      } catch (error) {
        // Nothing was claimed, so there is nothing to release.
        this.deps.log.warn('class certificate email not sent', {
          ...fields(),
          error: messageOf(error),
        })
        return { row: current, finished, unfinished: true }
      }
      // Another caller holds the claim.
      if (!claimed) return { row: current, finished, unfinished: false }
      try {
        const enrollment = await db.query.enrollments.findFirst({
          where: { id: row.enrollmentId },
          columns: { id: true },
          with: {
            user: { columns: { email: true, ...learnerLocaleColumns } },
            class: { columns: { id: true, profileId: true } },
          },
        })
        if (!enrollment?.class) throw new Error('enrollment not found')
        const { id: classId, profileId } = enrollment.class
        const counts = await planCounts(db, [classId])
        await mailer.send(
          classCertificateEmail({
            to: enrollment.user.email,
            locale: learnerLocale(enrollment.user) ?? 'en',
            learnerUrl: await profileSiteUrl(this.deps, profileId),
            enrollmentId: row.enrollmentId,
            learnerName: row.learnerName,
            teacher: row.teacherName,
            hadLessons: (counts.get(classId)?.lessons ?? 0) > 0,
            class: cls,
            verifyUrl: this.certificates.verifyUrl(row.token),
          }),
        )
        current = { ...current, emailedAt }
        finished = true
      } catch (error) {
        try {
          await db
            .update(s.certificates)
            .set({ emailedAt: null })
            .where(eq(s.certificates.id, row.id))
        } catch (releaseError) {
          this.deps.log.error('class certificate email claim not released', {
            ...fields(),
            error: messageOf(releaseError),
          })
        }
        this.deps.log.warn('class certificate email not sent', {
          ...fields(),
          error: messageOf(error),
        })
        return { row: current, finished, unfinished: true }
      }
    }
    return { row: current, finished, unfinished: false }
  }

  // ── The learner certificate route ─────────────────────────────────────────

  /**
   * `GET /me/classes/:enrollmentId/certificate`: the seat's certificate, issued now if it is
   * earned. The seat's status is not tested (S27); no certificate to answer is 404 `not_found`.
   */
  async forSeat(user: SessionUser, enrollmentId: string): Promise<CertificateView> {
    const enrollment = await this.deps.db.query.enrollments.findFirst({
      where: { id: enrollmentId, userId: user.id, classId: { isNotNull: true } },
      with: { certificate: true, user: { columns: studentNameColumns } },
    })
    if (!enrollment) throw errors.notFound('Class')
    if (enrollment.certificate) {
      const done = await this.finish(enrollment.certificate)
      try {
        return await this.certificates.refreshName(user, done.row, enrollment.user)
      } catch (error) {
        this.deps.log.warn('class certificate not reprinted', {
          certificateId: done.row.id,
          enrollmentId,
          error: messageOf(error),
        })
        return this.certificates.view(done.row)
      }
    }
    const result = await this.tryIssue(enrollmentId, this.deps.now())
    if (result.status === 'not_earned' || !result.certificate) throw errors.notFound('Certificate')
    return this.certificates.view(result.certificate)
  }

  // ── The certificates task ─────────────────────────────────────────────────

  /**
   * The seats one run handles: (a) the unfinished class certificates, newest first, then (b)
   * active seats of published classes with no certificate, whose class ended within the
   * look-back or that were marked present by hand within it, in random order so that a cap does
   * not leave out the same seats every hour. Public, so a test can replace it.
   */
  async candidates(now: Date): Promise<{ ids: string[]; capped: boolean }> {
    const { db } = this.deps
    const cap = this.cap
    const since = new Date(now.getTime() - CLASS_CERTIFICATE_LOOKBACK_MS)

    const unfinished = await db
      .select({ enrollmentId: s.certificates.enrollmentId })
      .from(s.certificates)
      .where(
        and(
          isNotNull(s.certificates.classId),
          isNull(s.certificates.revokedAt),
          or(isNull(s.certificates.pdfStorageKey), isNull(s.certificates.emailedAt)),
        ),
      )
      .orderBy(desc(s.certificates.issuedAt), asc(s.certificates.id))
      .limit(cap + 1)
    const ids = unfinished.map((r) => r.enrollmentId)

    if (ids.length <= cap) {
      const nowIso = now.toISOString()
      const sinceIso = since.toISOString()
      const fresh = await db
        .select({ id: s.enrollments.id })
        .from(s.enrollments)
        .innerJoin(s.classes, eq(s.classes.id, s.enrollments.classId))
        .where(
          and(
            eq(s.enrollments.status, 'active'),
            eq(s.classes.status, 'published'),
            sql`not exists (select 1 from ${s.certificates} where ${s.certificates.enrollmentId} = ${s.enrollments.id})`,
            or(
              sql`(select max(${s.classBlocks.endsAt}) from ${s.classBlocks} where ${s.classBlocks.classId} = ${s.classes.id}) between ${sinceIso}::timestamptz and ${nowIso}::timestamptz`,
              sql`exists (select 1 from ${s.attendanceEvents} where ${s.attendanceEvents.enrollmentId} = ${s.enrollments.id} and ${s.attendanceEvents.classId} = ${s.classes.id} and ${s.attendanceEvents.type} = 'manual_mark' and ${s.attendanceEvents.createdAt} >= ${sinceIso}::timestamptz)`,
            ),
          ),
        )
        .orderBy(sql`random()`)
        .limit(cap + 1 - ids.length)
      ids.push(...fresh.map((r) => r.id))
    }

    return { ids: ids.slice(0, cap), capped: ids.length > cap }
  }

  /**
   * One run of the certificates task: every candidate tried in turn, one failure never stopping
   * the rest. Every run that takes the lock and reaches its end writes the one
   * `class_certificates_run_finished` line the alarm counts; a run that finds the lock held
   * writes `class_certificates_run_locked` instead. It throws only when taking the lock or
   * reading the candidates throws.
   */
  async run(now: Date): Promise<RunResult> {
    const lock: RunLock | null = await this.takeLock()
    if (!lock) {
      this.deps.log.info('class certificates run skipped: another run holds the lock', {
        event: 'class_certificates_run_locked',
      })
      return { status: 'locked' }
    }
    try {
      const { ids, capped } = await this.candidates(now)
      let completionsRecorded = 0
      let certificatesIssued = 0
      let certificatesFinished = 0
      let failed = 0
      for (const enrollmentId of ids) {
        try {
          const r = await this.tryIssue(enrollmentId, now)
          if (r.completionRecorded) completionsRecorded++
          if (r.status === 'issued') certificatesIssued++
          if (r.status === 'exists' && r.finished) certificatesFinished++
          if (r.unfinished) failed++
        } catch (error) {
          failed++
          this.deps.log.warn('class certificate not issued in a run', {
            enrollmentId,
            error: messageOf(error),
          })
        }
      }
      const result = {
        completionsRecorded,
        certificatesIssued,
        certificatesFinished,
        failed,
        capped,
      }
      this.deps.log.info('class certificates run finished', {
        event: 'class_certificates_run_finished',
        ...result,
      })
      return { status: 'finished', ...result }
    } finally {
      await lock.release()
    }
  }
}
