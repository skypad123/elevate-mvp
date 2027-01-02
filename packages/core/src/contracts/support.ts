import { z } from 'zod'
import type { BankDisputeStatus } from '../domain/class-sales'
import type { ProfileStatus } from '../domain/permissions'
import type { ProfileSummary } from './auth'
import type { SeatRefundView } from './class-sales'
import { emailSchema, roleSchema, uuidSchema } from './common'
import type { MediaAssetView } from './media'
import type { OrganisationPlanView } from './plans'
import { siteSlugSchema } from './site'
import type {
  CourseSummary,
  LegalEntityView,
  MembersView,
  MoneyBreakdown,
  PayoutAccountStatus,
  ProfileView,
} from './teach'

export const setSiteSlugSchema = z.object({ siteSlug: siteSlugSchema })
export const commissionSchema = z.object({ commissionBps: z.number().int().min(0).max(5000) })
export const refundSchema = z.object({ reason: z.string().trim().min(3).max(500) })
export const grantRoleSchema = z.object({ role: roleSchema, grant: z.boolean() })
export const peopleQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  /**
   * `learner`: owns no profile and is not staff. `staff`: Support's Settings. `non_staff`: everyone
   * else, which is who People lists. Teachers are found through the organisations.
   */
  role: z.enum(['learner', 'staff', 'non_staff']).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})
export const profilesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['applied', 'approved', 'rejected']).optional(),
  /** Only the organisations on this plan. */
  planId: uuidSchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

export type PersonSummary = {
  id: string
  email: string
  name: string | null
  avatarUrl: string | null
  roles: z.infer<typeof roleSchema>[]
  createdAt: string
  /** The teaching profiles this person owns or belongs to. */
  profiles: ProfileSummary[]
}

export type PersonDetail = PersonSummary & {
  stats: { enrollments: number }
}

export type SupportProfileSummary = {
  id: string
  status: ProfileStatus
  displayName: string
  /** The plan it is on. */
  plan: { id: string; name: string }
  /** The address of its course site. Null on a closed profile that never had one. */
  siteSlug: string | null
  ownerId: string
  ownerEmail: string
  ownerName: string | null
  commissionBps: number
  /** The profile has an active payout account that can take charges. */
  payable: boolean
  /** The company it is paid as, when it is: its UEN and legal name. */
  uen: string | null
  legalName: string | null
  courseCount: number
  liveCourseCount: number
  /** Enrolments over all its courses; a learner on two courses counts twice. */
  enrolCount: number
  /** Its managers and writers; the owner is not among them. */
  memberCount: number
  /** Null while it is closed. */
  openedAt: string | null
}

export type SupportPayoutAccount = {
  id: string
  stripeAccountId: string | null
  businessType: 'individual' | 'company'
  status: PayoutAccountStatus
  detailsSubmitted: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  activatedAt: string | null
  /** Company accounts: when Support recorded that the legal name matches, and who did. */
  nameVerifiedAt: string | null
  nameVerifiedBy: string | null
  /** Company accounts: when Support recorded that it does not match, which stops payments. */
  nameMismatchAt: string | null
}

/** The company an organisation is paid as, as its owner stated it. */
export type SupportLegalEntity = LegalEntityView & {
  id: string
  checkedBy: string | null
  checkedAt: string | null
  registryDocument: MediaAssetView | null
}

export type SupportProfileDetail = {
  /** Support always sees what Elevate takes of a sale. */
  profile: ProfileView & { commissionBps: number }
  courses: CourseSummary[]
  payoutAccounts: SupportPayoutAccount[]
  /** The company it is paid as; null when a person is paid, or nobody has said yet. */
  legalEntity: SupportLegalEntity | null
  /** The plan it is on, what it uses of it, and the plans it can move to. */
  plan: OrganisationPlanView
  /** Everyone but its owner, and the invitations still waiting on someone. */
  members: MembersView
  /** Totals over every payment made to the profile's payout account. */
  earnings: MoneyBreakdown
}

/**
 * The legal-name check on a company's payout account: the name Stripe holds for the account
 * beside the name the company gave. It is a check afterwards: a company can be paid without it, and
 * a recorded mismatch stops payments. When Stripe returns no name,
 * Support reads it in the Stripe dashboard instead (`dashboardUrl`).
 */
export type NameCheckView = {
  payoutAccountId: string
  stripeAccountId: string
  stripeLegalName: string | null
  entityLegalName: string
  uen: string
  dashboardUrl: string
  status: PayoutAccountStatus
  chargesEnabled: boolean
  nameVerifiedAt: string | null
  nameVerifiedBy: string | null
  nameMismatchAt: string | null
  /** The decision recorded most recently, read from the audit log; `null` before the first. */
  lastDecision: NameCheckRecord | null
}

/** One recorded name-check decision, as the audit log holds it. */
export type NameCheckRecord = {
  match: boolean
  source: 'api' | 'dashboard'
  /** The Stripe name as it was seen when the decision was made. */
  stripeLegalName: string | null
  note: string | null
  decidedBy: string | null
  decidedAt: string
}

