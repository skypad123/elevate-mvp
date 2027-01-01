import type { AccountRolesView } from '@elevate/core'
import { siteUrl } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import type { Deps } from '../deps'
import type { SessionUser } from '../middleware/auth'

/** Matches no profile. `authenticate` refuses a learner session that has no site. */
const NO_SITE = '00000000-0000-0000-0000-000000000000'

/** A person's own account, across the roles they have. */
export class AccountService {
  constructor(private readonly deps: Deps) {}

  /**
   * What the caller is on Elevate, for the tabs of their settings. It says nothing about anyone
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
    const staffRole = (['super_admin', 'support_agent'] as const).find((r) =>
      user.roles.includes(r),
    )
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
        settingsUrl: `${env.TEACH_URL}/p/${p.id}/settings?tab=teaching`,
      })),
      support: staffRole
        ? { role: staffRole, settingsUrl: `${env.SUPPORT_URL}/settings?tab=support` }
        : null,
    }
  }
}
