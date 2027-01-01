import { z } from 'zod'
import { courseCategorySchema } from '../domain/categories'
import { COURSE_PREVIEW, type CoursePreviewState } from '../domain/course-preview'
import { quizDefinitionSchema } from '../domain/quiz'
import { richTextDocSchema } from '../domain/richtext'
import { ENTITY_TYPES, type EntityType, isValidUen, normaliseUen, UEN_EXAMPLE } from '../domain/uen'
import type { HeldClassView, ProfilePayoutView } from './class-sales'
import { emailSchema, uuidSchema } from './common'
import type { PlanUsage } from './plans'
import { siteSlugSchema } from './site'

/**
 * The form that opens an organisation: what learners see of it, and nothing else. It is the same
 * for everyone. Who is paid, a person or a company, is asked when payments are set up (`payeeSchema`).
 */
export const openOrganisationSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  headline: z.string().trim().min(5).max(120),
  bio: z.string().trim().min(50).max(3000),
  /** The address of the course site. Left out, it is made from the name. */
  siteSlug: siteSlugSchema.optional(),
})
export type OpenOrganisation = z.infer<typeof openOrganisationSchema>

export const entityTypeSchema = z.enum(ENTITY_TYPES)

/**
 * Who an organisation is paid as. Stripe makes one kind of account for a person and another for a
 * company, and the kind cannot change afterwards, so it is asked once, before the account is made.
 * A company also gives what Support compares with Stripe's legal name: its UEN, legal name and
 * legal form. The UEN is checked for format only (`domain/uen.ts`).
 */
export const payeeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('individual') }),
  z
    .object({
      kind: z.literal('company'),
      uen: z.string().max(40).transform(normaliseUen),
      legalName: z.string().trim().min(2).max(200),
      entityType: entityTypeSchema,
    })
    .superRefine((v, ctx) => {
      if (!isValidUen(v.uen, v.entityType)) {
        ctx.addIssue({
          code: 'custom',
          path: ['uen'],
          message: `That is not the UEN of this kind of company. It looks like ${UEN_EXAMPLE[v.entityType]}.`,
        })
      }
    }),
])
export type Payee = z.infer<typeof payeeSchema>
/** What a client sends: the UEN as typed, before it is trimmed and upper-cased. */
export type PayeeInput = z.input<typeof payeeSchema>

/** `payee` is needed the first time, and refused once the Stripe account exists. */
export const onboardingLinkSchema = z.object({ payee: payeeSchema.optional() })

export const createCourseSchema = z.object({
  title: z.string().trim().min(3).max(120),
  category: courseCategorySchema,
})
export type CreateCourse = z.infer<typeof createCourseSchema>

export const updateCourseSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  summary: z.string().trim().max(400).nullable().optional(),
  descriptionJson: richTextDocSchema.nullable().optional(),
  category: courseCategorySchema.optional(),
  thumbnailMediaId: uuidSchema.nullable().optional(),
  /** The hover preview's setting. An empty video or start means the default (ADR 011). */
  previewEnabled: z.boolean().optional(),
  previewMediaId: uuidSchema.nullable().optional(),
  previewStartSeconds: z
    .number()
    .int()
    .min(0)
    .max(COURSE_PREVIEW.maxStartSeconds)
    .multipleOf(COURSE_PREVIEW.startStepSeconds)
    .nullable()
    .optional(),
})
export type UpdateCourse = z.infer<typeof updateCourseSchema>

/** `GET courses/:id`: `draft=1` asks for the rows of the course's open change set. */
export const courseViewQuerySchema = z.object({ draft: z.literal('1').optional() })

/** Price has its own route, so a role can edit a course's details without being able to price it. */
export const setPriceSchema = z.object({ priceCents: z.number().int().min(0).max(1_000_000) })
export type SetPrice = z.infer<typeof setPriceSchema>

export const createLessonSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(400).nullable().optional(),
})
export const updateLessonSchema = createLessonSchema.partial()

export const reorderSchema = z.object({ ids: z.array(uuidSchema).min(1).max(500) })

export const prerequisitesSchema = z.object({ prerequisiteIds: z.array(uuidSchema).max(50) })

export const artefactTypeSchema = z.enum(['video', 'audio', 'text', 'quiz'])

export const createArtefactSchema = z.object({
  type: artefactTypeSchema,
  title: z.string().trim().min(1).max(120),
})
export const updateArtefactSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mediaAssetId: uuidSchema.nullable().optional(),
  contentJson: richTextDocSchema.nullable().optional(),
  durationSeconds: z.number().int().min(0).nullable().optional(),
})

