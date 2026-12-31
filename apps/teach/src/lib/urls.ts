/**
 * The learner domain. A profile's courses are on its own site, one name under it: use the profile's
 * `siteUrl`, and this only to show what an address would be (ADR 016).
 */
export function learnerUrl(path = ''): string {
  const fromEnv = (import.meta.env.VITE_LEARNER_URL as string | undefined)?.replace(/\/$/, '')
  const base =
    fromEnv && !/localhost|127\.0\.0\.1/.test(fromEnv)
      ? fromEnv
      : `${window.location.protocol}//${window.location.hostname}:8081`
  return `${base}${path}`
}

/**
 * A page inside a profile. Every Teach page except the application form lives under
 * `/p/:profileId`: `profilePath(id)` is the dashboard, `profilePath(id, '/courses')` the courses.
 */
export function profilePath(profileId: string, sub = ''): string {
  return `/p/${profileId}${sub}`
}
