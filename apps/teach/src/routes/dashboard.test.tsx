// @vitest-environment jsdom
import { type Capability, can, type DashboardView, type ProfileRole } from '@elevate/core'
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The dashboard, as each role finds it (ADR 030). What the API leaves out is in its own tests. */
const server = vi.hoisted(() => {
  const held = { fetch: async (): Promise<Response> => new Response() }
  globalThis.fetch = (() => held.fetch()) as typeof fetch
  return held
})
const viewer = vi.hoisted(() => ({ role: 'owner', classesEnabled: true }))
vi.mock('../lib/profile', () => ({
  useCurrentProfile: () => ({
    profileId: 'p',
    displayName: 'Kiln & Clay',
    role: viewer.role,
    profile: {
      siteUrl: 'https://kiln.example.com',
      classesEnabled: viewer.classesEnabled,
      owner: { id: 'mei', name: 'Mei', email: 'mei@example.com' },
    },
    can: (capability: Capability) =>
      can({ role: viewer.role as ProfileRole, profileStatus: 'approved' }, capability),
    path: (to = '') => `/p/p${to}`,
  }),
}))
vi.mock('@elevate/web-ui/portal', async (original) => ({
  ...(await original<typeof import('@elevate/web-ui/portal')>()),
  usePortalAuth: () => ({ user: { id: 'me' }, name: 'Arif' }),
}))

import { Dashboard } from './dashboard'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia

const HOUR = 60 * 60_000
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString()
type Upcoming = NonNullable<DashboardView['classes']>['upcoming'][number]
const klass = (id: string, name: string, hours: number, over: Partial<Upcoming> = {}) =>
  ({
    id,
    name,
    courses: [],
    delivery: 'in_person',
    venueAddress: 'Jalan Bahar studio, 97 Jalan Bahar',
    status: 'published',
    onHold: false,
    notOnSaleReason: null,
    sessions: [{ id: `${id}-1`, name: null, startsAt: inHours(hours), endsAt: inHours(hours + 2) }],
    seats: 10,
    timeZone: 'Asia/Singapore',
    instructor: { userId: 'me', displayName: 'Arif' },
    firstBlockStartsAt: inHours(hours),
    lastBlockEndsAt: inHours(hours + 2),
    enrolledCount: 4,
    priceCents: 1000,
    viewerRuns: true,
    files: 2,
    ...over,
  }) as Upcoming
type Draft = DashboardView['courses']['drafts'][number]
const draft = (id: string, title: string, over: Partial<Draft> = {}): Draft => ({
  courseId: id,
  title,
  thumbnailUrl: null,
  version: { major: 1, minor: 1 },
  state: 'ready',
  problems: [],
  editedAt: inHours(-1),
  lastEditedByViewer: false,
  editor: null,
  ...over,
})
const unfinished = draft('wheel', 'Wheel', {
  state: 'unfinished',
  lastEditedByViewer: true,
  problems: [
    {
      code: 'incomplete_quiz',
      lesson: { key: 'l1', number: 1, title: 'Centring' },
      item: { key: 'q1', title: 'Check', type: 'quiz', file: null },
    },
    { code: 'thumbnail', lesson: null, item: null },
  ],
})
const figure = (now: number, before: number) => ({ now, before, bars: [0, now] })
const sales: NonNullable<DashboardView['sales']> = {
  from: '2026-12-04T00:00:00.000Z',
  to: '2027-01-02T00:00:00.000Z',
  classes: {
    sold: figure(22, 17),
    netCents: figure(198580, 158864),
    learners: figure(17, 20),
    best: [
      {
        classId: 'raku',
        name: 'Raku',
        sold: 7,
        grossCents: 84000,
        startsAt: '2027-01-15T10:30:00.000Z',
        timeZone: 'Asia/Singapore',
        ended: false,
        seatsLeft: 3,
      },
    ],
  },
  courses: {
    sold: figure(8, 0),
    netCents: figure(100000, 20000),
    learners: figure(0, 0),
    best: [],
  },
}
const whole = (): DashboardView => ({
  given: null,
  setup: null,
  needs: [
    { kind: 'storage', usedBytes: 46e9, limitBytes: 50e9, planName: 'Founder' },
    {
      kind: 'dispute',
      eventId: 'e',
      classId: 'taster',
      className: 'Wheel Taster',
      learnerName: 'Nur',
      sessionStartsAt: '2026-12-19T02:00:00.000Z',
      timeZone: 'Asia/Singapore',
    },
    {
      kind: 'class_draft',
      classId: 'kiln',
      className: 'Kiln Safety',
      problem: 'venue_address_missing',
      startsAt: inHours(24 * 20),
      timeZone: 'Asia/Singapore',
    },
    { kind: 'course_ready', courseId: 'glaze', title: 'Glazing', version: { major: 1, minor: 1 } },
  ],
  classes: { upcoming: [klass('raku', 'Raku', 24 * 13)] },
  courses: { drafts: [draft('glaze', 'Glazing'), unfinished], published: [] },
  sales,
  payments: { state: 'on', heldCents: 348020, heldClasses: 6 },
  plan: {
    name: 'Founder',
    seats: { used: 5, limit: 10 },
    storage: { usedBytes: 46e9, limitBytes: 50e9 },
  },
})
const given = { courses: 2, classes: 1, everyCourse: false, everyClass: false }
const forMember = (): DashboardView => ({
  ...whole(),
  given,
  needs: [],
  sales: null,
  payments: null,
  plan: null,
})