export const upsertQuizSchema = quizDefinitionSchema

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().min(5).max(120).optional(),
  bio: z.string().trim().min(50).max(3000).optional(),
  /** An uploaded image; `null` removes the avatar. */
  avatarMediaId: uuidSchema.nullable().optional(),
  /** The course site's logo, an uploaded image; `null` goes back to Elevate's. */
  logoMediaId: uuidSchema.nullable().optional(),
})
export type UpdateProfile = z.infer<typeof updateProfileSchema>

// ── Members and invitations ──────────────────────────────────────────────────

/** The roles a member can hold. The owner is not a member and has no row here. */
export const membershipRoleSchema = z.enum(['manager', 'writer'])
export type MembershipRole = z.infer<typeof membershipRoleSchema>

export const inviteSchema = z.object({ email: emailSchema, role: membershipRoleSchema })
export type Invite = z.infer<typeof inviteSchema>

export const changeRoleSchema = z.object({ role: membershipRoleSchema })

export type MemberView = {
  userId: string
  name: string | null
  email: string
  role: MembershipRole
  addedAt: string
  /** The name or email of whoever added them; null when that account no longer exists. */
  addedBy: string | null
}

export type InvitationStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'accepted'
  | 'revoked'
  | 'expired'

export type InvitationView = {
  id: string
  email: string
  role: MembershipRole
  status: InvitationStatus
  /** The name or email of whoever sent it. */
  invitedBy: string | null
  /** Set once the link was used: the address that used it, which can differ from `email`. */
  acceptedByEmail: string | null
  expiresAt: string
  createdAt: string
}

/**
 * `GET members`: managers and writers, the invitations still waiting on someone, and how many of
 * the plan's seats are taken. The owner takes one, and so does an open invitation.
 */
export type MembersView = {
  members: MemberView[]
  invitations: InvitationView[]
  seats: PlanUsage['seats']
}

/** What the invitation page shows before the invitee signs in. */
export type InvitationPreview = {
  profileName: string
  role: MembershipRole
  invitedByName: string | null
  expiresAt: string
  status: InvitationStatus
}

/** The result of using an invitation link. */
export type InvitationAccepted = {
  profileId: string
  profileName: string
  role: MembershipRole
  /** `awaiting_confirmation`: a manager invitation used from another address waits for the owner. */
  status: 'accepted' | 'awaiting_confirmation'
}

export type PayoutAccountStatus = 'onboarding' | 'active'

export type StripeBusinessType = 'individual' | 'company'

/**
 * A profile's Stripe payout account. `active` means it can be paid: Stripe allows charges, and
 * Support has not recorded that Stripe's legal name for a `company` account is another company's
 * (`nameMismatch`).
 */
export type PayoutView = {
  status: PayoutAccountStatus
  businessType: StripeBusinessType
  detailsSubmitted: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  /** Support recorded that the legal name on a company's account is another company's. */
  nameMismatch: boolean
  /** The account has been active at some point, even if it is not now. */
  activated: boolean
}

/** What the Stripe page shows; `connected` is false until the profile has a Stripe account. */
export type StripeStatusView = {
  connected: boolean
  status: PayoutAccountStatus | null
  businessType: StripeBusinessType | null
  detailsSubmitted: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  /** Support recorded that the legal name on a company's account is another company's. */
  nameMismatch: boolean
}

export type EntityCheckStatus = 'pending' | 'verified' | 'rejected'

/** The registered company an organisation is paid as, as the people in it see it. */
export type LegalEntityView = {
  uen: string
  legalName: string
  entityType: EntityType
  checkStatus: EntityCheckStatus
  rejectionReason: string | null
}

export type ProfileView = {
  id: string
  status: ProfileStatus
  displayName: string
  /** The address of the course site. Null on a profile that was refused before ADR 017. */
  siteSlug: string | null
  /** Where learners find the profile's courses. Null while the profile is closed. */
  siteUrl: string | null
  headline: string | null
  bio: string | null
  credentials: string | null
  teachingSampleUrl: string | null
  teachingSampleMediaId: string | null
  avatarMediaId: string | null
  avatarUrl: string | null
  /** The profile's own logo on its course site; null while the site shows Elevate's. */
  logoMediaId: string | null
  logoUrl: string | null
  reviewNote: string | null
  commissionBps: number
  /** Null until the profile starts Stripe onboarding. */
  payout: PayoutView | null
  /** The company it is paid as; null when a person is paid, or nobody has said yet. */
  legalEntity: LegalEntityView | null
  owner: { id: string; email: string; name: string | null }
  /** True when the caller is platform staff acting on this profile, not its owner or a member. */
  actingAsStaff: boolean
  /** The `CLASSES` server setting: the Teach portal shows Classes only when it is on. */
  classesEnabled: boolean
  /** When the profile opened, or was approved before ADR 017. Null while it is closed. */
  openedAt: string | null
}

