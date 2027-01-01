import type { UpdateMe } from '@elevate/core'
import { preferenceKeys, SETTING_ROLES } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'

/** A person's own account, across the roles they have. */
export class AccountService {
  constructor(private readonly deps: Deps) {}

  /**
   * Changes a person's own name, picture and preferences. `preferences` is one value that holds the
   * settings of every role, so the row is locked while it is read and written.
   */
  async update(
    userId: string,
    change: Omit<UpdateMe, 'avatarMediaId'> & {
      avatarUrl?: string | null
      supportAvatarUrl?: string | null
    },
  ): Promise<void> {
    await this.deps.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ locale: s.users.locale, preferences: s.users.preferences })
        .from(s.users)
        .where(eq(s.users.id, userId))
        .for('update')
      if (!user) throw errors.notFound('User')
      const patch: Partial<typeof s.users.$inferInsert> = {}
      if (change.name !== undefined) patch.name = change.name
      if (change.avatarUrl !== undefined) patch.avatarUrl = change.avatarUrl
      if (change.supportAvatarUrl !== undefined) patch.supportAvatarUrl = change.supportAvatarUrl
      if (change.locale !== undefined) patch.locale = change.locale
      if (change.localeChosen !== undefined) patch.localeChosen = change.localeChosen

      const { locale, ...global } = change.global ?? {}
      // `system` keeps the language last used, for emails, and says that nobody chose it.
      if (locale !== undefined) {
        patch.localeChosen = locale !== 'system'
        if (locale !== 'system') patch.locale = locale
      }
      const preferences = { ...user.preferences, ...global }
      for (const role of SETTING_ROLES) {
        const { name, ...own } = change[role] ?? {}
        if (name !== undefined) patch[role === 'student' ? 'studentName' : 'teachingName'] = name
        // Null makes a preference the same as Global again, which is stored as nothing.
        const next: Record<string, unknown> = { ...preferences[role] }
        for (const key of preferenceKeys) {
          if (own[key] === null) delete next[key]
          else if (own[key] !== undefined) next[key] = own[key]
        }
        preferences[role] = next
      }
      const { name: supportName, avatarMediaId: _, ...support } = change.support ?? {}
      if (supportName !== undefined) patch.supportName = supportName
      preferences.support = { ...preferences.support, ...support }
      if (change.global || change.support || SETTING_ROLES.some((role) => change[role]))
        patch.preferences = preferences
      if (Object.keys(patch).length > 0)
        await tx.update(s.users).set(patch).where(eq(s.users.id, userId))
    })
  }
}