let root: Root
let router: ReturnType<typeof createMemoryRouter>
const text = () => document.body.textContent ?? ''
const wait = (ms = 10) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
async function open(role: string, view: DashboardView | null, at = '') {
  viewer.role = role
  server.fetch = async () =>
    view
      ? new Response(JSON.stringify({ dashboard: view }), {
          headers: { 'content-type': 'application/json' },
        })
      : new Response(JSON.stringify({ error: { code: 'internal', message: 'No' } }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
  root = createRoot(document.body.appendChild(document.createElement('div')))
  router = createMemoryRouter([{ path: '/p/p', element: <Dashboard /> }], {
    initialEntries: [`/p/p${at}`],
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <PreferencesProvider>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </QueryClientProvider>
      </PreferencesProvider>,
    ),
  )
  const late = Date.now() + 8000
  while (document.querySelector('.animate-pulse') && Date.now() < late) await wait()
}
const links = () =>
  [...document.querySelectorAll('a')].map(
    (a) => `${a.textContent?.trim()} ${a.pathname}${a.search}`,
  )
const tabs = () => [...document.querySelectorAll<HTMLElement>('[role=tab]')]
const openTab = async (name: string) => {
  const tab = tabs().find((x) => x.textContent?.includes(name))
  await act(async () => {
    tab?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
  })
  await wait()
}

beforeEach(() => {
  window.localStorage.clear()
  viewer.classesEnabled = true
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
})

describe('the dashboard of an owner', () => {
  it('shows what waits, the figures of the open tab and the organisation’s own money', async () => {
    await open('owner', whole())
    expect(text()).toContain('Welcome, Arif')
    expect(links()).toEqual(
      expect.arrayContaining([
        'New class /p/p/classes/new',
        'New course /p/p/courses?new',
        'See plan /p/p/settings?section=plan',
        'Review /p/p/classes/taster?tab=people',
        'Add venue /p/p/classes/kiln/edit',
      ]),
    )
    // Three of the four, until all are asked for.
    expect(text()).not.toContain('Glazing is ready to publish')
    const all = [...document.querySelectorAll('button')].find((b) => b.textContent === 'See all 4')
    await act(async () => all?.click())
    expect(text()).toContain('Glazing is ready to publish')

    expect(tabs().map((x) => x.textContent)).toEqual([
      expect.stringContaining('Classes'),
      expect.stringContaining('Courses'),
    ])
    expect(text()).toContain('5 more than the 30 days before')
    expect(text()).toContain('25% more than the 30 days before')
    expect(text()).toContain('3 fewer than the 30 days before')
    expect(text()).toContain('S$2,985.80')
    expect(text()).toContain('15 Jan · 3 seats left')
    expect(text()).toContain('S$3,480.20 held for 6 classes')
    expect(text()).toContain('5 of 10 people')
    expect(text()).not.toContain('Ready to publish')
  })

  it('remembers the tab and puts it in the address', async () => {
    await open('owner', whole())
    await openTab('Courses')
    expect(router.state.location.search).toBe('?tab=courses')
    expect(text()).toContain('1 quiz is not finished, no cover image')
    expect(text()).toContain('Ready to publish')
    expect(text()).not.toContain('5 more than the 30 days before')
    // Five times as much is said in money, and nothing before it in words.
    expect(text()).toContain('S$800.00 more than the 30 days before')
    expect(links()).toContain('Review /p/p/courses/glaze/draft?tab=publish')
    expect(links()).toContain('Edit /p/p/courses/wheel/draft')
    await act(async () => root.unmount())
    document.body.replaceChildren()
    await open('owner', whole())
    expect(tabs().find((x) => x.ariaSelected === 'true')?.textContent).toContain('Courses')
  })

  it('has no tabs where classes are off', async () => {
    viewer.classesEnabled = false
    await open('owner', { ...whole(), classes: null })
    expect(tabs()).toEqual([])
    expect(links()).not.toContain('New class /p/p/classes/new')
    expect(text()).toContain('In progress')
    expect(text()).not.toContain('together')
  })

  it('is a list of steps until something is made, and has both until the first learner', async () => {
    const setup = { made: false, look: false, paid: false, published: false }
    const empty = { ...whole(), needs: [], courses: { drafts: [], published: [] } }
    await open('owner', { ...empty, setup })
    expect(text()).toContain('1 of 5 done')
    expect(text()).not.toContain('Last 30 days')
    expect(tabs()).toEqual([])
    await act(async () => root.unmount())
    document.body.replaceChildren()
    await open('owner', { ...whole(), setup: { ...setup, made: true } })
    expect(text()).toContain('2 of 5 done')
    expect(text()).toContain('Upcoming')
    expect(text()).not.toContain('Last 30 days')
  })

  it('says so when it cannot be loaded, and asks again', async () => {
    await open('owner', null)
    expect(text()).toContain('Try again')
  })
})

describe('the dashboard of an admin', () => {
  it('names what they were given and whose figures these are', async () => {
    await open('admin', { ...whole(), given, payments: null, plan: null })
    expect(text()).toContain('Kiln & Clay · Admin for 2 courses, 1 class')
    expect(text()).toContain('Only the classes you run')
    expect(text()).not.toContain('together')
    expect(text()).not.toContain('Payments and plan')
    expect(links()).toContain('New course /p/p/courses?new')
  })
})

describe('the dashboard of a standard member', () => {
  it('opens on the draft they left off, with each thing left to do and no money', async () => {
    await open('member', forMember())
    expect(tabs()[0]?.textContent).toContain('Courses')
    expect(text()).toContain('Carry on where you left off')
    expect(text()).toContain('2 things left before it can be published')
    expect(links()).toEqual(
      expect.arrayContaining([
        'Open /p/p/courses/wheel/draft?tab=curriculum&item=q1',
        'Open /p/p/courses/wheel/draft?tab=details&at=cover',
      ]),
    )
    // They cannot publish, so a finished draft is not theirs to review.
    expect(text()).toContain('Nothing left to finish')
    expect(text()).not.toContain('Ready to publish')
    expect(text()).not.toContain('S$')
    expect(links().filter((x) => x.startsWith('New c'))).toEqual([])
  })

  it('has the class they teach today above the tabs, with its attendance', async () => {
    const now = Date.now()
    const on = klass('club', 'Clay Club', 0, {
      sessions: [
        {
          id: 'club-1',
          name: null,
          startsAt: new Date(now - 1000).toISOString(),
          endsAt: new Date(now + HOUR).toISOString(),
        },
      ],
    })
    await open('member', {
      ...forMember(),
      classes: { upcoming: [on, klass('raku', 'Raku', 24 * 13)] },
    })
    expect(text()).toContain('You teach today')
    expect(links()).toContain('Take attendance /p/p/classes/club/blocks/club-1')
    await openTab('Classes')
    const panel = document.querySelector('[role=tabpanel][data-state=active]')?.textContent ?? ''
    expect(panel).toContain('Raku')
    expect(panel).toContain('2 files')
    expect(panel).toContain('Jalan Bahar studio')
    expect(panel).not.toContain('Clay Club')
  })

  it('says who to ask when nothing is theirs', async () => {
    await open('member', {
      ...forMember(),
      given: { courses: 0, classes: 0, everyCourse: false, everyClass: false },
      classes: null,
      courses: { drafts: [], published: [] },
    })
    expect(text()).toContain('Nothing is assigned to you yet')
    expect(tabs()).toEqual([])
  })
})

describe('in Chinese', () => {
  it.each(['owner', 'member'])('has no English text of its own for a %s', async (role) => {
    window.localStorage.setItem('elevate.preferences', JSON.stringify({ locale: 'zh' }))
    for (const at of ['?tab=classes', '?tab=courses']) {
      await open(role, role === 'owner' ? whole() : forMember(), at)
      const left = text().replace(
        /Kiln & Clay|Kiln Safety|Wheel Taster|Jalan Bahar studio|Founder|Glazing|Centring|Check|Wheel|Raku|Arif|Nur|S\$|GB|v1\.1/g,
        '',
      )
      expect(left).not.toMatch(/[A-Za-z]{2,}/)
      await act(async () => root.unmount())
      document.body.replaceChildren()
    }
    await open(role, whole())
  })
})
