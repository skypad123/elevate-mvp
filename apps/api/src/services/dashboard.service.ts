import {
  type BestClass,
  type BestCourse,
  can,
  type DashboardNeed,
  type DashboardView,
  dashboardPeriod,
  figure,
  type PaymentsState,
  type SalesFigures,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, eq, inArray, isNotNull, isNull, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { givenCoursesSql, givenPayments, runClasses, runClassesSql } from '../lib/access'
import { datedOnly } from '../lib/class-blocks'
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import { paymentShare } from '../lib/share'
import type { ProfileActor } from '../middleware/auth'
import { AttendanceService } from './attendance.service'
import { seatsTaken } from './class-checkout.service'
import { ClassesService } from './classes.service'
import { enrolCounts } from './course-versions'
import { CoursesService } from './courses.service'
import { PayoutsService } from './payouts.service'
import { PlansService } from './plans.service'

const DAY_MS = 24 * 60 * 60_000
/** A draft class waits for someone once its first session is this near. */
const CLASS_NEAR_MS = 45 * DAY_MS
/** Storage waits for someone once this much of it is used. */
const STORAGE_FULL = 0.9
/** How many rows a list of the dashboard has. */
const SHOWN = 4

type AccountRow = typeof s.payoutAccounts.$inferSelect

function paymentsState(account: AccountRow | null): PaymentsState {
  if (isPayable(account)) return 'on'
  if (!account?.stripeAccountId) return 'not_connected'
  return account.chargesEnabled && account.nameMismatchAt ? 'name_check' : 'onboarding'
}

/**
 * Teach's dashboard (ADR 030): one answer with what the actor may see of it. Each part asks `can`
 * once, and takes its courses, classes and payments through `lib/access.ts`, so an admin's figures
 * are of what they run, and a standard member is sent no money at all. It only reads.
 */
export class DashboardService {
  private readonly courses: CoursesService
  private readonly classes: ClassesService
  constructor(private readonly deps: Deps) {
    this.courses = new CoursesService(deps)
    this.classes = new ClassesService(deps)
  }

  async view(actor: ProfileActor): Promise<DashboardView> {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: actor.profileId },
      with: { payoutAccount: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    const account = profile.payoutAccount
    const classesOn = this.deps.env.CLASSES && can(actor, 'class.read')
    const [courses, allClasses, sales, held, plan] = await Promise.all([
      this.courses.forDashboard(actor),
      classesOn ? this.classes.list(actor) : [],
      can(actor, 'earnings.read') ? this.sales(actor, account) : null,
      can(actor, 'payouts.read') ? new PayoutsService(this.deps).forProfile(actor) : null,
      can(actor, 'plan.read') ? new PlansService(this.deps).summary(actor.profileId) : null,
    ])
    const payments = held
      ? {
          state: paymentsState(account),
          heldCents: held.heldCents,
          heldClasses: held.heldClasses.length,
        }
      : null

    const now = this.deps.now().getTime()
    const ahead = (at: string | null) => at !== null && Date.parse(at) > now
    const nextStart = (c: (typeof allClasses)[number]) =>
      Math.min(
        ...c.sessions.flatMap((x) =>
          x.startsAt && ahead(x.endsAt) ? [Date.parse(x.startsAt)] : [],
        ),
      )
    const current = allClasses.filter((c) => c.status !== 'cancelled')
    const upcoming = current
      .filter((c) => c.sessions.some((x) => ahead(x.endsAt)))
      .sort((a, b) => nextStart(a) - nextStart(b))
    const files = await this.fileCounts(upcoming.map((c) => c.id))

    const runsAll = can(actor, 'payouts.read')
    const everyCourse = actor.access.courses === 'all'
    const everyClass = actor.access.classes === 'all'
    const courseCount = new Set([...courses.drafts, ...courses.published].map((c) => c.courseId))
      .size
    const setup =
      runsAll && actor.role !== 'staff' && !(await this.hasLearner(actor))
        ? {
            made: courseCount + current.length > 0,
            look: profile.logoMediaId !== null || profile.avatarMediaId !== null,
            paid: isPayable(account),
            published:
              courses.published.length > 0 ||
              courses.drafts.some((d) => d.version.major > 1 || d.version.minor > 0) ||
              current.some((c) => c.status === 'published'),
          }
        : null

    return {
      given: runsAll
        ? null
        : {
            courses: await this.courseCount(actor),
            classes: current.filter((c) => c.status === 'draft' || ahead(c.lastBlockEndsAt)).length,
            everyCourse,
            everyClass,
          },
      setup,
      needs: [
        ...this.organisationNeeds(actor, {
          payments: setup ? null : payments,
          payout: held?.payouts[0] ?? null,
          plan,
        }),
        ...(classesOn ? await this.classNeeds(actor) : []),
        ...(can(actor, 'course.publish')
          ? courses.drafts
              .filter((d) => d.state === 'ready' && (!d.editor || d.editor.isViewer))
              .map(({ courseId, title, version }) => ({
                kind: 'course_ready' as const,
                courseId,
                title,
                version,
              }))
          : []),
      ],
      classes:
        classesOn && (can(actor, 'class.manage') || runsAll || allClasses.length > 0)
          ? { upcoming: upcoming.map((c) => ({ ...c, files: files.get(c.id) ?? 0 })) }
          : null,
      courses,
      sales,
      payments,
      plan: plan
        ? {
            name: plan.name,
            seats: { used: plan.usage.seats.used, limit: plan.usage.seats.limit },
            storage: {
              usedBytes: plan.usage.storage.usedBytes,
              limitBytes: plan.usage.storage.limitBytes,
            },
          }
        : null,
    }
  }

  // ── What waits for the actor ───────────────────────────────────────────────

  private organisationNeeds(
    actor: ProfileActor,
    of: {
      payments: DashboardView['payments']
      payout: { amountCents: number; payDate: string; payoutStatus: string | null } | null
      plan: Awaited<ReturnType<PlansService['summary']>> | null
    },
  ): DashboardNeed[] {
    const needs: DashboardNeed[] = []
    // Only the owner can settle it, and staff are not asked to settle anything.
    if (can(actor, 'stripe.links') && of.payments && of.payments.state !== 'on')
      needs.push({ kind: 'payments', state: of.payments.state })
    // A failed payout's money goes out with the next one, so only the newest matters.
    if (actor.role !== 'staff' && of.payout?.payoutStatus === 'failed')
      needs.push({
        kind: 'payout_failed',
        amountCents: of.payout.amountCents,
        payDate: of.payout.payDate,
      })
    const storage = of.plan?.usage.storage
    if (
      can(actor, 'media.delete') &&
      of.plan &&
      storage?.limitBytes &&
      storage.usedBytes >= storage.limitBytes * STORAGE_FULL
    )
      needs.push({
        kind: 'storage',
        usedBytes: storage.usedBytes,
        limitBytes: storage.limitBytes,
        planName: of.plan.name,
      })
    return needs
  }

  private async classNeeds(actor: ProfileActor): Promise<DashboardNeed[]> {
    const needs: DashboardNeed[] = []
    if (can(actor, 'attendance.review'))
      for (const dispute of await new AttendanceService(this.deps).openDisputes(actor))
        needs.push({ kind: 'dispute', ...dispute })
    if (!can(actor, 'class.manage')) return needs
    const near = this.deps.now().getTime() + CLASS_NEAR_MS
    const drafts = (await this.classes.datedDrafts(actor))
      .filter(({ startsAt }) => startsAt.getTime() <= near)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    for (const { row, startsAt, problems } of drafts)
      needs.push({
        kind: 'class_draft',
        classId: row.id,
        className: row.name,
        problem: problems[0] ?? null,
        startsAt: startsAt.toISOString(),
        timeZone: row.timeZone,
      })
    return needs
  }

  // ── What was sold ──────────────────────────────────────────────────────────

  private async sales(
    actor: ProfileActor,
    account: AccountRow | null,
  ): Promise<DashboardView['sales']> {
    const { db } = this.deps
    const now = this.deps.now()
    const { before, from, to } = dashboardPeriod(now)
    // By payout account, as Earnings is: the two pages count the same payments.
    const rows = account
      ? await db.query.payments.findMany({
          where: {
            payoutAccountId: account.id,
            paidAt: { gte: before },
            ...(can(actor, 'payouts.read') ? {} : givenPayments(actor)),
          },
          with: {
            refunds: { columns: { amountCents: true, applicationFeeRefundedCents: true } },
            course: { columns: { versionGroupId: true } },
          },
        })
      : []
    const figures = (of: typeof rows, firsts: Date[]): SalesFigures => ({
      // A sale that was given back in full was not one in the end.
      sold: figure(
        of.filter((p) => p.status !== 'refunded').map((p) => ({ at: p.paidAt, value: 1 })),
        now,
      ),
      netCents: figure(
        of.map((p) => ({ at: p.paidAt, value: paymentShare(p, p.refunds) })),
        now,
      ),
      learners: figure(
        firsts.map((at) => ({ at, value: 1 })),
        now,
      ),
    })
    /** What sold most in these 30 days; of two that sold as many, the one that brought in more. */
    const best = (
      of: typeof rows,
      idOf: (p: (typeof rows)[number]) => string | null | undefined,
    ) => {
      const sums = new Map<string, { sold: number; grossCents: number }>()
      for (const p of of) {
        const id = idOf(p)
        if (!id || p.paidAt < from || p.status === 'refunded') continue
        const sum = sums.get(id) ?? { sold: 0, grossCents: 0 }
        sums.set(id, { sold: sum.sold + 1, grossCents: sum.grossCents + p.amountCents })
      }
      return [...sums]
        .sort(([, a], [, b]) => b.sold - a.sold || b.grossCents - a.grossCents)
        .slice(0, SHOWN)
    }
    const ofClasses = rows.filter((p) => p.classId)
    const ofCourses = rows.filter((p) => !p.classId)
    const [classFirsts, courseFirsts, bestClasses, bestCourses] = await Promise.all([
      this.firstEnrolments(and(isNotNull(s.enrollments.classId), runClassesSql(actor)) as SQL),
      this.firstEnrolments(and(isNull(s.enrollments.classId), givenCoursesSql(actor)) as SQL),
      this.bestClasses(
        actor,
        best(ofClasses, (p) => p.classId),
      ),
      this.bestCourses(
        actor,
        best(ofCourses, (p) => p.course?.versionGroupId),
      ),
    ])
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      classes: { ...figures(ofClasses, classFirsts), best: bestClasses },
      courses: { ...figures(ofCourses, courseFirsts), best: bestCourses },
    }
  }

  /** When each learner first joined something that `where` allows, if that was in these 60 days. */
  private async firstEnrolments(where: SQL): Promise<Date[]> {
    const { before } = dashboardPeriod(this.deps.now())
    const first = sql<string>`min(${s.enrollments.enrolledAt})`
    const rows = await this.deps.db
      .select({ at: first })
      .from(s.enrollments)
      .leftJoin(s.courses, eq(s.courses.id, s.enrollments.courseId))
      .leftJoin(s.classes, eq(s.classes.id, s.enrollments.classId))
      .where(and(isNotNull(s.enrollments.enrolledAt), where))
      .groupBy(s.enrollments.userId)
      .having(sql`${first} >= ${before.toISOString()}::timestamptz`)
    return rows.map((r) => new Date(r.at))
  }

  private async bestClasses(
    actor: ProfileActor,
    sums: [string, { sold: number; grossCents: number }][],
  ): Promise<BestClass[]> {
    if (sums.length === 0) return []
    const { db } = this.deps
    const now = this.deps.now()
    const rows = await db.query.classes.findMany({
      where: { AND: [runClasses(actor), { id: { in: sums.map(([id]) => id) } }] },
      with: { blocks: { columns: { startsAt: true, endsAt: true } } },
    })
    const out = await Promise.all(
      sums.map(async ([id, sum]) => {
        const row = rows.find((r) => r.id === id)
        if (!row) return null
        const dated = datedOnly(row.blocks)
        const starts = dated.map((b) => b.startsAt.getTime())
        return {
          classId: id,
          name: row.name,
          ...sum,
          startsAt: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
          timeZone: row.timeZone,
          ended: dated.length > 0 && dated.every((b) => b.endsAt <= now),
          seatsLeft: Math.max(0, row.seats - (await seatsTaken(db, id, now))),
        }
      }),
    )
    return out.filter((c) => c !== null)
  }

  private async bestCourses(
    actor: ProfileActor,
    sums: [string, { sold: number; grossCents: number }][],
  ): Promise<BestCourse[]> {
    if (sums.length === 0) return []
    const { db } = this.deps
    const ids = sums.map(([id]) => id)
    const rows = await db
      .select({
        id: s.courses.id,
        groupId: s.courses.versionGroupId,
        title: s.courses.title,
        priceCents: s.courses.priceCents,
        major: s.courses.major,
      })
      .from(s.courses)
      .where(
        and(
          givenCoursesSql(actor),
          inArray(s.courses.versionGroupId, ids),
          isNotNull(s.courses.publishedAt),
        ),
      )
    const counts = await enrolCounts(db, ids)
    return sums.flatMap(([id, sum]) => {
      // The newest version that was published stands for the course.
      const row = rows.filter((r) => r.groupId === id).sort((a, b) => b.major - a.major)[0]
      return row
        ? [
            {
              courseId: row.id,
              title: row.title,
              ...sum,
              learners: counts.get(id) ?? 0,
              priceCents: row.priceCents,
            },
          ]
        : []
    })
  }

  // ── Counts ─────────────────────────────────────────────────────────────────

  private async fileCounts(classIds: string[]): Promise<Map<string, number>> {
    if (classIds.length === 0) return new Map()
    const rows = await this.deps.db
      .select({ id: s.classFiles.classId, n: sql<number>`count(*)::int` })
      .from(s.classFiles)
      .where(inArray(s.classFiles.classId, classIds))
      .groupBy(s.classFiles.classId)
    return new Map(rows.map((r) => [r.id, r.n]))
  }

  private async courseCount(actor: ProfileActor): Promise<number> {
    const [row] = await this.deps.db
      .select({ n: sql<number>`count(distinct ${s.courses.versionGroupId})::int` })
      .from(s.courses)
      .where(and(givenCoursesSql(actor), sql`${s.courses.status} <> 'archived'`))
    return row?.n ?? 0
  }

  private async hasLearner(actor: ProfileActor): Promise<boolean> {
    const found = await this.deps.db.query.enrollments.findFirst({
      where: {
        enrolledAt: { isNotNull: true },
        OR: [{ course: { profileId: actor.profileId } }, { class: { profileId: actor.profileId } }],
      },
      columns: { id: true },
    })
    return found !== undefined
  }
}
