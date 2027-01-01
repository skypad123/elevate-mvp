import type {
  AnalyticsSummary,
  AuditEntry,
  Correction,
  CourseView,
  ElevateCancelClass,
  EraseCoordinatesResult,
  NameCheckView,
  Page,
  PayoutLedgerRow,
  PersonDetail,
  PersonSummary,
  RefundRowAction,
  SeatRefundView,
  SupportClass,
  SupportClassBlock,
  SupportClassSummary,
  SupportFeatures,
  SupportPayoutsOverview,
  SupportPlan,
  SupportPlanDetail,
  SupportProfileDetail,
  SupportProfileSummary,
  TransactionDetail,
  TransactionSummary,
} from '@elevate/core'
import { unwrap } from '@elevate/web-ui/portal'
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

export type PeopleFilter = {
  q?: string
  role?: 'learner' | 'staff' | 'non_staff'
}

export const supportKeys = {
  people: (filter: PeopleFilter) => ['support', 'people', filter] as const,
  person: (id: string) => ['support', 'person', id] as const,
}

export function usePeople(filter: PeopleFilter, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: supportKeys.people(filter),
    enabled: options.enabled ?? true,
    queryFn: async () => {
      const query: Record<string, string> = { limit: '50' }
      if (filter.q) query.q = filter.q
      if (filter.role) query.role = filter.role
      return (await unwrap(await api.support.people.$get({ query }))) as Page<PersonSummary>
    },
  })
}

export function usePerson(id: string) {
  return useQuery({
    queryKey: supportKeys.person(id),
    queryFn: async () =>
      (await unwrap(await api.support.people[':id'].$get({ param: { id } })))
        .person as PersonDetail,
  })
}

// ── staff ───────────────────────────────────────────────────────────────────
/** What someone may do in Support. A super admin can do all that a support agent can. */
export type Access = 'support_agent' | 'super_admin'

export function accessOf(person: PersonSummary): Access | null {
  if (person.roles.includes('super_admin')) return 'super_admin'
  return person.roles.includes('support_agent') ? 'support_agent' : null
}

/**
 * Gives `person` exactly this access, or none. The new role is given before the old one is taken,
 * so a failure between the two calls leaves them with too much for a moment, never locked out.
 */
export async function setAccess(person: PersonSummary, to: Access | null) {
  const set = async (role: Access, grant: boolean) =>
    unwrap(
      await api.support.people[':id'].roles.$post({
        param: { id: person.id },
        json: { role, grant },
      }),
    )
  if (to && !person.roles.includes(to)) await set(to, true)
  for (const role of ['super_admin', 'support_agent'] as const)
    if (role !== to && person.roles.includes(role)) await set(role, false)
}

/** The account with exactly this email address, or null. */
export async function findAccount(email: string): Promise<PersonSummary | null> {
  const wanted = email.trim().toLowerCase()
  const page = (await unwrap(
    await api.support.people.$get({ query: { q: wanted, limit: '100' } }),
  )) as Page<PersonSummary>
  return page.items.find((person) => person.email.toLowerCase() === wanted) ?? null
}

/**
 * Deletes every location reading of one learner's check-ins and attempts, for a super admin, with
 * the reason kept in the audit log (docs/runbooks/erase-coordinates.md). Final.
 */
export async function eraseCoordinates(userId: string, reason: string) {
  return (await unwrap(
    await api.support.learners[':userId']['erase-coordinates'].$post({
      param: { userId },
      json: { reason },
    }),
  )) as EraseCoordinatesResult
}

// ── organisations: the API's profiles ───────────────────────────────────────
export type ProfilesFilter = {
  q?: string
  /** Only the organisations on this plan. */
  planId?: string
}

export const profileKeys = {
  all: ['support', 'profiles'] as const,
  list: (filter: ProfilesFilter) => ['support', 'profiles', 'list', filter] as const,
  detail: (id: string) => ['support', 'profiles', 'detail', id] as const,
  nameCheck: (id: string) => ['support', 'profiles', 'name-check', id] as const,
}

