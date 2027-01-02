import {
  acceptTermsSchema,
  type Capability,
  changeInvitationSchema,
  changeMemberSchema,
  choosePlanSchema,
  coursePathsSchema,
  courseViewQuerySchema,
  createArtefactSchema,
  createCourseSchema,
  createLessonSchema,
  filesQuerySchema,
  inviteSchema,
  moveArtefactSchema,
  onboardingLinkSchema,
  openOrganisationSchema,
  prerequisitesSchema,
  publishCourseSchema,
  reorderSchema,
  setCoursePeopleSchema,
  setPriceSchema,
  takeDraftLockSchema,
  updateArtefactSchema,
  updateCourseSchema,
  updateLessonSchema,
  updateProfileSchema,
  upsertQuizSchema,
} from '@elevate/core'
import { Hono } from 'hono'
import type { Deps } from '../deps'
import { validate } from '../lib/validate'
import {
  type AppEnv,
  ensureActor,
  ensureUser,
  type ProfileOptions,
  requireProfile,
  requireRecentSignIn,
  requireUser,
  uuidParam,
} from '../middleware/auth'
import { rateLimit } from '../middleware/rate-limit'
import { ConnectService } from '../services/connect.service'
import { CoursesService } from '../services/courses.service'
import { DashboardService } from '../services/dashboard.service'
import { EarningsService } from '../services/earnings.service'
import { FilesService } from '../services/files.service'
import { MembersService } from '../services/members.service'
import { PlansService } from '../services/plans.service'
import { ProfilesService } from '../services/profiles.service'
import { TermsService } from '../services/terms.service'

/**
 * Elevate Teach. A few routes sit outside a profile: listing the caller's organisations, opening
 * one, and the two invitation routes, which are for someone who is not a member yet. Everything
 * else is under `/profiles/:profileId` and names the capability it needs.
 *
 * Content routes (course details, lessons, artefacts, quizzes) ask for `profile.read` here and
 * leave the rest to `CoursesService`, which asks for `course.editDraft` and answers 409 on a course
 * that is not a draft (ADR 021).
 *
 * Member routes ask for `members.manage` here, and `MembersService` asks for
 * `members.manageSuperadmins` when the invitation or member in question is a superadmin's.
 *
 * Which courses someone reaches is no capability: `lib/access.ts` filters every lookup by what they
 * were given, and any other course is not found (ADR 029).
 */
