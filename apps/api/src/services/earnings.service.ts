import {
  CLASS_TIME_ZONE,
  type CourseEarningsView,
  EARNINGS_MONTHS,
  type EarningsMonth,
  type EarningsView,
  instantToZoned,
  type MoneyBreakdown,
  type ReconciliationView,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { inArray, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import { disputeLost, feeReturned, type LedgerAmounts, paymentShare } from '../lib/share'
import type { ProfileActor } from '../middleware/auth'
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

/**
 * Earnings are derived from stored Stripe events (payments + refunds), never settled separately.
 *
 * Every query here selects payments by payout account, not by profile or by course ownership:
 * earnings follow the account that was paid.
 */
const LISTED = {
  id: true,
  title: true,
  slug: true,
  status: true,
  major: true,
  versionGroupId: true,
} as const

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
    const rows = account
      ? await db.query.payments.findMany({
          where: { payoutAccountId: account.id },
          orderBy: { paidAt: 'desc', createdAt: 'desc' },
          with: {
            ...LEDGER,
            course: { columns: LISTED },
            user: { columns: { email: true } },
          },
        })
      : []
    const byCourse = new Map<string, typeof rows>()
    for (const row of rows) byCourse.set(row.courseId, [...(byCourse.get(row.courseId) ?? []), row])

    // The per-course figures come from the account's payments. The profile's own courses that
    // have not sold yet are listed too, with zeros, so the page shows every course as before.
    const listed = new Map(rows.map((row) => [row.courseId, row.course]))
    const ownCourses = await db.query.courses.findMany({
      where: { profileId: actor.profileId },
      columns: LISTED,
    })
    for (const course of ownCourses) if (!listed.has(course.id)) listed.set(course.id, course)

    const several = await this.withVersions([...listed.values()].map((c) => c.versionGroupId))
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
      totals: breakdown(rows),
      months: byMonth(rows, this.deps.now()),
      courses,
      recent: rows.slice(0, 20).map((p) => ({
        paymentId: p.id,
        courseTitle: p.course.title,
        learner: maskEmail(p.user.email),
        amountCents: p.amountCents,
        netCents: netOf(p),
        status: p.status,
        paidAt: p.paidAt.toISOString(),
      })),
      stripe: {
        connected: !!account?.stripeAccountId,
        chargesEnabled: account?.chargesEnabled ?? false,
        payoutsEnabled: account?.payoutsEnabled ?? false,
      },
      commissionBps: profile.commissionBps,
      // Class sales: held money and payouts, for a profile on manual payouts.
      ...(await new PayoutsService(this.deps).forProfile(actor)),
    }
  }

  /** Those of the courses that have more than one major version (ADR 023). */
  private async withVersions(groupIds: string[]): Promise<Set<string>> {
    if (groupIds.length === 0) return new Set()
    const rows = await this.deps.db
      .select({ id: s.courses.versionGroupId })
      .from(s.courses)
      .where(inArray(s.courses.versionGroupId, groupIds))
      .groupBy(s.courses.versionGroupId)
      .having(sql`count(*) > 1`)
    return new Set(rows.map((r) => r.id))
  }

  async forCourse(actor: ProfileActor, courseId: string): Promise<CourseEarningsView> {
    const { db } = this.deps
    const { payoutAccount } = await this.profileWithAccount(actor.profileId)
    const course = await db.query.courses.findFirst({
      where: { id: courseId },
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
        major: (await this.withVersions([course.versionGroupId])).size ? course.major : null,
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
