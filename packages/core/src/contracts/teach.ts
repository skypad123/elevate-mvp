import { z } from 'zod'
import { courseCategorySchema } from '../domain/categories'
import { COURSE_PREVIEW, type CoursePreviewState } from '../domain/course-preview'
import { draftQuizSchema } from '../domain/quiz'
import { richTextDocSchema } from '../domain/richtext'
import { ENTITY_TYPES, type EntityType, isValidUen, normaliseUen, UEN_EXAMPLE } from '../domain/uen'
import type { HeldClassView, ProfilePayoutView } from './class-sales'
import type { ClassStatus } from './classes'
import { emailSchema, uuidSchema } from './common'
import type { PlanUsage } from './plans'
import { type Locale, localeSchema } from './preferences'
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
  /** The organisation terms the form showed, and their language: sending it accepts them. */
  termsVersion: z.string().trim().min(1).max(40),
  locale: localeSchema,
})
export type OpenOrganisation = z.infer<typeof openOrganisationSchema>

/** `POST /teach/profiles/:profileId/terms/accept`, by the owner. */
export const acceptTermsSchema = openOrganisationSchema.pick({ termsVersion: true, locale: true })
export type AcceptTerms = z.infer<typeof acceptTermsSchema>

/** Where an organisation stands on the current terms. */
export type ProfileTerms = {
  version: string
  /** Null until the owner has accepted the current version. */
  accepted: { at: string; by: string | null; locale: Locale } | null
}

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

/** Every prerequisite of a course at once: the lesson, and one that has to be done before it. */
export const coursePathsSchema = z.object({
  links: z.array(z.object({ lessonId: uuidSchema, prerequisiteId: uuidSchema })).max(5000),
})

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

export const moveArtefactSchema = z.object({ lessonId: uuidSchema })

/** Saving a quiz never needs it to be finished; publishing the course does (ADR 022). */
export const upsertQuizSchema = draftQuizSchema

/**
 * `takeOverFrom`: take the lock although this person is editing (ADR 022). It names who the page
 * showed, so that a page that is behind cannot take the lock from someone it never mentioned.
 */
export const takeDraftLockSchema = z.object({ takeOverFrom: z.uuid().nullable().default(null) })

/** Who is editing a draft now. */
export type DraftLockView = {
  userId: string
  name: string
  acquiredAt: string
  /** Their last save under this lock; null when they have not changed anything yet. */
  lastSavedAt: string | null
}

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
export const membershipRoleSchema = z.enum(['superadmin', 'admin', 'member'])
export type MembershipRole = z.infer<typeof membershipRoleSchema>

/**
 * The courses and classes someone is given (ADR 029). A course is its `versionGroupId`, so it means
 * every version. `all…` is every one, and those made later. A superadmin has everything, and a
 * standard member has only the classes they teach, so what is sent for those is left out.
 */
export const memberAccessSchema = z.object({
  allCourses: z.boolean().default(false),
  allClasses: z.boolean().default(false),
  courseGroupIds: z.array(uuidSchema).max(1000).default([]),
  classIds: z.array(uuidSchema).max(1000).default([]),
})
export type MemberAccess = z.infer<typeof memberAccessSchema>

export const inviteSchema = z.object({
  email: emailSchema,
  role: membershipRoleSchema,
  access: memberAccessSchema.optional(),
})
export type Invite = z.infer<typeof inviteSchema>

/** Someone's role and what they can open, both as they should be from now on. */
export const changeMemberSchema = z.object({
  role: membershipRoleSchema,
  access: memberAccessSchema.optional(),
})
export type ChangeMember = z.infer<typeof changeMemberSchema>

/** An invitation that is still open: what it will give. Its role stays; a new one takes its place. */
export const changeInvitationSchema = z.object({ access: memberAccessSchema })

/** What someone was given, with the names to show. Empty for a superadmin, who has everything. */
export type MemberAccessView = {
  allCourses: boolean
  allClasses: boolean
  courses: { versionGroupId: string; title: string }[]
  classes: { classId: string; name: string }[]
}

/** `PUT courses/:id/people`: who has the course, of the people who do not have every one. */
export const setCoursePeopleSchema = z.object({ userIds: z.array(uuidSchema).max(1000) })

/** `GET courses/:id/people`. An admin, who cannot change it, is told only of those who have it. */
export type CoursePeopleView = {
  /** The owner and the superadmins. */
  everything: { userId: string; name: string; role: 'owner' | 'superadmin' }[]
  people: {
    userId: string
    name: string
    role: 'admin' | 'member'
    has: boolean
    /** They have every course, which is changed on their own page. */
    every: boolean
  }[]
}

