// @vitest-environment jsdom
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The list, a course's page and its drafts (ADR 025), over a small API that keeps its courses. */
const server = vi.hoisted(() => {
  const held = {
    fetch: async (_url: string, _init: RequestInit): Promise<Response> => new Response(),
  }
  globalThis.fetch = ((url: unknown, init: RequestInit = {}) =>
    held.fetch(url instanceof Request ? url.url : String(url), init)) as typeof fetch
  return held
})
const access = vi.hoisted(() => ({ publish: true }))
vi.mock('../../lib/profile', () => {
  const profile = {
    profileId: 'p',
    profile: { commissionBps: 1500, siteUrl: 'https://mei.example.com', classesEnabled: true },
    can: (capability: string) => capability !== 'course.publish' || access.publish,
    path: (to = '') => `/p/p${to}`,
  }
  return { useCurrentProfile: () => profile }
})

import { PortalAuthProvider } from '@elevate/web-ui/portal'
import { api, tokenStore } from '../../lib/api'
import { CourseBuilder } from './builder'
import { CoursePage } from './course'
import { InsideCoursePage } from './inside'
import { CoursesPage } from './list'

// The machine that runs every suite at once is slow, and the page is a large one.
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

// biome-ignore lint/suspicious/noExplicitAny: the fake API's courses are loose on purpose
type Loose = any
let courses: Record<string, Loose>
let items: Loose[]
let changes: Loose
let people: Loose
let refused: string | null
let log: string[]
const at = '2027-01-01T00:00:00.000Z'

const version = (id: string, major: number, minor: number, over: Loose = {}) => ({
  id,
  version: { major, minor },
  status: 'live',
  publishedAt: at,
  hasDraft: false,
  enrolCount: 0,
  copiedFrom: null,
  releases: [],
  ...over,
})
const lesson = (id: string, title: string, sourceId: string | null) => ({
  id,
  sourceId,
  courseId: 'c',
  title,
  summary: null,
  position: 0,
  prerequisiteIds: [],
  artefacts: [],
})
const course = (id: string, over: Loose = {}) => ({
  id,
  slug: 'bread',
  title: 'Bread',
  summary: null,
  descriptionJson: null,
  category: 'food-drink',
  priceCents: 0,
  currency: 'sgd',
  status: 'live',
  version: { major: 1, minor: 2 },
  showing: 'published',
  draft: null,
  changes: null,
  thumbnail: null,
  preview: {
    enabled: false,
    mediaId: null,
    startSeconds: null,
    resolved: null,
    videos: [],
    clipUrl: null,
    state: 'off',
  },
  profile: { id: 'p', displayName: 'Mei', ownerEmail: 'mei@example.com', payable: true },
  lessons: [lesson('l1', 'Kneading', null)],
  checklist: { ok: true, problems: [] },
  versions: [version('c', 1, 2, { enrolCount: 34 })],
  lock: null,
  enrolCount: 34,
  publishedAt: at,
  createdAt: at,
  updatedAt: at,
  ...over,
})
const asDraft = {
  showing: 'draft',
  draft: { startedAt: at, startedBy: 'Arif' },
  changes: {
    added: [{ id: 'new', kind: 'lesson', title: 'Proving' }],
    changed: [{ id: 'copy', kind: 'lesson', title: 'Kneading' }],
    details: ['summary'],
    price: null,
    order: false,
    prerequisites: false,
  },
  lessons: [lesson('copy', 'Kneading', 'l1'), lesson('new', 'Proving', null)],
  versions: [version('c', 1, 2, { enrolCount: 34, hasDraft: true })],
}
const v1WithV2 = [
  version('v2', 2, 0, {
    status: 'draft',
    publishedAt: null,
    copiedFrom: { major: 1, minor: 2 },
  }),
  version('c', 1, 2, { enrolCount: 34 }),
]
const v2Draft = (versions: Loose[] = v1WithV2) =>
  course('v2', {
    title: 'Bread, again',
    status: 'draft',
    version: { major: 2, minor: 0 },
    showing: 'draft',
    draft: { startedAt: at, startedBy: null },
    publishedAt: null,
    enrolCount: 0,
    versions,
  })
const summary = (id: string, over: Loose = {}) => ({
  id,
  slug: id,
  title: id,
  category: 'food-drink',
  status: 'live',
  version: { major: 1, minor: 2 },
  hasDraft: false,
  drafts: [],
  priceCents: 1000,
  thumbnailUrl: null,
  lessonCount: 2,
  artefactCount: 3,
  enrolCount: 34,
  publishedAt: at,
  updatedAt: at,
  ...over,
})

