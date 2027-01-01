import { slugify } from './slug'

/**
 * A profile's course site (ADR 016). Every approved profile has one, at its own address directly
 * under the learner domain: `fern-tan` on `https://learn.example.com` is
 * `https://fern-tan.learn.example.com`. There is no site that shows more than one profile.
 */

/** Which site a learner request is for. The API answers for that profile and no other. */
export const SITE_HEADER = 'X-Elevate-Site'

export const SITE_SLUG = { min: 3, max: 40 } as const

const PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Names a profile cannot take: hosts Elevate uses or may use under the learner domain, and words
 * that would make a teacher's site look like Elevate's own.
 */
export const RESERVED_SITE_SLUGS: readonly string[] = [
  'about',
  'account',
  'accounts',
  'admin',
  'api',
  'app',
  'assets',
  'auth',
  'billing',
  'blog',
  'cdn',
  'certificate',
  'certificates',
  'classes',
  'courses',
  'demo',
  'dev',
  'docs',
  'elevate',
  'elevateapp',
  'email',
  'explore',
  'files',
  'help',
  'home',
  'learn',
  'login',
  'mail',
  'media',
  'news',
  'official',
  'pay',
  'payments',
  'preview',
  'prod',
  'production',
  'security',
  'signin',
  'sites',
  'smtp',
  'staging',
  'static',
  'status',
  'support',
  'teach',
  'teacher',
  'teachers',
  'test',
  'uploads',
  'verify',
  'web',
  'www',
]

export type SiteSlugProblem = 'too_short' | 'too_long' | 'characters' | 'reserved'

/** What a person typed, as it is stored and compared. */
export const normaliseSiteSlug = (value: string): string => value.trim().toLowerCase()

/** Why a name cannot be a site's address, or null when it can. Whether it is taken is not known here. */
export function siteSlugProblem(value: string): SiteSlugProblem | null {
  if (value.length < SITE_SLUG.min) return 'too_short'
  if (value.length > SITE_SLUG.max) return 'too_long'
  if (!PATTERN.test(value)) return 'characters'
  if (RESERVED_SITE_SLUGS.includes(value) || value.startsWith('elevate-')) return 'reserved'
  return null
}

/**
 * An address made from a profile's name, or null when the name gives none that is allowed (a name
 * written only in Chinese, for example), so that a person chooses one.
 */
export function suggestSiteSlug(displayName: string): string | null {
  // `slugify` answers 'course' for a name with no usable letters, which is not an address.
  if (!/[a-z0-9]/i.test(displayName.normalize('NFKD'))) return null
  const slug = slugify(displayName, SITE_SLUG.max)
  return siteSlugProblem(slug) === null ? slug : null
}

const BASE = /^(https?:\/\/)([^/:?#]+)(:\d+)?/i
/** An IP address has no names under it, so a site cannot have its own address there. */
const IP_HOST = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[.*\])$/

/** The address of a profile's site, without a trailing slash. `base` is the learner domain. */
export function siteUrl(base: string, slug: string): string {
  const match = BASE.exec(base)
  if (!match) throw new Error('the learner address is not a web address')
  const [, scheme, host, port = ''] = match as unknown as [string, string, string, string?]
  if (IP_HOST.test(host)) return `${scheme}${host}${port}`
  return `${scheme}${slug}.${host}${port}`
}

/**
 * The site a web origin belongs to: `null` when the origin is not one level under the learner
 * domain with a possible site name, the learner domain itself included.
 */
export function siteSlugFromOrigin(base: string, origin: string): string | null {
  const at = BASE.exec(base)
  const from = BASE.exec(origin)
  if (!at || !from) return null
  if (from[1]?.toLowerCase() !== at[1]?.toLowerCase() || from[3] !== at[3]) return null
  const host = from[2]?.toLowerCase() ?? ''
  const suffix = `.${at[2]?.toLowerCase()}`
  if (!host.endsWith(suffix)) return null
  const slug = host.slice(0, -suffix.length)
  return siteSlugProblem(slug) === null ? slug : null
}
