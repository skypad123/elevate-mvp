import { Platform } from 'react-native'
import { currentSiteSlug } from '@/lib/site-address'
import { webBaseUrl } from '@/lib/web-url'

const saved = { ...process.env }
const realOs = Platform.OS
const realWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
const dev = globalThis as unknown as { __DEV__: boolean }

function open(address: string) {
  const { origin, port, hostname } = new URL(address)
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { location: { origin, port, hostname } },
  })
}

beforeEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' })
  delete process.env.EXPO_PUBLIC_SITE
})
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: realOs })
  if (realWindow) Object.defineProperty(globalThis, 'window', realWindow)
  dev.__DEV__ = true
  for (const name of ['EXPO_PUBLIC_WEB_URL', 'EXPO_PUBLIC_SITE'] as const) {
    if (saved[name] === undefined) delete process.env[name]
    else process.env[name] = saved[name]
  }
})

describe('the web app', () => {
  it.each([
    ['https://fern-tan.learn.example.com/course/x', 'fern-tan'],
    ['https://learn.example.com/', null],
    ['https://teach.learn.example.com/', null],
    ['https://a.b.learn.example.com/', null],
    ['https://elsewhere.example.org/', null],
  ])('reads whose site it is from the address: %s', (address, slug) => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://learn.example.com'
    open(address)
    expect(currentSiteSlug()).toBe(slug)
  })

  it('keeps every link it makes on the address it is open on', () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://learn.example.com'
    open('https://fern-tan.learn.example.com/course/x')
    expect(webBaseUrl()).toBe('https://fern-tan.learn.example.com')
  })

  it('works under localhost with no setting, and by name on an IP address', () => {
    delete process.env.EXPO_PUBLIC_WEB_URL
    open('http://fern-tan.localhost:8081/')
    expect(currentSiteSlug()).toBe('fern-tan')
    open('http://192.0.2.10:8081/')
    expect(currentSiteSlug()).toBeNull()
    process.env.EXPO_PUBLIC_SITE = 'omar-aziz'
    expect(currentSiteSlug()).toBe('omar-aziz')
  })

  it('never lets a build name a site for every address of a deployed domain', () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://learn.example.com'
    process.env.EXPO_PUBLIC_SITE = 'fern-tan'
    dev.__DEV__ = false
    open('https://learn.example.com/')
    expect(currentSiteSlug()).toBeNull()
  })
})
