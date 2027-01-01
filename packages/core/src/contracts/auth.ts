import { z } from 'zod'
import type { ProfileRole, ProfileStatus } from '../domain/permissions'
import { audienceSchema, emailSchema, type roleSchema } from './common'
import { type Locale, localeSchema } from './preferences'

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

export const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  avatarMediaId: z.string().uuid().nullable().optional(),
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
  name: string | null
  avatarUrl: string | null
  roles: z.infer<typeof roleSchema>[]
  /** Every organisation the user owns or is a member of; empty for a user who only learns. */
  profiles: ProfileSummary[]
  /** The account's language, for emails and Stripe; null until a device sends one. */
  locale: Locale | null
  /** Whether a person picked `locale` (true) or a device guessed it (false). */
  localeChosen: boolean
  createdAt: string
}

/**
 * The roles a person has besides being themselves, each with the page that holds its settings.
 * Each of those pages is behind that portal's own sign-in and checks.
 */
export type AccountRolesView = {
  /** The course sites they learn on. From a learner session, only the site it is for (ADR 016). */
  student: { profileId: string; displayName: string; settingsUrl: string }[]
  teaching: (ProfileSummary & { settingsUrl: string })[]
  support: { role: 'support_agent' | 'super_admin'; settingsUrl: string } | null
}

export type VerifyResponse = { token: string; expiresAt: string; user: AuthUser }
