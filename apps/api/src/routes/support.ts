import {
  COURSE_STATUSES,
  choosePlanSchema,
  clearReviewSchema,
  commissionSchema,
  correctionSchema,
  createPlanSchema,
  elevateCancelClassSchema,
  eraseCoordinatesSchema,
  grantRoleSchema,
  nameCheckSchema,
  peopleQuerySchema,
  planWhenSchema,
  profilesQuerySchema,
  recoverOwnerSchema,
  refundRowActionSchema,
  refundSchema,
  type SupportFeatures,
  setSiteSlugSchema,
  supportClassSearchSchema,
  transactionsQuerySchema,
  updatePlanSchema,
} from '@elevate/core'
import { Hono } from 'hono'
import { z } from 'zod'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import { type AppEnv, ensureUser, requireRole, uuidParam } from '../middleware/auth'
import { requireClasses } from '../middleware/classes-enabled'
import { AnalyticsService } from '../services/analytics.service'
import { AttendanceService } from '../services/attendance.service'
import { CoursesService } from '../services/courses.service'
import { LegalEntitiesService } from '../services/legal-entities.service'
import { PayoutsService } from '../services/payouts.service'
import { PeopleService } from '../services/people.service'
import { PlansService } from '../services/plans.service'
import { ProfilesService } from '../services/profiles.service'
import { RecoveryService } from '../services/recovery.service'
import { SeatRefundsService } from '../services/seat-refunds.service'
import { SeatsService } from '../services/seats.service'
import { TransactionsService } from '../services/transactions.service'

const courseListQuerySchema = z.object({
  status: z.enum(COURSE_STATUSES).optional(),
})
const auditQuerySchema = z.object({ cursor: z.string().optional() })