// ── Course builder views ─────────────────────────────────────────────────────
import type { PublishCheck } from '../domain/course-validation'
import type { ProfileStatus } from '../domain/permissions'
import type { QuizDefinition } from '../domain/quiz'
import type { RichTextDoc } from '../domain/richtext'
import type { MediaAssetView } from './media'

/** Its teacher publishes a draft; nobody reviews it in between (ADR 017). */
export type CourseStatus = 'draft' | 'live'
export type ArtefactType = 'video' | 'audio' | 'text' | 'quiz'

export type ArtefactView = {
  id: string
  /** In a draft tree: the live artefact this one was copied from; null for a new one. */
  sourceId: string | null
  lessonId: string
  type: ArtefactType
  title: string
  position: number
  durationSeconds: number | null
  media: MediaAssetView | null
  contentJson: RichTextDoc | null
  quiz: QuizDefinition | null
}

export type LessonView = {
  id: string
  /** In a draft tree: the live lesson this one was copied from; null for a new one. */
  sourceId: string | null
  courseId: string
  title: string
  summary: string | null
  position: number
  prerequisiteIds: string[]
  artefacts: ArtefactView[]
}

/**
 * What Teach and Support are told about a course's hover preview. `resolved` and `state` are
 * worked out by the API, so the portals do not apply the rule again.
 */
export type CoursePreviewView = {
  enabled: boolean
  /** The saved choice; null is the default. */
  mediaId: string | null
  /** The saved choice; null is the default. */
  startSeconds: number | null
  /** What the rule picks now. */
  resolved: { mediaId: string; startSeconds: number } | null
  /** The usable live videos, in the rule's order; the first is the default video. */
  videos: Array<{
    mediaId: string
    lessonTitle: string
    itemTitle: string
    durationSeconds: number
    /** The allowed starts, in seconds. */
    starts: number[]
    /** The allowance less the clips already fetched, never below 0. */
    changesLeft: number
  }>
  /** The stored clip, only when a visitor can see it. */
  clipUrl: string | null
  state: CoursePreviewState
}