/** `GET instructors`: who can be chosen to teach a class. */
export type InstructorOption = { userId: string; name: string }

export type MemberView = {
  userId: string
  name: string | null
  email: string
  role: MembershipRole
  access: MemberAccessView
  /** The classes they teach, newest first: an instructor opens those, whatever they were given. */
  teaches: {
    classId: string
    name: string
    status: ClassStatus
    sessions: number
    startsAt: string | null
    endsAt: string | null
    timeZone: string
  }[]
  /** The course whose draft they are editing now, if any. */
  editing: { versionGroupId: string; title: string } | null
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
  access: MemberAccessView
  status: InvitationStatus
  /** The name or email of whoever sent it. */
  invitedBy: string | null
  /** Set once the link was used: the address that used it, which can differ from `email`. */
  acceptedByEmail: string | null
  expiresAt: string
  createdAt: string
}

/**
 * `GET members`: everyone but the owner, the invitations still waiting on someone, and how many of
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
  /** `awaiting_confirmation`: a superadmin or admin invitation used from another address waits for the owner. */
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
  /** Elevate's fee. Null for a standard member, who sees no money. */
  commissionBps: number | null
  /** Null until the profile starts Stripe onboarding, and for anyone without `payouts.read`. */
  payout: PayoutView | null
  /**
   * The company it is paid as; null when a person is paid, or nobody has said yet, and for anyone
   * without `payouts.read`.
   */
  legalEntity: LegalEntityView | null
  owner: { id: string; email: string; name: string | null }
  /** True when the caller is platform staff acting on this profile, not its owner or a member. */
  actingAsStaff: boolean
  /** The `CLASSES` server setting: the Teach portal shows Classes only when it is on. */
  classesEnabled: boolean
  /** When the profile opened, or was approved before ADR 017. Null while it is closed. */
  openedAt: string | null
  /** The organisation terms: whether the current version still waits for the owner. */
  terms: ProfileTerms
}

// ── Course builder views ─────────────────────────────────────────────────────
import type { PublishCheck } from '../domain/course-validation'
import type { ProfileStatus } from '../domain/permissions'
import type { QuizDefinition } from '../domain/quiz'
import type { RichTextDoc } from '../domain/richtext'
import type { MediaAssetView } from './media'

/**
 * What state a course is in (ADR 021, ADR 023, ADR 025). `draft` is a course that was never
 * published, and publishing it makes it `live`. A live course can be put `on_hold`: it takes no new
 * learners and leaves the course site, until it is live again. An `archived` course is put away, and
 * comes back on hold, or as a draft if it was never published. A `replaced` one has a newer major
 * version. Nobody reviews a course in between (ADR 017).
 */
export const COURSE_STATUSES = ['draft', 'live', 'on_hold', 'archived', 'replaced'] as const
export type CourseStatus = (typeof COURSE_STATUSES)[number]

/** A major version is a course record of its own; a minor one updates it in place (ADR 023). */
export type CourseVersion = { major: number; minor: number }

export const courseViewQuerySchema = z.object({ version: z.literal('published').optional() })

/** `note`: what changed, for the organisation's own log. Learners never see it. */
export const publishCourseSchema = z.object({ note: z.string().trim().max(500).optional() })
export type PublishInput = z.infer<typeof publishCourseSchema>

export type ChangedItem = {
  /** The row in the draft. Absent in the log of what was published, which outlives the draft. */
  id?: string
  kind: 'lesson' | ArtefactType
  title: string
}

/** How a draft differs from what is published, or what a version that was published changed. */
export type CourseChanges = {
  added: ChangedItem[]
  changed: ChangedItem[]
  details: Array<'title' | 'summary' | 'description' | 'category' | 'thumbnail' | 'preview'>
  price: { from: number; to: number } | null
  /** Lessons or items are in another order. */
  order: boolean
  prerequisites: boolean
}

/** What publishing a course's draft will change, for the person about to do it. */
export type DraftChanges = CourseChanges & {
  /** The version it will be. */
  version: CourseVersion
  /** On the first publication of a major version: the version that it takes over from. */
  replaces: {
    id: string
    version: CourseVersion
    /** The learners who keep it. */
    enrolCount: number
    /** The published classes linked to it that have not ended: they stay with this version. */
    classes: Array<{ id: string; name: string | null; startsAt: string | null }>
  } | null
}

