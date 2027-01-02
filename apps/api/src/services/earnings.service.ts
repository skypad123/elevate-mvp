import {
  CLASS_TIME_ZONE,
  type CourseEarningsView,
  can,
  EARNINGS_MONTHS,
  type EarningsMonth,
  type EarningsView,
  instantToZoned,
  type MoneyBreakdown,
  type ReconciliationView,
} from '@elevate/core'
import type { schema as s } from '@elevate/db'
import type { Deps } from '../deps'
import { givenCourses, givenPayments, runClasses } from '../lib/access'
import { errors } from '../lib/errors'
import { disputeLost, feeReturned, type LedgerAmounts, paymentShare } from '../lib/share'
import type { ProfileActor } from '../middleware/auth'
import { groupsWithVersions } from './course-versions'
import { PayoutsService } from './payouts.service'

/** A payment with the ledger rows its share is worked out from. */
type PaymentRow = typeof s.payments.$inferSelect & { refunds: LedgerAmounts[] }

/** The ledger columns every earnings query reads with a payment. */
const LEDGER = {
  refunds: { columns: { amountCents: true, applicationFeeRefundedCents: true } },
} as const

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@')
  return `${local.slice(0, 1)}***@${domain}`
}

/** The profile's share of one payment after its refunds and any lost bank dispute. */
const netOf = (p: PaymentRow) => paymentShare(p, p.refunds)
/** The part of Elevate's fee the payment's refunds returned to the profile. */
const feeReturnedOf = (p: PaymentRow) => feeReturned(p, p.refunds)

export function breakdown(rows: PaymentRow[]): MoneyBreakdown {
  const sum = (f: (p: PaymentRow) => number) => rows.reduce((n, p) => n + f(p), 0)
  return {
    paymentCount: rows.length,
    grossCents: sum((p) => p.amountCents),
    discountCents: sum((p) => p.discountCents),
    // The fee taken inside Elevate's fee at checkout, so that gross − these fees − commission −
    // refunded + feeReturned − disputeLost is the net. Elevate pays Stripe's actual fee, which can
    // differ.
    stripeFeeCents: sum((p) => p.stripeFeeEstimateCents),
    commissionCents: sum((p) => p.commissionCents),
    netCents: sum(netOf),
    refundedCents: sum((p) => p.refundedCents),
    feeReturnedCents: sum(feeReturnedOf),
    disputeLostCents: sum(disputeLost),
  }
}

/** `YYYY-MM` in Singapore. */
const monthOf = (at: Date) => instantToZoned(at, CLASS_TIME_ZONE).date.slice(0, 7)

/** The last `EARNINGS_MONTHS` months up to the one `now` is in, oldest first. */
export function byMonth(rows: PaymentRow[], now: Date): EarningsMonth[] {
  const [year, month] = monthOf(now).split('-').map(Number) as [number, number]
  const months = new Map<string, EarningsMonth>()
  for (let back = EARNINGS_MONTHS - 1; back >= 0; back--) {
    const key = new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7)
    months.set(key, { month: key, paymentCount: 0, grossCents: 0, netCents: 0 })
  }
  for (const p of rows) {
    const m = months.get(monthOf(p.paidAt))
    if (!m) continue
    m.paymentCount += 1
    m.grossCents += p.amountCents
    m.netCents += netOf(p)
  }
  return [...months.values()]
}

const LISTED_CLASS = { id: true, name: true, status: true, timeZone: true } as const
const LISTED = {
  id: true,
  title: true,
  slug: true,
  status: true,
  major: true,
  versionGroupId: true,
} as const

/**
 * Earnings are derived from stored Stripe events (payments + refunds), never settled separately.
 *
 * Every query here selects payments by payout account, not by profile or by course ownership:
 * earnings follow the account that was paid. Someone without `payouts.read` is shown the payments for
 * the courses and classes they were given, and nothing of the organisation's own (ADR 029).
 */
export class EarningsService {
  constructor(private readonly deps: Deps) {}