export const supportRoutes = (deps: Deps) => {
  const people = new PeopleService(deps)
  const profiles = new ProfilesService(deps)
  const plans = new PlansService(deps)
  const planId = uuidParam('id', 'Plan')
  const entities = new LegalEntitiesService(deps)
  const recovery = new RecoveryService(deps)
  const profileId = uuidParam('id', 'Profile')
  const courses = new CoursesService(deps)
  const courseId = uuidParam('id', 'Course')
  const transactions = new TransactionsService(deps)
  const analytics = new AnalyticsService(deps)
  const attendance = new AttendanceService(deps)
  const seats = new SeatsService(deps)
  const seatRefunds = new SeatRefundsService(deps)
  const seatRefundId = uuidParam('id', 'Seat refund')
  const payouts = new PayoutsService(deps)
  const payoutAccountId = uuidParam('id', 'Payout account')
  const classesOn = requireClasses(deps)
  const classId = uuidParam('id', 'Class')
  const blockId = uuidParam('blockId', 'Block')
  const learnerId = uuidParam('userId', 'Learner')
  return (
    new Hono<AppEnv>()
      .use('*', requireRole('support_agent'))
      // ── people ──
      .get('/people', validate('query', peopleQuerySchema), async (c) => {
        const page = await people.list(c.req.valid('query'))
        return c.json(page, 200)
      })
      .get('/people/:id', async (c) => {
        const person = await people.detail(c.req.param('id'))
        return c.json({ person }, 200)
      })
      .post(
        '/people/:id/roles',
        requireRole('super_admin'),
        validate('json', grantRoleSchema),
        async (c) => {
          const { role, grant } = c.req.valid('json')
          const person = await people.setRole(
            ensureUser(c.get('user')),
            c.req.param('id'),
            role,
            grant,
          )
          return c.json({ person }, 200)
        },
      )
      // ── profiles: the organisations that teach ──
      .get('/profiles', validate('query', profilesQuerySchema), async (c) => {
        const page = await profiles.list(c.req.valid('query'))
        return c.json(page, 200)
      })
      .get('/profiles/:id', profileId, async (c) => {
        const detail = await profiles.detail(c.req.param('id'))
        return c.json(detail, 200)
      })
      // The address of the course site. Any Support staff can change it.
      .patch(
        '/profiles/:id/site-address',
        profileId,
        validate('json', setSiteSlugSchema),
        async (c) => {
          const profile = await profiles.setSiteSlug(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json').siteSlug,
          )
          return c.json({ profile }, 200)
        },
      )
      .patch(
        '/profiles/:id/commission',
        requireRole('super_admin'),
        profileId,
        validate('json', commissionSchema),
        async (c) => {
          const profile = await profiles.setCommission(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json').commissionBps,
          )
          return c.json({ profile }, 200)
        },
      )
      // ── subscription plans (ADR 018) ──
      // Any Support staff can read them. Only a super admin makes, changes, times or assigns one.
      .get('/plans', async (c) => c.json({ items: await plans.list() }, 200))
      .post('/plans', requireRole('super_admin'), validate('json', createPlanSchema), async (c) => {
        const plan = await plans.create(ensureUser(c.get('user')), c.req.valid('json'))
        return c.json({ plan }, 200)
      })
      .get('/plans/:id', planId, async (c) => c.json(await plans.detail(c.req.param('id')), 200))
      .patch(
        '/plans/:id',
        requireRole('super_admin'),
        planId,
        validate('json', updatePlanSchema),
        async (c) => {
          const plan = await plans.update(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ plan }, 200)
        },
      )
      .delete('/plans/:id', requireRole('super_admin'), planId, async (c) => {
        await plans.remove(ensureUser(c.get('user')), c.req.param('id'))
        return c.json({ ok: true }, 200)
      })
      // Now, or at a time still to come (`at`).
      .post(
        '/plans/:id/publish',
        requireRole('super_admin'),
        planId,
        validate('json', planWhenSchema),
        async (c) => {
          const plan = await plans.publish(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ plan }, 200)
        },
      )
      .post(
        '/plans/:id/discontinue',
        requireRole('super_admin'),
        planId,
        validate('json', planWhenSchema),
        async (c) => {
          const plan = await plans.discontinue(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ plan }, 200)
        },
      )
      // Undoing the two: a scheduled plan is a draft again, a discontinued one is out again.
      .post('/plans/:id/withdraw', requireRole('super_admin'), planId, async (c) => {
        const plan = await plans.withdraw(ensureUser(c.get('user')), c.req.param('id'))
        return c.json({ plan }, 200)
      })
      .post('/plans/:id/resume', requireRole('super_admin'), planId, async (c) => {
        const plan = await plans.resume(ensureUser(c.get('user')), c.req.param('id'))
        return c.json({ plan }, 200)
      })
      // New organisations start on this plan from now on.
      .post('/plans/:id/default', requireRole('super_admin'), planId, async (c) => {
        const plan = await plans.makeDefault(ensureUser(c.get('user')), c.req.param('id'))
        return c.json({ plan }, 200)
      })
      .put(
        '/profiles/:id/plan',
        requireRole('super_admin'),
        profileId,
        validate('json', choosePlanSchema),
        async (c) => {
          const plan = await plans.assign(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ plan }, 200)
        },
      )
      // ── a company's payout account: Stripe's legal name against the company's ──
      // Any Support staff can run this check. It is audited under their name, and no payment waits for it.
      .get('/profiles/:id/payout-account/name-check', profileId, async (c) => {
        const nameCheck = await entities.nameCheck(c.req.param('id'))
        return c.json({ nameCheck }, 200)
      })
      .post(
        '/profiles/:id/payout-account/name-check',
        profileId,
        validate('json', nameCheckSchema),
        async (c) => {
          const nameCheck = await entities.decideNameCheck(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ nameCheck }, 200)
        },
      )
      // ── owner recovery: the only way a profile's owner changes ──
      .post(
        '/profiles/:id/recover-owner',
        requireRole('super_admin'),
        profileId,
        validate('json', recoverOwnerSchema),
        async (c) => {
          await recovery.recoverOwner(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json(await profiles.detail(c.req.param('id')), 200)
        },
      )
      // ── courses: read only. A teacher publishes their own (ADR 017) ──
      .get('/courses', validate('query', courseListQuerySchema), async (c) => {
        const items = await courses.listSummaries(c.req.valid('query'))
        return c.json({ items }, 200)
      })
      .get('/courses/:id', courseId, async (c) => {
        const course = await courses.loadForSupport(c.req.param('id'))
        return c.json({ course }, 200)
      })
      // ── transactions, payouts, audit ──
      .get('/transactions', validate('query', transactionsQuerySchema), async (c) =>
        c.json(await transactions.list(c.req.valid('query')), 200),
      )
      .get('/transactions/:id', async (c) =>
        c.json({ transaction: await transactions.detail(c.req.param('id')) }, 200),
      )
      .post(
        '/transactions/:id/refund',
        requireRole('super_admin'),
        validate('json', refundSchema),
        async (c) => {
          const transaction = await transactions.refund(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json').reason,
          )
          return c.json({ transaction }, 200)
        },
      )
      .get('/payouts', async (c) => c.json({ items: await transactions.payouts() }, 200))
      // ── held class money and payouts (docs/designs/scheduled-classes-selling.md) ──
      // The payouts page: the last run, classes under review, refunds that wait or failed,
      // unfinished cancellations, day-limit releases, failed payouts and unnamed money.
      .get('/payouts/overview', async (c) => c.json({ overview: await payouts.overview() }, 200))
      // A correction adjustment, signed, with a reason: the next payout pays or takes it.
      .post(
        '/payout-accounts/:id/corrections',
        requireRole('super_admin'),
        payoutAccountId,
        validate('json', correctionSchema),
        async (c) => {
          const adjustment = await payouts.addCorrection(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ adjustment }, 200)
        },
      )
      .get('/audit-log', validate('query', auditQuerySchema), async (c) =>
        c.json(await transactions.audit(c.req.valid('query').cursor), 200),
      )
      .get('/analytics', async (c) => c.json({ analytics: await analytics.summary() }, 200))
      // ── scheduled classes: read only, but for Elevate's cancellation ──
      // What the portal's navigation needs; answers whether or not classes are on.
      .get('/features', async (c) => {
        const features: SupportFeatures = { classes: deps.env.CLASSES }
        return c.json(features, 200)
      })
      .get('/classes', classesOn, validate('query', supportClassSearchSchema), async (c) => {
        const items = await attendance.supportSearch(c.req.valid('query'))
        return c.json({ items }, 200)
      })
      .get('/classes/:id', classesOn, classId, async (c) => {
        const detail = await attendance.supportClass(c.req.param('id'))
        return c.json({ class: detail }, 200)
      })
      .get('/classes/:id/blocks/:blockId', classesOn, classId, blockId, async (c) => {
        const block = await attendance.supportBlock(
          ensureUser(c.get('user')),
          c.req.param('id'),
          c.req.param('blockId'),
        )
        return c.json({ block }, 200)
      })
      // Elevate cancels a class on one of the grounds of G17
      // (docs/designs/scheduled-classes-selling.md, "Cancellation by Elevate"). It writes refund
      // rows for every seat; the release job sends them.
      .post(
        '/classes/:id/cancel',
        requireRole('super_admin'),
        classesOn,
        classId,
        validate('json', elevateCancelClassSchema),
        async (c) => {
          await seats.cancelClassByElevate(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          const detail = await attendance.supportClass(c.req.param('id'))
          return c.json({ class: detail }, 200)
        },
      )
      // A class nobody is counted as attending, released by a person with a note; the next run
      // releases its money with the reason `support`.
      .post(
        '/classes/:id/clear-review',
        requireRole('super_admin'),
        classesOn,
        classId,
        validate('json', clearReviewSchema),
        async (c) => {
          const review = await payouts.clearReview(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ review }, 200)
        },
      )
      // A failed seat refund, retried or closed by a person.
      .post(
        '/seat-refunds/:id',
        requireRole('super_admin'),
        seatRefundId,
        validate('json', refundRowActionSchema),
        async (c) => {
          const seatRefund = await seatRefunds.act(
            ensureUser(c.get('user')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ seatRefund }, 200)
        },
      )
      // ── a learner's coordinates, erased on a privacy request ──
      // docs/runbooks/erase-coordinates.md. Not under `/classes`, which stays read only, and not
      // behind `CLASSES`, so a request can be met whether or not classes are on.
      .post(
        '/learners/:userId/erase-coordinates',
        requireRole('super_admin'),
        learnerId,
        validate('json', eraseCoordinatesSchema),
        async (c) => {
          const result = await attendance.eraseCoordinates(
            ensureUser(c.get('user')),
            c.req.param('userId'),
            c.req.valid('json'),
          )
          return c.json(result, 200)
        },
      )
  )
}