const SETTINGS = {
  global: { theme: 'light', locale: 'en' },
  student: { name: null, preferences: { theme: null, locale: null } },
  teaching: { name: null, preferences: { theme: null, locale: null } },
  support: { name: null, avatarUrl: null, preferences: { theme: 'light' } },
}
beforeEach(() => {
  log = []
  access.publish = true
  tokenStore.set('session')
  courses = { c: course('c') }
  items = []
  refused = null
  people = {
    everything: [{ userId: 'mei', name: 'Mei', role: 'owner' }],
    people: [
      { userId: 'priya', name: 'Priya', role: 'admin', has: true, every: true },
      { userId: 'arif', name: 'Arif', role: 'member', has: true, every: false },
      { userId: 'dana', name: 'Dana', role: 'member', has: false, every: false },
    ],
  }
  changes = {
    version: { major: 1, minor: 3 },
    added: [{ kind: 'lesson', title: 'Proving' }],
    changed: [{ kind: 'quiz', title: 'Check' }],
    details: ['summary'],
    price: { from: 1000, to: 2000 },
    order: false,
    prerequisites: false,
    replaces: null,
  }
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  server.fetch = async (url, init) => {
    const method = init.method ?? 'GET'
    const path = url.replace(/^.*\/api/, '').replace('/teach/profiles/p', '')
    if (method !== 'GET') log.push(`${method} ${path} ${init.body ?? ''}`.trim())
    if (path === '/auth/me')
      return answer({ user: { id: 'me', roles: [], profiles: [], settings: SETTINGS } })
    const [, id = '', rest = ''] = /^\/courses\/([^/?]+)(.*)$/.exec(path) ?? []
    if (path === '/courses') return answer({ items })
    if (id === refused) return answer({ error: { code: 'not_found', message: 'Course' } }, 404)
    if (rest === '/people') return answer({ people })
    if (rest === '/lock' && method === 'POST') return answer({ token: 't', course: courses[id] })
    if (rest === '/lock') return answer({ ok: true })
    if (rest === '/draft' && method === 'GET') return answer({ changes })
    if (rest === '/draft' && method === 'POST') Object.assign(courses[id], asDraft)
    if (rest === '/draft' && method === 'DELETE') courses[id] = course('c')
    if (rest === '?version=published') return answer({ course: course('c') })
    if (rest === '/publish')
      courses[id] = course(id, { version: changes.version, versions: [version(id, 1, 3)] })
    if (rest === '/major-version') {
      courses.v2 = v2Draft()
      courses.c.versions = v1WithV2
      return answer({ course: courses.v2 })
    }
    const status = {
      '/hold': 'on_hold',
      '/resume': 'live',
      '/archive': 'archived',
      '/restore': 'on_hold',
    }[rest]
    if (status) Object.assign(courses[id], { status, versions: [version(id, 1, 2, { status })] })
    if (method === 'DELETE' && !rest) {
      delete courses[id]
      return answer({ ok: true })
    }
    return answer({ course: courses[id] })
  }
})

let root: Root
const wait = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const text = () => (document.querySelector('[role=dialog]') ?? document.body).textContent ?? ''
const until = async (what: () => boolean) => {
  const late = Date.now() + 8000
  while (!what() && Date.now() < late) await wait(10)
  expect(what(), text()).toBe(true)
}
const buttons = () =>
  [...(document.querySelector('[role=dialog]') ?? document).querySelectorAll('button')].map(
    (b) => b.getAttribute('aria-label') ?? b.textContent?.trim() ?? '',
  )
const press = async (name: string) => {
  const within = document.querySelector('[role=dialog]') ?? document
  const found = [...within.querySelectorAll('button, a')].find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent?.trim() ?? '').startsWith(name),
  ) as HTMLElement | undefined
  if (!found) throw new Error(`no button "${name}" in: ${buttons().join(' | ')}`)
  await act(async () => {
    found.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    found.click()
  })
  await wait()
}
let router: ReturnType<typeof createMemoryRouter>
async function open(at = '/c') {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  router = createMemoryRouter(
    [
      { path: '/p/p/courses', element: <CoursesPage /> },
      { path: '/p/p/courses/:id', element: <CoursePage /> },
      { path: '/p/p/courses/:id/draft', element: <CourseBuilder /> },
      { path: '/p/p/courses/:id/inside', element: <InsideCoursePage /> },
    ],
    { initialEntries: [`/p/p/courses${at}`] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      // As `main.tsx` does, which in development mounts everything twice.
      <StrictMode>
        <PreferencesProvider>
          <QueryClientProvider client={client}>
            <PortalAuthProvider api={api} tokenStore={tokenStore} audience="teach">
              <ToastProvider>
                <RouterProvider router={router} />
              </ToastProvider>
            </PortalAuthProvider>
          </QueryClientProvider>
        </PreferencesProvider>
      </StrictMode>,
    ),
  )
  await until(
    () => document.querySelector('h1') !== null && !document.querySelector('.animate-pulse'),
  )
}
const where = () => router.state.location.pathname.replace('/p/p/courses', '')
afterEach(async () => {
  await act(async () => root.unmount())
  await new Promise((resolve) => setTimeout(resolve, 0))
  document.body.replaceChildren()
})