/** One publication of a major version. */
export type CourseReleaseView = {
  minor: number
  note: string | null
  /** Null for the first of a major version, and for one from before changes were logged. */
  changes: CourseChanges | null
  publishedAt: string
  /** Null for one from before releases were logged, and for someone whose account is gone. */
  publishedBy: string | null
}

/** One major version of a course, for the switcher and the log in Teach. */
export type CourseVersionView = {
  id: string
  version: CourseVersion
  status: CourseStatus
  /** Null while it has not been published. */
  publishedAt: string | null
  /** A draft of its next minor version is open. */
  hasDraft: boolean
  /** Who has this version. */
  enrolCount: number
  /** The version it was copied from; null for the first. */
  copiedFrom: CourseVersion | null
  /** Newest first. */
  releases: CourseReleaseView[]
}
export type ArtefactType = 'video' | 'audio' | 'text' | 'quiz'

export type ArtefactView = {
  id: string
  /** In the draft of a course published before: the published artefact it stands for. Else null. */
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
  /** In the draft of a course published before: the published lesson it stands for. Else null. */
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
  /** The usable videos of the lessons in this view, in the rule's order; the first is the default video. */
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
  /** As on `CourseSummary`. */
  versionGroupId: string
  slug: string
  title: string
  summary: string | null
  descriptionJson: RichTextDoc | null
  category: string
  priceCents: number
  currency: string
  status: CourseStatus
  /** The version its learners have; 1.0 until the first publication. */
  version: CourseVersion
  /**
   * Which version this view holds: the published one, or the draft. A course that was never
   * published is all draft; a published one has a draft while a minor version is being written.
   */
  showing: 'draft' | 'published'
  /** When the draft in this view was started, and by whom if it is known. Null without one. */
  draft: DraftStart | null
  /** What the draft in this view changes; null without one, and before the first publication. */
  changes: CourseChanges | null
  thumbnail: MediaAssetView | null
  preview: CoursePreviewView
  /** `payable`: the profile has an active payout account that can take charges. */
  profile: { id: string; displayName: string; ownerEmail: string; payable: boolean }
  lessons: LessonView[]
  checklist: PublishCheck
  /** Every major version of the course, this one included, newest first. */
  versions: CourseVersionView[]
  /** Who is editing the course now, if anyone (ADR 022). Always null in Support. */
  lock: DraftLockView | null
  enrolCount: number
  /** When it was first published, and null if it never was. */
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type DraftStart = { startedAt: string; startedBy: string | null }

/** A draft in Teach's list: of a course that was never published, or of its next version. */
export type CourseDraftSummary = DraftStart & {
  /** A major version is a course record of its own, so this is not always the listed course. */
  courseId: string
  /** The version it will be. */
  version: CourseVersion
  /** Who is editing it now, if anyone (ADR 022). */
  editor: string | null
}

export type CourseSummary = {
  id: string
  /** The course, whatever its version: what someone is given (`memberAccessSchema`). */
  versionGroupId: string
  slug: string
  title: string
  category: string
  status: CourseStatus
  version: CourseVersion
  /** Changes to the published version are being written. */
  hasDraft: boolean
  /** Every draft there is of the course, in order of version. Only in Teach's list. */
  drafts: CourseDraftSummary[]
  priceCents: number
  thumbnailUrl: string | null
  lessonCount: number
  artefactCount: number
  enrolCount: number
  profileId: string
  profileName: string
  ownerEmail: string
  /** As on `CourseView`. */
  publishedAt: string | null
  updatedAt: string
}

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
  /**
   * `given`: only the courses and classes the viewer was given (ADR 029). Then everything from
   * `stripe` on but the fee rate belongs to the organisation and is left empty.
   */
  scope: 'organisation' | 'given'
  totals: MoneyBreakdown
  /** The last `EARNINGS_MONTHS` months, oldest first, ending with this one; a quiet month is zero. */
  months: EarningsMonth[]
  /** One line for each major version. */
  courses: Array<
    MoneyBreakdown & {
      courseId: string
      title: string
      slug: string
      status: CourseStatus
      /** Which major version it is; null when the course has only one. */
      major: number | null
    }
  >
  /** One line for each class that was sold or can be: a class sale is the class's alone (ADR 027). */
  classes: Array<
    MoneyBreakdown & {
      classId: string
      name: string
      status: ClassStatus
      /** When it starts; null for a draft with no dates. */
      startsAt: string | null
      timeZone: string
    }
  >
  recent: Array<{
    paymentId: string
    /** The course or the class that was sold, and which of the two it is. */
    title: string
    kind: 'course' | 'class'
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
    status: CourseStatus
    /** As on `EarningsView`. */
    major: number | null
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
