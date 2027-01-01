import type { Preferences, SettingScope } from '@elevate/core'
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  primaryKey,
  snakeCase,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { citext, createdAt, id, ts, updatedAt } from './columns'
import { audienceEnum, identityProviderEnum, localeEnum, userRoleEnum } from './enums'
import { profiles } from './profiles'

/**
 * What `users.preferences` holds. An absent key is the default, or for `student` and
 * `teaching` the same as Global. `support` is apart.
 */
export type StoredPreferences = Partial<Omit<Preferences, 'locale'>> &
  Partial<Record<SettingScope, Partial<Preferences>>>

export const users = snakeCase.table('users', {
  id: id(),
  email: citext().notNull().unique(),
  /** The global name: what a role goes by when it has no name of its own (`nameIn`, ADR 020). */
  name: text(),
  /** The name as a learner, on certificates and class lists. Null is the same as `name`. */
  studentName: text(),
  /** The name in an organisation, to learners and to its team. Null is the same as `name`. */
  teachingName: text(),
  avatarUrl: text(),
  /** The name and the picture in Support, for its staff. They follow nothing (ADR 020). */
  supportName: text(),
  supportAvatarUrl: text(),
  /** The account's language, for emails and Stripe. Null until a device sends one (ADR 010). */
  locale: localeEnum(),
  /** True when a person picked `locale`; false when a device guessed it. */
  localeChosen: boolean().notNull().default(false),
  /**
   * The person's preferences besides `locale`, and each role's own ones. Only what was set is in it;
   * `settingsOf` in the API reads it through the schemas in `@elevate/core`.
   */
  preferences: jsonb().$type<StoredPreferences>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/** One row per login method. `email` today; `singpass` (or others) can be linked later. */
export const identities = snakeCase.table(
  'identities',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: identityProviderEnum().notNull(),
    providerSubject: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.provider, t.providerSubject), index().on(t.userId)],
)

export const sessions = snakeCase.table(
  'sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** sha256 of the bearer token; the token itself is never stored. */
    tokenHash: text().notNull().unique(),
    audience: audienceEnum().notNull(),
    /**
     * Learner sessions: the one profile whose course site this session is for (ADR 016). Null for
     * Teach and Support.
     */
    profileId: uuid().references((): AnyPgColumn => profiles.id, { onDelete: 'cascade' }),
    userAgent: text(),
    expiresAt: ts().notNull(),
    lastSeenAt: ts().notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId), index().on(t.expiresAt)],
)

export const magicLinks = snakeCase.table(
  'magic_links',
  {
    id: id(),
    email: citext().notNull(),
    audience: audienceEnum().notNull(),
    /** The course site the link was asked for on; it signs in there and nowhere else. */
    profileId: uuid().references((): AnyPgColumn => profiles.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull().unique(),
    codeHash: text().notNull(),
    redirectPath: text(),
    attempts: integer().notNull().default(0),
    expiresAt: ts().notNull(),
    consumedAt: ts(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.email, t.createdAt)],
)

/** Learner is implicit: every user can learn. Extra roles are rows here. */
export const userRoles = snakeCase.table(
  'user_roles',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: userRoleEnum().notNull(),
    grantedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] })],
)