/**
 * Support's decision on the name check. `source` says where the Stripe name was read: from the
 * API (shown on the page) or in the Stripe dashboard. Read in the dashboard, the name is typed in
 * with the decision, so the audit entry holds both names whichever way it was read. A mismatch
 * needs a note for the owner.
 */
export const nameCheckSchema = z
  .object({
    match: z.boolean(),
    source: z.enum(['api', 'dashboard']),
    /** The legal name as the Stripe dashboard shows it. Needed, and only used, with `dashboard`. */
    stripeLegalName: z.string().trim().min(1).max(300).optional(),
    note: z.string().trim().max(2000).optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.match && (value.note?.length ?? 0) < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Say what does not match, so the owner can put it right',
      })
    }
    if (value.source === 'dashboard' && !value.stripeLegalName) {
      ctx.addIssue({
        code: 'custom',
        path: ['stripeLegalName'],
        message: 'Type the legal name as the Stripe dashboard shows it',
      })
    }
  })
export type NameCheckDecision = z.infer<typeof nameCheckSchema>

/**
 * Owner recovery, `super_admin` only, one of two ways. The owner stays and gets a new email
 * address; or another person becomes the owner, on a written authorisation.
 */
export const recoverOwnerSchema = z.union([
  z.object({ newEmail: emailSchema }).strict(),
  z
    .object({
      newOwnerUserId: uuidSchema,
      /** The uploaded authorisation: the owner's, or for a company one of its officers'. */
      authorisationMediaId: uuidSchema,
      /** False keeps the previous owner on the profile as a manager. */
      removePreviousOwner: z.boolean(),
    })
    .strict(),
])
export type RecoverOwner = z.infer<typeof recoverOwnerSchema>

export type TransactionSummary = {
  id: string
  paidAt: string
  status: 'succeeded' | 'refunded' | 'partially_refunded'
  amountCents: number
  refundedCents: number
  applicationFeeCents: number
  teacherNetCents: number
  learnerEmail: string
  /** The course or the class that was sold, and which of the two it is. */
  title: string
  kind: 'course' | 'class'
  profileId: string
  profileName: string
  payoutAccountId: string
}

export type TransactionDetail = TransactionSummary & {
  listPriceCents: number
  discountCents: number
  stripeFeeEstimateCents: number
  stripeFeeActualCents: number | null
  commissionCents: number
  platformNetCents: number | null
  promoCode: string | null
  enrollmentId: string
  enrollmentStatus: 'pending_payment' | 'active' | 'refunded' | 'cancelled'
  stripe: {
    checkoutSessionId: string
    paymentIntentId: string | null
    chargeId: string | null
    transferId: string | null
    applicationFeeId: string | null
    balanceTransactionId: string | null
    receiptUrl: string | null
  }
  refunds: Array<{
    id: string
    stripeRefundId: string
    amountCents: number
    reason: string | null
    requestedBy: string | null
    createdAt: string
  }>
  /** A class payment's class; null for a self-paced payment. */
  class: { id: string; name: string } | null
  /** A class payment's seat: the status of its enrolment. Null for a self-paced payment. */
  seatStatus: TransactionDetail['enrollmentStatus'] | null
  /** Null when the learner has not disputed the charge with their bank. */
  bankDisputeStatus: BankDisputeStatus | null
  /** The release job has marked a class payment released. False for a self-paced payment. */
  released: boolean
  /** A payout to a profile on manual payouts has marked the payment as paid. */
  paidOut: boolean
  /** What that payout paid for it; below zero when it took a refund's debt. Null when not paid. */
  paidOutCents: number | null
  /** The teacher's share after the refunds (`profileShareAfterRefunds`). */
  teacherNetAfterRefundsCents: number
  /** Elevate's net after the refunds; null while Stripe's fee is not known or after a lost dispute. */
  platformNetAfterRefundsCents: number | null
  /** A class payment's seat refund rows, oldest first. */
  seatRefunds: SeatRefundView[]
}

/** One row per payout account; the profile is shown beside it. */
export type PayoutLedgerRow = {
  payoutAccountId: string
  stripeAccountId: string | null
  payoutsEnabled: boolean
  profileId: string
  profileName: string
  ownerEmail: string
  transferCount: number
  transferredCents: number
  refundedCents: number
}

export type AuditEntry = {
  id: string
  action: string
  entityType: string
  entityId: string | null
  profileId: string | null
  actorEmail: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

export const transactionsQuerySchema = z.object({
  status: z.enum(['succeeded', 'refunded', 'partially_refunded']).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

/** Funnel metrics derived from analytics_events and enrolments (spec step 15). */
export type AnalyticsSummary = {
  generatedAt: string
  completion: { enrolled: number; completed: number; ratePercent: number | null }
  courses: Array<{
    courseId: string
    title: string
    enrolled: number
    completed: number
    ratePercent: number | null
  }>
  dropOff: { lessons: Array<{ position: number; starts: number }>; dropOffIndex: number | null }
  checkout: { started: number; completed: number; ratePercent: number | null }
  firstPayout: { teachersPaid: number; medianDays: number | null }
}
