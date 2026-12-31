import { z } from 'zod'
import { normaliseSiteSlug, SITE_SLUG, type SiteSlugProblem, siteSlugProblem } from '../domain/site'

const MESSAGES: Record<SiteSlugProblem, string> = {
  too_short: `Use at least ${SITE_SLUG.min} characters`,
  too_long: `Use at most ${SITE_SLUG.max} characters`,
  characters: 'Use small letters, numbers and single hyphens, with no hyphen at either end',
  reserved: 'Elevate keeps this name for itself. Choose another one.',
}

/** The name of a profile's course site, trimmed and in small letters. */
export const siteSlugSchema = z
  .string()
  .max(200)
  .transform(normaliseSiteSlug)
  .superRefine((value, ctx) => {
    const problem = siteSlugProblem(value)
    if (problem) ctx.addIssue({ code: 'custom', message: MESSAGES[problem] })
  })
