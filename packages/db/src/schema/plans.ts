import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  snakeCase,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, ts, updatedAt } from './columns'
import { billingIntervalEnum } from './enums'
import { profiles } from './profiles'

/**
 * A subscription plan (ADR 018). Its status is not stored: `planStatus` in `@elevate/core` works it
 * out from `publish_at` and `discontinue_at`, so a time set ahead needs no job.
 */
export const plans = snakeCase.table(
  'plans',
  {
    id: id(),
    name: text().notNull(),
    description: text(),
    /** The one organisation a custom plan is for. Null: a plan any organisation can move to. */
    profileId: uuid().references(() => profiles.id, { onDelete: 'restrict' }),
    /** New organisations start on it. Exactly one plan is the default (the index allows one). */
    isDefault: boolean().notNull().default(false),
    /** In cents. Null: nobody has set the price. */
    monthlyPriceCents: integer(),
    yearlyPriceCents: integer(),
    /** Null: no limit. */
    seats: integer(),
    storageBytes: bigint({ mode: 'number' }),
    /** Null: a draft. In the future: it publishes itself then. */
    publishAt: ts(),
    /** From then on no organisation can move to it; whoever is on it stays. */
    discontinueAt: ts(),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('plans_one_default').on(t.isDefault).where(sql`${t.isDefault}`),
    index().on(t.profileId),
    check(
      'plans_prices_not_negative',
      sql`${t.monthlyPriceCents} >= 0 and ${t.yearlyPriceCents} >= 0`,
    ),
    check('plans_limits_positive', sql`${t.seats} >= 1 and ${t.storageBytes} >= 1`),
    check(
      'plans_discontinued_after_published',
      sql`${t.discontinueAt} is null or (${t.publishAt} is not null and ${t.discontinueAt} >= ${t.publishAt})`,
    ),
    // The plan new organisations start on is out, stays out, and is for all of them.
    check(
      'plans_default_is_open',
      sql`not ${t.isDefault} or (${t.profileId} is null and ${t.publishAt} is not null and ${t.discontinueAt} is null)`,
    ),
  ],
)

/**
 * The plans an organisation has been on, one row for each stretch of time. The row with no
 * `ended_at` is the plan it is on now, and there is one at most. Only `PlansService` writes here.
 */
export const subscriptions = snakeCase.table(
  'subscriptions',
  {
    id: id(),
    profileId: uuid()
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    planId: uuid()
      .notNull()
      .references(() => plans.id, { onDelete: 'restrict' }),
    /** What the organisation chose. Null on a plan with no price. Nobody is charged for it. */
    billingInterval: billingIntervalEnum(),
    startedAt: ts().notNull().defaultNow(),
    /** Whoever moved it here; null for the plan it started on. */
    startedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    endedAt: ts(),
  },
  (t) => [
    uniqueIndex('subscriptions_one_current').on(t.profileId).where(sql`${t.endedAt} is null`),
    index().on(t.profileId, t.startedAt),
    index().on(t.planId),
  ],
)
