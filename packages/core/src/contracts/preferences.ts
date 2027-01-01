import { z } from 'zod'

/**
 * User preferences, shared by the three portals. A signed-in person's are on their account: one set
 * for everywhere (Global) and, where they gave one, a role's own (ADR 020). What is stored on a
 * device is what its pages show, so the next page is right before the account is known.
 *
 * Rules that keep this forward-compatible:
 * - Every field has a `.default()`, so `{}` and any older stored shape still parse.
 * - `parseStoredPreferences` is per-field and lenient: unknown keys are dropped and a value that
 *   no longer validates (e.g. a removed enum member) falls back to that field's default.
 * - To add a preference: add one field to `preferenceFields`, its default, and its nullable twin in
 *   `rolePreferencesPatchSchema`; then a control in `PreferenceRows` (web) and in the learner app's
 *   settings. The database needs no change.
 * - To add a language: append to `supportedLocales`, add a catalog in `@elevate/i18n`, add it to
 *   the `locale` Postgres enum in `@elevate/db` and generate a migration.
 *
 * `locale` is `en`, `zh` or `system`. `system` means "not chosen": the language is then resolved from
 * `?lang`, then the device (`resolveLocale`, ADR 010). An `en` or `zh` stored before `system`
 * existed still counts as a choice.
 */

export const supportedLocales = ['en', 'zh'] as const
export const localeSchema = z.enum(supportedLocales)
export type Locale = z.infer<typeof localeSchema>

/** What a device stores: a chosen language, or `system` for "follow the account and device". */
export const localePreferenceSchema = z.enum(['system', ...supportedLocales])
export type LocalePreference = z.infer<typeof localePreferenceSchema>

export const themePreferenceSchema = z.enum(['system', 'light', 'dark'])
export type ThemePreference = z.infer<typeof themePreferenceSchema>

const preferenceFields = { theme: themePreferenceSchema, locale: localePreferenceSchema }

export const preferencesSchema = z.object({
  theme: preferenceFields.theme.default('system'),
  locale: preferenceFields.locale.default('system'),
})
export type Preferences = z.infer<typeof preferencesSchema>
export type PreferenceKey = keyof Preferences

/** A change to some preferences. */
export const preferencesPatchSchema = z.object(preferenceFields).partial()
/** A change to a role's own preferences; null makes one follow Global again. */
export const rolePreferencesPatchSchema = z
  .object({
    theme: preferenceFields.theme.nullable(),
    locale: preferenceFields.locale.nullable(),
  })
  .partial()

export const defaultPreferences: Preferences = preferencesSchema.parse({})

/**
 * Storage key on every platform (localStorage on web, AsyncStorage on native).
 * Mirrored literally in the portals' pre-paint scripts (`public/preferences-init.js`); keep them
 * in sync.
 */
export const PREFERENCES_STORAGE_KEY = 'elevate.preferences'

/**
 * The language of the link that opened Teach or Support, kept by their `preferences-init.js`. It is
 * the `param` of `resolveLocale`: a guess that lasts, and never a choice to send to an account.
 */
export const LINK_LOCALE_STORAGE_KEY = 'elevate.preferences.lang'

export const preferenceKeys = Object.keys(preferencesSchema.shape) as PreferenceKey[]

/**
 * Turn whatever was persisted (a JSON string, a parsed object, or garbage) into valid
 * preferences. Never throws; never returns anything but a complete `Preferences`.
 */
export function parseStoredPreferences(raw: unknown): Preferences {
  let value: unknown = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      value = null
    }
  }
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  const out: Record<string, unknown> = {}
  for (const key of preferenceKeys) {
    const parsed = preferencesSchema.shape[key].safeParse(source[key])
    out[key] = parsed.success ? parsed.data : defaultPreferences[key]
  }
  return out as Preferences
}

export function serializePreferences(preferences: Preferences): string {
  return JSON.stringify(preferences)
}

/**
 * What a device stores. `unsent` names the preferences that were chosen here and that the account
 * does not have yet, such as a language picked on the sign-in page. The rest only repeats the
 * account, so it is never sent back as if someone had just chosen it.
 */
export type DevicePreferences = { preferences: Preferences; unsent: PreferenceKey[] }

/**
 * `parseStoredPreferences`, with what is still to be sent. Something stored before `unsent` existed
 * was chosen on this device, so every value that is not the default counts as unsent.
 */
export function parseDevicePreferences(raw: unknown): DevicePreferences {
  const preferences = parseStoredPreferences(raw)
  let value: unknown = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      value = null
    }
  }
  const listed = (value as { unsent?: unknown } | null | undefined)?.unsent
  return {
    preferences,
    unsent: preferenceKeys.filter((key) =>
      Array.isArray(listed) ? listed.includes(key) : preferences[key] !== defaultPreferences[key],
    ),
  }
}

export function serializeDevicePreferences(device: DevicePreferences): string {
  return JSON.stringify({ ...device.preferences, unsent: device.unsent })
}
