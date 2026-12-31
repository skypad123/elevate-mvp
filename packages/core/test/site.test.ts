import { describe, expect, it } from 'vitest'
import {
  RESERVED_SITE_SLUGS,
  siteSlugFromOrigin,
  siteSlugProblem,
  siteSlugSchema,
  siteUrl,
  suggestSiteSlug,
} from '../src'

const BASE = 'https://learn.example.com'

describe('a course site address', () => {
  it('takes small letters, numbers and single hyphens', () => {
    for (const ok of ['fern', 'fern-tan', 'kiln-2', '3d-art', 'a'.repeat(40)])
      expect(siteSlugProblem(ok), ok).toBeNull()
    for (const [value, problem] of [
      ['ab', 'too_short'],
      ['a'.repeat(41), 'too_long'],
      ['Fern', 'characters'],
      ['fern tan', 'characters'],
      ['fern.tan', 'characters'],
      ['-fern', 'characters'],
      ['fern-', 'characters'],
      ['xn--fern', 'characters'],
      ['fern/../x', 'characters'],
      ['teach', 'reserved'],
      ['elevate-help', 'reserved'],
    ] as const)
      expect(siteSlugProblem(value), value).toBe(problem)
  })

  it('keeps every host Elevate runs under the learner domain', () => {
    for (const host of ['www', 'api', 'teach', 'support', 'staging', 'verify', 'mail'])
      expect(RESERVED_SITE_SLUGS).toContain(host)
  })

  it('stores what was typed trimmed and in small letters', () => {
    expect(siteSlugSchema.parse('  Fern-Tan ')).toBe('fern-tan')
    expect(siteSlugSchema.safeParse('Fern Tan').success).toBe(false)
  })

  it('suggests one from the name, or none when the name gives none', () => {
    expect(suggestSiteSlug('Fern Tan')).toBe('fern-tan')
    expect(suggestSiteSlug('Kiln & Co Studio')).toBe('kiln-and-co-studio')
    expect(suggestSiteSlug('José Álvarez')).toBe('jose-alvarez')
    expect(suggestSiteSlug('陈云量')).toBeNull()
    expect(suggestSiteSlug('Teach')).toBeNull()
    expect(
      suggestSiteSlug('An extremely long studio name that keeps going on and on'),
    ).toHaveLength(40)
  })

  it('is one name under the learner domain', () => {
    expect(siteUrl(BASE, 'fern-tan')).toBe('https://fern-tan.learn.example.com')
    expect(siteUrl('http://localhost:8081', 'fern-tan')).toBe('http://fern-tan.localhost:8081')
    // an IP address has no names under it
    expect(siteUrl('http://192.168.1.9:8081', 'fern-tan')).toBe('http://192.168.1.9:8081')
  })

  it('is read back from the origin, and from nothing that only looks like one', () => {
    expect(siteSlugFromOrigin(BASE, 'https://fern-tan.learn.example.com')).toBe('fern-tan')
    expect(siteSlugFromOrigin('http://localhost:8081', 'http://fern.localhost:8081')).toBe('fern')
    for (const origin of [
      BASE,
      'https://teach.learn.example.com',
      'https://a.fern.learn.example.com',
      'http://fern.learn.example.com',
      'https://fern.learn.example.com:8443',
      'https://fernlearn.example.com',
      'https://fern.learn.example.com.evil.test',
      'https://evil.test',
      'null',
      '',
    ])
      expect(siteSlugFromOrigin(BASE, origin), origin).toBeNull()
  })
})
