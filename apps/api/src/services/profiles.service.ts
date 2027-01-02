import {
  type Actor,
  ANALYTICS_EVENTS,
  can,
  type OpenOrganisation,
  type Page,
  type ProfileSummary,
  type ProfileView,
  type SupportPayoutAccount,
  type SupportProfileDetail,
  type SupportProfileSummary,
  siteSlugProblem,
  siteUrl,
  suggestSiteSlug,
  type UpdateProfile,
  withSuffix,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, EmptyFilter, eq, exists, ilike, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { teachingNameOnly } from '../lib/account-settings'
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { CoursesService } from './courses.service'
import { EarningsService } from './earnings.service'
import { LegalEntitiesService, legalEntityView } from './legal-entities.service'
import { MediaService } from './media.service'
import { MembersService } from './members.service'
import { PlansService } from './plans.service'
import { TermsService } from './terms.service'

type ProfileRow = typeof s.profiles.$inferSelect
type PayoutAccountRow = typeof s.payoutAccounts.$inferSelect
type MediaAssetRow = typeof s.mediaAssets.$inferSelect
type LegalEntityRow = typeof s.legalEntities.$inferSelect

type ProfileWithRelations = ProfileRow & {
  owner: typeof s.users.$inferSelect
  payoutAccount: PayoutAccountRow | null
  avatar: MediaAssetRow | null
  logo: MediaAssetRow | null
  legalEntity: LegalEntityRow | null
}

export type ProfilesQuery = {
  q?: string
  status?: ProfileRow['status']
  planId?: string
  cursor?: string
  limit: number
}

/** When learners could first find the profile: when Support approved it, or when its form was sent. */
export function openedAt(
  profile: Pick<ProfileRow, 'status' | 'appliedAt' | 'reviewedAt'>,
): Date | null {
  return profile.status === 'approved' ? (profile.reviewedAt ?? profile.appliedAt) : null
}

/** The company that is paid. Details given for one do not count once a person is paid instead. */
function paidCompany(profile: {
  legalEntity: LegalEntityRow | null
  payoutAccount: Pick<PayoutAccountRow, 'businessType'> | null
}): LegalEntityRow | null {
  return profile.payoutAccount?.businessType === 'individual' ? null : profile.legalEntity
}

const pickPlan = ({ plan }: { plan: { id: string; name: string } }) => ({
  id: plan.id,
  name: plan.name,
})

function encodeCursor(appliedAt: Date, id: string): string {
  return Buffer.from(JSON.stringify([appliedAt.toISOString(), id])).toString('base64url')
}
function decodeCursor(cursor: string): { appliedAt: Date; id: string } | null {
  try {
    const [iso, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as [
      string,
      string,
    ]
    const appliedAt = new Date(iso)
    if (Number.isNaN(appliedAt.getTime()) || typeof id !== 'string') return null
    return { appliedAt, id }
  } catch {
    return null
  }
}

function payoutAccountView(
  account: PayoutAccountRow,
  nameVerifiedBy: string | null,
): SupportPayoutAccount {
  return {
    id: account.id,
    stripeAccountId: account.stripeAccountId,
    businessType: account.businessType,
    status: account.status,
    detailsSubmitted: account.detailsSubmitted,
    chargesEnabled: account.chargesEnabled,
    payoutsEnabled: account.payoutsEnabled,
    activatedAt: account.activatedAt?.toISOString() ?? null,
    nameVerifiedAt: account.nameVerifiedAt?.toISOString() ?? null,
    nameVerifiedBy,
    nameMismatchAt: account.nameMismatchAt?.toISOString() ?? null,
  }
}

/**
 * The picture shown for an organisation. Its own wins. One without falls back to its owner's, so a
 * teacher who never set one still has a face, unless a company is paid: then the owner's own
 * picture is not the organisation's, and clients draw initials.
 */
export async function profileAvatarUrl(
  media: MediaService,
  profile: Pick<ProfileRow, 'legalEntityId'> & {
    avatar: Pick<MediaAssetRow, 'storageKey' | 'status'> | null
    owner: { avatarUrl: string | null }
  },
): Promise<string | null> {
  const own = await media.publicUrl(profile.avatar)
  if (own) return own
  return profile.legalEntityId ? null : profile.owner.avatarUrl
}

/**
 * Organisations: opening one, its own page, and what Support sees and sets. Nobody reviews one before
 * it opens (ADR 017), and each starts on the default plan (ADR 018).
 */
export class ProfilesService {
  private readonly media: MediaService
  private readonly courses: CoursesService
  private readonly earnings: EarningsService
  private readonly entities: LegalEntitiesService
  private readonly members: MembersService
  private readonly plans: PlansService
  private readonly terms: TermsService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
    this.courses = new CoursesService(deps)
    this.earnings = new EarningsService(deps)
    this.entities = new LegalEntitiesService(deps)
    this.members = new MembersService(deps)
    this.plans = new PlansService(deps)
    this.terms = new TermsService(deps)
  }

  private async load(profileId: string): Promise<ProfileWithRelations> {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true, payoutAccount: true, avatar: true, logo: true, legalEntity: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    return profile
  }

  private async toView(profile: ProfileWithRelations, actor: Actor): Promise<ProfileView> {
    // Not for everyone on the organisation to know: who is paid, and how that stands (ADR 029).
    const paid = can(actor, 'payouts.read')
    const account = paid ? profile.payoutAccount : null
    const company = paid ? paidCompany(profile) : null
    return {
      id: profile.id,
      status: profile.status,
      displayName: profile.displayName,
      siteSlug: profile.siteSlug,
      siteUrl:
        profile.status === 'approved' && profile.siteSlug
          ? siteUrl(this.deps.env.LEARNER_URL, profile.siteSlug)
          : null,
      headline: profile.headline,
      bio: profile.bio,
      credentials: profile.credentials,
      teachingSampleUrl: profile.teachingSampleUrl,
      teachingSampleMediaId: profile.teachingSampleMediaId,
      avatarMediaId: profile.avatarMediaId,
      avatarUrl: await this.media.publicUrl(profile.avatar),
      logoMediaId: profile.logoMediaId,
      logoUrl: await this.media.publicUrl(profile.logo),
      reviewNote: profile.reviewNote,
      commissionBps: paid || can(actor, 'earnings.read') ? profile.commissionBps : null,
      payout: account
        ? {
            status: account.status,
            businessType: account.businessType,
            detailsSubmitted: account.detailsSubmitted,
            chargesEnabled: account.chargesEnabled,
            payoutsEnabled: account.payoutsEnabled,
            nameMismatch: !!account.nameMismatchAt,
            activated: !!account.activatedAt,
          }
        : null,
      legalEntity: company ? legalEntityView(company) : null,
      owner: {
        id: profile.owner.id,
        email: profile.owner.email,
        name: teachingNameOnly(profile.owner),
      },
      actingAsStaff: actor.role === 'staff',
      classesEnabled: this.deps.env.CLASSES,
      openedAt: openedAt(profile)?.toISOString() ?? null,
      terms: await this.terms.status(profile.id),
    }
  }

  // ── Teach ────────────────────────────────────────────────────────────────

  /** The profiles the user owns or belongs to; the same list the session carries. */
  listForUser(user: SessionUser): ProfileSummary[] {
    return user.profiles
  }

  async getProfile(actor: ProfileActor): Promise<ProfileView> {
    return this.toView(await this.load(actor.profileId), actor)
  }

  /**
   * Opens a new organisation owned by the user: its site is up and it can teach from here on. A
   * person may own several. Who is paid is asked later, with payments.
   */
  async open(user: SessionUser, input: OpenOrganisation): Promise<ProfileView> {
    const { db, env } = this.deps
    this.terms.assertCurrent(input.termsVersion)
    const values = await this.openValues(input, null)
    const profileId = await db.transaction(async (tx) => {
      const [saved] = await tx
        .insert(s.profiles)
        .values({
          ownerUserId: user.id,
          commissionBps: env.DEFAULT_COMMISSION_BPS,
          ...values,
        })
        .returning()
      if (!saved) throw new Error('failed to save the profile')
      await this.plans.start(tx, saved.id)
      await this.terms.record(tx, saved.id, user.id, input)
      return saved.id
    })
    return this.opened(user, profileId)
  }

  /**
   * The owner opens an organisation that is still closed from when Support decided (ADR 017), by
   * sending its form again. It is updated in place.
   */
  async reopen(
    user: SessionUser,
    actor: ProfileActor,
    input: OpenOrganisation,
  ): Promise<ProfileView> {
    if (actor.role !== 'owner') {
      throw errors.forbidden('Only the owner of this organisation can open it')
    }
    const profile = await this.load(actor.profileId)
    if (profile.status === 'approved') {
      throw errors.conflict('already_open', 'This organisation is already open')
    }
    this.terms.assertCurrent(input.termsVersion)
    const values = await this.openValues(input, profile)
    await this.deps.db.transaction(async (tx) => {
      await tx.update(s.profiles).set(values).where(eq(s.profiles.id, profile.id))
      await this.terms.record(tx, profile.id, user.id, input)
    })
    return this.opened(user, profile.id)
  }

  /** What the form writes to the profile: its own fields, its site's address, and that it is open. */
  private async openValues(input: OpenOrganisation, existing: ProfileRow | null) {
    return {
      siteSlug: await this.siteSlugFor(
        input.displayName,
        input.siteSlug ?? existing?.siteSlug ?? null,
        existing?.id,
      ),
      displayName: input.displayName,
      headline: input.headline,
      bio: input.bio,
      status: 'approved' as const,
      reviewNote: null,
      reviewedAt: null,
      reviewedBy: null,
      appliedAt: this.deps.now(),
    }
  }

  /** What follows once a profile is open: the record of it, and the welcome email to its owner. */
  private async opened(user: SessionUser, profileId: string): Promise<ProfileView> {
    const { env, mailer } = this.deps
    const view = await this.toView(await this.load(profileId), {
      role: 'owner',
      profileStatus: 'approved',
    })
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'profile.open',
      entityType: 'profile',
      entityId: profileId,
      profileId,
      metadata: { siteSlug: view.siteSlug },
    })
    await trackEvent(this.deps, {
      userId: user.id,
      name: ANALYTICS_EVENTS.teacherOpened,
      properties: { profileId },
    })
    await mailer.send(
      simpleEmail({
        to: user.email,
        title: 'Welcome to Elevate Teach',
        paragraphs: [
          `${view.displayName} is open on Elevate. Your course site is ${view.siteUrl}. Learners will find your live courses there, and only yours.`,
          'Next: build your first course, and connect a Stripe account, yours or your company’s, so learners can pay.',
          'You publish a course yourself when it is ready. Nobody at Elevate reviews it first.',
        ],
        cta: { href: `${env.TEACH_URL}/p/${profileId}`, label: 'Open Elevate Teach' },
      }),
    )
    return view
  }

  /** The database holds each address once; this says so in words before it refuses. */
  private async assertSiteSlugFree(siteSlug: string, exceptProfileId?: string): Promise<void> {
    const holder = await this.deps.db.query.profiles.findFirst({
      where: { siteSlug },
      columns: { id: true },
    })
    if (holder && holder.id !== exceptProfileId)
      throw errors.conflict('site_address_taken', 'Another organisation already has that address')
  }

  /**
   * The address a profile opens with: the one asked for, else its name, numbered when another
   * profile has it. A name that gives no address (one written only in Chinese) needs one typed.
   */
  private async siteSlugFor(
    displayName: string,
    chosen: string | null,
    profileId?: string,
  ): Promise<string> {
    if (chosen) {
      await this.assertSiteSlugFree(chosen, profileId)
      return chosen
    }
    const base = suggestSiteSlug(displayName)
    const needed = errors.conflict('site_address_needed', 'Choose an address for your course site')
    if (!base) throw needed
    for (let n = 1; n < 100; n++) {
      const siteSlug = withSuffix(base.slice(0, 36), n)
      if (siteSlugProblem(siteSlug)) continue
      const holder = await this.deps.db.query.profiles.findFirst({
        where: { siteSlug },
        columns: { id: true },
      })
      if (!holder) return siteSlug
    }
    throw needed
  }

  async updateProfile(
    user: SessionUser,
    actor: ProfileActor,
    patch: UpdateProfile,
  ): Promise<ProfileView> {
    const { db } = this.deps
    const profile = await this.load(actor.profileId)
    const values: Partial<typeof s.profiles.$inferInsert> = {}
    if (patch.displayName !== undefined) values.displayName = patch.displayName
    if (patch.headline !== undefined) values.headline = patch.headline
    if (patch.bio !== undefined) values.bio = patch.bio
    for (const key of ['avatarMediaId', 'logoMediaId'] as const) {
      const id = patch[key]
      if (id === undefined) continue
      // The picture is the profile's own file, like its course media.
      if (id) await this.media.getProfileAsset(actor, id, { ready: true, kind: 'image' })
      values[key] = id
    }
    if (Object.keys(values).length > 0)
      await db.update(s.profiles).set(values).where(eq(s.profiles.id, profile.id))
    // The public name can drift from a name Support has verified, so every change is on record.
    if (patch.displayName !== undefined && patch.displayName !== profile.displayName) {
      await recordAudit(this.deps, {
        actorId: user.id,
        action: 'profile.rename',
        entityType: 'profile',
        entityId: profile.id,
        profileId: profile.id,
        metadata: { from: profile.displayName, to: patch.displayName },
      })
    }
    return this.getProfile(actor)
  }

  // ── Support ──────────────────────────────────────────────────────────────

  async list(query: ProfilesQuery): Promise<Page<SupportProfileSummary>> {
    const { db } = this.deps
    const cursor = query.cursor ? decodeCursor(query.cursor) : null
    const like = query.q ? `%${query.q.replace(/[%_]/g, '\\$&')}%` : null

    // `profile` is the alias the relational query gives the table; subqueries must refer to it.
    const conditionsFor = (profile: typeof s.profiles): SQL[] => {
      const conditions: SQL[] = []
      if (like) {
        const match = or(
          ilike(profile.displayName, like),
          exists(
            db
              .select({ one: sql`1` })
              .from(s.users)
              .where(
                and(
                  eq(s.users.id, profile.ownerUserId),
                  or(
                    ilike(sql`${s.users.email}::text`, like),
                    ilike(s.users.name, like),
                    ilike(s.users.teachingName, like),
                  ),
                ),
              ),
          ),
          // a company is also found by its UEN or its legal name
          exists(
            db
              .select({ one: sql`1` })
              .from(s.legalEntities)
              .where(
                and(
                  eq(s.legalEntities.id, profile.legalEntityId),
                  or(ilike(s.legalEntities.uen, like), ilike(s.legalEntities.legalName, like)),
                ),
              ),
          ),
        )
        if (match) conditions.push(match)
      }
      if (cursor)
        conditions.push(
          sql`(${profile.appliedAt}, ${profile.id}) < (${cursor.appliedAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`,
        )
      return conditions
    }

    const rows = await db.query.profiles.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.planId
          ? { subscriptions: { planId: query.planId, endedAt: { isNull: true as const } } }
          : {}),
        RAW: (profile) => and(...conditionsFor(profile)) ?? EmptyFilter,
      },
      with: {
        owner: true,
        payoutAccount: true,
        legalEntity: true,
        courses: { columns: { status: true, enrolCount: true, versionGroupId: true } },
        memberships: { columns: { userId: true } },
        subscriptions: {
          where: { endedAt: { isNull: true } },
          columns: { id: true },
          with: { plan: { columns: { id: true, name: true } } },
        },
      },
      orderBy: { appliedAt: 'desc', id: 'desc' },
      limit: query.limit + 1,
    })
    const items = await Promise.all(
      rows.slice(0, query.limit).map(
        async (p): Promise<SupportProfileSummary> => ({
          id: p.id,
          plan: p.subscriptions[0]?.plan ?? pickPlan(await this.plans.current(p.id)),
          status: p.status,
          displayName: p.displayName,
          siteSlug: p.siteSlug,
          ownerId: p.owner.id,
          ownerEmail: p.owner.email,
          ownerName: teachingNameOnly(p.owner),
          commissionBps: p.commissionBps,
          payable: isPayable(p.payoutAccount),
          uen: paidCompany(p)?.uen ?? null,
          legalName: paidCompany(p)?.legalName ?? null,
          // All the versions of a course are one course.
          courseCount: new Set(p.courses.map((c) => c.versionGroupId)).size,
          liveCourseCount: p.courses.filter((c) => c.status === 'live').length,
          enrolCount: p.courses.reduce((n, c) => n + c.enrolCount, 0),
          memberCount: p.memberships.length,
          openedAt: openedAt(p)?.toISOString() ?? null,
        }),
      ),
    )
    const last = rows.length > query.limit ? rows[query.limit - 1] : null
    return { items, nextCursor: last ? encodeCursor(last.appliedAt, last.id) : null }
  }

  async detail(profileId: string): Promise<SupportProfileDetail> {
    const profile = await this.load(profileId)
    const account = profile.payoutAccount
    const verifier = account?.nameVerifiedBy
      ? await this.deps.db.query.users.findFirst({
          where: { id: account.nameVerifiedBy },
          columns: { email: true },
        })
      : null
    const company = paidCompany(profile)
    return {
      profile: {
        ...(await this.toView(profile, { role: 'owner', profileStatus: 'approved' })),
        commissionBps: profile.commissionBps,
      },
      courses: await this.courses.listSummaries({ profileId }),
      payoutAccounts: account ? [payoutAccountView(account, verifier?.email ?? null)] : [],
      legalEntity: company ? await this.entities.supportView(company) : null,
      plan: await this.plans.view(profileId),
      members: await this.members.list(profileId),
      earnings: await this.earnings.totalsForProfile(profileId),
    }
  }

  /**
   * Moves a profile's course site to another address. Only Support does this, because
   * the old address stops working at once: links already sent, printed or shared are dead, and
   * its learners sign in again at the new one. Their enrollments stay as they are.
   */
  async setSiteSlug(staff: SessionUser, profileId: string, siteSlug: string): Promise<ProfileView> {
    const profile = await this.load(profileId)
    if (profile.siteSlug !== siteSlug) {
      await this.assertSiteSlugFree(siteSlug, profileId)
      await this.deps.db.update(s.profiles).set({ siteSlug }).where(eq(s.profiles.id, profileId))
      await recordAudit(this.deps, {
        actorId: staff.id,
        action: 'profile.site_address',
        entityType: 'profile',
        entityId: profileId,
        profileId,
        metadata: { from: profile.siteSlug, to: siteSlug },
      })
    }
    return this.toView(await this.load(profileId), {
      role: 'owner',
      profileStatus: 'approved',
    })
  }

  async setCommission(
    staff: SessionUser,
    profileId: string,
    commissionBps: number,
  ): Promise<ProfileView> {
    const profile = await this.load(profileId)
    await this.deps.db.update(s.profiles).set({ commissionBps }).where(eq(s.profiles.id, profileId))
    await recordAudit(this.deps, {
      actorId: staff.id,
      action: 'profile.commission',
      entityType: 'profile',
      entityId: profileId,
      profileId,
      metadata: { from: profile.commissionBps, to: commissionBps },
    })
    return this.toView(await this.load(profileId), {
      role: 'owner',
      profileStatus: 'approved',
    })
  }
}
