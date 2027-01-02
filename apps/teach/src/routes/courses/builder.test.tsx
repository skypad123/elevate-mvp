// @vitest-environment jsdom
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The builder as a person uses it, over a small API that keeps one course. */
const server = vi.hoisted(() => {
  const held = {
    fetch: async (_url: string, _init: RequestInit): Promise<Response> => new Response(),
  }
  // The API client takes `fetch` when it is imported.
  globalThis.fetch = ((url: unknown, init: RequestInit = {}) =>
    held.fetch(url instanceof Request ? url.url : String(url), init)) as typeof fetch
  return held
})
vi.mock('../../lib/profile', () => {
  const profile = {
    profileId: 'p',
    profile: { commissionBps: 1500 },
    can: () => true,
    path: (to = '') => `/p/p${to}`,
  }
  return { useCurrentProfile: () => profile }
})

import { PortalAuthProvider, usePortalAuth } from '@elevate/web-ui/portal'
import { api, tokenStore } from '../../lib/api'
import { CourseBuilder } from './builder'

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

// biome-ignore lint/suspicious/noExplicitAny: the fake API's course is loose on purpose
type Loose = any
let course: Loose
let lock: Loose
let log: string[]
/** How long a save takes. */
let delay = 0
/** When set, every save is refused with this error. */
let refuse: { code: string; message: string; details?: unknown } | null = null

const SETTINGS = {
  global: { theme: 'light', locale: 'en' },
  student: { name: null, preferences: { theme: null, locale: null } },
  teaching: { name: null, preferences: { theme: null, locale: null } },
  support: { name: null, avatarUrl: null, preferences: { theme: 'light' } },
}
const now = () => new Date().toISOString()
const item = (id: string, type: string) => ({
  id,
  sourceId: null,
  lessonId: 'l1',
  type,
  title: id,
  position: 0,
  durationSeconds: null,
  media: null,
  contentJson: null,
  quiz: null,
})
const saves = (part: string) => log.filter((line) => line.includes(part))
const quizOf = (id: string) =>
  course.lessons[0].artefacts.find((a: Loose) => a.id === id).quiz?.questions[0].prompt

beforeEach(() => {
  log = []
  lock = null
  delay = 0
  refuse = null
  tokenStore.set('session')
  course = {
    id: 'c',
    slug: 'c',
    title: 'Bread',
    summary: 'Old summary',
    descriptionJson: null,
    category: 'food-drink',
    priceCents: 0,
    currency: 'sgd',
    status: 'draft',
    version: { major: 1, minor: 0 },
    showing: 'draft',
    versions: [],
    thumbnail: null,
    preview: {
      enabled: true,
      mediaId: null,
      startSeconds: null,
      resolved: null,
      videos: [],
      clipUrl: null,
      state: 'no_video',
    },
    profile: { id: 'p', displayName: 'Mei', ownerEmail: 'mei@example.com', payable: true },
    lessons: [
      {
        id: 'l1',
        sourceId: null,
        courseId: 'c',
        title: 'First lesson',
        summary: null,
        position: 0,
        prerequisiteIds: [],
        artefacts: [item('QuizA', 'quiz'), item('QuizB', 'quiz'), item('Clip', 'audio')],
      },
    ],
    checklist: { ok: true, problems: [] },
    enrolCount: 0,
    publishedAt: null,
    createdAt: now(),
    updatedAt: now(),
  }
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const view = () => structuredClone({ ...course, lock })
  server.fetch = async (url, init) => {
    const method = init.method ?? 'GET'
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null
    const token = new Headers(init.headers).get('X-Elevate-Draft-Lock')
    log.push(`${method} ${url.replace(/^.*\/api/, '')} ${body ? JSON.stringify(body) : ''}`)
    if (url.endsWith('/auth/me'))
      return answer({ user: { id: 'me', roles: [], profiles: [], settings: SETTINGS } })
    if (url.endsWith('/sign-out')) return answer({ ok: true })
    if (url.endsWith('/media/uploads'))
      return answer({ mode: 'put', uploadUrl: 'http://files.test/x', asset: { id: 'm1' } })
    if (url.endsWith('/lock')) {
      if (method === 'POST') {
        lock = { userId: 'me', name: 'Me', acquiredAt: now(), lastSavedAt: null }
        return answer({ token: 'lock-1', course: view() })
      }
      if (method === 'DELETE') lock = null
      return answer({ ok: true })
    }
    if (method === 'GET') return answer({ course: view() })
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    if (refuse) return answer({ error: refuse }, refuse.code === 'draft_locked' ? 409 : 500)
    if (token !== 'lock-1') return answer({ error: { code: 'draft_locked', message: '' } }, 409)
    if (url.endsWith('/quiz')) {
      course.lessons[0].artefacts.find((a: Loose) => url.includes(a.id)).quiz = body
    } else if (url.includes('/lessons/')) Object.assign(course.lessons[0], body)
    else Object.assign(course, body)
    return answer({ course: view() })
  }
})

