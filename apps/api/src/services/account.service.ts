import type { AccountRolesView, UpdateMe } from '@elevate/core'
import { preferenceKeys, SETTING_ROLES, siteUrl } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import type { SessionUser } from '../middleware/auth'

/** Matches no profile. `authenticate` refuses a learner session that has no site. */
const NO_SITE = '00000000-0000-0000-0000-000000000000'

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

  /**
   * Where the caller learns and teaches, for the tabs of their settings. It says nothing about anyone
   * else, and gives no access: every address in it is behind its own portal's sign-in.
   */
  async roles(user: SessionUser): Promise<AccountRolesView> {
    const { db, env } = this.deps
    const learnsOn = await db
      .selectDistinct({
        profileId: s.profiles.id,
        displayName: s.profiles.displayName,
        slug: s.profiles.siteSlug,
      })
      .from(s.enrollments)
      .innerJoin(s.courses, eq(s.courses.id, s.enrollments.courseId))
      .innerJoin(s.profiles, eq(s.profiles.id, s.courses.profileId))
      .where(
        and(
          eq(s.enrollments.userId, user.id),
          eq(s.enrollments.status, 'active'),
          eq(s.profiles.status, 'approved'),
          isNotNull(s.profiles.siteSlug),
          // A course site never says that the person learns on another one.
          user.audience === 'learner'
            ? eq(s.profiles.id, user.siteProfileId ?? NO_SITE)
            : undefined,
        ),
      )
      .orderBy(asc(s.profiles.displayName))
    return {
      student: learnsOn.flatMap((p) =>
        p.slug
          ? [
              {
                profileId: p.profileId,
                displayName: p.displayName,
                settingsUrl: `${siteUrl(env.LEARNER_URL, p.slug)}/profile?tab=student`,
              },
            ]
          : [],
      ),
      teaching: user.profiles.map((p) => ({
        ...p,
        settingsUrl: `${env.TEACH_URL}/p/${p.id}/settings?tab=teaching&section=details`,
      })),
    }
  }
}
