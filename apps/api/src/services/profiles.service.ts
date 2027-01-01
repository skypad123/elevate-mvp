import {
  ANALYTICS_EVENTS,
  type CorporateApplication,
  type Page,
  type PersonalApplication,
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
import { errors } from '../lib/errors'
import { isPayable } from '../lib/payout'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { recordAudit, trackEvent } from './audit.service'
import { CoursesService } from './courses.service'
import { EarningsService } from './earnings.service'
import { LegalEntitiesService, legalEntityView } from './legal-entities.service'
import { MediaService } from './media.service'
import { MembersService } from './members.service'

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

/** What the form says about the profile itself: the same for a person and for a company. */
type ProfileFields = Pick<PersonalApplication, 'displayName' | 'headline' | 'bio' | 'siteSlug'>

export type ProfilesQuery = {
  q?: string
  status?: ProfileRow['status']
  type?: ProfileRow['type']
  cursor?: string
  limit: number
}

/** When learners could first find the profile: when Support approved it, or when its form was sent. */
export function openedAt(
  profile: Pick<ProfileRow, 'status' | 'appliedAt' | 'reviewedAt'>,
): Date | null {
  return profile.status === 'approved' ? (profile.reviewedAt ?? profile.appliedAt) : null
}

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
 * The picture shown for a profile. Its own avatar wins. A personal profile without one falls back
 * to its owner's avatar, so a teacher who never set one looks as they did before profiles existed.
 * A corporate profile without one has none, and clients draw initials.
 */
export async function profileAvatarUrl(
  media: MediaService,
  profile: Pick<ProfileRow, 'type'> & {
    avatar: Pick<MediaAssetRow, 'storageKey' | 'status'> | null
    owner: { avatarUrl: string | null }
  },
): Promise<string | null> {
  const own = await media.publicUrl(profile.avatar)
  if (own) return own
  return profile.type === 'personal' ? profile.owner.avatarUrl : null
}

/**
 * Teaching profiles: opening one, the profile itself, and what Support sees and sets. Nobody reviews
 * a profile before it opens (ADR 017).
 */
export class ProfilesService {
  private readonly media: MediaService
  private readonly courses: CoursesService
  private readonly earnings: EarningsService
  private readonly entities: LegalEntitiesService
  private readonly members: MembersService
  constructor(private readonly deps: Deps) {
    this.media = new MediaService(deps)
    this.courses = new CoursesService(deps)
    this.earnings = new EarningsService(deps)
    this.entities = new LegalEntitiesService(deps)
    this.members = new MembersService(deps)
  }

  private async load(profileId: string): Promise<ProfileWithRelations> {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true, payoutAccount: true, avatar: true, logo: true, legalEntity: true },
    })
    if (!profile) throw errors.notFound('Profile')
    return profile
  }

  private async toView(
    profile: ProfileWithRelations,
    actingAsStaff: boolean,
  ): Promise<ProfileView> {
    const account = profile.payoutAccount
    return {
      id: profile.id,
      type: profile.type,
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
      commissionBps: profile.commissionBps,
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
      legalEntity: profile.legalEntity ? legalEntityView(profile.legalEntity) : null,
      owner: { id: profile.owner.id, email: profile.owner.email, name: profile.owner.name },
      actingAsStaff,
      classesEnabled: this.deps.env.CLASSES,
      openedAt: openedAt(profile)?.toISOString() ?? null,
    }
  }

  // ── Teach ────────────────────────────────────────────────────────────────

  /** The profiles the user owns or belongs to; the same list the session carries. */
  listForUser(user: SessionUser): ProfileSummary[] {
    return user.profiles
  }

  async getProfile(actor: ProfileActor): Promise<ProfileView> {
    return this.toView(await this.load(actor.profileId), actor.role === 'staff')
  }

  /**
   * Opens the user's personal profile: its site is up and it can teach from here on. A profile that
   * is still closed from when Support decided (ADR 017) is opened by sending its form again.
   */
  async open(user: SessionUser, input: PersonalApplication): Promise<ProfileView> {
    const { db, env } = this.deps
    const existing = await db.query.profiles.findFirst({
      where: { ownerUserId: user.id, type: 'personal' },
    })
    if (existing?.status === 'approved')
      throw errors.conflict('profile_exists', 'You already have a teaching profile')
    const values = await this.openValues(input, existing ?? null)
    const [saved] = existing
      ? await db.update(s.profiles).set(values).where(eq(s.profiles.id, existing.id)).returning()
      : await db
          .insert(s.profiles)
          .values({
            type: 'personal',
            ownerUserId: user.id,
            commissionBps: env.DEFAULT_COMMISSION_BPS,
            ...values,
          })
          .returning()
    if (!saved) throw new Error('failed to save the profile')

    if (!user.name)
      await db.update(s.users).set({ name: input.displayName }).where(eq(s.users.id, user.id))
    return this.opened(user, saved.id)
  }

  /** What the form writes to the profile: its own fields, its site's address, and that it is open. */
  private async openValues(input: ProfileFields, existing: ProfileRow | null) {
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
    const view = await this.toView(await this.load(profileId), false)
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'profile.open',
      entityType: 'profile',
      entityId: profileId,
      profileId,
      metadata: {
        siteSlug: view.siteSlug,
        ...(view.legalEntity
          ? { uen: view.legalEntity.uen, legalName: view.legalEntity.legalName }
          : {}),
      },
    })
    await trackEvent(this.deps, {
      userId: user.id,
      name: ANALYTICS_EVENTS.teacherOpened,
      properties: { profileId, type: view.type },
    })
    await mailer.send(
      simpleEmail({
        to: user.email,
        title: 'Welcome to Elevate Teach',
        paragraphs: [
          `${view.displayName} is open on Elevate. Your course site is ${view.siteUrl}. Learners will find your live courses there, and only yours.`,
          view.legalEntity
            ? `Next: build your first course, and connect a Stripe account in the name of ${view.legalEntity.legalName} so learners can pay the company.`
            : 'Next: build your first course, and connect your Stripe account so learners can pay you.',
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
      throw errors.conflict('site_address_taken', 'Another profile already has that address')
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

  /**
   * Opens a company's profile: the profile (`corporate`) and its legal entity are created together.
   * The company is as its owner states it: the UEN's format is checked and nothing else, so
   * `legal_entities.check_status` stays `pending`. A UEN that any profile already holds, whatever
   * that profile's status, is refused.
   */
  async openCorporate(user: SessionUser, input: CorporateApplication): Promise<ProfileView> {
    const { db, env } = this.deps
    const values = await this.openValues(input, null)
    await this.entities.assertUenFree(input.uen)

    const profileId = await db.transaction(async (tx) => {
      // Two forms with one UEN at the same moment: the unique index lets one through.
      const [entity] = await tx
        .insert(s.legalEntities)
        .values({ uen: input.uen, legalName: input.legalName, entityType: input.entityType })
        .onConflictDoNothing()
        .returning()
      if (!entity) {
        throw errors.conflict(
          'uen_in_use',
          'A company with this UEN already has a profile on Elevate. Contact Elevate Support if that is your company.',
        )
      }
      const [profile] = await tx
        .insert(s.profiles)
        .values({
          type: 'corporate',
          ownerUserId: user.id,
          legalEntityId: entity.id,
          commissionBps: env.DEFAULT_COMMISSION_BPS,
          ...values,
        })
        .returning()
      if (!profile) throw new Error('failed to save the profile')
      return profile.id
    })
    return this.opened(user, profileId)
  }

  /**
   * The owner of a corporate profile that is still closed from when Support decided (ADR 017) opens
   * it. The profile and its legal entity are updated in place. The UEN can change only to one no
   * other profile holds. An earlier rejection reason stays in the audit log.
   */
  async reopenCorporate(
    user: SessionUser,
    actor: ProfileActor,
    input: CorporateApplication,
  ): Promise<ProfileView> {
    const { db } = this.deps
    if (actor.role !== 'owner') {
      throw errors.forbidden('Only the owner of this profile can open it')
    }
    const profile = await this.load(actor.profileId)
    const entity = profile.legalEntity
    if (profile.type !== 'corporate' || !entity) {
      throw errors.conflict('not_corporate', 'This is not a company profile')
    }
    if (profile.status === 'approved') {
      throw errors.conflict('already_open', 'This company profile is already open')
    }
    const values = await this.openValues(input, profile)
    await this.entities.assertUenFree(input.uen, entity.id)

    await db.transaction(async (tx) => {
      await tx
        .update(s.legalEntities)
        .set({
          uen: input.uen,
          legalName: input.legalName,
          entityType: input.entityType,
          checkStatus: 'pending',
          checkedBy: null,
          checkedAt: null,
          rejectionReason: null,
        })
        .where(eq(s.legalEntities.id, entity.id))
      await tx.update(s.profiles).set(values).where(eq(s.profiles.id, profile.id))
    })
    return this.opened(user, profile.id)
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
      if (id) await this.media.getProfileAsset(profile.id, id, { ready: true, kind: 'image' })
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
                  or(ilike(sql`${s.users.email}::text`, like), ilike(s.users.name, like)),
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
        ...(query.type ? { type: query.type } : {}),
        RAW: (profile) => and(...conditionsFor(profile)) ?? EmptyFilter,
      },
      with: {
        owner: true,
        payoutAccount: true,
        legalEntity: true,
        courses: { columns: { status: true, enrolCount: true } },
        memberships: { columns: { userId: true } },
      },
      orderBy: { appliedAt: 'desc', id: 'desc' },
      limit: query.limit + 1,
    })
    const items = rows.slice(0, query.limit).map(
      (p): SupportProfileSummary => ({
        id: p.id,
        type: p.type,
        status: p.status,
        displayName: p.displayName,
        siteSlug: p.siteSlug,
        ownerId: p.owner.id,
        ownerEmail: p.owner.email,
        ownerName: p.owner.name,
        commissionBps: p.commissionBps,
        payable: isPayable(p.payoutAccount),
        uen: p.legalEntity?.uen ?? null,
        legalName: p.legalEntity?.legalName ?? null,
        courseCount: p.courses.length,
        liveCourseCount: p.courses.filter((c) => c.status === 'live').length,
        enrolCount: p.courses.reduce((n, c) => n + c.enrolCount, 0),
        memberCount: p.memberships.length,
        openedAt: openedAt(p)?.toISOString() ?? null,
      }),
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
    return {
      profile: await this.toView(profile, false),
      courses: await this.courses.listSummaries({ profileId }),
      payoutAccounts: account ? [payoutAccountView(account, verifier?.email ?? null)] : [],
      legalEntity: profile.legalEntity
        ? await this.entities.supportView(profile.legalEntity)
        : null,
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
    return this.toView(await this.load(profileId), false)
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
    return this.toView(await this.load(profileId), false)
  }
}
