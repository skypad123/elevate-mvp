import { z } from 'zod'
import {
  BILLING_INTERVALS,
  type BillingInterval,
  BYTES_PER_GB,
  type PlanAction,
  type PlanStatus,
  type PlanTerms,
} from '../domain/plans'
import { type Page, uuidSchema } from './common'
import type { MediaAssetView, MediaKind } from './media'

// ── What Support sends ───────────────────────────────────────────────────────

const price = z.number().int().min(0).max(100_000_000).nullable()

const planFields = {
  name: z.string().trim().min(2).max(60),
  /** One or two sentences, shown to organisations with the plan. */
  description: z.string().trim().max(300).nullable(),
  /** Null: no price set. */
  monthlyPriceCents: price,
  yearlyPriceCents: price,
  /** Null: no limit. The owner takes a seat, so a plan has at least one. */
  seats: z.number().int().min(1).max(100_000).nullable(),
  /** Null: no limit. */
  storageBytes: z
    .number()
    .int()
    .min(1_000_000)
    .max(1_000_000 * BYTES_PER_GB)
    .nullable(),
  /** The one organisation the plan is for; null for a plan that is open to all of them. */
  profileId: uuidSchema.nullable(),
}

export const createPlanSchema = z.object({
  name: planFields.name,
  description: planFields.description.default(null),
  monthlyPriceCents: planFields.monthlyPriceCents.default(null),
  yearlyPriceCents: planFields.yearlyPriceCents.default(null),
  seats: planFields.seats.default(null),
  storageBytes: planFields.storageBytes.default(null),
  profileId: planFields.profileId.default(null),
})
export type CreatePlan = z.infer<typeof createPlanSchema>

export const updatePlanSchema = z.object(planFields).partial()
export type UpdatePlan = z.infer<typeof updatePlanSchema>

/** When something happens to a plan: at a time, or now when it is left out. */
export const planWhenSchema = z.object({ at: z.iso.datetime({ offset: true }).optional() })
export type PlanWhen = z.infer<typeof planWhenSchema>

export const choosePlanSchema = z.object({
  planId: uuidSchema,
  /** Needed when the plan has a price, and one the plan has a price for. */
  billingInterval: z.enum(BILLING_INTERVALS).nullable().default(null),
})
export type ChoosePlan = z.infer<typeof choosePlanSchema>

// ── What they see ────────────────────────────────────────────────────────────

/** A plan as an organisation sees it. */
export type PlanView = PlanTerms & {
  id: string
  name: string
  description: string | null
  status: PlanStatus
  /** Made for this one organisation. */
  custom: boolean
  /** When it is discontinued, if that is set. */
  discontinueAt: string | null
}

/** What an organisation uses, beside what its plan gives; a null limit is no limit. */
export type PlanUsage = {
  seats: {
    used: number
    limit: number | null
    /** The owner, and everyone else in the organisation. */
    people: number
    /** Invitations still open. Each holds a seat until it is used, withdrawn or expires. */
    invitations: number
  }
  storage: {
    usedBytes: number
    limitBytes: number | null
    /** The files counted, by kind. */
    kinds: Array<{ kind: MediaKind; files: number; bytes: number }>
  }
}

/** One stretch of time on a plan, newest first. The first is the plan it is on now. */
export type PlanPeriod = {
  id: string
  planName: string
  billingInterval: BillingInterval | null
  startedAt: string
  endedAt: string | null
  /** Whoever made the change; null when Elevate did, which includes the plan it started on. */
  startedBy: string | null
}

/** Plan, in Teach's organisation settings. */
export type OrganisationPlanView = {
  plan: PlanView
  billingInterval: BillingInterval | null
  since: string
  usage: PlanUsage
  /** The plans it can move to, without the one it is on. */
  options: PlanView[]
  history: PlanPeriod[]
}

/** A file of the organisation, as Plan lists it. */
export type OrganisationFile = Pick<MediaAssetView, 'id' | 'kind' | 'status' | 'filename'> & {
  sizeBytes: number
  createdAt: string
  /** In a course, a class, a draft or the organisation's own page, so it cannot be deleted. */
  inUse: boolean
}
export type OrganisationFiles = Page<OrganisationFile>

export const filesQuerySchema = z.object({
  unused: z.literal('1').optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

/** A plan as Support sees it. */
export type SupportPlan = PlanView & {
  isDefault: boolean
  /** The organisation a custom plan is for. */
  organisation: { id: string; displayName: string } | null
  publishAt: string | null
  createdAt: string
  updatedAt: string
  /** How many organisations are on it now. */
  organisationCount: number
  actions: PlanAction[]
}

/** An organisation on a plan, with what it uses. */
export type PlanOrganisation = {
  id: string
  displayName: string
  ownerEmail: string
  since: string
  billingInterval: BillingInterval | null
  seatsUsed: number
  storageUsedBytes: number
}

/** One entry of a plan's history, from the audit log. */
export type PlanChange = {
  id: string
  action: string
  actorEmail: string | null
  /** The organisation it was about, when it moved one to the plan. */
  organisationName: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

export type SupportPlanDetail = {
  plan: SupportPlan
  organisations: PlanOrganisation[]
  changes: PlanChange[]
}

/** The plan side of an organisation's page in Support. */
export type SupportOrganisationPlan = OrganisationPlanView

/** The body of `409 seat_limit` and `409 storage_limit`, under `error.details`. */
export type SeatLimitDetails = { used: number; limit: number }
export type StorageLimitDetails = { usedBytes: number; limitBytes: number; fileBytes: number }