export function useProfiles(filter: ProfilesFilter) {
  return useInfiniteQuery({
    queryKey: profileKeys.list(filter),
    // Keep the rows on screen while the next search loads, instead of flashing a skeleton.
    placeholderData: keepPreviousData,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query: Record<string, string> = { limit: '50' }
      if (filter.q) query.q = filter.q
      if (filter.planId) query.planId = filter.planId
      if (pageParam) query.cursor = pageParam
      return (await unwrap(
        await api.support.profiles.$get({ query }),
      )) as Page<SupportProfileSummary>
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

/** An organisation with its plan, courses, payout accounts and earnings totals. */
export function useProfile(id: string) {
  return useQuery({
    queryKey: profileKeys.detail(id),
    enabled: !!id,
    queryFn: async () =>
      (await unwrap(
        await api.support.profiles[':id'].$get({ param: { id } }),
      )) as SupportProfileDetail,
  })
}

/**
 * The legal name Stripe holds for a company's payout account, beside the company's own. It reads
 * Stripe, so it runs only once the company has started Stripe onboarding.
 */
export function useNameCheck(profileId: string, enabled: boolean) {
  return useQuery({
    queryKey: profileKeys.nameCheck(profileId),
    enabled: enabled && !!profileId,
    queryFn: async () =>
      (
        await unwrap(
          await api.support.profiles[':id']['payout-account']['name-check'].$get({
            param: { id: profileId },
          }),
        )
      ).nameCheck as NameCheckView,
  })
}

// ── subscription plans (ADR 018) ────────────────────────────────────────────
export const planKeys = {
  all: ['support', 'plans'] as const,
  list: ['support', 'plans', 'list'] as const,
  detail: (id: string) => ['support', 'plans', 'detail', id] as const,
}

/** Every plan, the one new organisations start on first. */
export function usePlans() {
  return useQuery({
    queryKey: planKeys.list,
    queryFn: async () => (await unwrap(await api.support.plans.$get())).items as SupportPlan[],
  })
}

/** One plan with the organisations on it and its history. */
export function usePlan(id: string) {
  return useQuery({
    queryKey: planKeys.detail(id),
    enabled: !!id,
    queryFn: async () =>
      (await unwrap(await api.support.plans[':id'].$get({ param: { id } }))) as SupportPlanDetail,
  })
}

/** After a plan, or an organisation's plan, has changed: both sides show it. */
export function usePlansChanged() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: planKeys.all })
    await queryClient.invalidateQueries({ queryKey: profileKeys.all })
  }
}

export const courseKeys = {
  detail: (id: string) => ['support', 'course', id] as const,
}

/** One course with all its content, whoever's it is. Support only reads it. */
export function useSupportCourse(id: string) {
  return useQuery({
    queryKey: courseKeys.detail(id),
    queryFn: async () =>
      (await unwrap(await api.support.courses[':id'].$get({ param: { id } }))).course as CourseView,
  })
}

// ── transactions, payouts, audit ────────────────────────────────────────────
export type TransactionsFilter = { q?: string; status?: TransactionSummary['status'] }

export const transactionKeys = {
  all: ['support', 'transactions'] as const,
  list: (filter: TransactionsFilter) => ['support', 'transactions', 'list', filter] as const,
  detail: (id: string) => ['support', 'transactions', 'detail', id] as const,
  payouts: ['support', 'payouts'] as const,
  audit: ['support', 'audit'] as const,
}

export function useTransactions(filter: TransactionsFilter) {
  return useInfiniteQuery({
    queryKey: transactionKeys.list(filter),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query: Record<string, string> = { limit: '25' }
      if (filter.q) query.q = filter.q
      if (filter.status) query.status = filter.status
      if (pageParam) query.cursor = pageParam
      return (await unwrap(
        await api.support.transactions.$get({ query }),
      )) as Page<TransactionSummary>
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: transactionKeys.detail(id),
    enabled: !!id,
    queryFn: async () =>
      (await unwrap(await api.support.transactions[':id'].$get({ param: { id } })))
        .transaction as TransactionDetail,
  })
}

export function usePayouts() {
  return useQuery({
    queryKey: transactionKeys.payouts,
    queryFn: async () =>
      (await unwrap(await api.support.payouts.$get())).items as PayoutLedgerRow[],
  })
}

