import type { Deps } from '../deps'

/**
 * The people who run a course: the organisation's owner, its superadmins, and the admins who were
 * given the course (ADR 029). They hear when it goes live. Money notices go to the owner alone and
 * do not use this.
 */
export async function courseRunnerEmails(
  deps: Deps,
  profileId: string,
  versionGroupId: string,
): Promise<string[]> {
  const profile = await deps.db.query.profiles.findFirst({
    where: { id: profileId },
    columns: { id: true },
    with: {
      owner: { columns: { email: true } },
      memberships: {
        where: {
          OR: [
            { role: 'superadmin' },
            { role: 'admin', allCourses: true },
            { role: 'admin', courses: { versionGroupId } },
          ],
        },
        columns: { userId: true },
        with: { user: { columns: { email: true } } },
      },
    },
  })
  if (!profile) return []
  return [...new Set([profile.owner.email, ...profile.memberships.map((m) => m.user.email)])]
}
