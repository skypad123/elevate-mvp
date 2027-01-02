// @vitest-environment jsdom
import { type Capability, can, type ProfileRole } from '@elevate/core'
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The Members pages, and what an admin or a standard member sees instead (ADR 029). */
const server = vi.hoisted(() => {
  const held = {
    fetch: async (_url: string, _init: RequestInit): Promise<Response> => new Response(),
  }
  globalThis.fetch = ((url: unknown, init: RequestInit = {}) =>
    held.fetch(url instanceof Request ? url.url : String(url), init)) as typeof fetch
  return held
})
const viewer = vi.hoisted(() => ({ role: 'owner' as string }))
vi.mock('../../lib/profile', () => ({
  useCurrentProfile: () => ({
    profileId: 'p',
    role: viewer.role,
    profile: {
      siteUrl: 'https://mei.example.com',
      classesEnabled: true,
      openedAt: '2026-11-02T00:00:00.000Z',
      owner: { id: 'mei', name: 'Mei', email: 'mei@example.com' },
    },
    can: (capability: Capability) =>
      can({ role: viewer.role as ProfileRole, profileStatus: 'approved' }, capability),
    path: (to = '') => `/p/p${to}`,
  }),
}))

import { ClassesPage } from '../classes/list'
import { CoursesPage } from '../courses/list'
import { EarningsPage } from '../earnings'
import { MemberInvitationPage } from './invitation'
import { InvitePage } from './invite'
import { MembersPage } from './list'
import { MemberPage } from './person'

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

// biome-ignore lint/suspicious/noExplicitAny: the fake API's answers are loose on purpose
type Loose = any
const at = '2027-01-01T00:00:00.000Z'
const course = (id: string, title: string, over: Loose = {}) => ({
  id,
  versionGroupId: `g-${id}`,
  slug: id,
  title,
  category: 'craft-making',
  status: 'live',
  version: { major: 1, minor: 0 },
  hasDraft: false,
  drafts: [],
  priceCents: 1000,
  thumbnailUrl: null,
  lessonCount: 2,
  artefactCount: 3,
  enrolCount: 21,
  publishedAt: at,
  updatedAt: at,
  ...over,
})
const klass = (id: string, name: string, over: Loose = {}) => ({
  id,
  name,
  courses: [],
  delivery: 'remote',
  venueAddress: null,
  status: 'published',
  onHold: false,
  notOnSaleReason: null,
  sessions: [],
  seats: 10,
  timeZone: 'Asia/Singapore',
  instructor: { userId: 'arif', displayName: 'Arif' },
  firstBlockStartsAt: '2099-01-15T10:30:00.000Z',
  lastBlockEndsAt: '2099-01-15T12:30:00.000Z',
  enrolledCount: 4,
  priceCents: 1000,
  viewerRuns: true,
  ...over,
})
const nothing = { allCourses: false, allClasses: false, courses: [], classes: [] }
const arif = {
  userId: 'arif',
  name: 'Arif',
  email: 'arif@example.com',
  role: 'member',
  access: {
    ...nothing,
    courses: [
      { versionGroupId: 'g-hand', title: 'Handbuilding' },
      { versionGroupId: 'g-wheel', title: 'Wheel' },
      { versionGroupId: 'g-large', title: 'Large Forms' },
    ],
  },
  teaches: [
    {
      classId: 'raku',
      name: 'Raku',
      status: 'published',
      sessions: 2,
      startsAt: '2099-01-15T10:30:00.000Z',
      endsAt: '2099-01-15T12:30:00.000Z',
      timeZone: 'Asia/Singapore',
    },
  ],
  editing: { versionGroupId: 'g-hand', title: 'Handbuilding' },
  addedAt: at,
  addedBy: 'Mei',
}
const daniel = {
  ...arif,
  userId: 'daniel',
  name: 'Daniel',
  email: 'daniel@example.com',
  role: 'superadmin',
  access: nothing,
  teaches: [],
  editing: null,
}
const dana = { ...daniel, userId: 'dana', name: 'Dana', email: 'dana@example.com', role: 'admin' }
const invitation = {
  id: 'i1',
  email: 'jia@example.com',
  role: 'admin',
  access: { ...nothing, classes: [{ classId: 'raku', name: 'Raku' }] },
  status: 'pending',
  invitedBy: 'Mei',
  acceptedByEmail: null,
  expiresAt: at,
  createdAt: at,
}
const money = {
  paymentCount: 0,
  grossCents: 0,
  discountCents: 0,
  stripeFeeCents: 0,
  commissionCents: 0,
  netCents: 0,
  refundedCents: 0,
  feeReturnedCents: 0,
  disputeLostCents: 0,
}
const sold = { ...money, paymentCount: 2, grossCents: 20000, netCents: 16000 }