// ── held class money and payouts (docs/designs/scheduled-classes-selling.md) ──
export const payoutKeys = {
  /** Under `transactionKeys.payouts`, so a refund that refreshes the ledger refreshes this too. */
  overview: ['support', 'payouts', 'overview'] as const,
}

/**
 * The release job's state and the cases that need a person: the last finished run, classes under
 * review, refunds that wait or failed, unfinished cancellations, day-limit releases, failed
 * payouts, unnamed money and the recent runs.
 */
export function usePayoutsOverview() {
  return useQuery({
    queryKey: payoutKeys.overview,
    queryFn: async () =>
      (await unwrap(await api.support.payouts.overview.$get())).overview as SupportPayoutsOverview,
  })
}

/** Releases a class under review, with a note; the next run releases its money. Super admin. */
export async function clearReview(classId: string, note: string) {
  return (
    await unwrap(
      await api.support.classes[':id']['clear-review'].$post({
        param: { id: classId },
        json: { note },
      }),
    )
  ).review
}

/**
 * Elevate cancels a class on one of the grounds of G17, with a note. Every active seat gets a
 * full refund row, sent by the next run, and the profile's owner is emailed. Super admin.
 */
export async function cancelClassByElevate(classId: string, input: ElevateCancelClass) {
  return (
    await unwrap(
      await api.support.classes[':id'].cancel.$post({ param: { id: classId }, json: input }),
    )
  ).class as SupportClass
}

/** Retries or closes a failed seat refund row, with a reason. Super admin. */
export async function refundRowAction(seatRefundId: string, input: RefundRowAction) {
  return (
    await unwrap(
      await api.support['seat-refunds'][':id'].$post({ param: { id: seatRefundId }, json: input }),
    )
  ).seatRefund as SeatRefundView
}

/** Writes a signed `correction` adjustment, with a reason; the next payout pays or takes it. */
export async function addCorrection(payoutAccountId: string, input: Correction) {
  return (
    await unwrap(
      await api.support['payout-accounts'][':id'].corrections.$post({
        param: { id: payoutAccountId },
        json: input,
      }),
    )
  ).adjustment
}

export function useAuditLog() {
  return useInfiniteQuery({
    queryKey: transactionKeys.audit,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (await unwrap(
        await api.support['audit-log'].$get({ query: pageParam ? { cursor: pageParam } : {} }),
      )) as Page<AuditEntry>,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

// ── scheduled classes: read only ────────────────────────────────────────────
export const classKeys = {
  features: ['support', 'features'] as const,
  search: (q: string) => ['support', 'classes', 'search', q] as const,
  detail: (id: string) => ['support', 'classes', 'detail', id] as const,
  block: (id: string, blockId: string) => ['support', 'classes', 'block', id, blockId] as const,
}

/** Which optional areas the API has switched on; the navigation hides the ones that are off. */
export function useSupportFeatures(enabled = true) {
  return useQuery({
    queryKey: classKeys.features,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => (await unwrap(await api.support.features.$get())) as SupportFeatures,
  })
}

/** Classes whose name, profile name or a learner's email contains `q`. Runs only with text. */
export function useClassSearch(q: string) {
  return useQuery({
    queryKey: classKeys.search(q),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await unwrap(await api.support.classes.$get({ query: { q, limit: '50' } })))
        .items as SupportClassSummary[],
  })
}

export function useSupportClass(id: string) {
  return useQuery({
    queryKey: classKeys.detail(id),
    enabled: !!id,
    queryFn: async () =>
      (await unwrap(await api.support.classes[':id'].$get({ param: { id } })))
        .class as SupportClass,
  })
}

/** One block with each learner's row, coordinates and events. `blockId` empty means none chosen. */
export function useSupportBlock(id: string, blockId: string) {
  return useQuery({
    queryKey: classKeys.block(id, blockId),
    enabled: !!id && !!blockId,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await unwrap(
          await api.support.classes[':id'].blocks[':blockId'].$get({ param: { id, blockId } }),
        )
      ).block as SupportClassBlock,
  })
}

export function useAnalytics() {
  return useQuery({
    queryKey: ['support', 'analytics'] as const,
    queryFn: async () =>
      (await unwrap(await api.support.analytics.$get())).analytics as AnalyticsSummary,
  })
}
