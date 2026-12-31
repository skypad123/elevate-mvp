// Jest runs as iOS, so these cover the native branch; site-address-web.test.ts covers the web.
import { currentSiteSlug } from '@/lib/site-address'
import { webBaseUrl } from '@/lib/web-url'

const saved = { ...process.env }
afterEach(() => {
  for (const name of ['EXPO_PUBLIC_WEB_URL', 'EXPO_PUBLIC_SITE'] as const) {
    if (saved[name] === undefined) delete process.env[name]
    else process.env[name] = saved[name]
  }
})

describe('the native app', () => {
  it('shows the site its build names, and none without one', () => {
    delete process.env.EXPO_PUBLIC_SITE
    expect(currentSiteSlug()).toBeNull()
    process.env.EXPO_PUBLIC_SITE = ' Fern-Tan '
    expect(currentSiteSlug()).toBe('fern-tan')
  })

  it("hands off to that site's own web address", () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://learn.example.com/'
    process.env.EXPO_PUBLIC_SITE = 'fern-tan'
    expect(webBaseUrl()).toBe('https://fern-tan.learn.example.com')
    delete process.env.EXPO_PUBLIC_SITE
    expect(webBaseUrl()).toBe('https://learn.example.com')
  })
})
