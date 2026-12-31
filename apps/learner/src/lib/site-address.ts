import { normaliseSiteSlug, siteSlugFromOrigin, siteUrl } from '@elevate/core'
import { Platform } from 'react-native'

/**
 * Which profile's course site this app is showing (ADR 016). On the web it is the name in front of
 * the learner domain: `fern-tan.learn.example.com` is Fern Tan's site. `EXPO_PUBLIC_SITE` names one
 * where the address cannot: in the native app, and in a browser on a development machine's IP
 * address. Null is an address with no name in front, the learner domain itself included.
 */
export function currentSiteSlug(): string | null {
  const at = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location : undefined
  if (at?.origin) {
    const { origin, port } = at
    const base = process.env.EXPO_PUBLIC_WEB_URL || `http://localhost${port ? `:${port}` : ''}`
    const slug = siteSlugFromOrigin(base, origin)
    if (slug) return slug
    // On its own domain the address decides, so that a build can never pin every address.
    if (process.env.EXPO_PUBLIC_WEB_URL && !__DEV__) return null
  }
  return normaliseSiteSlug(process.env.EXPO_PUBLIC_SITE ?? '') || null
}

/** The site's web address, for hand-offs from the native app (checkout happens on the web). */
export function currentSiteUrl(base: string): string {
  const slug = currentSiteSlug()
  return slug ? siteUrl(base, slug) : base
}
