import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  primaryKey,
  snakeCase,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { citext, createdAt, id, ts, updatedAt } from './columns'
import {
  entityCheckStatusEnum,
  entityTypeEnum,
  invitationStatusEnum,
  membershipRoleEnum,
  payoutAccountStatusEnum,
  payoutModeEnum,
  profileStatusEnum,
  profileTypeEnum,
  stripeBusinessTypeEnum,
} from './enums'
import { mediaAssets } from './media'

/**
 * A teaching profile: what learners buy from. It is its own record, separate from the users who
 * run it. The owner is a column, not a membership row, so a profile always has exactly one.
 */
export const profiles = snakeCase.table(
  'profiles',
  {
    id: id(),
    /** Fixed once the profile exists. */
    type: profileTypeEnum().notNull(),
    ownerUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    displayName: text().notNull(),
    headline: text(),
    bio: text(),
    credentials: text(),
    teachingSampleUrl: text(),
    // `media_assets` points back at `profiles`, so these three callbacks carry an explicit type.
    teachingSampleMediaId: uuid().references((): AnyPgColumn => mediaAssets.id, {
      onDelete: 'set null',
    }),
    avatarMediaId: uuid().references((): AnyPgColumn => mediaAssets.id, { onDelete: 'set null' }),
    /** The profile's own logo on its course site; with none, the site shows Elevate's (ADR 016). */
    logoMediaId: uuid().references((): AnyPgColumn => mediaAssets.id, { onDelete: 'set null' }),
    /** Corporate profiles only: the registered company behind the profile. */
    legalEntityId: uuid()
      .unique()
      .references((): AnyPgColumn => legalEntities.id, { onDelete: 'restrict' }),
    /**
     * The name of the profile's course site, one label under the learner domain (ADR 016). It is
     * set when the profile opens; after that only Support changes it.
     */
    siteSlug: text().unique(),
    /** A profile is created `approved`, which means open. The rest is from before ADR 017. */
    status: profileStatusEnum().notNull().default('applied'),
    reviewNote: text(),
    /** Per-profile platform commission in basis points (1500 = 15%). Not a constant. */
    commissionBps: integer().notNull().default(1500),
    appliedAt: createdAt(),
    reviewedAt: ts(),
    reviewedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
    /** The owner's acceptance of the held-payout terms, which lets the profile sell classes. */
    classSalesAcceptedAt: ts(),
    classSalesAcceptedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    classSalesTermsVersion: text(),
  },
  (t) => [
    // A user may own many profiles, but only one personal profile.
    uniqueIndex('profiles_one_personal_per_owner')
      .on(t.ownerUserId)
      .where(sql`${t.type} = 'personal'`),
    index().on(t.ownerUserId),
    check('profiles_commission_bps_range', sql`${t.commissionBps} between 0 and 10000`),
    // Mirrors `siteSlugProblem` in @elevate/core, but for the reserved names.
    check(
      'profiles_site_slug_format',
      sql`${t.siteSlug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${t.siteSlug}) between 3 and 40`,
    ),
    // An approved profile has a course site: its links, emails and checkout go there.
    check(
      'profiles_approved_has_site',
      sql`${t.status} <> 'approved' or ${t.siteSlug} is not null`,
    ),
    // A corporate profile is a registered company, and only a corporate profile has one.
    check(
      'profiles_corporate_has_legal_entity',
      sql`(${t.type} = 'corporate') = (${t.legalEntityId} is not null)`,
    ),
  ],
)

/**
 * The registered company behind a corporate profile, as its owner stated it. One UEN backs at most
 * one profile. The registry document and the check of it are from before ADR 017.
 */
export const legalEntities = snakeCase.table('legal_entities', {
  id: id(),
  /** Stored trimmed and in upper case, as `normaliseUen` returns it. */
  uen: text().notNull().unique(),
  legalName: text().notNull(),
  entityType: entityTypeEnum().notNull(),
  /** The registry document, for a company that applied while Support still read it. */
  registryDocumentMediaId: uuid().references((): AnyPgColumn => mediaAssets.id, {
    onDelete: 'restrict',
  }),
  checkStatus: entityCheckStatusEnum().notNull().default('pending'),
  checkedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  checkedAt: ts(),
  rejectionReason: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * One row per Stripe connected account. A profile has at most one for now; payments point at the
 * account they paid, and that never changes.
 */
export const payoutAccounts = snakeCase.table('payout_accounts', {
  id: id(),
  profileId: uuid()
    .notNull()
    .unique()
    .references(() => profiles.id, { onDelete: 'restrict' }),
  /** Null between inserting the row and Stripe returning the account ID. */
  stripeAccountId: text().unique(),
  /** Taken from the profile type when the account is created. */
  businessType: stripeBusinessTypeEnum().notNull(),
  status: payoutAccountStatusEnum().notNull().default('onboarding'),
  detailsSubmitted: boolean().notNull().default(false),
  chargesEnabled: boolean().notNull().default(false),
  payoutsEnabled: boolean().notNull().default(false),
  activatedAt: ts(),
  /** Company accounts: the Support check that Stripe's legal name is the company's. */
  nameVerifiedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  nameVerifiedAt: ts(),
  /** Company accounts: Support recorded that Stripe's legal name is another company's. */
  nameMismatchAt: ts(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  /**
   * `manual` once the profile has opted in to class sales: Stripe pays out only what the release
   * job asks for. `switching` while the opt-in is half done.
   */
  payoutMode: payoutModeEnum().notNull().default('automatic'),
  /** When the opening amounts were read. Payments before this are inside them. */
  manualSince: ts(),
  /** Set when the owner gives 30 days' notice to leave class sales (G16). */
  leaveRequestedAt: ts(),
  leaveOn: ts(),
})

/**
 * Managers and writers of a profile. The owner is not here: it is `profiles.owner_user_id`.
 * Managers exist only on corporate profiles; that rule spans two tables, so the membership
 * service enforces it, not a column check.
 */
export const profileMemberships = snakeCase.table(
  'profile_memberships',
  {
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: membershipRoleEnum().notNull(),
    addedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.userId] }), index().on(t.userId)],
)

/**
 * One row per invitation email sent. A resend marks the old row `revoked` and adds a new one, so
 * the rows of the last 24 hours are the count that the sending limit uses.
 */
export const profileInvitations = snakeCase.table(
  'profile_invitations',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    email: citext().notNull(),
    role: membershipRoleEnum().notNull(),
    invitedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** Keyed hash of the token in the emailed link; the token itself is never stored. */
    tokenHash: text().notNull().unique(),
    status: invitationStatusEnum().notNull().default('pending'),
    /** Who used the link. For a manager invitation this can be a different address. */
    acceptedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    expiresAt: ts().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('profile_invitations_one_pending_per_email')
      .on(t.profileId, t.email)
      .where(sql`${t.status} = 'pending'`),
    index().on(t.profileId, t.createdAt),
  ],
)