let root: Root
let signOut: () => Promise<void>
function Session() {
  signOut = usePortalAuth().signOut
  return null
}
const wait = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const until = async (what: () => boolean) => {
  const late = Date.now() + 8000
  while (!what() && Date.now() < late) await wait(10)
  expect(what()).toBe(true)
}
const text = () => document.body.textContent ?? ''
const button = (name: string) => {
  // An open dialog is the only thing that can be pressed.
  const within = document.querySelector('[role=dialog]') ?? document
  const found = [...within.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith(name),
  )
  if (!found) throw new Error(`no button "${name}"`)
  return found
}
const press = async (name: string) => {
  await act(async () => {
    const b = button(name)
    b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    b.click()
  })
  await wait()
}
type Field = HTMLInputElement | HTMLTextAreaElement
const labelled = (label: string) => {
  const found = [...document.querySelectorAll('label')].find((l) =>
    l.textContent?.startsWith(label),
  )
  return document.getElementById(found?.htmlFor ?? '') as Field
}
const question = () => document.querySelector('[placeholder="Question"]') as Field
const type = (field: Field, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })

beforeEach(async () => {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  const router = createMemoryRouter(
    [
      { path: '/p/p/courses/:id/draft', element: <CourseBuilder /> },
      { path: '/elsewhere', element: <p>elsewhere</p> },
    ],
    { initialEntries: ['/p/p/courses/c/draft'] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <StrictMode>
        <PreferencesProvider>
          <QueryClientProvider client={client}>
            <PortalAuthProvider api={api} tokenStore={tokenStore} audience="teach">
              <ToastProvider>
                <Session />
                <RouterProvider router={router} />
              </ToastProvider>
            </PortalAuthProvider>
          </QueryClientProvider>
        </PreferencesProvider>
      </StrictMode>,
    ),
  )
  await until(() => text().includes('Start editing'))
  await press('Start editing')
  await until(() => text().includes('You are editing'))
})
afterEach(async () => {
  await act(async () => root.unmount())
  await new Promise((resolve) => setTimeout(resolve, 0))
  document.body.replaceChildren()
})

describe('coming back before a save has arrived', () => {
  it('shows the details as they were typed, and never saves the old ones over them', async () => {
    delay = 150
    await press('Details')
    await type(labelled('Summary'), 'New summary')
    await press('Curriculum')
    await press('Details')
    expect(labelled('Summary').value).toBe('New summary')
    await wait(250)
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(course.summary).toBe('New summary')
    expect(saves('Old summary')).toEqual([])
  })
  it('shows a quiz and a lesson title as they were typed', async () => {
    delay = 150
    await type(labelled('Lesson title'), 'Kneading')
    await press('QuizA')
    await type(question(), 'Why knead?')
    await press('QuizB')
    await press('Details')
    await press('Curriculum')
    await press('1. ')
    expect(labelled('Lesson title').value).toBe('Kneading')
    await press('QuizA')
    expect(question().value).toBe('Why knead?')
  })
  it('saves the last of two changes when the first is still on its way', async () => {
    delay = 100
    await press('Details')
    await type(labelled('Summary'), 'Changed')
    // it saves by itself after a pause
    await until(() => saves('"summary":"Changed"').length === 1)
    await type(labelled('Summary'), 'Old summary')
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(course.summary).toBe('Old summary')
  })
})