let courses: Loose[]
let classes: Loose[]
let seats: Loose
let log: Array<{ call: string; body: Loose }>
let asked: string[]
beforeEach(() => {
  viewer.role = 'owner'
  log = []
  asked = []
  seats = { used: 5, limit: 10 }
  courses = [
    course('hand', 'Handbuilding'),
    course('glaze', 'Glazing'),
    course('wheel', 'Wheel', { status: 'draft', enrolCount: 0 }),
    course('large', 'Large Forms'),
    course('porcelain', 'Porcelain'),
  ]
  classes = [klass('raku', 'Raku'), klass('clinic', 'Glaze Clinic')]
  const members = () => ({ members: [daniel, arif, dana], invitations: [invitation], seats })
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  server.fetch = async (url, init) => {
    const method = init.method ?? 'GET'
    const path = url.replace(/^.*\/api/, '').replace('/teach/profiles/p', '')
    if (method === 'GET') asked.push(path)
    else log.push({ call: `${method} ${path}`, body: JSON.parse(String(init.body ?? 'null')) })
    if (path === '/courses') return answer({ items: courses })
    if (path === '/classes') return answer({ items: classes })
    if (path === '/class-templates') return answer({ items: [] })
    if (path === '/invitations') return answer({ invitation })
    if (path === '/earnings')
      return answer({
        earnings: {
          scope: 'given',
          totals: sold,
          months: [],
          courses: [
            {
              ...sold,
              courseId: 'glaze',
              title: 'Glazing',
              slug: 'glaze',
              status: 'live',
              major: null,
            },
          ],
          classes: [
            {
              ...money,
              classId: 'raku',
              name: 'Raku',
              status: 'published',
              startsAt: at,
              timeZone: 'Asia/Singapore',
            },
          ],
          recent: [],
          stripe: { connected: false, chargesEnabled: false, payoutsEnabled: false },
          commissionBps: 1500,
          heldCents: 0,
          heldClasses: [],
          payouts: [],
          debtCents: 0,
        },
      })
    return answer(members())
  }
})

let root: Root
let router: ReturnType<typeof createMemoryRouter>
const wait = (ms = 10) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const within = () => document.querySelector('[role=dialog]') ?? document.body
const text = () => within().textContent ?? ''
const until = async (what: () => boolean) => {
  const late = Date.now() + 8000
  while (!what() && Date.now() < late) await wait()
  expect(what(), text()).toBe(true)
}
async function open(at: string) {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  router = createMemoryRouter(
    [
      { path: '/p/p/members', element: <MembersPage /> },
      { path: '/p/p/members/invite', element: <InvitePage /> },
      { path: '/p/p/members/invitations/:invitationId', element: <MemberInvitationPage /> },
      { path: '/p/p/members/:userId', element: <MemberPage /> },
      { path: '/p/p/courses', element: <CoursesPage /> },
      { path: '/p/p/classes', element: <ClassesPage /> },
      { path: '/p/p/earnings', element: <EarningsPage /> },
    ],
    { initialEntries: [`/p/p${at}`] },
  )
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
  await until(
    () => document.querySelector('h1') !== null && !document.querySelector('.animate-pulse'),
  )
}
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
})
const press = async (name: string) => {
  const found = [...within().querySelectorAll<HTMLElement>('button, a')].find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().startsWith(name),
  )
  if (!found) throw new Error(`no button "${name}" in ${text()}`)
  await act(async () => found.click())
  await wait()
}
const label = (name: string) =>
  [...document.querySelectorAll('label')].find((l) => l.textContent?.includes(name))
const box = (name: string) => label(name)?.querySelector('input') as HTMLInputElement
const tick = async (name: string) => {
  await act(async () => box(name).click())
}
const flip = async (name: string) => {
  const id = label(name)?.htmlFor ?? ''
  await act(async () => document.getElementById(id)?.click())
}
const type = async (selector: string, value: string) => {
  const input = document.querySelector(selector) as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const saveButton = () =>
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Save')

describe('the list', () => {
  it('says what each person can open, and who was given nothing', async () => {
    await open('/members')
    for (const part of [
      '5 of 10 seats taken',
      'Everything',
      '3 courses',
      'Handbuilding, Wheel and 1 more',
      'Teaches 1 class',
      'Nothing chosen yet',
      'Will be able to open',
      '1 class',
      'What each role can do',
    ])
      expect(text()).toContain(part)
    const change = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(change).toContain('/p/p/members/daniel')
    expect(change).toContain('/p/p/members/invitations/i1')
  })
  it('leaves superadmins to the owner', async () => {
    viewer.role = 'superadmin'
    await open('/members')
    const links = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(links).not.toContain('/p/p/members/daniel')
    expect(links).toContain('/p/p/members/arif')
  })
  it('is closed to an admin, who asks the API for nothing', async () => {
    viewer.role = 'admin'
    await open('/members')
    expect(text()).toContain('Members are for the owner and superadmins')
    expect(asked).toEqual([])
  })
})

describe('inviting', () => {
  it('sends the role with the courses and classes that are ticked', async () => {
    await open('/members/invite')
    await type('input[type=email]', 'jia@example.com')
    // a standard member is given courses and no classes
    expect(label('Raku')).toBeUndefined()
    await tick('Admin')
    await tick('Glazing')
    await tick('Glaze Clinic')
    expect(text()).toContain('They can open 1 course, 1 class.')
    await press('Send invitation')
    await until(() => router.state.location.pathname === '/p/p/members')
    expect(log).toEqual([
      {
        call: 'POST /invitations',
        body: {
          email: 'jia@example.com',
          role: 'admin',
          access: {
            allCourses: false,
            allClasses: false,
            courseGroupIds: ['g-glaze'],
            classIds: ['clinic'],
          },
        },
      },
    ])
  })
  it('sends no class that was ticked before the role became standard member', async () => {
    await open('/members/invite')
    await type('input[type=email]', 'jia@example.com')
    await tick('Admin')
    await tick('Raku')
    await flip('Every course')
    await tick('Standard member')
    await press('Send invitation')
    await until(() => log.length > 0)
    expect(log[0]?.body).toMatchObject({
      role: 'member',
      access: { allCourses: true, allClasses: false, courseGroupIds: [], classIds: [] },
    })
  })
  it('stops when the plan is full', async () => {
    seats = { used: 10, limit: 10 }
    await open('/members/invite')
    await until(() => text().includes('See your plan'))
    const send = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Send invitation'),
    )
    expect(send?.disabled).toBe(true)
  })
  it('lets only the owner choose superadmins', async () => {
    viewer.role = 'superadmin'
    await open('/members/invite')
    expect(box('Superadmin').disabled).toBe(true)
  })
})