export const teachRoutes = (deps: Deps) => {
  const profiles = new ProfilesService(deps)
  const connect = new ConnectService(deps)
  const courses = new CoursesService(deps)
  const members = new MembersService(deps)
  const earnings = new EarningsService(deps)
  const dashboard = new DashboardService(deps)
  const plans = new PlansService(deps)
  const files = new FilesService(deps)
  const terms = new TermsService(deps)
  const on = (capability: Capability, options?: ProfileOptions) =>
    requireProfile(deps, capability, options)
  const recentSignIn = requireRecentSignIn(deps)
  const courseId = uuidParam('id', 'Course')
  const lessonId = uuidParam('id', 'Lesson')
  const artefactId = uuidParam('id', 'Artefact')
  const fileId = uuidParam('id', 'File')
  const invitationId = uuidParam('id', 'Invitation')
  const memberId = uuidParam('userId', 'Member')
  // The token is 256 random bits, so guessing is not the worry; this keeps the lookups cheap.
  const invitationLimit = rateLimit({ name: 'invitation', limit: 60, windowMs: 60_000 })

  return (
    new Hono<AppEnv>()
      // ── outside a profile ──
      .get('/profiles', requireUser(), async (c) => {
        const items = profiles.listForUser(ensureUser(c.get('user')))
        return c.json({ items }, 200)
      })
      // Anyone signed in can open an organisation, whatever others they have.
      .post('/apply', requireUser(), validate('json', openOrganisationSchema), async (c) => {
        const profile = await profiles.open(ensureUser(c.get('user')), c.req.valid('json'))
        return c.json({ profile }, 200)
      })
      // The invitation page reads this before the invitee has signed in: the token is the proof.
      .get('/invitations/:token', invitationLimit, async (c) => {
        const invitation = await members.preview(c.req.param('token'))
        return c.json({ invitation }, 200)
      })
      .post('/invitations/:token/accept', requireUser(), invitationLimit, async (c) => {
        const accepted = await members.accept(c.req.param('token'), ensureUser(c.get('user')))
        return c.json({ accepted }, 200)
      })
      // ── the profile ──
      .get('/profiles/:profileId/profile', on('profile.read', { beforeTerms: true }), async (c) => {
        const profile = await profiles.getProfile(ensureActor(c.get('actor')))
        return c.json({ profile }, 200)
      })
      .patch(
        '/profiles/:profileId/profile',
        on('profile.edit'),
        validate('json', updateProfileSchema),
        async (c) => {
          const profile = await profiles.updateProfile(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.valid('json'),
          )
          return c.json({ profile }, 200)
        },
      )
      // `profile.edit` lets the request in; the service lets only the owner through.
      .post(
        '/profiles/:profileId/terms/accept',
        on('profile.edit', { beforeTerms: true }),
        validate('json', acceptTermsSchema),
        async (c) => {
          const accepted = await terms.accept(ensureActor(c.get('actor')), c.req.valid('json'))
          return c.json({ terms: accepted }, 200)
        },
      )
      // Opening an organisation that is still closed (ADR 017). `profile.edit` lets the request in;
      // the service lets only the owner through, and only while it is closed.
      .put(
        '/profiles/:profileId/apply',
        on('profile.edit', { beforeTerms: true }),
        validate('json', openOrganisationSchema),
        async (c) => {
          const profile = await profiles.reopen(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.valid('json'),
          )
          return c.json({ profile }, 200)
        },
      )
      // Everyone in the organisation has a dashboard; the service leaves out what a role does not see.
      .get('/profiles/:profileId/dashboard', on('profile.read'), async (c) =>
        c.json({ dashboard: await dashboard.view(ensureActor(c.get('actor'))) }, 200),
      )
      // ── Stripe ──
      // Not read-only: it asks Stripe for the account's state and stores it, which can activate
      // the account. The result is the state the webhook would set. Anyone who sees the
      // organisation's money can trigger it, so it is limited per user.
      .get(
        '/profiles/:profileId/stripe/status',
        on('payouts.read'),
        rateLimit({ name: 'stripe-status', limit: 30, windowMs: 60_000 }),
        async (c) => {
          const stripe = await connect.syncStatus(ensureActor(c.get('actor')).profileId)
          return c.json({ stripe }, 200)
        },
      )
      .post(
        '/profiles/:profileId/stripe/onboarding-link',
        on('stripe.links'),
        recentSignIn,
        validate('json', onboardingLinkSchema),
        async (c) => {
          const link = await connect.onboardingLink(
            ensureActor(c.get('actor')),
            c.req.valid('json').payee,
          )
          return c.json(link, 200)
        },
      )
      .post(
        '/profiles/:profileId/stripe/login-link',
        on('stripe.links'),
        recentSignIn,
        async (c) => {
          const link = await connect.loginLink(ensureActor(c.get('actor')))
          return c.json(link, 200)
        },
      )
      // ── the plan, what it gives and what is used of it (ADR 018) ──
      .get('/profiles/:profileId/plan', on('plan.read'), async (c) => {
        const plan = await plans.view(ensureActor(c.get('actor')).profileId)
        return c.json({ plan }, 200)
      })
      .put(
        '/profiles/:profileId/plan',
        on('plan.manage'),
        validate('json', choosePlanSchema),
        async (c) => {
          const plan = await plans.choose(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.valid('json'),
          )
          return c.json({ plan }, 200)
        },
      )
      .get(
        '/profiles/:profileId/files',
        on('plan.read'),
        validate('query', filesQuerySchema),
        async (c) => {
          const page = await files.list(ensureActor(c.get('actor')).profileId, c.req.valid('query'))
          return c.json(page, 200)
        },
      )
      .delete('/profiles/:profileId/files/:id', on('media.delete'), fileId, async (c) => {
        await files.remove(
          ensureUser(c.get('user')),
          ensureActor(c.get('actor')),
          c.req.param('id'),
        )
        return c.json({ ok: true }, 200)
      })
      // ── members and invitations ──
      .get('/profiles/:profileId/members', on('members.read'), async (c) =>
        c.json(await members.list(ensureActor(c.get('actor')).profileId), 200),
      )
      .post(
        '/profiles/:profileId/invitations',
        on('members.manage'),
        validate('json', inviteSchema),
        async (c) => {
          const sent = await members.invite(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.valid('json'),
          )
          return c.json(sent, 200)
        },
      )
      .post(
        '/profiles/:profileId/invitations/:id/resend',
        on('members.manage'),
        invitationId,
        async (c) => {
          const sent = await members.resend(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.param('id'),
          )
          return c.json(sent, 200)
        },
      )
      .patch(
        '/profiles/:profileId/invitations/:id',
        on('members.manage'),
        invitationId,
        validate('json', changeInvitationSchema),
        async (c) =>
          c.json(
            await members.changeInvitation(
              ensureUser(c.get('user')),
              ensureActor(c.get('actor')),
              c.req.param('id'),
              c.req.valid('json').access,
            ),
            200,
          ),
      )
      .delete(
        '/profiles/:profileId/invitations/:id',
        on('members.manage'),
        invitationId,
        async (c) =>
          c.json(
            await members.revoke(
              ensureUser(c.get('user')),
              ensureActor(c.get('actor')),
              c.req.param('id'),
            ),
            200,
          ),
      )
      .post(
        '/profiles/:profileId/invitations/:id/confirm',
        on('members.manage'),
        invitationId,
        async (c) =>
          c.json(
            await members.confirm(
              ensureUser(c.get('user')),
              ensureActor(c.get('actor')),
              c.req.param('id'),
            ),
            200,
          ),
      )
      // Leaving needs no capability: it is for a member, whatever their role. Registered before
      // `members/:userId` so that `me` is not read as a user ID.
      .delete('/profiles/:profileId/members/me', requireProfile(deps), async (c) => {
        await members.leave(ensureActor(c.get('actor')))
        return c.json({ ok: true }, 200)
      })
      .delete('/profiles/:profileId/members/:userId', on('members.manage'), memberId, async (c) =>
        c.json(
          await members.remove(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.param('userId'),
          ),
          200,
        ),
      )
      .patch(
        '/profiles/:profileId/members/:userId',
        on('members.manage'),
        memberId,
        validate('json', changeMemberSchema),
        async (c) =>
          c.json(
            await members.change(
              ensureUser(c.get('user')),
              ensureActor(c.get('actor')),
              c.req.param('userId'),
              c.req.valid('json'),
            ),
            200,
          ),
      )
      // ── earnings ──
      .get('/profiles/:profileId/earnings', on('earnings.read'), async (c) =>
        c.json({ earnings: await earnings.forProfile(ensureActor(c.get('actor'))) }, 200),
      )
      .get('/profiles/:profileId/earnings/reconcile', on('payouts.read'), async (c) =>
        c.json({ reconciliation: await earnings.reconcile(ensureActor(c.get('actor'))) }, 200),
      )
      .get('/profiles/:profileId/earnings/courses/:id', on('earnings.read'), courseId, async (c) =>
        c.json(
          { earnings: await earnings.forCourse(ensureActor(c.get('actor')), c.req.param('id')) },
          200,
        ),
      )
      // ── courses ──
      .get('/profiles/:profileId/courses', on('profile.read'), async (c) => {
        const items = await courses.listForProfile(ensureActor(c.get('actor')))
        return c.json({ items }, 200)
      })
      .post(
        '/profiles/:profileId/courses',
        on('course.create'),
        validate('json', createCourseSchema),
        async (c) => {
          const course = await courses.create(ensureActor(c.get('actor')), c.req.valid('json'))
          return c.json({ course }, 200)
        },
      )
      .get(
        '/profiles/:profileId/courses/:id',
        on('profile.read'),
        courseId,
        validate('query', courseViewQuerySchema),
        async (c) => {
          const course = await courses.view(ensureActor(c.get('actor')), c.req.param('id'), {
            published: c.req.valid('query').version === 'published',
          })
          return c.json({ course }, 200)
        },
      )
      .patch(
        '/profiles/:profileId/courses/:id',
        on('profile.read'),
        courseId,
        validate('json', updateCourseSchema),
        async (c) => {
          const course = await courses.update(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      .put(
        '/profiles/:profileId/courses/:id/price',
        on('course.setPrice'),
        courseId,
        validate('json', setPriceSchema),
        async (c) => {
          const course = await courses.setPrice(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').priceCents,
          )
          return c.json({ course }, 200)
        },
      )
      .delete('/profiles/:profileId/courses/:id', on('course.delete'), courseId, async (c) => {
        await courses.remove(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ ok: true }, 200)
      })
      // ── who can open it (ADR 029) ──
      .get('/profiles/:profileId/courses/:id/people', on('course.people'), courseId, async (c) =>
        c.json(
          { people: await members.coursePeople(ensureActor(c.get('actor')), c.req.param('id')) },
          200,
        ),
      )
      .put(
        '/profiles/:profileId/courses/:id/people',
        on('members.manage'),
        courseId,
        validate('json', setCoursePeopleSchema),
        async (c) => {
          const people = await members.setCoursePeople(
            ensureUser(c.get('user')),
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').userIds,
          )
          return c.json({ people }, 200)
        },
      )
      // ── who is editing (ADR 022) ──
      .post(
        '/profiles/:profileId/courses/:id/lock',
        on('course.editDraft'),
        courseId,
        validate('json', takeDraftLockSchema),
        async (c) => {
          const taken = await courses.takeLock(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').takeOverFrom,
          )
          return c.json(taken, 200)
        },
      )
      .put('/profiles/:profileId/courses/:id/lock', on('course.editDraft'), courseId, async (c) => {
        await courses.renewLock(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ ok: true }, 200)
      })
      .delete(
        '/profiles/:profileId/courses/:id/lock',
        on('course.editDraft'),
        courseId,
        async (c) => {
          await courses.releaseLock(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ ok: true }, 200)
        },
      )
      // ── draft, live, archived (ADR 021) ──
      .post(
        '/profiles/:profileId/courses/:id/publish',
        on('course.publish'),
        courseId,
        validate('json', publishCourseSchema),
        async (c) => {
          const course = await courses.publish(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      // ── versions of a published course (ADR 023) ──
      .post(
        '/profiles/:profileId/courses/:id/major-version',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.startMajorVersion(
            ensureActor(c.get('actor')),
            c.req.param('id'),
          )
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/courses/:id/draft',
        on('course.editDraft'),
        courseId,
        async (c) => {
          const course = await courses.startDraft(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .get('/profiles/:profileId/courses/:id/draft', on('profile.read'), courseId, async (c) => {
        const changes = await courses.draftChanges(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ changes }, 200)
      })
      .delete(
        '/profiles/:profileId/courses/:id/draft',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.discardDraft(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .post('/profiles/:profileId/courses/:id/hold', on('course.publish'), courseId, async (c) => {
        const course = await courses.hold(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ course }, 200)
      })
      .post(
        '/profiles/:profileId/courses/:id/resume',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.resume(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/courses/:id/archive',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.archive(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/courses/:id/restore',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.restore(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/courses/:id/preview-clip',
        on('course.publish'),
        courseId,
        async (c) => {
          const course = await courses.makePreview(ensureActor(c.get('actor')), c.req.param('id'))
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/courses/:id/lessons',
        on('profile.read'),
        courseId,
        validate('json', createLessonSchema),
        async (c) => {
          const course = await courses.addLesson(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      .put(
        '/profiles/:profileId/courses/:id/lessons/order',
        on('profile.read'),
        courseId,
        validate('json', reorderSchema),
        async (c) => {
          const course = await courses.reorderLessons(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').ids,
          )
          return c.json({ course }, 200)
        },
      )
      .put(
        '/profiles/:profileId/courses/:id/prerequisites',
        on('profile.read'),
        courseId,
        validate('json', coursePathsSchema),
        async (c) => {
          const course = await courses.setPaths(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').links,
          )
          return c.json({ course }, 200)
        },
      )
      // ── lessons ──
      .patch(
        '/profiles/:profileId/lessons/:id',
        on('profile.read'),
        lessonId,
        validate('json', updateLessonSchema),
        async (c) => {
          const course = await courses.updateLesson(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      .delete('/profiles/:profileId/lessons/:id', on('profile.read'), lessonId, async (c) => {
        const course = await courses.removeLesson(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ course }, 200)
      })
      .put(
        '/profiles/:profileId/lessons/:id/prerequisites',
        on('profile.read'),
        lessonId,
        validate('json', prerequisitesSchema),
        async (c) => {
          const course = await courses.setPrerequisites(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').prerequisiteIds,
          )
          return c.json({ course }, 200)
        },
      )
      .post(
        '/profiles/:profileId/lessons/:id/artefacts',
        on('profile.read'),
        lessonId,
        validate('json', createArtefactSchema),
        async (c) => {
          const course = await courses.addArtefact(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      .put(
        '/profiles/:profileId/lessons/:id/artefacts/order',
        on('profile.read'),
        lessonId,
        validate('json', reorderSchema),
        async (c) => {
          const course = await courses.reorderArtefacts(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').ids,
          )
          return c.json({ course }, 200)
        },
      )
      // ── artefacts ──
      .patch(
        '/profiles/:profileId/artefacts/:id',
        on('profile.read'),
        artefactId,
        validate('json', updateArtefactSchema),
        async (c) => {
          const course = await courses.updateArtefact(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
      .delete('/profiles/:profileId/artefacts/:id', on('profile.read'), artefactId, async (c) => {
        const course = await courses.removeArtefact(ensureActor(c.get('actor')), c.req.param('id'))
        return c.json({ course }, 200)
      })
      .put(
        '/profiles/:profileId/artefacts/:id/lesson',
        on('profile.read'),
        artefactId,
        validate('json', moveArtefactSchema),
        async (c) => {
          const course = await courses.moveArtefact(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json').lessonId,
          )
          return c.json({ course }, 200)
        },
      )
      .put(
        '/profiles/:profileId/artefacts/:id/quiz',
        on('profile.read'),
        artefactId,
        validate('json', upsertQuizSchema),
        async (c) => {
          const course = await courses.upsertQuiz(
            ensureActor(c.get('actor')),
            c.req.param('id'),
            c.req.valid('json'),
          )
          return c.json({ course }, 200)
        },
      )
  )
}