describe('work that cannot be saved', () => {
  it('keeps a quiz no draft can hold, says so, and does not call it saved', async () => {
    await press('QuizA')
    await type(question(), 'A long question')
    await press('Change')
    await type(labelled('Time limit'), '240')
    expect(text()).toContain('This quiz is not saved')
    await press('QuizB')
    await press('Done editing')
    await until(() => text().includes('Not saved: QuizA'))
    expect(text()).toContain('You are editing')
    await press('QuizA')
    expect(question().value).toBe('A long question')
    await type(labelled('Time limit'), '20')
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(quizOf('QuizA')).toBe('A long question')
  })
  it('keeps what a failed save could not deliver, and saves it later', async () => {
    await press('QuizA')
    await type(question(), 'Typed offline')
    refuse = { code: 'internal', message: 'boom' }
    await press('QuizB')
    await press('QuizA')
    expect(question().value).toBe('Typed offline')
    await press('QuizB')
    refuse = null
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(quizOf('QuizA')).toBe('Typed offline')
  })
  it('asks before the browser closes the page on it', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(closing()).toBe(false)
    await press('QuizA')
    await type(question(), 'Not saved yet')
    expect(closing()).toBe(true)
    await until(() => quizOf('QuizA') === 'Not saved yet')
    expect(closing()).toBe(false)
  })
  it('stays on the page after a takeover, also in an item that is opened again', async () => {
    await press('QuizA')
    await type(question(), 'Too late')
    refuse = { code: 'draft_locked', message: '', details: { holder: 'Priya' } }
    await until(() => text().includes('Priya took over.'))
    await press('QuizB')
    await press('QuizA')
    expect(question().value).toBe('Too late')
  })
})

describe('an upload', () => {
  it('is not thrown away by finishing while it runs', async () => {
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        upload = {}
        open() {}
        setRequestHeader() {}
        send() {}
        abort() {}
      },
    )
    await press('Clip')
    await press('Drop audio here')
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'talk.mp3', { type: 'audio/mpeg' })],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await wait()
    await press('Done editing')
    expect(text()).toContain('You are editing')
    expect(text()).toContain('A file is still uploading')
    await press('Finish without')
    await until(() => text().includes('You are reading this draft.'))
    vi.unstubAllGlobals()
  })
})

describe('after editing', () => {
  it('does not show the lock that was just given up', async () => {
    const seen: string[] = []
    const watching = new MutationObserver(() => seen.push(text()))
    watching.observe(document.body, { childList: true, subtree: true, characterData: true })
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    watching.disconnect()
    expect(seen.some((t) => t.includes('another tab'))).toBe(false)
  })
  it('shows who has it, and the draft as it is, once a takeover was seen', async () => {
    refuse = { code: 'draft_locked', message: '', details: { holder: 'Priya' } }
    await press('QuizA')
    await type(question(), 'Too late')
    await until(() => text().includes('Priya took over.'))
    lock = { userId: 'priya', name: 'Priya', acquiredAt: now(), lastSavedAt: null }
    course.lessons[0].title = 'Renamed by Priya'
    await press('Show the current draft')
    await until(() => text().includes('Priya is editing.'))
    expect(text()).not.toContain('another tab')
    expect(text()).toContain('Renamed by Priya')
    expect(text()).toContain('No questions.')
    expect(question()).toBeNull()
    await press('Take over')
    await press('Take over')
    expect(saves('/lock').at(-1)).toContain('{"takeOverFrom":"priya"}')
  })
  it('saves and gives the lock up before signing out', async () => {
    await press('QuizA')
    await type(question(), 'Last words')
    await act(() => signOut())
    expect(quizOf('QuizA')).toBe('Last words')
    expect(lock).toBeNull()
    const order = log.map((line) => line.split(' ').slice(0, 2).join(' '))
    expect(order.indexOf('POST /auth/sign-out')).toBeGreaterThan(
      order.findIndex((l) => l.startsWith('DELETE') && l.endsWith('/lock')),
    )
  })
})