/** A choice in a dialog, by the start of its text. */
const choose = async (name: string) => {
  const label = [...document.querySelectorAll('[role=dialog] label')].find((l) =>
    l.textContent?.startsWith(name),
  )
  await act(async () => label?.querySelector('input')?.click())
}
/** Opens a "…" menu, which Radix opens on a key as well as on a pointer. */
const openMenu = async (name: string) => {
  const trigger = document.querySelector(`[aria-label="${name}"]`) as HTMLElement
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  await wait()
}
const deletable = () =>
  menuItems()
    .find((i) => i.textContent?.startsWith('Delete lesson'))
    ?.hasAttribute('data-disabled') === false
const menuItems = () => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]

describe("a course's page", () => {
  it('starts an update and its lock from "New draft", and keeps what is published', async () => {
    await open()
    expect(text()).toContain('v1.2')
    expect(text()).not.toContain('Curriculum')
    await press('New draft')
    expect(text()).toContain('An update: v1.3')
    expect(text()).toContain('A new edition: v2.0')
    await press('Start v1.3')
    await until(() => text().includes('You are editing'))
    expect(where()).toBe('/c/draft')
    expect(log).toEqual(['POST /courses/c/draft', 'POST /courses/c/lock {"takeOverFrom":null}'])
    expect(text()).toContain('Draft v1.3')
    expect(text()).toContain('Learners have v1.2 until you publish')
    // only the lesson that the draft added can be deleted
    await openMenu('Actions for Kneading')
    expect(deletable()).toBe(false)
    await press('2. Proving')
    await openMenu('Actions for Proving')
    expect(deletable()).toBe(true)
  })

  it('lets a standard member start a draft, and do nothing that reaches learners', async () => {
    access.publish = false
    await open()
    for (const label of ['Put on hold', 'Archive']) expect(buttons()).not.toContain(label)
    await press('New draft')
    await until(() => text().includes('You are editing'))
    expect(log[0]).toBe('POST /courses/c/draft')
  })

  it('says who can open the course, and changes it for those who were given it', async () => {
    await open()
    await until(() => text().includes('And everyone who sees everything: Mei.'))
    expect(text()).not.toContain('Dana')
    await press('Change')
    for (const part of ['Sees everything', 'Has every course', 'Edits drafts'])
      expect(text()).toContain(part)
    // those who have every course are changed on their own page
    expect(document.querySelectorAll('[role=dialog] input')).toHaveLength(2)
    await choose('DDana')
    await press('Save')
    await until(() => log.length > 0)
    expect(log).toEqual(['PUT /courses/c/people {"userIds":["arif","dana"]}'])
  })

  it('closes the draft of someone who was taken off the course while editing', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    await press('Continue editing')
    await until(() => text().includes('You are editing'))
    refused = 'c'
    await press('Done editing')
    await until(() => text().includes('You cannot open this course'))
    expect(text()).toContain('Back to courses')
  })

  it('shows the draft with its changes, and what learners have on a page of its own', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    for (const part of ['Started by Arif', 'Lesson: Proving', 'Lesson: Kneading', 'Summary'])
      expect(text()).toContain(part)
    expect(buttons()).not.toContain('New draft')
    await press('Look inside')
    await until(() => text().includes('This is what learners have'))
    expect(where()).toBe('/c/inside')
    expect(text()).toContain('Kneading')
    expect(text()).not.toContain('Proving')
    expect(text()).not.toContain('Start editing')
  })

  it('opens the draft to edit it, and only to read it while someone else is editing', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    await press('Continue editing')
    await until(() => text().includes('You are editing'))
    // both lessons say what the draft did to them
    expect(text()).toContain('New')
    expect(text()).toContain('Changed')
    await act(async () => root.unmount())
    document.body.replaceChildren()

    log = []
    courses.c.lock = { userId: 'arif', name: 'Arif', acquiredAt: at, lastSavedAt: null }
    await open()
    expect(text()).toContain('Arif is editing it now.')
    await press('Open draft')
    await until(() => text().includes('Arif is editing.'))
    expect(log).toEqual([])
  })

  it('discards the draft after asking', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    await press('Discard')
    expect(log).toEqual([])
    await press('Discard draft')
    await until(() => buttons().includes('New draft'))
    expect(log).toEqual(['DELETE /courses/c/draft'])
  })

  it('goes on hold and back, after saying what that means', async () => {
    await open()
    await press('Put on hold')
    expect(text()).toContain('It leaves your course site')
    expect(log).toEqual([])
    await press('Put on hold')
    await until(() => buttons().some((b) => b === 'Take new learners'))
    expect(text()).toContain('On hold')
    expect(text()).toContain('nobody new can enrol')
    expect(buttons()).not.toContain('Put on hold')
    await press('Take new learners')
    await press('Take new learners')
    await until(() => buttons().includes('Put on hold'))
    expect(log).toEqual(['POST /courses/c/hold', 'POST /courses/c/resume'])
  })

  it('is archived and restored, and offers nothing else while it is archived', async () => {
    await open()
    await press('Archive')
    expect(text()).toContain('no longer offer')
    await press('Archive')
    await until(() => buttons().includes('Restore'))
    for (const label of ['New draft', 'Put on hold', 'Archive'])
      expect(buttons()).not.toContain(label)
    await press('Restore')
    await until(() => buttons().includes('Take new learners'))
    expect(log).toEqual(['POST /courses/c/archive', 'POST /courses/c/restore'])
  })

  it('of a course that was never published is its draft, with what is missing', async () => {
    courses.c = course('c', {
      status: 'draft',
      version: { major: 1, minor: 0 },
      showing: 'draft',
      draft: { startedAt: at, startedBy: 'Mei' },
      publishedAt: null,
      versions: [version('c', 1, 0, { status: 'draft', publishedAt: null })],
      checklist: { ok: false, problems: [{ code: 'price', message: 'Set a price' }] },
    })
    await open()
    expect(text()).toContain('v1.0')
    expect(text()).toContain('Set a price')
    expect(text()).not.toContain('History')
    expect(text()).not.toContain('What learners have')
    expect(buttons()).toContain('Delete')
  })
})