export type CourseView = {
  id: string
  slug: string
  title: string
  summary: string | null
  descriptionJson: RichTextDoc | null
  category: string
  priceCents: number
  currency: string
  status: CourseStatus
  thumbnail: MediaAssetView | null
  preview: CoursePreviewView
  /** `payable`: the profile has an active payout account that can take charges. */
  profile: { id: string; displayName: string; ownerEmail: string; payable: boolean }
  /**
   * Which tree `lessons` is: the live rows, or the rows of the open change set (asked for with
   * `?draft=1`). A draft tree has its own IDs; each item's `sourceId` is its live counterpart.
   */
  viewing: 'live' | 'draft'
  /** The course's open change set, if a writer has edits waiting for approval. */
  changeSet: { id: string; openedBy: string | null; openedAt: string } | null
  lessons: LessonView[]
  checklist: PublishCheck
  enrolCount: number
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type CourseSummary = {
  id: string
  slug: string
  title: string
  category: string
  status: CourseStatus
  priceCents: number
  thumbnailUrl: string | null
  lessonCount: number
  artefactCount: number
  enrolCount: number
  profileId: string
  profileName: string
  ownerEmail: string
  /** A writer's edits to this live course are waiting for approval. */
  pendingChanges: boolean
  updatedAt: string
}

// ── Change sets: a writer's edits to a live course ───────────────────────────

/** A prerequisite link between two lessons, as stored when a change set is opened. */
export type PrerequisiteLink = { lessonId: string; prerequisiteId: string }

export type ChangeSetStatus = 'open' | 'approved' | 'discarded'

/**
 * One thing the change set would change. The IDs are those of the lesson or artefact in the live
 * tree and in the draft tree, so a screen can show the two versions:
 * - `prerequisites` is a lesson whose prerequisite list changed; its IDs are the lesson's;
 * - `quiz` is an artefact whose quiz changed; its IDs are the artefact's.
 */
export type ChangeSetItem = {
  kind: 'lesson' | 'artefact' | 'quiz' | 'prerequisites'
  liveId: string | null
  draftId: string | null
  change: 'added' | 'edited' | 'removed'
  title: string
}

export const changeSetConflictKindSchema = z.enum(['edited', 'deleted', 'prerequisites'])
export type ChangeSetConflictKind = z.infer<typeof changeSetConflictKindSchema>

/**
 * A live row that changed after the change set was opened, so the two versions cannot both apply.
 *
 * - `edited`: the live row was edited. `id` is the draft's ID.
 * - `deleted`: the live row was deleted. `id` is the draft's ID; `droppedChildren` is how many new
 *   items under it are lost if the deletion stands.
 * - `prerequisites`: the live lesson's prerequisite list changed. `id` is the live lesson's ID and
 *   `item` is null.
 *
 * `id` is what a choice refers to. `liveId` and `draftId` are for showing the two versions: the
 * lesson's or artefact's ID in each tree (for a quiz, its artefact's).
 *
 * `seen` identifies the live state this conflict describes. A choice carries it back, so a choice
 * made against an older state is not applied to a newer one.
 */
export type ChangeSetConflict = {
  kind: ChangeSetConflictKind
  item: 'lesson' | 'artefact' | 'quiz' | null
  id: string
  liveId: string | null
  draftId: string | null
  droppedChildren: number
  title: string
  seen: string
  /** The approver's stored choice for this state of the conflict, if they have made one. */
  resolution: 'live' | 'draft' | null
}

export type ChangeSetView = {
  id: string
  status: ChangeSetStatus
  openedBy: { id: string; name: string | null; email: string } | null
  openedAt: string
  items: ChangeSetItem[]
  conflicts: ChangeSetConflict[]
}

export const changeSetChoiceSchema = z.object({
  kind: changeSetConflictKindSchema,
  id: uuidSchema,
  keep: z.enum(['live', 'draft']),
  seen: z.string().min(1).max(4000),
})
export type ChangeSetChoice = z.infer<typeof changeSetChoiceSchema>

export const resolveChangeSetSchema = z.object({
  choices: z.array(changeSetChoiceSchema).min(1).max(500),
})
export type ResolveChangeSet = z.infer<typeof resolveChangeSetSchema>

/** The body of `409 change_set_conflict`, under `error.details`. */
export type ChangeSetConflictDetails = { conflicts: ChangeSetConflict[] }

// ── Earnings ───────────────────────────────────────────────────────────────
/** How many months the earnings page charts. */
export const EARNINGS_MONTHS = 12

export type MoneyBreakdown = {
  paymentCount: number
  grossCents: number
  discountCents: number
  stripeFeeCents: number
  commissionCents: number
  /**
   * The profile's share after refunds and lost bank disputes: gross − Stripe fees − commission −
   * refunded + feeReturned − disputeLost.
   */
  netCents: number
  refundedCents: number
  /** The part of Elevate's fee that refunds returned to the profile. */
  feeReturnedCents: number
  /** What the profile lost on class payments that a bank took back in a dispute. */
  disputeLostCents: number
}

/**
 * The payments made in one calendar month in Singapore, each as it stands now: a later refund
 * lowers the month of the payment, so that the months add up to the totals.
 */
export type EarningsMonth = {
  /** `YYYY-MM`. */
  month: string
  paymentCount: number
  grossCents: number
  netCents: number
}

export type EarningsView = {
  totals: MoneyBreakdown
  /** The last `EARNINGS_MONTHS` months, oldest first, ending with this one; a quiet month is zero. */
  months: EarningsMonth[]
  courses: Array<MoneyBreakdown & { courseId: string; title: string; slug: string; status: string }>
  recent: Array<{
    paymentId: string
    courseTitle: string
    learner: string
    amountCents: number
    netCents: number
    status: 'succeeded' | 'refunded' | 'partially_refunded'
    paidAt: string
  }>
  stripe: { connected: boolean; chargesEnabled: boolean; payoutsEnabled: boolean }
  commissionBps: number
  // Class sales (docs/designs/scheduled-classes-selling.md). Zero and empty for a profile that
  // has not opted in.
  /** Class money not yet released. */
  heldCents: number
  heldClasses: HeldClassView[]
  /** The most recent payouts, newest first, with what each paid. */
  payouts: ProfilePayoutView[]
  /** What the profile owes that no payout has covered yet, as a positive amount. */
  debtCents: number
}

export type ReconciliationView = {
  stripeTransferTotalCents: number
  ledgerNetCents: number
  differenceCents: number
  checkedAt: string
}

export type CourseEarningsView = {
  course: MoneyBreakdown & {
    courseId: string
    title: string
    slug: string
    status: string
    priceCents: number
  }
  payments: Array<{
    paymentId: string
    learner: string
    amountCents: number
    discountCents: number
    stripeFeeCents: number
    commissionCents: number
    netCents: number
    refundedCents: number
    feeReturnedCents: number
    status: 'succeeded' | 'refunded' | 'partially_refunded'
    promoCode: string | null
    paidAt: string
  }>
}
