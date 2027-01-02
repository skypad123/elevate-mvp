import type { Locale } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { translate } from '@elevate/i18n'
import { eq } from 'drizzle-orm'
import { datedOnly } from '../../src/lib/class-blocks'
import type { Logger } from '../../src/lib/logger'
import { completeLessons } from './class-learning'
import { attendance, block, MINUTE } from './selling'
import type { TestApp } from './test-app'

/**
 * Fixtures for the class-certificate suites and the class analytics suite
 * (docs/designs/scheduled-classes-materials.md, Phase 5): a class that has ended, a seat in it,
 * attendance in each block, every planned lesson complete, and the certificate emails sent to a
 * learner. Each takes the `TestApp` first and writes straight to the database, as the helpers of
 * `test-app.ts` do. No seat is bought through checkout, so no fixture needs the class on sale.
 */

let n = 0

/**
 * A logger that keeps what it is given. `release.test.ts` has the same function as a local one;
 * that file is not edited.
 */
export function recordingLogger(): {
  log: Logger
  lines: { level: string; msg: string; data?: Record<string, unknown> }[]
} {
  const lines: { level: string; msg: string; data?: Record<string, unknown> }[] = []
  const at =
    (level: string) =>
    (msg: string, data?: Record<string, unknown>): void => {
      lines.push({ level, msg, data })
    }
  const log: Logger = { debug: at('debug'), info: at('info'), warn: at('warn'), error: at('error') }
  return { log, lines }
}

/**
 * A published, in-person class of its own, taught by the profile's owner ("Daniel Goh"), on a
 * live course of two lessons ("Wheel throwing"). Each block is two hours long and starts that
 * many days after the test clock (`days`, by default `[1, 2]`). The plan is exactly `lessonA` in
 * the first block and `lessonB` in the last. Blocks are answered in start order.
 */
export async function certificateClass(
  t: TestApp,
  options: { name?: string; days?: number[] } = {},
) {
  const ownerEmail = `cert-owner-${++n}@example.com`
  const { profile } = await t.createProfile(ownerEmail, { displayName: 'Daniel Goh' })
  const course = await t.createCourse(profile.id, { status: 'live', title: 'Wheel throwing' })
  const className = options.name ?? 'Saturday wheel'
  const { classId } = await t.createClass(profile.id, course.courseId, {
    name: className,
    blocks: (options.days ?? [1, 2]).map((day) => block(day)),
    plan: false,
  })
  const blocks = datedOnly(
    await t.db.query.classBlocks.findMany({
      where: { classId },
      orderBy: { startsAt: 'asc' },
      columns: { id: true, startsAt: true, endsAt: true },
    }),
  ).map((b) => ({ id: b.id, startsAt: b.startsAt, endsAt: b.endsAt }))
  const first = blocks[0]
  const last = blocks[blocks.length - 1]
  if (!first || !last) throw new Error('the certificate class has no block')
  await t.planLessons(classId, [
    { lessonId: course.lessonA, blockId: first.id },
    { lessonId: course.lessonB, blockId: last.id },
  ])
  return {
    ownerEmail,
    profileId: profile.id,
    courseId: course.courseId,
    lessonA: course.lessonA,
    lessonB: course.lessonB,
    textArtefactId: course.textArtefactId,
    classId,
    className,
    blockIds: blocks.map((b) => b.id),
    blocks,
    lastEndsAt: new Date(Math.max(...blocks.map((b) => b.endsAt.getTime()))),
  }
}

export type CertificateClass = Awaited<ReturnType<typeof certificateClass>>

/**
 * A learner ("Grace Lim" unless told otherwise), signed in, with an active seat in the fixture's
 * class written straight to the database. `locale` sets the account's language after the sign-in.
 */
export async function certificateLearner(
  t: TestApp,
  fixture: CertificateClass,
  options: { name?: string; locale?: 'zh' } = {},
) {
  const email = `cert-learner-${++n}@example.com`
  const user = await t.ensureUser(email, options.name ?? 'Grace Lim')
  const token = await t.learnerToken(email)
  if (options.locale) {
    await t.db.update(s.users).set({ locale: options.locale }).where(eq(s.users.id, user.id))
  }
  const enrollment = await t.enrolInClass(email, fixture.classId)
  return { email, userId: user.id, enrollmentId: enrollment.id, token }
}

export type CertificateLearner = Awaited<ReturnType<typeof certificateLearner>>

/**
 * Moves the clock to 10 minutes after the start of block `index`, then writes the learner's
 * attendance row there with `attendance` of `selling.ts`. Answers the row.
 */
export async function attend(
  t: TestApp,
  learner: CertificateLearner,
  fixture: CertificateClass,
  index: number,
  type: 'check_in' | 'manual_mark' = 'check_in',
) {
  const found = fixture.blocks[index]
  if (!found) throw new Error(`no block ${index}`)
  t.setClock(new Date(found.startsAt.getTime() + 10 * MINUTE))
  return attendance(t, learner, fixture.classId, found.id, type)
}

/** "Lessons complete": completed progress on every live artefact of both planned lessons. */
export async function completeAll(
  t: TestApp,
  learner: CertificateLearner,
  fixture: CertificateClass,
): Promise<void> {
  await completeLessons(t, learner.enrollmentId, [fixture.lessonA, fixture.lessonB])
}

/**
 * Every block attended in order, the lessons complete, and the clock one minute past the class's
 * end. The seat then has no certificate row and lacks nothing for one but a recorded completion:
 * its `completed_at` is null, and `tryIssue` records it first.
 */
export async function earn(
  t: TestApp,
  learner: CertificateLearner,
  fixture: CertificateClass,
): Promise<void> {
  for (const index of fixture.blocks.keys()) await attend(t, learner, fixture, index)
  await completeAll(t, learner, fixture)
  t.setClock(new Date(fixture.lastEndsAt.getTime() + MINUTE))
}

/**
 * The class certificate emails sent to the learner: those whose subject is the class certificate's
 * title in `locale`. The sign-in email and the manual-mark email are so left out of a count.
 */
export function certificateEmails(
  t: TestApp,
  learner: { email: string },
  fixture: { className: string },
  locale: Locale = 'en',
) {
  const subject = translate(locale, 'email.classCertificate.title', {
    className: fixture.className,
  })
  return t.mailer.sent.filter((m) => m.to === learner.email && m.subject === subject)
}
