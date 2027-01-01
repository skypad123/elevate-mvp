import { z } from 'zod'
import type { AccountSettings } from '../domain/account'
import type { ProfileRole, ProfileStatus } from '../domain/permissions'
import { audienceSchema, emailSchema, type roleSchema } from './common'
import {
  type Locale,
  localeSchema,
  preferencesPatchSchema,
  rolePreferencesPatchSchema,
} from './preferences'

export const magicLinkRequestSchema = z.object({
  email: emailSchema,
  audience: audienceSchema,
  /** Where the web client should land after verification (same-origin path). */
  redirectPath: z.string().startsWith('/').max(512).optional(),
  /** The language the requesting page shows. It sets the emailed link's `lang`. */
  locale: localeSchema.optional(),
})
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>

/**
 * The verifying device's language: `locale` is what it shows, `localeChosen` whether a person
 * picked it there. A chosen language overwrites the account's; a guess only fills an account that
 * is empty or itself guessed (ADR 010).
 */
const verifyLocaleFields = {
  locale: localeSchema.optional(),
  localeChosen: z.boolean().optional(),
}

export const verifyRequestSchema = z.union([
  z.object({ token: z.string().min(16).max(256), ...verifyLocaleFields }),
  z.object({
    email: emailSchema,
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    ...verifyLocaleFields,
  }),
])
export type VerifyRequest = z.infer<typeof verifyRequestSchema>

const personNameSchema = z.string().trim().min(1).max(120)

/** A change to a role's own settings. Null makes one the same as Global again. */
const roleSettingsPatchSchema = rolePreferencesPatchSchema.extend({
  name: personNameSchema.nullable().optional(),
})

export const updateMeSchema = z.object({
  /** The name used everywhere a role has none of its own. */
  name: personNameSchema.optional(),
  avatarMediaId: z.string().uuid().nullable().optional(),
  global: preferencesPatchSchema.optional(),
  student: roleSettingsPatchSchema.optional(),
  teaching: roleSettingsPatchSchema.optional(),
  /** Support's own settings, which only a session in Support may change. */
  support: preferencesPatchSchema
    .extend({
      name: personNameSchema.optional(),
      avatarMediaId: z.string().uuid().nullable().optional(),
    })
    .optional(),
  /** A device's guess at the language, for an account that has none (ADR 010). */
  locale: localeSchema.optional(),
  localeChosen: z.boolean().optional(),
})
export type UpdateMe = z.infer<typeof updateMeSchema>

/** An organisation the user owns or belongs to, with their role on it. */
export type ProfileSummary = {
  id: string
  displayName: string
  status: ProfileStatus
  role: ProfileRole
}

export type AuthUser = {
  id: string
  email: string
  /** The global name. `nameIn` gives the one a role goes by. */
  name: string | null
  avatarUrl: string | null
  roles: z.infer<typeof roleSchema>[]
  /** Every organisation the user owns or is a member of; empty for a user who only learns. */
  profiles: ProfileSummary[]
  /** The account's language, for emails and Stripe; null until a device sends one. */
  locale: Locale | null
  /** Whether a person picked `locale` (true) or a device guessed it (false). */
  localeChosen: boolean
  /** The person's preferences, each role's own settings, and Support's (ADR 020). */
  settings: AccountSettings
  createdAt: string
}

/**
 * Where a person learns and teaches, each with the page that holds its settings. Each of those pages
 * is behind that portal's own sign-in and checks. Support is not among them: it stands alone.
 */
export type AccountRolesView = {
  /** The course sites they learn on. From a learner session, only the site it is for (ADR 016). */
  student: { profileId: string; displayName: string; settingsUrl: string }[]
  teaching: (ProfileSummary & { settingsUrl: string })[]
}

export type VerifyResponse = { token: string; expiresAt: string; user: AuthUser }
