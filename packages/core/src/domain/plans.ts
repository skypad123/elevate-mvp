/**
 * Subscription plans (ADR 018). An organisation is told apart by the plan it is on and by nothing
 * else. Support writes the plans; each organisation is on exactly one at a time.
 *
 * Nothing stores a plan's status. It follows from two times, when the plan is published and when
 * it is discontinued, so a time set ahead takes effect by itself with no job to run.
 */

export const PLAN_STATUSES = [
  /** Only Support sees it. It has no publication time. */
  'draft',
  /** It publishes itself at a time still to come. */
  'scheduled',
  /** Organisations can move to it. */
  'published',
  /** Still published, with a time set at which it is discontinued. */
  'ending',
  /** Nobody can move to it any more. Whoever is on it stays on it, as it is. */
  'discontinued',
] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

/** How often an organisation would pay. Recorded with its choice; nobody is charged (ADR 018). */
export const BILLING_INTERVALS = ['monthly', 'yearly'] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

/** What a plan gives. `null` for a price means nobody has set it; for a limit, that there is none. */
export type PlanTerms = {
  monthlyPriceCents: number | null
  yearlyPriceCents: number | null
  seats: number | null
  storageBytes: number | null
}

export type PlanTimes = { publishAt: Date | null; discontinueAt: Date | null }

export function planStatus(plan: PlanTimes, now: Date): PlanStatus {
  const at = now.getTime()
  if (!plan.publishAt) return 'draft'
  if (plan.discontinueAt && plan.discontinueAt.getTime() <= at) return 'discontinued'
  if (plan.publishAt.getTime() > at) return 'scheduled'
  return plan.discontinueAt ? 'ending' : 'published'
}

/** Whether an organisation can move to the plan: it is out, and not kept for another one. */
export function planOpenTo(
  plan: PlanTimes & { profileId: string | null },
  profileId: string,
  now: Date,
): boolean {
  const status = planStatus(plan, now)
  return (
    (status === 'published' || status === 'ending') &&
    (plan.profileId === null || plan.profileId === profileId)
  )
}

/** What Support can do with a plan, by its status. Editing its terms is always possible. */
export type PlanAction =
  | 'publish'
  | 'withdraw'
  | 'discontinue'
  | 'resume'
  | 'makeDefault'
  | 'delete'

/**
 * - `publish`: now or at a time; on a scheduled plan it moves the time.
 * - `withdraw`: a scheduled plan is a draft again.
 * - `discontinue`: now or at a time; on an ending plan it moves the time.
 * - `resume`: an ending plan stays; a discontinued one is published again.
 * - `makeDefault`: new organisations start on it.
 * - `delete`: a draft that no organisation has been on.
 */
export function planActions(plan: {
  status: PlanStatus
  isDefault: boolean
  custom: boolean
  everUsed: boolean
}): PlanAction[] {
  switch (plan.status) {
    case 'draft':
      return plan.everUsed ? ['publish'] : ['publish', 'delete']
    case 'scheduled':
      return ['publish', 'withdraw']
    case 'published':
      // New organisations start on the default plan, so there has to be one that stays out.
      if (plan.isDefault) return []
      return plan.custom ? ['discontinue'] : ['discontinue', 'makeDefault']
    case 'ending':
      return ['discontinue', 'resume']
    case 'discontinued':
      return ['resume']
  }
}

/** The intervals a plan can be taken at: those it has a price for. */
export function planIntervals(
  plan: Pick<PlanTerms, 'monthlyPriceCents' | 'yearlyPriceCents'>,
): BillingInterval[] {
  const intervals: BillingInterval[] = []
  if (plan.monthlyPriceCents !== null) intervals.push('monthly')
  if (plan.yearlyPriceCents !== null) intervals.push('yearly')
  return intervals
}

// ── Limits ───────────────────────────────────────────────────────────────────

/**
 * Whether `adding` more fits under `limit`. Reaching the limit exactly is fine. An organisation
 * that is already over, because its plan changed, keeps all it has and can add nothing.
 */
export function fitsLimit(limit: number | null, used: number, adding: number): boolean {
  return limit === null || used + adding <= limit
}

export const overLimit = (limit: number | null, used: number): boolean =>
  limit !== null && used > limit

/** An upload that never finished stops counting after this long: its link is dead by then. */
export const PENDING_UPLOAD_MS = 24 * 60 * 60 * 1000

/** Plans are sold by the decimal gigabyte, as disks and clouds are. */
export const BYTES_PER_GB = 1_000_000_000

/** `2.4 GB`, `350 MB`, `0 MB`: one decimal from a gigabyte up, whole megabytes below it. */
export function formatBytes(bytes: number): string {
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, '')
  // Each unit starts where the one below would round to a thousand.
  if (bytes >= 999.95 * BYTES_PER_GB) return `${trim(bytes / (1000 * BYTES_PER_GB))} TB`
  if (bytes >= 0.9995 * BYTES_PER_GB) return `${trim(bytes / BYTES_PER_GB)} GB`
  const mb = bytes / 1_000_000
  if (mb >= 1) return `${Math.round(mb)} MB`
  return bytes > 0 ? '< 1 MB' : '0 MB'
}
