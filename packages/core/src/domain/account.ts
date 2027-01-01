import type { UpdateMe } from '../contracts/auth'
import type { Audience } from '../contracts/common'
import { type PreferenceKey, type Preferences, preferenceKeys } from '../contracts/preferences'

/**
 * The tabs of a person's own settings, in order: Global, which holds everywhere, then one for each
 * role they have. The same page is in the learner app, Teach and Support, because each of those has
 * its own sign-in.
 */
export const ACCOUNT_TABS = ['global', 'student', 'teaching', 'support'] as const
export type AccountTab = (typeof ACCOUNT_TABS)[number]

/** The tabs to show. A role that the person does not have gets none. */
export function accountTabs(has: {
  student: boolean
  teaching: boolean
  support: boolean
}): AccountTab[] {
  return ACCOUNT_TABS.filter((tab) => tab === 'global' || has[tab])
}

/** The tab an address asks for, or Global when it asks for one they do not have. */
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

/** The roles that may have a name and preferences of their own. Support staff use Global. */
export const SETTING_ROLES = ['student', 'teaching'] as const
export type SettingRole = (typeof SETTING_ROLES)[number]

/** A role's own settings. Null is "same as Global", so a later change to Global reaches it. */
export type RoleSettings = { name: string | null; preferences: RolePreferences }
export type RolePreferences = { [K in PreferenceKey]: Preferences[K] | null }

/** The role that a sign-in for an audience is for. Support has no settings of its own. */
export function settingRoleOf(audience: Audience): SettingRole | null {
  return audience === 'learner' ? 'student' : audience === 'teach' ? 'teaching' : null
}

/** Everything a person set for themselves, besides the global name, which is their `name`. */
export type AccountSettings = { global: Preferences } & Record<SettingRole, RoleSettings>

/** The name a person goes by in a role. */
export function nameIn(
  user: { name: string | null; settings: AccountSettings },
  role: SettingRole | null,
): string | null {
  return (role && user.settings[role].name) || user.name
}

/** The preferences that hold in a role: its own where it has one, else Global's. */
export function preferencesIn(settings: AccountSettings, role: SettingRole | null): Preferences {
  if (!role) return settings.global
  const own = settings[role].preferences
  return Object.fromEntries(
    preferenceKeys.map((key) => [key, own[key] ?? settings.global[key]]),
  ) as Preferences
}

/**
 * The change that makes `chosen` hold in a role, for a choice made outside the settings page, such as
 * on the sign-in page. It goes where the value in force comes from: to the role when it has its own,
 * else to Global.
 */
export function changeInForce(
  settings: AccountSettings,
  role: SettingRole | null,
  chosen: Partial<Preferences>,
): UpdateMe {
  const keys = preferenceKeys.filter((key) => chosen[key] !== undefined)
  const own = role ? keys.filter((key) => settings[role].preferences[key] !== null) : []
  const pick = (from: PreferenceKey[]): Partial<Preferences> =>
    Object.fromEntries(from.map((key) => [key, chosen[key]]))
  const rest = keys.filter((key) => !own.includes(key))
  return {
    ...(rest.length ? { global: pick(rest) } : {}),
    ...(role && own.length ? { [role]: pick(own) } : {}),
  }
}