describe('a draft', () => {
  it('that is gone leads to the page of its course', async () => {
    await open('/c/draft')
    await until(() => where() === '/c')
    expect(text()).toContain('What learners have')
  })

  it('lists its changes before it is published, sends the note, and goes back to the course', async () => {
    Object.assign(courses.c, asDraft)
    await open('/c/draft?tab=publish')
    await until(() => text().includes('Proving'))
    for (const part of ['Check', 'Summary', 'S$10.00', 'S$20.00', '34 enrolled learners'])
      expect(text()).toContain(part)
    const note = document.querySelector('textarea') as HTMLTextAreaElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        note,
        'New quiz',
      )
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await press('Publish v1.3')
    await until(() => where() === '/c')
    expect(log).toEqual(['POST /courses/c/publish {"note":"New quiz"}'])
    expect(text()).toContain('v1.3')
  })

  it('has nothing to publish when it changes nothing', async () => {
    Object.assign(courses.c, asDraft)
    Object.assign(changes, { added: [], changed: [], details: [], price: null })
    await open('/c/draft?tab=publish')
    await until(() => text().includes('changes nothing yet'))
    await press('Publish v1.3')
    expect(log).toEqual([])
  })

  it('of a course on hold says that publishing does not reopen it', async () => {
    Object.assign(courses.c, asDraft, {
      status: 'on_hold',
      versions: [version('c', 1, 2, { status: 'on_hold', hasDraft: true })],
    })
    await open('/c/draft?tab=publish')
    await until(() => text().includes('The course stays on hold'))
  })
})

