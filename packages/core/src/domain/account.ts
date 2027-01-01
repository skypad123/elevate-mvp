import type { UpdateMe } from '../contracts/auth'
import type { Audience } from '../contracts/common'
import { type PreferenceKey, type Preferences, preferenceKeys } from '../contracts/preferences'

/**
 * The tabs of a person's own settings on a course site and in Teach: Global, which holds for both
 * roles, then the role of the portal they are in, then the other one. Support is apart: its
 * settings are one page with no tabs (ADR 020).
 */
export type AccountTab = 'global' | SettingRole

/**
 * The tabs to show in the portal for `here`. Teach always has both roles, because anyone there can
 * take a course. A course site has Teach only for someone who teaches: its other learners do not.
 */
export function accountTabs(here: SettingRole, teaches: boolean): AccountTab[] {
  if (here === 'teaching') return ['global', 'teaching', 'student']
  return teaches ? ['global', 'student', 'teaching'] : ['global', 'student']
}

/** The tab an address asks for, or Global when it asks for one that is not there. */
export function openAccountTab(asked: string | null | undefined, tabs: AccountTab[]): AccountTab {
  return tabs.find((tab) => tab === asked) ?? 'global'
}

/** The part of a tab that an address asks for, or the first when the tab has no such part. */
export function openSection<T extends string>(
  asked: string | null | undefined,
  sections: readonly T[],
): T | undefined {
  return sections.find((id) => id === asked) ?? sections[0]
}

/** The roles that follow Global until they have a name and preferences of their own. */
export const SETTING_ROLES = ['student', 'teaching'] as const
export type SettingRole = (typeof SETTING_ROLES)[number]

/** A role's own settings. Null is "same as Global", so a later change to Global reaches it. */
export type RoleSettings = { name: string | null; preferences: RolePreferences }
export type RolePreferences = { [K in PreferenceKey]: Preferences[K] | null }

/** Whose settings a portal shows: a role that may follow Global, or Support, which stands alone. */
export type SettingScope = SettingRole | 'support'

/** The settings that hold where a sign-in for an audience leads. */
export function settingScopeOf(audience: Audience): SettingScope {
  return audience === 'learner' ? 'student' : audience === 'teach' ? 'teaching' : 'support'
}

/** What a member of Support's staff set there. It follows nothing, and nothing follows it. */
export type SupportSettings = {
  name: string | null
  avatarUrl: string | null
  /** The look only: Support is in English. */
  preferences: Pick<Preferences, 'theme'>
}

/**
 * Everything a person set for themselves, besides the global name and picture, which are their
 * `name` and `avatarUrl`.
 */
export type AccountSettings = { global: Preferences; support: SupportSettings } & Record<
  SettingRole,
  RoleSettings
>

type WithSettings = { name: string | null; avatarUrl: string | null; settings: AccountSettings }

/** The name a person goes by somewhere. */
export function nameIn(
  user: Pick<WithSettings, 'name' | 'settings'>,
  scope: SettingScope,
): string | null {
  if (scope === 'support') return user.settings.support.name
  return user.settings[scope].name || user.name
}

/** The picture beside it: one for both roles, and Support's own. */
export function avatarIn(
  user: Pick<WithSettings, 'avatarUrl' | 'settings'>,
  scope: SettingScope,
): string | null {
  return scope === 'support' ? user.settings.support.avatarUrl : user.avatarUrl
}

/** The preferences that hold somewhere: a role's own where it has one, else Global's. */
export function preferencesIn(settings: AccountSettings, scope: SettingScope): Preferences {
  if (scope === 'support') return { ...settings.support.preferences, locale: 'system' }
  const own = settings[scope].preferences
  return Object.fromEntries(
    preferenceKeys.map((key) => [key, own[key] ?? settings.global[key]]),
  ) as Preferences
}

/**
 * The change that makes `chosen` hold somewhere, for a choice made outside the settings page, such as
 * on the sign-in page. It goes where the value in force comes from: to the role when it has its own,
 * else to Global. Support's stay in Support.
 */
export function changeInForce(
  settings: AccountSettings,
  scope: SettingScope,
  chosen: Partial<Preferences>,
): UpdateMe {
  if (scope === 'support') return chosen.theme ? { support: { theme: chosen.theme } } : {}
  const keys = preferenceKeys.filter((key) => chosen[key] !== undefined)
  const own = keys.filter((key) => settings[scope].preferences[key] !== null)
  const pick = (from: PreferenceKey[]): Partial<Preferences> =>
    Object.fromEntries(from.map((key) => [key, chosen[key]]))
  const rest = keys.filter((key) => !own.includes(key))
  return {
    ...(rest.length ? { global: pick(rest) } : {}),
    ...(own.length ? { [scope]: pick(own) } : {}),
  }
}
