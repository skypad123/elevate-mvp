import {
  ANALYTICS_EVENTS,
  type AuditEntry,
  type BankDisputeStatus,
  type EnrollmentRefundOutcome,
  type Page,
  type PayoutLedgerRow,
  type TransactionDetail,
  type TransactionSummary,
  UNFINISHED_SEAT_REFUND_STATUSES,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { translate } from '@elevate/i18n'
import { and, EmptyFilter, eq, exists, ilike, ne, or, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { learnerLocale } from '../lib/account-settings'
import { errors } from '../lib/errors'
import { elevateShare, paymentShare } from '../lib/share'
import type { SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { SEAT_REFUND_LABEL, seatRefundView, type Tx } from './seat-refunds.service'

/**
 * The reason recorded for a refund made in the Stripe dashboard. The learner's email shows its
 * translation (`email.refund.reasonStripe`) instead of this text.
 */
export const STRIPE_REFUND_REASON = 'Refunded in Stripe'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PaymentWithRelations = typeof s.payments.$inferSelect & {
  user: { email: string }
  course: { title: string } | null
  class: { name: string } | null
  profile: { displayName: string }
}

/** The relations every transaction row is shown with. */
const SUMMARY_RELATIONS = {
  user: { columns: { email: true } },
  course: { columns: { title: true } },
  class: { columns: { name: true } },
  profile: { columns: { displayName: true } },
} as const

/** What the payment was for, by name: a class, or a course. */
const soldTitle = (p: Pick<PaymentWithRelations, 'course' | 'class'>): string =>
  (p.class?.name ?? p.course?.title) as string

const encodeCursor = (offset: number) => Buffer.from(String(offset)).toString('base64url')
const decodeCursor = (cursor?: string) => {
  const n = cursor ? Number(Buffer.from(cursor, 'base64url').toString('utf8')) : 0
  return Number.isInteger(n) && n >= 0 ? n : 0
}

function summary(p: PaymentWithRelations): TransactionSummary {
  return {
    id: p.id,
    paidAt: p.paidAt.toISOString(),
    status: p.status,
    amountCents: p.amountCents,
    refundedCents: p.refundedCents,
    applicationFeeCents: p.applicationFeeCents,
    teacherNetCents: p.teacherNetCents,
    learnerEmail: p.user.email,
    title: soldTitle(p),
    kind: p.class ? 'class' : 'course',
    profileId: p.profileId,
    profileName: p.profile.displayName,
    payoutAccountId: p.payoutAccountId,
  }
}

export class TransactionsService {
  constructor(private readonly deps: Deps) {}

  async list(query: {
    status?: TransactionSummary['status']
    q?: string
    cursor?: string
    limit: number
  }): Promise<Page<TransactionSummary>> {
    const { db } = this.deps
    const like = query.q ? `%${query.q.replace(/[%_]/g, '\\$&')}%` : null
    const offset = decodeCursor(query.cursor)
    const rows = await db.query.payments.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        // Search matches the learner's email, the title of the course or class, or the
        // Stripe payment intent ID.
        // The callback's `payment` is the query's own alias for the table, which the subqueries
        // must refer to.
        ...(like
          ? {
              RAW: (payment) =>
                or(
                  exists(
                    db
                      .select({ one: sql`1` })
                      .from(s.users)
                      .where(and(eq(s.users.id, payment.userId), ilike(s.users.email, like))),
                  ),
                  exists(
                    db
                      .select({ one: sql`1` })
                      .from(s.courses)
                      .where(and(eq(s.courses.id, payment.courseId), ilike(s.courses.title, like))),
                  ),
                  exists(
                    db
                      .select({ one: sql`1` })
                      .from(s.classes)
                      .where(and(eq(s.classes.id, payment.classId), ilike(s.classes.name, like))),
                  ),
                  ilike(payment.stripePaymentIntentId, like),
                ) ?? EmptyFilter,
            }
          : {}),
      },
      orderBy: { paidAt: 'desc' },
      limit: query.limit + 1,
      offset,
      with: SUMMARY_RELATIONS,
    })
    return {
      items: rows.slice(0, query.limit).map(summary),
      nextCursor: rows.length > query.limit ? encodeCursor(offset + query.limit) : null,
    }
  }

  async detail(paymentId: string): Promise<TransactionDetail> {
    const p = await this.deps.db.query.payments.findFirst({
      where: { id: paymentId },
      with: {
        ...SUMMARY_RELATIONS,
        enrollment: { columns: { id: true, status: true } },
        promoCode: { columns: { code: true } },
        refunds: true,
        class: { columns: { id: true, name: true } },
        seatRefunds: { orderBy: { createdAt: 'asc' } },
      },
    })
    if (!p) throw errors.notFound('Payment')
    const requesters = new Map<string, string>()
    for (const r of p.refunds) {
      if (r.requestedBy && !requesters.has(r.requestedBy)) {
        const u = await this.deps.db.query.users.findFirst({
          where: { id: r.requestedBy },
          columns: { email: true },
        })
        if (u) requesters.set(r.requestedBy, u.email)
      }
    }
    return {
      ...summary(p),
      listPriceCents: p.listPriceCents,
      discountCents: p.discountCents,
      stripeFeeEstimateCents: p.stripeFeeEstimateCents,
      stripeFeeActualCents: p.stripeFeeActualCents,
      commissionCents: p.commissionCents,
      platformNetCents: p.platformNetCents,
      promoCode: p.promoCode?.code ?? null,
      enrollmentId: p.enrollment.id,
      enrollmentStatus: p.enrollment.status,
      stripe: {
        checkoutSessionId: p.stripeCheckoutSessionId,
        paymentIntentId: p.stripePaymentIntentId,
        chargeId: p.stripeChargeId,
        transferId: p.stripeTransferId,
        applicationFeeId: p.stripeApplicationFeeId,
        balanceTransactionId: p.stripeBalanceTransactionId,
        receiptUrl: p.receiptUrl,
      },
      refunds: p.refunds.map((r) => ({
        id: r.id,
        stripeRefundId: r.stripeRefundId,
        amountCents: r.amountCents,
        reason: r.reason,
        requestedBy: r.requestedBy ? (requesters.get(r.requestedBy) ?? null) : null,
        createdAt: r.createdAt.toISOString(),
      })),
      // A class payment's seat, so Support sees its refund state before acting on the payment.
      class: p.class ? { id: p.class.id, name: p.class.name } : null,
      seatStatus: p.classId !== null ? p.enrollment.status : null,
      bankDisputeStatus: (p.bankDisputeStatus as BankDisputeStatus | null) ?? null,
      released: p.releasedAt !== null,
      paidOut: p.payoutId !== null,
      paidOutCents: p.payoutId !== null ? p.paidOutCents : null,
      teacherNetAfterRefundsCents: paymentShare(p, p.refunds),
      platformNetAfterRefundsCents: elevateShare(p, p.refunds),
      seatRefunds: p.seatRefunds.map(seatRefundView),
    }
  }

  /** Full refund through Stripe (reverses the transfer and the application fee), then revokes access. */
  async refund(actor: SessionUser, paymentId: string, reason: string): Promise<TransactionDetail> {
    const { db, payments } = this.deps
    const p = await db.query.payments.findFirst({ where: { id: paymentId } })
    if (!p) throw errors.notFound('Payment')
    if (p.status === 'refunded')
      throw errors.conflict('already_refunded', 'This payment was already refunded')
    if (!p.stripePaymentIntentId)
      throw errors.conflict('no_payment_intent', 'This payment has no Stripe payment intent')
    // A seat refund under way would be counted twice; the seat refund row is retried or closed
    // from Support's payouts page instead.
    const unfinished = await db.query.seatRefunds.findFirst({
      where: { paymentId, status: { in: [...UNFINISHED_SEAT_REFUND_STATUSES] } },
      columns: { id: true },
    })
    if (unfinished)
      throw errors.conflict('refund_in_progress', 'A refund for this seat is already on its way')
    // A second click, or a retry after a lost answer, gets back the refund the first one made.
    const result = await payments.createRefund({
      paymentIntentId: p.stripePaymentIntentId,
      reason,
      metadata: { paymentId, actorId: actor.id },
      idempotencyKey: `support-refund:${paymentId}`,
    })
    const recorded = await this.applyRefund({
      paymentId,
      stripeRefundId: result.refundId,
      amountCents: result.amountCents,
      reason,
      requestedBy: actor.id,
    })
    await recordAudit(this.deps, {
      actorId: actor.id,
      action: 'payment.refund',
      entityType: 'payment',
      entityId: paymentId,
      profileId: p.profileId,
      metadata: { reason, amountCents: result.amountCents, stripeRefundId: result.refundId },
    })
    await trackEvent(this.deps, {
      userId: p.userId,
      name: ANALYTICS_EVENTS.refundIssued,
      properties: { paymentId, amountCents: result.amountCents },
    })
    if (recorded) await this.sendRefundNotices(paymentId, result.amountCents, reason)
    return this.detail(paymentId)
  }

  /**
   * Tells the learner and the owner of the profile that was paid. Sent once per refund: by
   * whichever of the Support action and the `charge.refunded` webhook records the refund first.
   */
  private async sendRefundNotices(
    paymentId: string,
    amountCents: number,
    reason: string,
  ): Promise<void> {
    const { db, env, mailer } = this.deps
    const p = await db.query.payments.findFirst({
      where: { id: paymentId },
      with: {
        ...SUMMARY_RELATIONS,
        user: true,
        enrollment: true,
        profile: { with: { owner: true } },
      },
    })
    if (!p) return
    const title = soldTitle(p)
    const amount = `${(amountCents / 100).toFixed(2)} SGD`
    // The learner's copy is in their account's language (ADR 010); the teacher's stays English.
    const lang = learnerLocale(p.user) ?? 'en'
    await mailer.send(
      simpleEmail({
        to: p.user.email,
        locale: lang,
        title: translate(lang, 'email.refund.title', { course: title }),
        paragraphs: [
          translate(lang, 'email.refund.refunded', { amount }),
          translate(lang, 'email.refund.reason', {
            reason:
              reason === STRIPE_REFUND_REASON
                ? translate(lang, 'email.refund.reasonStripe')
                : reason,
          }),
          // A refunded duplicate payment leaves the course in place (see applyRefund).
          ...(p.enrollment.status === 'refunded'
            ? [translate(lang, p.class ? 'email.refund.seatRemoved' : 'email.refund.accessRemoved')]
            : []),
        ],
      }),
    )
    await mailer.send(
      simpleEmail({
        to: p.profile.owner.email,
        title: `A sale of "${title}" was refunded`,
        paragraphs: [
          `${amount} was refunded to a learner who bought "${title}" from ${p.profile.displayName}.`,
          `Reason: ${reason}`,
          'Your earnings in Elevate Teach show the sale after this refund.',
        ],
        cta: { href: `${env.TEACH_URL}/p/${p.profileId}/earnings`, label: 'View earnings' },
      }),
    )
  }

  /**
   * The one ledger writer, shared by Support's action, the charge.refunded webhook and the seat
   * refund sender. Idempotent per Stripe refund id; returns whether this call recorded the refund
   * (false when it was already on record). The payment's refunded total is the sum of its ledger
   * rows, so each Stripe refund counts once.
   *
   * - `tx` joins the caller's open transaction; without it the call opens its own.
   * - `enrollment` is what happens to a class payment's enrollment: `refunded`, `cancelled` or
   *   `unchanged`, whether the refund is full or part. Without it a class payment gets `refunded`
   *   for a full refund and `unchanged` for a part one. Only the payment that the enrollment's
   *   session points at changes the enrollment, and a class payment never changes the course's
   *   enrol count. A self-paced payment behaves as it always has.
   * - `applicationFeeRefundedCents` is X, the part of Elevate's fee returned with this refund. A
   *   refund from outside stores null: Stripe returned the fee in proportion.
   * - For an account on manual payouts, a refund of a payment that a payout has already counted
   *   (it has a `payoutId`, or was paid before `manualSince`, inside the opening amounts) writes a
   *   `refund_after_payout` adjustment of what the refund changed the profile's share by.
   */
  async applyRefund(input: {
    paymentId: string
    stripeRefundId: string
    amountCents: number
    reason: string | null
    requestedBy: string | null
    applicationFeeRefundedCents?: number | null
    seatRefundId?: string | null
    enrollment?: EnrollmentRefundOutcome
    tx?: Tx
  }): Promise<boolean> {
    const { db } = this.deps
    const payment = await (input.tx ?? db).query.payments.findFirst({
      where: { id: input.paymentId },
    })
    if (!payment) return false
    // One transaction that locks the enrolment first, in the order fulfilment uses: refunds of
    // two payments of one enrolment are then recorded one after the other.
    const run = async (tx: Tx): Promise<boolean> => {
      const [enrollment] = await tx
        .select()
        .from(s.enrollments)
        .where(eq(s.enrollments.id, payment.enrollmentId))
        .for('update')
      const before = await tx
        .select({
          amountCents: s.refunds.amountCents,
          applicationFeeRefundedCents: s.refunds.applicationFeeRefundedCents,
        })
        .from(s.refunds)
        .where(eq(s.refunds.paymentId, payment.id))
      const inserted = await tx
        .insert(s.refunds)
        .values({
          paymentId: input.paymentId,
          stripeRefundId: input.stripeRefundId,
          amountCents: input.amountCents,
          reason: input.reason,
          requestedBy: input.requestedBy,
          applicationFeeRefundedCents: input.applicationFeeRefundedCents ?? null,
          seatRefundId: input.seatRefundId ?? null,
        })
        .onConflictDoNothing()
        .returning()
      const ledgerRow = inserted[0]
      if (!ledgerRow) return false
      const [p] = await tx.select().from(s.payments).where(eq(s.payments.id, input.paymentId))
      if (!p) return true
      const rows = [
        ...before,
        {
          amountCents: ledgerRow.amountCents,
          applicationFeeRefundedCents: ledgerRow.applicationFeeRefundedCents,
        },
      ]
      const refundedCents = rows.reduce((sum, r) => sum + r.amountCents, 0)
      const status = refundedCents >= p.amountCents ? 'refunded' : 'partially_refunded'
      await tx.update(s.payments).set({ refundedCents, status }).where(eq(s.payments.id, p.id))
      await this.adjustAfterPayout(tx, p, ledgerRow.id, before, rows)

      if (p.classId !== null) {
        const outcome = input.enrollment ?? (status === 'refunded' ? 'refunded' : 'unchanged')
        if (
          outcome !== 'unchanged' &&
          enrollment?.stripeCheckoutSessionId === p.stripeCheckoutSessionId
        ) {
          await tx
            .update(s.enrollments)
            .set({ status: outcome })
            .where(eq(s.enrollments.id, p.enrollmentId))
        }
        return true
      }

      // Only the payment that gave access takes it away: the enrolment points at that payment's
      // session. Refunding a second, duplicate payment leaves the enrolment and the count alone.
      if (
        status !== 'refunded' ||
        enrollment?.stripeCheckoutSessionId !== p.stripeCheckoutSessionId
      )
        return true
      // Another payment for it still stands (a duplicate not refunded yet): access moves to it.
      const [other] = await tx
        .select({ sessionId: s.payments.stripeCheckoutSessionId })
        .from(s.payments)
        .where(
          and(
            eq(s.payments.enrollmentId, p.enrollmentId),
            eq(s.payments.status, 'succeeded'),
            ne(s.payments.id, p.id),
          ),
        )
        .limit(1)
      if (other) {
        await tx
          .update(s.enrollments)
          .set({ stripeCheckoutSessionId: other.sessionId })
          .where(eq(s.enrollments.id, p.enrollmentId))
        return true
      }
      await tx
        .update(s.enrollments)
        .set({ status: 'refunded' })
        .where(eq(s.enrollments.id, p.enrollmentId))
      if (p.courseId)
        await tx
          .update(s.courses)
          .set({ enrolCount: sql`greatest(${s.courses.enrolCount} - 1, 0)` })
          .where(eq(s.courses.id, p.courseId))
      return true
    }
    if (input.tx) return run(input.tx)
    return db.transaction((tx) => run(tx as unknown as Tx))
  }

  /**
   * The `refund_after_payout` adjustment of a refund on a payment a payout has already counted,
   * for an account on manual payouts. Its amount is what the refund changed the profile's share
   * by, worked out by `profileShareAfterRefunds` (through `paymentShare`): X − R for a seat refund.
   */
  private async adjustAfterPayout(
    tx: Tx,
    p: typeof s.payments.$inferSelect,
    refundId: string,
    before: { amountCents: number; applicationFeeRefundedCents: number | null }[],
    after: { amountCents: number; applicationFeeRefundedCents: number | null }[],
  ): Promise<void> {
    const [account] = await tx
      .select({
        payoutMode: s.payoutAccounts.payoutMode,
        manualSince: s.payoutAccounts.manualSince,
      })
      .from(s.payoutAccounts)
      .where(eq(s.payoutAccounts.id, p.payoutAccountId))
    if (account?.payoutMode !== 'manual') return
    const counted =
      p.payoutId !== null ||
      (account.manualSince !== null && p.paidAt.getTime() < account.manualSince.getTime())
    if (!counted) return
    const share = (refunds: typeof before) => paymentShare(p, refunds)
    await tx
      .insert(s.payoutAdjustments)
      .values({
        payoutAccountId: p.payoutAccountId,
        kind: 'refund_after_payout',
        amountCents: share(after) - share(before),
        paymentId: p.id,
        refundId,
      })
      .onConflictDoNothing()
  }

  /** Webhook: charge.refunded (covers refunds made from the Stripe dashboard). */
  async applyChargeRefunded(
    charge: Record<string, unknown>,
  ): Promise<'applied' | 'ignored' | 'unmatched'> {
    const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : null
    const chargeId = typeof charge.id === 'string' ? charge.id : null
    const p = await this.deps.db.query.payments.findFirst({
      where: paymentIntentId
        ? { stripePaymentIntentId: paymentIntentId }
        : chargeId
          ? { stripeChargeId: chargeId }
          : { RAW: sql`false` },
    })
    if (!p) return 'unmatched'
    const listFrom = chargeId ?? p.stripeChargeId
    if (!listFrom) return 'ignored'
    // Each of the charge's refunds, under its own Stripe id. One Elevate made (Support's action,
    // or the refund of a second payment) may reach this before the action records it: its
    // metadata carries the reason and who asked, so the row and the notices are the same
    // whichever records it first.
    const refunds = (await this.deps.payments.listRefunds(listFrom))
      .filter((r) => r.status !== 'failed' && r.status !== 'canceled')
      .reverse()
    const known = new Set(
      (
        await this.deps.db.query.refunds.findMany({
          where: { paymentId: p.id },
          columns: { stripeRefundId: true },
        })
      ).map((r) => r.stripeRefundId),
    )
    // The release job's own seat refunds are left to it: it records each, and sends its emails,
    // once Stripe reports that the refund succeeded. They carry the row's label, and the job
    // stores their ids on the row.
    for (const row of await this.deps.db
      .select({ refundId: s.seatRefunds.stripeRefundId })
      .from(s.seatRefunds)
      .where(eq(s.seatRefunds.paymentId, p.id))) {
      if (row.refundId) known.add(row.refundId)
    }
    const recorded: Array<{ refundId: string; amountCents: number; reason: string }> = []
    for (const r of refunds) {
      if (known.has(r.refundId) || r.metadata[SEAT_REFUND_LABEL]) continue
      const reason = r.metadata.elevateReason || STRIPE_REFUND_REASON
      const added = await this.applyRefund({
        paymentId: p.id,
        stripeRefundId: r.refundId,
        amountCents: r.amountCents,
        reason,
        requestedBy: await this.requester(r.metadata.actorId),
      })
      if (added) recorded.push({ refundId: r.refundId, amountCents: r.amountCents, reason })
    }
    if (recorded.length === 0) return 'ignored'
    await recordAudit(this.deps, {
      actorId: null,
      action: 'payment.refund.webhook',
      entityType: 'payment',
      entityId: p.id,
      profileId: p.profileId,
      metadata: {
        refundedTotal: typeof charge.amount_refunded === 'number' ? charge.amount_refunded : null,
        stripeRefundIds: recorded.map((r) => r.refundId),
      },
    })
    // A refund made in the Stripe dashboard reaches us only here, so this is where its two
    // notices are sent. One that Elevate made is told about by whichever records it first.
    for (const r of recorded) await this.sendRefundNotices(p.id, r.amountCents, r.reason)
    return 'applied'
  }

  /** The user a refund's metadata names as having asked for it, if that user exists. */
  private async requester(actorId: string | undefined): Promise<string | null> {
    if (!actorId || !UUID.test(actorId)) return null
    const user = await this.deps.db.query.users.findFirst({
      where: { id: actorId },
      columns: { id: true },
    })
    return user?.id ?? null
  }

  /** One row per payout account that has been paid, with the profile it belongs to. */
  async payouts(): Promise<PayoutLedgerRow[]> {
    const { db } = this.deps
    const rows = await db
      .select({
        payoutAccountId: s.payments.payoutAccountId,
        transferCount: sql<number>`count(*) filter (where ${s.payments.stripeTransferId} is not null)::int`,
        transferredCents: sql<number>`coalesce(sum(${s.payments.teacherNetCents}), 0)::int`,
        refundedCents: sql<number>`coalesce(sum(${s.payments.refundedCents}), 0)::int`,
      })
      .from(s.payments)
      .groupBy(s.payments.payoutAccountId)
    const out: PayoutLedgerRow[] = []
    for (const r of rows) {
      const account = await db.query.payoutAccounts.findFirst({
        where: { id: r.payoutAccountId },
        with: { profile: { with: { owner: { columns: { email: true } } } } },
      })
      if (!account) continue
      out.push({
        payoutAccountId: account.id,
        stripeAccountId: account.stripeAccountId,
        payoutsEnabled: account.payoutsEnabled,
        profileId: account.profileId,
        profileName: account.profile.displayName,
        ownerEmail: account.profile.owner.email,
        transferCount: r.transferCount,
        transferredCents: r.transferredCents,
        refundedCents: r.refundedCents,
      })
    }
    return out.sort((a, b) => b.transferredCents - a.transferredCents)
  }

  async audit(cursor?: string, limit = 50): Promise<Page<AuditEntry>> {
    const offset = decodeCursor(cursor)
    const rows = await this.deps.db.query.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      limit: limit + 1,
      offset,
    })
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))]
    const actors = new Map<string, string>()
    for (const id of actorIds) {
      const u = await this.deps.db.query.users.findFirst({
        where: { id },
        columns: { email: true },
      })
      if (u) actors.set(id, u.email)
    }
    return {
      items: rows.slice(0, limit).map((r) => ({
        id: r.id,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        profileId: r.profileId,
        actorEmail: r.actorId ? (actors.get(r.actorId) ?? null) : null,
        metadata: r.metadata ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: rows.length > limit ? encodeCursor(offset + limit) : null,
    }
  }
}
