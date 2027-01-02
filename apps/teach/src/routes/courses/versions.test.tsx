// @vitest-environment jsdom
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The versions of a course in the builder (ADR 023), over a small API that keeps one course. */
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
let changes: Loose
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
  lessons: [lesson('copy', 'Kneading', 'l1'), lesson('new', 'Proving', null)],
  versions: [version('c', 1, 2, { enrolCount: 34, hasDraft: true })],
}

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
    if (path === '/courses') return answer({ items: [] })
    if (rest === '/lock' && method === 'POST') return answer({ token: 't', course: courses[id] })
    if (rest === '/lock') return answer({ ok: true })
    if (rest === '/draft' && method === 'GET') return answer({ changes })
    if (rest === '/draft' && method === 'POST') Object.assign(courses[id], asDraft)
    if (rest === '/draft' && method === 'DELETE') courses[id] = course('c')
    if (rest === '?version=published') return answer({ course: course('c') })
    if (rest === '/publish')
      courses[id] = course(id, { version: changes.version, versions: [version(id, 1, 3)] })
    if (rest === '/major-version') {
      courses.v2 = course('v2', {
        status: 'draft',
        version: { major: 2, minor: 0 },
        showing: 'draft',
        publishedAt: null,
        enrolCount: 0,
        versions: [
          version('v2', 2, 0, {
            status: 'draft',
            publishedAt: null,
            copiedFrom: { major: 1, minor: 2 },
          }),
          version('c', 1, 2, { enrolCount: 34 }),
        ],
      })
      return answer({ course: courses.v2 })
    }
    if (method === 'DELETE') {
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
  for (let i = 0; i < 100 && !what(); i++) await wait(10)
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
async function open(id = 'c', tab = '') {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  router = createMemoryRouter([{ path: '/p/p/courses/:id', element: <CourseBuilder /> }], {
    initialEntries: [`/p/p/courses/${id}${tab && `?tab=${tab}`}`],
  })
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
  await until(() => text().includes('Kneading') || text().includes('Bread'))
}
afterEach(async () => {
  await act(async () => root.unmount())
  await new Promise((resolve) => setTimeout(resolve, 0))
  document.body.replaceChildren()
})

describe('a live course', () => {
  it('opens a draft and its lock with one press, and keeps what is published', async () => {
    await open()
    expect(text()).toContain('v1.2')
    await press('Edit')
    await until(() => text().includes('You are editing.'))
    expect(log).toEqual(['POST /courses/c/draft', 'POST /courses/c/lock {"takeOverFrom":null}'])
    expect(text()).toContain('draft of v1.3')
    // only the lesson that the draft added can be deleted
    expect(buttons().filter((b) => b === 'Delete lesson')).toHaveLength(1)
  })

  it('lets a writer edit, and do nothing that reaches learners', async () => {
    access.publish = false
    await open()
    expect(buttons()).toContain('Edit')
    for (const label of ['New major version', 'Take off sale', 'Archive'])
      expect(buttons()).not.toContain(label)
  })

  it('shows the published version beside the draft, without the editor', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    expect(text()).toContain('Proving')
    await press('Show v1.2')
    await until(() => !text().includes('Proving'))
    expect(text()).not.toContain('Start editing')
    await press('Back to the draft')
    await until(() => text().includes('Proving'))
  })

  it('discards the draft after asking', async () => {
    Object.assign(courses.c, asDraft)
    await open()
    await press('Discard draft')
    expect(log).toEqual([])
    await press('Discard draft')
    await until(() => !text().includes('Proving'))
    expect(log).toEqual(['DELETE /courses/c/draft'])
  })
})

describe('publishing a minor version', () => {
  it('lists the changes first, and sends the note', async () => {
    Object.assign(courses.c, asDraft)
    await open('c', 'publish')
    await press('Publish v1.3')
    await until(() => text().includes('Proving'))
    for (const part of ['Check', 'Summary', 'S$10.00', 'S$20.00', '34 enrolled learners'])
      expect(text()).toContain(part)
    const note = document.querySelector('[role=dialog] textarea') as HTMLTextAreaElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        note,
        'New quiz',
      )
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await press('Publish v1.3')
    await until(() => log.length > 0)
    expect(log).toEqual(['POST /courses/c/publish {"note":"New quiz"}'])
  })

  it('has nothing to publish when the draft changes nothing', async () => {
    Object.assign(courses.c, asDraft)
    Object.assign(changes, { added: [], changed: [], details: [], price: null })
    await open('c', 'publish')
    await press('Publish v1.3')
    await until(() => text().includes('changes nothing yet'))
    await press('Publish v1.3')
    expect(log).toEqual([])
  })
})

describe('major versions', () => {
  it('starts one from the course on sale, after saying what it is, and opens it', async () => {
    await open()
    await press('New major version')
    expect(text()).toContain('keep v1')
    await press('Create v2')
    await until(() => text().includes('copied from v1.2'))
    expect(router.state.location.pathname).toBe('/p/p/courses/v2')
    await until(() => text().includes('You are editing.'))
    expect(log).toEqual([
      'POST /courses/c/major-version',
      'POST /courses/v2/lock {"takeOverFrom":null}',
    ])
  })

  it('says what was published since the copy was made', async () => {
    courses.v2 = course('v2', {
      status: 'draft',
      version: { major: 2, minor: 0 },
      showing: 'draft',
      publishedAt: null,
      versions: [
        version('v2', 2, 0, {
          status: 'draft',
          publishedAt: null,
          copiedFrom: { major: 1, minor: 2 },
        }),
        version('c', 1, 3),
      ],
    })
    await open('v2')
    expect(text()).toContain('v1.3 was published after')
  })

  it('names the classes that stop selling before it is published', async () => {
    courses.v2 = course('v2', {
      status: 'draft',
      version: { major: 2, minor: 0 },
      showing: 'draft',
      publishedAt: null,
      versions: [version('v2', 2, 0, { status: 'draft', publishedAt: null }), version('c', 1, 2)],
    })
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
    await open('v2', 'publish')
    await press('Publish v2.0')
    await until(() => text().includes('March weekend'))
    expect(text()).toContain('34 enrolled learners')
  })

  it('lists the versions with their log, and links to each', async () => {
    courses.c.versions = [
      version('v2', 2, 0, {
        status: 'draft',
        publishedAt: null,
        copiedFrom: { major: 1, minor: 2 },
      }),
      version('c', 1, 2, {
        enrolCount: 34,
        releases: [
          { minor: 2, note: 'New quiz in lesson 4', publishedAt: at, publishedBy: 'Mei' },
          { minor: 0, note: null, publishedAt: at, publishedBy: null },
        ],
      }),
    ]
    courses.v2 = course('v2', { title: 'Bread, again', versions: courses.c.versions })
    await open('c', 'versions')
    for (const part of ['New quiz in lesson 4', 'First published', 'copied from v1.2'])
      expect(text()).toContain(part)
    // there is one already
    expect(buttons()).not.toContain('New major version')
    await press('Open v2')
    await until(() => text().includes('Bread, again'))
  })
})