describe('changing someone', () => {
  it('marks what changes, warns of a draft that closes, and saves it all at once', async () => {
    await open('/members/arif')
    expect(text()).toContain('Classes they teach')
    expect(saveButton()?.disabled).toBe(true)
    await tick('Glazing')
    expect(text()).not.toContain('is editing')
    await tick('Handbuilding')
    for (const part of [
      'Arif is editing Handbuilding now.',
      '2 changes.',
      'Adds Glazing.',
      'Takes away Handbuilding.',
      'Taken away',
    ])
      expect(text()).toContain(part)
    await press('Save')
    await until(() => router.state.location.pathname === '/p/p/members')
    expect(log).toEqual([
      {
        call: 'PATCH /members/arif',
        body: {
          role: 'member',
          access: {
            allCourses: false,
            allClasses: false,
            courseGroupIds: ['g-wheel', 'g-large', 'g-glaze'],
            classIds: [],
          },
        },
      },
    ])
  })
  it('asks before it removes someone', async () => {
    await open('/members/arif')
    await press('Remove from organisation')
    expect(text()).toContain('Remove Arif?')
    expect(log).toEqual([])
    await press('Remove')
    await until(() => log.length > 0)
    expect(log[0]?.call).toBe('DELETE /members/arif')
  })
  it('changes what an open invitation will give', async () => {
    await open('/members/invitations/i1')
    await flip('Every class')
    await press('Save')
    await until(() => log.length > 0)
    expect(log[0]).toEqual({
      call: 'PATCH /invitations/i1',
      body: {
        access: { allCourses: false, allClasses: true, courseGroupIds: [], classIds: [] },
      },
    })
  })
  it('only names a superadmin to another superadmin', async () => {
    viewer.role = 'superadmin'
    await open('/members/daniel')
    expect(text()).toContain('Only the owner can change a superadmin.')
    expect(saveButton()).toBeUndefined()
  })
})

describe('with nothing given yet', () => {
  it('tells an admin who chooses, and lets them start a course', async () => {
    viewer.role = 'admin'
    courses = []
    await open('/courses')
    expect(text()).toContain('Nothing is assigned to you yet')
    expect(text()).toContain('Mei, the owner, chooses which courses and classes you run.')
    expect(text()).toContain('New course')
  })
  it('tells a standard member who chooses', async () => {
    viewer.role = 'member'
    courses = []
    await open('/courses')
    expect(text()).toContain('Mei, the owner, chooses which courses you work on.')
    expect(text()).not.toContain('New course')
  })
})

describe('an admin’s money', () => {
  it('adds up what they run, and asks for nothing of the organisation’s', async () => {
    viewer.role = 'admin'
    await open('/earnings')
    await until(() => text().includes('you run.'))
    expect(text()).toContain('From the 5 courses and 2 classes you run.')
    expect(text()).toContain('S$160.00')
    expect(text()).toContain('are for the owner and superadmins')
    for (const gone of ['Stripe', 'Payouts to your bank', 'Held for classes', 'Recent payments'])
      expect(text()).not.toContain(gone)
    expect(asked.sort()).toEqual(['/classes', '/courses', '/earnings'])
  })
  it('has no moves for a class that they only teach', async () => {
    viewer.role = 'admin'
    classes = [klass('raku', 'Raku', { viewerRuns: false })]
    await open('/classes')
    expect(text()).toContain('Raku')
    await act(async () => {
      document
        .querySelector('[aria-label="Actions for Raku"]')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    const entries = [...document.querySelectorAll('[role=menuitem]')].map((e) => e.textContent)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toContain('View class page')
  })
})