describe('major versions', () => {
  it('start from "New draft" too, and open on their own draft', async () => {
    await open()
    await press('New draft')
    await choose('A new edition')
    expect(text()).toContain('34 learners keep v1')
    await press('Start v2.0')
    await until(() => text().includes('A full copy of v1.2'))
    expect(where()).toBe('/v2/draft')
    await until(() => text().includes('You are editing'))
    expect(log).toEqual([
      'POST /courses/c/major-version',
      'POST /courses/v2/lock {"takeOverFrom":null}',
    ])
  })

  it('share one page, which has the draft of the next one and no second', async () => {
    courses.c.versions = v1WithV2
    courses.v2 = v2Draft()
    await open('/v2')
    await until(() => where() === '/c' && text().includes('v2.0'))
    expect(text()).toContain('v1.2')
    // an update can still be started, and a second v2 cannot
    await press('New draft')
    await until(() => where() === '/c/draft')
    expect(log[0]).toBe('POST /courses/c/draft')
  })

  it('say what was published since the copy was made', async () => {
    courses.c.versions = [v1WithV2[0], version('c', 1, 3)]
    courses.v2 = v2Draft(courses.c.versions)
    await open()
    await until(() => text().includes('v1.3 was published after'))
  })

  it('name the classes that keep the version before they are published', async () => {
    courses.v2 = v2Draft()
    changes = {
      ...changes,
      version: { major: 2, minor: 0 },
      added: [],
      changed: [],
      details: [],
      price: null,
      replaces: {
        id: 'c',
        version: { major: 1, minor: 2 },
        enrolCount: 34,
        classes: [{ id: 'k', name: 'March weekend', startsAt: null }],
      },
    }
    await open('/v2/draft?tab=publish')
    await until(() => text().includes('March weekend'))
    expect(text()).toContain('34 enrolled learners')
  })

  it('are in the history with what changed, and a replaced one can be corrected', async () => {
    const versions = [
      version('v2', 2, 0, { releases: [{ minor: 0, note: null, changes: null, publishedAt: at }] }),
      version('c', 1, 2, {
        status: 'replaced',
        enrolCount: 34,
        releases: [
          {
            minor: 2,
            note: 'New quiz in lesson 4',
            changes: { ...asDraft.changes, details: [] },
            publishedAt: at,
            publishedBy: 'Mei',
          },
          { minor: 0, note: null, changes: null, publishedAt: at, publishedBy: null },
        ],
      }),
    ]
    Object.assign(courses.c, { status: 'replaced', versions })
    courses.v2 = course('v2', { version: { major: 2, minor: 0 }, versions })
    await open('/v2')
    for (const part of [
      'New quiz in lesson 4',
      'New lesson: Proving',
      'First published',
      '34 learners keep it',
    ])
      expect(text()).toContain(part)
    await press('Correct v1')
    await until(() => where() === '/c/draft')
    expect(log[0]).toBe('POST /courses/c/draft')
  })
})

describe('the list', () => {
  beforeEach(() => {
    items = [
      summary('Bread', {
        drafts: [
          {
            courseId: 'c',
            version: { major: 1, minor: 3 },
            startedAt: at,
            startedBy: 'Arif',
            editor: null,
          },
          {
            courseId: 'v2',
            version: { major: 2, minor: 0 },
            startedAt: at,
            startedBy: 'Mei',
            editor: 'Mei',
          },
        ],
      }),
      summary('Cakes', { status: 'on_hold' }),
      summary('Pies', { status: 'archived' }),
    ]
  })
  const titles = () =>
    ['Bread', 'Cakes', 'Pies'].filter((title) => text().includes(title)).join(' ')

  it('has archived courses under their own filter, and finds a course by its title', async () => {
    await open('')
    expect(titles()).toBe('Bread Cakes')
    expect(buttons()).not.toContain('Not published (0)')
    await press('On hold (1)')
    expect(titles()).toBe('Cakes')
    await press('Archived (1)')
    expect(titles()).toBe('Pies')
    expect(buttons()).toContain('Restore')
    await press('Current (2)')
    const find = document.querySelector('input[type=search]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(find, 'cak')
      find.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(titles()).toBe('Cakes')
  })

  it('shows each draft, who started it or is in it, and leads to it', async () => {
    courses.v2 = v2Draft()
    await open('')
    expect(text()).toContain('Started by Arif')
    expect(text()).toContain('Mei is editing now')
    await press('Draft v2.0')
    await until(() => where() === '/v2/draft')
  })

  it('puts a course on hold from its menu, after asking', async () => {
    courses.Bread = course('Bread')
    await open('')
    await openMenu('Actions for Bread')
    expect(menuItems().map((i) => i.querySelector('.font-semibold')?.textContent)).toEqual([
      'Put on hold',
      'Archive',
      'View course page',
    ])
    await act(async () => menuItems()[0]?.click())
    await wait()
    expect(log).toEqual([])
    await press('Put on hold')
    await until(() => log.length === 1)
    expect(log).toEqual(['POST /courses/Bread/hold'])
  })
})
