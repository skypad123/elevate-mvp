import {
  type ChoosePlan,
  type CreatePlan,
  fitsLimit,
  formatBytes,
  type OrganisationPlanView,
  PENDING_UPLOAD_MS,
  type PlanAction,
  type PlanChange,
  type PlanOrganisation,
  type PlanUsage,
  type PlanView,
  type PlanWhen,
  planActions,
  planIntervals,
  planOpenTo,
  planStatus,
  type SeatLimitDetails,
  type StorageLimitDetails,
  type SupportPlan,
  type SupportPlanDetail,
  type UpdatePlan,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, desc, eq, gt, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { teachingName } from '../lib/account-settings'
import { errors } from '../lib/errors'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { recordAudit } from './audit.service'

type PlanRow = typeof s.plans.$inferSelect
type SubscriptionRow = typeof s.subscriptions.$inferSelect
type Current = SubscriptionRow & { plan: PlanRow }
type Tx = Parameters<Parameters<Deps['db']['transaction']>[0]>[0]

/** An upload counts once it is under way, and stops counting if it failed or never arrived. */
export const countedFile = (now: Date): SQL =>
  sql`${s.mediaAssets.status} <> 'errored' and (${s.mediaAssets.status} <> 'pending' or ${s.mediaAssets.createdAt} > ${new Date(now.getTime() - PENDING_UPLOAD_MS).toISOString()}::timestamptz)`

/**
 * Plans, the plan each organisation is on, and what it may use of it (ADR 018).
 *
 * This is the only writer of `plans` and `subscriptions`. `changeTo` is the one place where an
 * organisation moves from one plan to another, whoever asks for it. Nothing here charges anyone:
 * billing, when there is some, starts in `changeTo`.
 *
 * A limit stops what is new, an invitation or an upload. It never takes anything away: an
 * organisation that is over its limit keeps its people, its files and its courses as they are.
 */
export class PlansService {
  constructor(private readonly deps: Deps) {}

  // ── The plan an organisation is on ─────────────────────────────────────────

  /** Puts a new organisation on the default plan, in the transaction that creates it. */
  async start(tx: Tx, profileId: string): Promise<void> {
    const plan = await tx.query.plans.findFirst({ where: { isDefault: true } })
    if (!plan) throw new Error('there is no default plan')
    await tx
      .insert(s.subscriptions)
      .values({ profileId, planId: plan.id, startedAt: this.deps.now() })
      .onConflictDoNothing()
  }

  /**
   * The plan it is on. One that has none, because an older API created it while the migration was
   * being applied, is put on the default plan here.
   */
  async current(profileId: string): Promise<Current> {
    const { db } = this.deps
    const find = () =>
      db.query.subscriptions.findFirst({
        where: { profileId, endedAt: { isNull: true } },
        with: { plan: true },
      })
    const found = await find()
    if (found) return found
    await db.transaction((tx) => this.start(tx, profileId))
    const started = await find()
    if (!started) throw new Error(`no plan for ${profileId}`)
    return started
  }

  private planView(plan: PlanRow): PlanView {
    return {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      status: planStatus(plan, this.deps.now()),
      custom: plan.profileId !== null,
      monthlyPriceCents: plan.monthlyPriceCents,
      yearlyPriceCents: plan.yearlyPriceCents,
      seats: plan.seats,
      storageBytes: plan.storageBytes,
      discontinueAt: plan.discontinueAt?.toISOString() ?? null,
    }
  }

  // ── What is used ───────────────────────────────────────────────────────────

  /**
   * Seats taken: the owner, each member, and each invitation that can still be used or
   * waits for the owner. Learners and Elevate's staff take none.
   */
  private async seatsUsed(db: Tx | Deps['db'], profileId: string) {
    const [members] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.profileMemberships)
      .where(eq(s.profileMemberships.profileId, profileId))
    const [invitations] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(s.profileInvitations)
      .where(
        and(
          eq(s.profileInvitations.profileId, profileId),
          or(
            and(
              eq(s.profileInvitations.status, 'pending'),
              gt(s.profileInvitations.expiresAt, this.deps.now()),
            ),
            eq(s.profileInvitations.status, 'awaiting_confirmation'),
          ),
        ),
      )
    const people = 1 + (members?.count ?? 0)
    const open = invitations?.count ?? 0
    return { people, invitations: open, used: people + open }
  }

  async seats(profileId: string): Promise<PlanUsage['seats']> {
    const { plan } = await this.current(profileId)
    return { ...(await this.seatsUsed(this.deps.db, profileId)), limit: plan.seats }
  }

  /**
   * The size of the organisation's files as they were uploaded: what it has in courses, classes and
   * drafts and on its own page, used or not. Copies Elevate makes, such as preview clips and
   * certificates, are not counted, and neither are files that belong to a person.
   */
  private async storageUsed(profileId: string): Promise<PlanUsage['storage']['kinds']> {
    return this.deps.db
      .select({
        kind: s.mediaAssets.kind,
        files: sql<number>`count(*)::int`,
        bytes: sql<number>`coalesce(sum(${s.mediaAssets.sizeBytes}), 0)::float8`,
      })
      .from(s.mediaAssets)
      .where(and(eq(s.mediaAssets.profileId, profileId), countedFile(this.deps.now())))
      .groupBy(s.mediaAssets.kind)
      .orderBy(desc(sql`coalesce(sum(${s.mediaAssets.sizeBytes}), 0)`))
  }

  private async usage(profileId: string, plan: PlanRow): Promise<PlanUsage> {
    const [seats, kinds] = await Promise.all([
      this.seatsUsed(this.deps.db, profileId),
      this.storageUsed(profileId),
    ])
    return {
      seats: { ...seats, limit: plan.seats },
      storage: {
        usedBytes: kinds.reduce((sum, kind) => sum + kind.bytes, 0),
        limitBytes: plan.storageBytes,
        kinds,
      },
    }
  }

  // ── Limits ─────────────────────────────────────────────────────────────────

  /**
   * Refuses a new invitation when every seat is taken. It runs in the transaction that adds the
   * invitation and locks the organisation's subscription, so two sent at once cannot share the last
   * seat. Sending an open invitation again and accepting one take no new seat and are not asked.
   */
  async assertSeat(tx: Tx, profileId: string): Promise<void> {
    // On the transaction's own connection: a second one could wait for this one for ever.
    await this.start(tx, profileId)
    const [row] = await tx
      .select({ limit: s.plans.seats })
      .from(s.subscriptions)
      .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
      .where(and(eq(s.subscriptions.profileId, profileId), isNull(s.subscriptions.endedAt)))
      .for('update', { of: s.subscriptions })
    const limit = row?.limit ?? null
    const { used } = await this.seatsUsed(tx, profileId)
    if (limit === null || fitsLimit(limit, used, 1)) return
    throw errors.conflict(
      'seat_limit',
      `All ${limit} ${limit === 1 ? 'seat' : 'seats'} on your plan are taken. Remove someone or withdraw an invitation first, or ask the owner to change the plan.`,
      { used, limit } satisfies SeatLimitDetails,
    )
  }

  /** Refuses an upload that would take the organisation past its plan's storage. */
  async assertStorage(profileId: string, fileBytes: number): Promise<void> {
    const { plan } = await this.current(profileId)
    const limitBytes = plan.storageBytes
    if (limitBytes === null) return
    const kinds = await this.storageUsed(profileId)
    const usedBytes = kinds.reduce((sum, kind) => sum + kind.bytes, 0)
    if (fitsLimit(limitBytes, usedBytes, fileBytes)) return
    throw errors.conflict(
      'storage_limit',
      `This file is ${formatBytes(fileBytes)} and your plan has ${formatBytes(Math.max(0, limitBytes - usedBytes))} of its ${formatBytes(limitBytes)} left. Delete files you no longer use, or ask the owner to change the plan.`,
      { usedBytes, limitBytes, fileBytes } satisfies StorageLimitDetails,
    )
  }

  // ── Teach ──────────────────────────────────────────────────────────────────

  /** The plan's name and what is used of it. */
  async summary(profileId: string): Promise<{ name: string; usage: PlanUsage }> {
    const { plan } = await this.current(profileId)
    return { name: plan.name, usage: await this.usage(profileId, plan) }
  }

  async view(profileId: string): Promise<OrganisationPlanView> {
    const { db } = this.deps
    const now = this.deps.now()
    const current = await this.current(profileId)
    const plans = await db.query.plans.findMany({
      where: { OR: [{ profileId: { isNull: true } }, { profileId }] },
      orderBy: { monthlyPriceCents: 'asc', createdAt: 'asc' },
    })
    const periods = await db.query.subscriptions.findMany({
      where: { profileId },
      with: { plan: { columns: { name: true } }, starter: { with: { roles: true } } },
      orderBy: { startedAt: 'desc' },
      limit: 50,
    })
    const people = new Set(
      (
        await db.query.profileMemberships.findMany({
          where: { profileId },
          columns: { userId: true },
        })
      ).map((m) => m.userId),
    )
    const owner = await db.query.profiles.findFirst({
      where: { id: profileId },
      columns: { ownerUserId: true },
    })
    if (owner) people.add(owner.ownerUserId)
    return {
      plan: this.planView(current.plan),
      billingInterval: current.billingInterval,
      since: current.startedAt.toISOString(),
      usage: await this.usage(profileId, current.plan),
      options: plans
        .filter((plan) => plan.id !== current.planId && planOpenTo(plan, profileId, now))
        .map((plan) => this.planView(plan)),
      // The plan it is on comes first, also when two changes share a moment.
      history: [
        ...periods.filter((period) => !period.endedAt),
        ...periods.filter((period) => period.endedAt),
      ].map((period) => ({
        id: period.id,
        planName: period.plan.name,
        billingInterval: period.billingInterval,
        startedAt: period.startedAt.toISOString(),
        endedAt: period.endedAt?.toISOString() ?? null,
        // Someone at Elevate is "Elevate": the organisation is not told which member of staff.
        startedBy:
          period.starter && (people.has(period.starter.id) || period.starter.roles.length === 0)
            ? teachingName(period.starter)
            : null,
      })),
    }
  }

  /** The owner moves the organisation to a plan that is open to it. */
  async choose(
    user: SessionUser,
    actor: ProfileActor,
    input: ChoosePlan,
  ): Promise<OrganisationPlanView> {
    await this.changeTo(actor.profileId, input, user.id)
    return this.view(actor.profileId)
  }

  /**
   * Moves an organisation to a plan, or to another way of paying for the one it is on. The new plan
   * counts at once. It is allowed when the organisation uses more than the new plan gives: nothing
   * is taken away, and it can add nothing until it is back under the limit.
   *
   * Stripe Billing belongs here when there is some: the subscription is created or changed before
   * the rows are, and a refusal by Stripe leaves them as they were.
   */
  private async changeTo(
    profileId: string,
    input: ChoosePlan,
    by: string,
  ): Promise<{ from: PlanRow; to: PlanRow } | null> {
    const now = this.deps.now()
    await this.current(profileId)
    const moved = await this.deps.db.transaction(async (tx) => {
      const [held] = await tx
        .select()
        .from(s.subscriptions)
        .where(and(eq(s.subscriptions.profileId, profileId), isNull(s.subscriptions.endedAt)))
        .for('update')
      if (!held) throw new Error(`no plan for ${profileId}`)
      // The plan is locked too, so that it is not discontinued or deleted in between.
      const [to] = await tx.select().from(s.plans).where(eq(s.plans.id, input.planId)).for('share')
      const stays = held.planId === input.planId
      // A plan kept for another organisation, and one Support has not published, do not exist here.
      if (!to || (!stays && !planOpenTo(to, profileId, now))) {
        const mine = to && (to.profileId === null || to.profileId === profileId)
        if (mine && planStatus(to, now) === 'discontinued')
          throw errors.conflict('plan_discontinued', 'That plan is no longer offered')
        throw errors.notFound('Plan')
      }
      const intervals = planIntervals(to)
      const interval = input.billingInterval
      if (interval ? !intervals.includes(interval) : intervals.length > 0)
        throw errors.badRequest(
          'billing_interval',
          intervals.length > 0
            ? `Choose how to pay for this plan: ${intervals.join(' or ')}`
            : 'This plan has no price yet, so there is no way of paying to choose',
        )
      if (stays && held.billingInterval === interval) return null
      const from = await tx.query.plans.findFirst({ where: { id: held.planId } })
      if (!from) throw new Error(`no plan ${held.planId}`)
      await tx.update(s.subscriptions).set({ endedAt: now }).where(eq(s.subscriptions.id, held.id))
      await tx.insert(s.subscriptions).values({
        profileId,
        planId: to.id,
        billingInterval: interval,
        startedAt: now,
        startedBy: by,
      })
      return { from, to, fromInterval: held.billingInterval, interval }
    })
    if (!moved) return null
    await recordAudit(this.deps, {
      actorId: by,
      action: 'subscription.change',
      entityType: 'plan',
      entityId: moved.to.id,
      profileId,
      metadata: {
        from: moved.from.name,
        fromPlanId: moved.from.id,
        fromInterval: moved.fromInterval,
        to: moved.to.name,
        toPlanId: moved.to.id,
        interval: moved.interval,
      },
    })
    return moved
  }

  // ── Support: the plans ─────────────────────────────────────────────────────

  private async load(planId: string): Promise<PlanRow> {
    const plan = await this.deps.db.query.plans.findFirst({ where: { id: planId } })
    if (!plan) throw errors.notFound('Plan')
    return plan
  }

  private async supportViews(rows: PlanRow[]): Promise<SupportPlan[]> {
    if (rows.length === 0) return []
    const { db } = this.deps
    const ids = rows.map((plan) => plan.id)
    const counts = await db
      .select({
        planId: s.subscriptions.planId,
        ever: sql<number>`count(*)::int`,
        now: sql<number>`(count(*) filter (where ${s.subscriptions.endedAt} is null))::int`,
      })
      .from(s.subscriptions)
      .where(inArray(s.subscriptions.planId, ids))
      .groupBy(s.subscriptions.planId)
    const owners = rows.flatMap((plan) => (plan.profileId ? [plan.profileId] : []))
    const organisations = owners.length
      ? await db.query.profiles.findMany({
          where: { id: { in: owners } },
          columns: { id: true, displayName: true },
        })
      : []
    return rows.map((plan) => {
      const count = counts.find((c) => c.planId === plan.id)
      const view = this.planView(plan)
      return {
        ...view,
        isDefault: plan.isDefault,
        organisation: organisations.find((o) => o.id === plan.profileId) ?? null,
        publishAt: plan.publishAt?.toISOString() ?? null,
        createdAt: plan.createdAt.toISOString(),
        updatedAt: plan.updatedAt.toISOString(),
        organisationCount: count?.now ?? 0,
        actions: planActions({
          status: view.status,
          isDefault: plan.isDefault,
          custom: view.custom,
          everUsed: (count?.ever ?? 0) > 0,
        }),
      }
    })
  }

  private async supportView(planId: string): Promise<SupportPlan> {
    const [view] = await this.supportViews([await this.load(planId)])
    if (!view) throw errors.notFound('Plan')
    return view
  }

  /** Every plan, the default one first and then the newest. */
  async list(): Promise<SupportPlan[]> {
    const rows = await this.deps.db.query.plans.findMany({
      orderBy: { isDefault: 'desc', createdAt: 'desc' },
    })
    return this.supportViews(rows)
  }

  async detail(planId: string): Promise<SupportPlanDetail> {
    const { db } = this.deps
    const plan = await this.supportView(planId)
    const on = await db.query.subscriptions.findMany({
      where: { planId, endedAt: { isNull: true } },
      with: { profile: { columns: { id: true, displayName: true }, with: { owner: true } } },
      orderBy: { startedAt: 'desc' },
      limit: 200,
    })
    const ids = on.map((row) => row.profileId)
    const seats = await this.seatsByProfile(ids)
    const storage = ids.length
      ? await db
          .select({
            profileId: s.mediaAssets.profileId,
            bytes: sql<number>`coalesce(sum(${s.mediaAssets.sizeBytes}), 0)::float8`,
          })
          .from(s.mediaAssets)
          .where(and(inArray(s.mediaAssets.profileId, ids), countedFile(this.deps.now())))
          .groupBy(s.mediaAssets.profileId)
      : []
    const entries = await db.query.auditLog.findMany({
      where: { entityType: 'plan', entityId: planId },
      orderBy: { createdAt: 'desc' },
      limit: 50,
    })
    const actorIds = entries.flatMap((entry) => (entry.actorId ? [entry.actorId] : []))
    const actors = actorIds.length
      ? await db.query.users.findMany({
          where: { id: { in: actorIds } },
          columns: { id: true, email: true },
        })
      : []
    const movedIds = entries.flatMap((entry) =>
      entry.action === 'subscription.change' && entry.profileId ? [entry.profileId] : [],
    )
    const moved = movedIds.length
      ? await db.query.profiles.findMany({
          where: { id: { in: movedIds } },
          columns: { id: true, displayName: true },
        })
      : []
    return {
      plan,
      organisations: on.map(
        (row): PlanOrganisation => ({
          id: row.profile.id,
          displayName: row.profile.displayName,
          ownerEmail: row.profile.owner.email,
          since: row.startedAt.toISOString(),
          billingInterval: row.billingInterval,
          seatsUsed: seats.get(row.profileId) ?? 1,
          storageUsedBytes: storage.find((used) => used.profileId === row.profileId)?.bytes ?? 0,
        }),
      ),
      changes: entries.map(
        (entry): PlanChange => ({
          id: entry.id,
          action: entry.action,
          actorEmail: actors.find((actor) => actor.id === entry.actorId)?.email ?? null,
          organisationName: moved.find((o) => o.id === entry.profileId)?.displayName ?? null,
          metadata: entry.metadata,
          createdAt: entry.createdAt.toISOString(),
        }),
      ),
    }
  }

  /** `seatsUsed` for many organisations at once. */
  private async seatsByProfile(ids: string[]): Promise<Map<string, number>> {
    const used = new Map<string, number>(ids.map((id) => [id, 1]))
    if (ids.length === 0) return used
    const { db } = this.deps
    const members = await db
      .select({ id: s.profileMemberships.profileId, count: sql<number>`count(*)::int` })
      .from(s.profileMemberships)
      .where(inArray(s.profileMemberships.profileId, ids))
      .groupBy(s.profileMemberships.profileId)
    const invitations = await db
      .select({ id: s.profileInvitations.profileId, count: sql<number>`count(*)::int` })
      .from(s.profileInvitations)
      .where(
        and(
          inArray(s.profileInvitations.profileId, ids),
          or(
            and(
              eq(s.profileInvitations.status, 'pending'),
              gt(s.profileInvitations.expiresAt, this.deps.now()),
            ),
            eq(s.profileInvitations.status, 'awaiting_confirmation'),
          ),
        ),
      )
      .groupBy(s.profileInvitations.profileId)
    for (const row of [...members, ...invitations])
      used.set(row.id, (used.get(row.id) ?? 1) + row.count)
    return used
  }

  private async audit(
    staff: SessionUser,
    plan: Pick<PlanRow, 'id' | 'name' | 'profileId'>,
    action: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await recordAudit(this.deps, {
      actorId: staff.id,
      action: `plan.${action}`,
      entityType: 'plan',
      entityId: plan.id,
      profileId: plan.profileId,
      metadata: { name: plan.name, ...metadata },
    })
  }

  private async assertOrganisation(profileId: string): Promise<void> {
    const found = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      columns: { id: true },
    })
    if (!found) throw errors.notFound('Organisation')
  }

  /** A new plan is a draft: nobody but Support sees it. */
  async create(staff: SessionUser, input: CreatePlan): Promise<SupportPlan> {
    if (input.profileId) await this.assertOrganisation(input.profileId)
    const [plan] = await this.deps.db
      .insert(s.plans)
      .values({ ...input, createdBy: staff.id })
      .returning()
    if (!plan) throw new Error('failed to create the plan')
    await this.audit(staff, plan, 'create', { ...input })
    return this.supportView(plan.id)
  }

  /**
   * Changes a plan. Every organisation on it gets the new terms at once, whatever its status; to
   * leave them as they are, discontinue the plan and publish another. Who a plan is for can change
   * only before it is published.
   */
  async update(staff: SessionUser, planId: string, patch: UpdatePlan): Promise<SupportPlan> {
    const { db } = this.deps
    const plan = await this.load(planId)
    const status = planStatus(plan, this.deps.now())
    const changes: Record<string, { from: unknown; to: unknown }> = {}
    for (const key of Object.keys(patch) as (keyof UpdatePlan)[]) {
      if (patch[key] !== undefined && patch[key] !== plan[key])
        changes[key] = { from: plan[key], to: patch[key] }
    }
    if (Object.keys(changes).length === 0) return this.supportView(planId)
    if (changes.profileId) {
      if (status !== 'draft' && status !== 'scheduled')
        throw errors.conflict('plan_published', 'Who a plan is for is settled once it is published')
      if (patch.profileId) await this.assertOrganisation(patch.profileId)
    }
    const next = { ...plan, ...patch }
    if (status !== 'draft') this.assertPriced(next)
    await db.transaction(async (tx) => {
      await tx.update(s.plans).set(patch).where(eq(s.plans.id, planId))
      // An interval the plan no longer has a price for is no longer anyone's choice.
      const intervals = planIntervals(next)
      await tx
        .update(s.subscriptions)
        .set({ billingInterval: null })
        .where(
          and(
            eq(s.subscriptions.planId, planId),
            isNull(s.subscriptions.endedAt),
            ...intervals.map((interval) => ne(s.subscriptions.billingInterval, interval)),
          ),
        )
    })
    await this.audit(staff, next, 'update', { changes })
    return this.supportView(planId)
  }

  /** A plan that organisations choose from says what it costs; the default one may leave it open. */
  private assertPriced(
    plan: Pick<PlanRow, 'isDefault' | 'monthlyPriceCents' | 'yearlyPriceCents'>,
  ): void {
    if (plan.isDefault || planIntervals(plan).length > 0) return
    throw errors.conflict(
      'plan_price_missing',
      'Set a monthly or a yearly price first. A free plan has a price of 0.',
    )
  }

  /** Loads the plan and refuses an action its status does not allow (`planActions`). */
  private async loadFor(planId: string, action: PlanAction): Promise<PlanRow> {
    const plan = await this.load(planId)
    const { actions, status } = await this.supportView(planId)
    if (!actions.includes(action))
      throw errors.conflict(
        'plan_status',
        plan.isDefault && action === 'discontinue'
          ? 'New organisations start on this plan. Choose another plan for them first.'
          : `A plan that is ${status} does not allow that`,
      )
    return plan
  }

  /** A time set ahead. One in the past is refused, and one left out is now. */
  private when(input: PlanWhen): { at: Date; scheduled: boolean } {
    const now = this.deps.now()
    if (!input.at) return { at: now, scheduled: false }
    const at = new Date(input.at)
    if (at.getTime() <= now.getTime())
      throw errors.badRequest('time_passed', 'Choose a time that is still to come')
    return { at, scheduled: true }
  }

  private async set(planId: string, values: Partial<typeof s.plans.$inferInsert>): Promise<void> {
    await this.deps.db.update(s.plans).set(values).where(eq(s.plans.id, planId))
  }

  async publish(staff: SessionUser, planId: string, input: PlanWhen): Promise<SupportPlan> {
    const plan = await this.loadFor(planId, 'publish')
    this.assertPriced(plan)
    const { at, scheduled } = this.when(input)
    await this.set(planId, { publishAt: at })
    await this.audit(staff, plan, scheduled ? 'schedule' : 'publish', { at: at.toISOString() })
    return this.supportView(planId)
  }

  async withdraw(staff: SessionUser, planId: string): Promise<SupportPlan> {
    const plan = await this.loadFor(planId, 'withdraw')
    await this.set(planId, { publishAt: null })
    await this.audit(staff, plan, 'withdraw', { was: plan.publishAt?.toISOString() })
    return this.supportView(planId)
  }

  async discontinue(staff: SessionUser, planId: string, input: PlanWhen): Promise<SupportPlan> {
    const plan = await this.loadFor(planId, 'discontinue')
    const { at, scheduled } = this.when(input)
    await this.set(planId, { discontinueAt: at })
    await this.audit(staff, plan, scheduled ? 'schedule_discontinue' : 'discontinue', {
      at: at.toISOString(),
    })
    return this.supportView(planId)
  }

  async resume(staff: SessionUser, planId: string): Promise<SupportPlan> {
    const plan = await this.loadFor(planId, 'resume')
    await this.set(planId, { discontinueAt: null })
    await this.audit(staff, plan, 'resume', { was: plan.discontinueAt?.toISOString() })
    return this.supportView(planId)
  }

  /** From now on new organisations start on this plan. The ones there are stay where they are. */
  async makeDefault(staff: SessionUser, planId: string): Promise<SupportPlan> {
    const plan = await this.loadFor(planId, 'makeDefault')
    const before = await this.deps.db.query.plans.findFirst({ where: { isDefault: true } })
    await this.deps.db.transaction(async (tx) => {
      await tx.update(s.plans).set({ isDefault: false }).where(eq(s.plans.isDefault, true))
      await tx.update(s.plans).set({ isDefault: true }).where(eq(s.plans.id, planId))
    })
    await this.audit(staff, plan, 'default', { before: before?.name ?? null })
    return this.supportView(planId)
  }

  /** Deletes a draft that no organisation has ever been on. Its audit entries stay. */
  async remove(staff: SessionUser, planId: string): Promise<void> {
    const plan = await this.loadFor(planId, 'delete')
    await this.deps.db.delete(s.plans).where(eq(s.plans.id, planId))
    await this.audit(staff, plan, 'delete')
  }

  /** Support moves an organisation to a plan; its owner is told by email. */
  async assign(
    staff: SessionUser,
    profileId: string,
    input: ChoosePlan,
  ): Promise<OrganisationPlanView> {
    const { db, env, mailer } = this.deps
    const profile = await db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    const moved = await this.changeTo(profileId, input, staff.id)
    if (moved && moved.from.id !== moved.to.id)
      await mailer.send(
        simpleEmail({
          to: profile.owner.email,
          title: `${profile.displayName} is now on the ${moved.to.name} plan`,
          paragraphs: [
            `Elevate Support moved ${profile.displayName} from the ${moved.from.name} plan to the ${moved.to.name} plan.`,
            'Your courses, people and files are as they were. Plan, in your organisation’s settings, shows what the new plan gives you and what you use of it.',
          ],
          cta: {
            href: `${env.TEACH_URL}/p/${profileId}/settings?section=plan`,
            label: 'See the plan',
          },
        }),
      )
    return this.view(profileId)
  }
}