  private async profileWithAccount(profileId: string) {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      with: { payoutAccount: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    return profile
  }

  /** Totals over every payment made to the profile's payout account. */
  async totalsForProfile(profileId: string): Promise<MoneyBreakdown> {
    const { payoutAccount } = await this.profileWithAccount(profileId)
    if (!payoutAccount) return breakdown([])
    return breakdown(
      await this.deps.db.query.payments.findMany({
        where: { payoutAccountId: payoutAccount.id },
        with: LEDGER,
      }),
    )
  }

  async forProfile(actor: ProfileActor): Promise<EarningsView> {
    const { db } = this.deps
    const profile = await this.profileWithAccount(actor.profileId)
    const account = profile.payoutAccount
    const whole = can(actor, 'payouts.read')
    const rows = account
      ? await db.query.payments.findMany({
          where: { payoutAccountId: account.id, ...(whole ? {} : givenPayments(actor)) },
          orderBy: { paidAt: 'desc', createdAt: 'desc' },
          with: {
            ...LEDGER,
            course: { columns: LISTED },
            class: { columns: LISTED_CLASS },
            user: { columns: { email: true } },
          },
        })
      : []
    const byCourse = new Map<string, typeof rows>()
    const byClass = new Map<string, typeof rows>()
    for (const row of rows) {
      // A payment is for a course or for a class, never for both (ADR 027).
      const [group, id] = row.classId ? [byClass, row.classId] : [byCourse, row.courseId as string]
      group.set(id, [...(group.get(id) ?? []), row])
    }

    // The per-course figures come from the account's payments. The profile's own courses that
    // have not sold yet are listed too, with zeros, so the page shows every course as before.
    const listed = new Map(rows.flatMap((row) => (row.course ? [[row.course.id, row.course]] : [])))
    const ownCourses = await db.query.courses.findMany({
      where: givenCourses(actor),
      columns: LISTED,
    })
    for (const course of ownCourses) if (!listed.has(course.id)) listed.set(course.id, course)

    const classesSold = new Map(
      rows.flatMap((row) => (row.class ? [[row.class.id, row.class]] : [])),
    )
    const ownClasses = await db.query.classes.findMany({
      where: { ...runClasses(actor), status: 'published' },
      columns: LISTED_CLASS,
    })
    for (const cls of ownClasses) if (!classesSold.has(cls.id)) classesSold.set(cls.id, cls)
    const starts = await this.firstStarts([...classesSold.keys()])

    const several = await groupsWithVersions(
      db,
      [...listed.values()].map((c) => c.versionGroupId),
    )
    const courses = [...listed.values()]
      .map((c) => ({
        ...breakdown(byCourse.get(c.id) ?? []),
        courseId: c.id,
        title: c.title,
        slug: c.slug,
        status: c.status,
        major: several.has(c.versionGroupId) ? c.major : null,
      }))
      .sort((a, b) => b.netCents - a.netCents || a.title.localeCompare(b.title))
    return {
      scope: whole ? 'organisation' : 'given',
      totals: breakdown(rows),
      months: byMonth(rows, this.deps.now()),
      courses,
      classes: [...classesSold.values()]
        .map((c) => ({
          ...breakdown(byClass.get(c.id) ?? []),
          classId: c.id,
          name: c.name,
          status: c.status,
          startsAt: starts.get(c.id)?.toISOString() ?? null,
          timeZone: c.timeZone,
        }))
        .sort((a, b) => b.netCents - a.netCents || a.name.localeCompare(b.name)),
      recent: rows.slice(0, 20).map((p) => ({
        paymentId: p.id,
        title: (p.class?.name ?? p.course?.title) as string,
        kind: p.class ? 'class' : 'course',
        learner: maskEmail(p.user.email),
        amountCents: p.amountCents,
        netCents: netOf(p),
        status: p.status,
        paidAt: p.paidAt.toISOString(),
      })),
      stripe: {
        connected: whole && !!account?.stripeAccountId,
        chargesEnabled: whole && (account?.chargesEnabled ?? false),
        payoutsEnabled: whole && (account?.payoutsEnabled ?? false),
      },
      commissionBps: profile.commissionBps,
      // Class sales: held money and payouts, for a profile on manual payouts.
      ...(whole
        ? await new PayoutsService(this.deps).forProfile(actor)
        : { heldCents: 0, heldClasses: [], payouts: [], debtCents: 0 }),
    }
  }

  /** When each class starts, for those that have a date. */
  private async firstStarts(classIds: string[]): Promise<Map<string, Date>> {
    if (classIds.length === 0) return new Map()
    const rows = await this.deps.db.query.classBlocks.findMany({
      where: { classId: { in: classIds }, startsAt: { isNotNull: true } },
      columns: { classId: true, startsAt: true },
      orderBy: { startsAt: 'desc' },
    })
    // The earliest of a class is the last one written to its key.
    return new Map(rows.flatMap((b) => (b.startsAt ? [[b.classId, b.startsAt] as const] : [])))
  }

  async forCourse(actor: ProfileActor, courseId: string): Promise<CourseEarningsView> {
    const { db } = this.deps
    const { payoutAccount } = await this.profileWithAccount(actor.profileId)
    const whole = can(actor, 'payouts.read')
    const course = await db.query.courses.findFirst({
      where: { AND: [{ id: courseId }, whole ? {} : givenCourses(actor)] },
      columns: {
        id: true,
        title: true,
        slug: true,
        status: true,
        priceCents: true,
        profileId: true,
        major: true,
        versionGroupId: true,
      },
    })
    const rows = payoutAccount
      ? await db.query.payments.findMany({
          where: { courseId, payoutAccountId: payoutAccount.id },
          orderBy: { paidAt: 'desc', createdAt: 'desc' },
          with: {
            ...LEDGER,
            user: { columns: { email: true } },
            promoCode: { columns: { code: true } },
          },
        })
      : []
    // Visible when the profile owns the course, or its account was paid for it.
    if (!course || (course.profileId !== actor.profileId && rows.length === 0))
      throw errors.notFound('Course')
    return {
      course: {
        ...breakdown(rows),
        courseId: course.id,
        title: course.title,
        slug: course.slug,
        status: course.status,
        major: (await groupsWithVersions(db, [course.versionGroupId])).size ? course.major : null,
        priceCents: course.priceCents,
      },
      payments: rows.map((p) => ({
        paymentId: p.id,
        learner: maskEmail(p.user.email),
        amountCents: p.amountCents,
        discountCents: p.discountCents,
        stripeFeeCents: p.stripeFeeEstimateCents,
        commissionCents: p.commissionCents,
        netCents: netOf(p),
        refundedCents: p.refundedCents,
        feeReturnedCents: feeReturnedOf(p),
        status: p.status,
        promoCode: p.promoCode?.code ?? null,
        paidAt: p.paidAt.toISOString(),
      })),
    }
  }

  /** Compares Σ teacher net in our ledger with Stripe's transfers to the payout account. */
  async reconcile(actor: ProfileActor): Promise<ReconciliationView> {
    const { payoutAccount } = await this.profileWithAccount(actor.profileId)
    if (!payoutAccount?.stripeAccountId)
      throw errors.conflict('stripe_not_connected', 'Connect Stripe to reconcile earnings')
    const rows = await this.deps.db.query.payments.findMany({
      where: { payoutAccountId: payoutAccount.id },
      with: LEDGER,
    })
    const ledgerNetCents = breakdown(rows).netCents
    const stripeTransferTotalCents = await this.deps.payments.listTransferAmountCents(
      payoutAccount.stripeAccountId,
    )
    return {
      stripeTransferTotalCents,
      ledgerNetCents,
      differenceCents: stripeTransferTotalCents - ledgerNetCents,
      checkedAt: this.deps.now().toISOString(),
    }
  }
}
