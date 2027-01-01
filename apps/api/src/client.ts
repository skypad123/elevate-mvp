import { SITE_HEADER } from '@elevate/core'
import { hc } from 'hono/client'
import type { AppType } from './app'

// This module is imported by the frontends; keep it free of Node-only code.
const typedClient = hc<AppType>('')
export type ApiClient = typeof typedClient

export type TokenGetter = () => Promise<string | null> | string | null

/** Names the course site a learner app shows (ADR 016); the portals send none. */
export type SiteGetter = () => string | null

export function createApiClient(
  baseUrl: string,
  getToken: TokenGetter = () => null,
  fetchImpl: typeof fetch = fetch,
  getSite: SiteGetter = () => null,
): ApiClient {
  return hc<AppType>(baseUrl, {
    fetch: fetchImpl,
    headers: async () => {
      const headers: Record<string, string> = {}
      const token = await getToken()
      if (token) headers.Authorization = `Bearer ${token}`
      const site = getSite()
      if (site) headers[SITE_HEADER] = site
      return headers
    },
  })
}
