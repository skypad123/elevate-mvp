import { checkInSchema, disputeSchema, progressUpdateSchema, quizSubmitSchema } from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import { type AppEnv, ensureUser, requireUser, uuidParam } from '../middleware/auth'
import { requireClasses } from '../middleware/classes-enabled'
import { rateLimit } from '../middleware/rate-limit'
import { ensureSite, onSite, requireSite } from '../middleware/site'
import { AttendanceService } from '../services/attendance.service'
import { ClassCertificatesService } from '../services/class-certificates.service'
import { ClassLearningService } from '../services/class-learning.service'
import { SeatsService } from '../services/seats.service'

/**
 * A learner's classes and check-in (docs/designs/scheduled-classes-attendance.md), mounted at
 * `/me/classes`. Class data lives on these routes only, so the existing learner routes, and the
 * app versions that use them, are unaffected.
 *
 * The class page, its lessons, progress, quizzes and files through a seat, and the class
 * certificate, issued if now earned, follow docs/designs/scheduled-classes-materials.md.
 *
 * A class, block, mark or seat of another profile than the site's answers 404 (ADR 016).
 *
 * With the `CLASSES` setting off, the list answers an empty list and the other routes 404.
 */
export const classRoutes = (deps: Deps) => {
  const attendance = new AttendanceService(deps)
  const seats = new SeatsService(deps)
  const enabled = requireClasses(deps)
  const blockId = onSite(deps, 'blockId', 'block')
  const eventId = onSite(deps, 'eventId', 'event')
  const enrollmentId = onSite(deps, 'enrollmentId', 'seat')
  const learning = new ClassLearningService(deps)
  const certificates = new ClassCertificatesService(deps)
  // The class learning service awaits this inside a try and logs a throw, so a write or a page
  // read that has done its own work is never failed by the certificate (S45).
  learning.onCompleted = async (id) => {
    await certificates.tryIssue(id, deps.now())
  }
  const fileId = uuidParam('fileId', 'File')
  // Wrong codes are already counted and locked out per block; this keeps hammering off the API.
  const checkInLimit = rateLimit({ name: 'check-in', limit: 20, windowMs: 60_000 })

  return (
    new Hono<AppEnv>()
      .get('/', requireUser(), requireSite(), async (c) => {
        if (!deps.env.CLASSES) return c.json({ items: [] }, 200)
        const items = await attendance.listForLearner(
          ensureUser(c.get('user')),
          ensureSite(c.get('site')),
        )
        return c.json({ items }, 200)
      })
      .get('/blocks/:blockId', requireUser(), enabled, blockId, async (c) => {
        const context = await attendance.checkInContext(
          ensureUser(c.get('user')),
          c.req.param('blockId'),
        )
        return c.json({ context }, 200)
      })
      .post(
        '/blocks/:blockId/check-in',
        requireUser(),
        enabled,
        checkInLimit,
        blockId,
        validate('json', checkInSchema),
        async (c) => {
          const result = await attendance.checkIn(
            ensureUser(c.get('user')),
            c.req.param('blockId'),
            c.req.valid('json'),
            c.get('requestId'),
          )
          return c.json({ result }, 200)
        },
      )
      .post(
        '/attendance/:eventId/dispute',
        requireUser(),
        enabled,
        eventId,
        validate('json', disputeSchema),
        async (c) => {
          const updated = await attendance.dispute(
            ensureUser(c.get('user')),
            c.req.param('eventId'),
            c.req.valid('json'),
            c.get('requestId'),
          )
          return c.json({ class: updated }, 200)
        },
      )
      // Withdrawing a seat (docs/designs/scheduled-classes-selling.md, "Withdraw"). It writes the
      // refund row and frees the seat; the release job sends the refund.
      .post('/:enrollmentId/withdraw', requireUser(), enabled, enrollmentId, async (c) => {
        const updated = await seats.withdraw(ensureUser(c.get('user')), c.req.param('enrollmentId'))
        return c.json({ class: updated }, 200)
      })
      // Learning through a seat (docs/designs/scheduled-classes-materials.md, "Routes"). Only
      // `enrollmentId` and `fileId` are guarded: the other ids are first compared in memory with
      // the loaded graph, and one that matches nothing answers 404.
      .get('/:enrollmentId', requireUser(), enabled, enrollmentId, async (c) => {
        const page = await learning.page(ensureUser(c.get('user')), c.req.param('enrollmentId'))
        return c.json({ class: page }, 200)
      })
      .get('/:enrollmentId/lessons/:lessonId', requireUser(), enabled, enrollmentId, async (c) => {
        const lesson = await learning.lessonContent(
          ensureUser(c.get('user')),
          c.req.param('enrollmentId'),
          c.req.param('lessonId'),
        )
        return c.json({ lesson }, 200)
      })
      .post(
        '/:enrollmentId/artefacts/:artefactId/progress',
        requireUser(),
        enabled,
        enrollmentId,
        validate('json', progressUpdateSchema),
        async (c) => {
          const result = await learning.updateProgress(
            ensureUser(c.get('user')),
            c.req.param('enrollmentId'),
            c.req.param('artefactId'),
            c.req.valid('json'),
          )
          return c.json(result, 200)
        },
      )
      .post(
        '/:enrollmentId/quizzes/:quizId/attempts',
        requireUser(),
        enabled,
        enrollmentId,
        async (c) => {
          const result = await learning.startAttempt(
            ensureUser(c.get('user')),
            c.req.param('enrollmentId'),
            c.req.param('quizId'),
          )
          return c.json(result, 200)
        },
      )
      .post(
        '/:enrollmentId/quizzes/:quizId/attempts/:attemptId/submit',
        requireUser(),
        enabled,
        enrollmentId,
        validate('json', quizSubmitSchema),
        async (c) => {
          const result = await learning.submitAttempt(
            ensureUser(c.get('user')),
            c.req.param('enrollmentId'),
            c.req.param('quizId'),
            c.req.param('attemptId'),
            c.req.valid('json').answers,
          )
          return c.json(result, 200)
        },
      )
      .get(
        '/:enrollmentId/files/:fileId',
        requireUser(),
        enabled,
        enrollmentId,
        fileId,
        async (c) => {
          const download = await learning.fileDownload(
            ensureUser(c.get('user')),
            c.req.param('enrollmentId'),
            c.req.param('fileId'),
          )
          return c.json({ download }, 200)
        },
      )
      .get('/:enrollmentId/certificate', requireUser(), enabled, enrollmentId, async (c) => {
        const certificate = await certificates.forSeat(
          ensureUser(c.get('user')),
          c.req.param('enrollmentId'),
        )
        return c.json({ certificate }, 200)
      })
  )
}
