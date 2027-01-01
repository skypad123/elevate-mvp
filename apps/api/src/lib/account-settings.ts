import {
  type AccountSettings,
  type Locale,
  type PreferenceKey,
  parseStoredPreferences,
  preferenceKeys,
  preferencesPatchSchema,
  type RolePreferences,
  type SettingRole,
} from '@elevate/core'
import type { schema as s } from '@elevate/db'

type UserRow = typeof s.users.$inferSelect

/** The columns a name as a learner is read from. */
export const studentNameColumns = { name: true, studentName: true, email: true } as const
/** The columns a name in an organisation is read from. */
export const teachingNameColumns = { name: true, teachingName: true, email: true } as const
/** The columns a learner email's language is read from. */
export const learnerLocaleColumns = { locale: true, preferences: true } as const

export type StudentNamed = Pick<UserRow, 'name' | 'studentName' | 'email'>
export type TeachingNamed = Pick<UserRow, 'name' | 'teachingName' | 'email'>
export type LearnerLocale = Pick<UserRow, 'locale' | 'preferences'>

const or = (own: string | null, global: string | null) => own?.trim() || global?.trim() || null

/** A person as a learner: on certificates, class lists and attendance; else their address. */
export const studentName = (person: StudentNamed): string =>
  or(person.studentName, person.name) ?? person.email

/** A person in an organisation, as its learners and its team see them; null when they gave none. */
export const teachingNameOnly = (person: Omit<TeachingNamed, 'email'>): string | null =>
  or(person.teachingName, person.name)

/** The same, falling back to their address. */
export const teachingName = (person: TeachingNamed): string =>
  teachingNameOnly(person) ?? person.email

const rolePreferences = (stored: unknown): RolePreferences => {
  const source = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const own = (key: PreferenceKey) => {
    const parsed = preferencesPatchSchema.shape[key].safeParse(source[key])
    return parsed.success ? (parsed.data ?? null) : null
  }
  return Object.fromEntries(preferenceKeys.map((key) => [key, own(key)])) as RolePreferences
}

/** What a person set for themselves. The global language is in columns of its own (ADR 010). */
export function settingsOf(user: UserRow): AccountSettings {
  const role = (r: SettingRole, name: string | null) => ({
    name: name?.trim() || null,
    preferences: rolePreferences(user.preferences[r]),
  })
  return {
    global: {
      ...parseStoredPreferences(user.preferences),
      locale: user.localeChosen && user.locale ? user.locale : 'system',
    },
    student: role('student', user.studentName),
    teaching: role('teaching', user.teachingName),
    support: {
      name: user.supportName?.trim() || null,
      avatarUrl: user.supportAvatarUrl,
      preferences: { theme: parseStoredPreferences(user.preferences.support).theme },
    },
  }
}

/** The language of a learner's emails: their own as a student, else the account's (ADR 020). */
export function learnerLocale(user: LearnerLocale): Locale | null {
  const own = rolePreferences(user.preferences.student).locale
  return own && own !== 'system' ? own : user.locale
}
