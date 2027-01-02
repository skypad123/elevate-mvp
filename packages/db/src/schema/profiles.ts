import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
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
 * An organisation: what learners buy from. People see the word organisation everywhere; the code
 * and the database keep `profile` (ADR 018). It is its own record, separate from the users who
 * run it. The owner is a column, not a membership row, so it always has exactly one. What tells
 * organisations apart is the plan each is on (`subscriptions`).
 */
export const profiles = snakeCase.table(
  'profiles',
  {
    id: id(),
    /**
     * Left from when a profile was a person's or a company's (ADR 018). Nothing reads it, and a new
     * row takes the default. It stays so that the API running while the migration is applied, or
     * one rolled back to, still finds it; a later migration can drop it.
     */
    type: profileTypeEnum().notNull().default('personal'),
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
    /** The company the organisation is paid as. Null: a person is, or nobody has said yet. */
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
    /** When the owner started selling classes, and who did. */
    classSalesAcceptedAt: ts(),
    classSalesAcceptedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** From the held-payout terms (ADR 024 replaced them). No longer written or read. */
    classSalesTermsVersion: text(),
  },
  (t) => [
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
  ],
)

/**
 * The registered company an organisation is paid as, as its owner stated it. One UEN backs at most
 * one organisation. The registry document and the check of it are from before ADR 017.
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
  /** What the owner chose before the account was created (`payeeSchema`). Stripe keeps it. */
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
 * What an invitation will give (ADR 029): a course by its `version_group_id`, so all its versions.
 * `all…` is every one there is and every one to come.
 */
export type InvitedAccess = {
  allCourses: boolean
  allClasses: boolean
  courseGroupIds: string[]
  classIds: string[]
}

/**
 * The superadmins, admins and standard members of an organisation. The owner is not here: it is
 * `profiles.owner_user_id`. Which courses and classes an admin or a standard member was given is in
 * `member-access.ts`, unless they have every one.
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
    /** Every course, and those made later. Means nothing for a superadmin, who has everything. */
    allCourses: boolean().notNull().default(false),
    /** The same for classes. Means nothing for a standard member, who has the ones they teach. */
    allClasses: boolean().notNull().default(false),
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
    /** Copied to the membership when the invitation is taken; what has gone since is left out. */
    access: jsonb()
      .$type<InvitedAccess>()
      .notNull()
      .default(
        sql`'{"allCourses":false,"allClasses":false,"courseGroupIds":[],"classIds":[]}'::jsonb`,
      ),
    invitedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** Keyed hash of the token in the emailed link; the token itself is never stored. */
    tokenHash: text().notNull().unique(),
    status: invitationStatusEnum().notNull().default('pending'),
    /** Who used the link. For a superadmin or admin invitation this can be a different address. */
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

/**
 * Each acceptance of a set of terms by an organisation (ADR 024). Rows are only ever added: the
 * API's database user can neither change nor delete one. Whether an organisation still has to
 * accept is never stored: it has to when it has no row for the current version.
 */
export const termsAcceptances = snakeCase.table(
  'terms_acceptances',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    version: text().notNull(),
    /**
     * Who accepted, in which language, and the hash of the text shown. Null only on the rows
     * copied from the held-payout acceptances, which did not record them.
     */
    userId: uuid().references(() => users.id, { onDelete: 'restrict' }),
    locale: text(),
    contentHash: text(),
    acceptedAt: ts().notNull(),
  },
  (t) => [uniqueIndex().on(t.profileId, t.version)],
)
