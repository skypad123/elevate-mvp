// @vitest-environment jsdom
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Building a course as a teacher does, over a small API that keeps one and changes it. */
const held = vi.hoisted(() => {
  const held = {
    fetch: async (_url: string, _init: RequestInit): Promise<Response> => new Response(),
    /** The pieces of video on their way, each to be finished by the test. */
    pieces: [] as Array<{ name: string; is: (event: string, detail?: unknown) => void }>,
  }
  globalThis.fetch = ((url: unknown, init: RequestInit = {}) =>
    held.fetch(url instanceof Request ? url.url : String(url), init)) as typeof fetch
  return held
})
vi.mock('@mux/upchunk', () => ({
  UpChunk: {
    createUpload: ({ file }: { file: File }) => {
      const on = new Map<string, (event: { detail: unknown }) => void>()
      held.pieces.push({ name: file.name, is: (event, detail) => on.get(event)?.({ detail }) })
      return { on: on.set.bind(on), abort: () => on.clear() }
    },
  },
}))
vi.mock('../../lib/profile', () => {
  const profile = {
    profileId: 'p',
    profile: { commissionBps: 1500 },
    can: () => true,
    path: (to = '') => `/p/p${to}`,
  }
  return { useCurrentProfile: () => profile }
})

import { PortalAuthProvider } from '@elevate/web-ui/portal'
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
globalThis.DOMMatrixReadOnly ??= class {
  m22 = 1
} as unknown as typeof DOMMatrixReadOnly
window.matchMedia ??= (() => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia

// jsdom plays nothing, so it cannot say how long a video is.
Object.assign(URL, { createObjectURL: undefined })

// biome-ignore lint/suspicious/noExplicitAny: the fake API's course is loose on purpose
type Loose = any
let course: Loose
let log: string[]
let count: number
const at = '2027-01-02T02:00:00.000Z'
const SETTINGS = {
  global: { theme: 'light', locale: 'en' },
  student: { name: null, preferences: { theme: null, locale: null } },
  teaching: { name: null, preferences: { theme: null, locale: null } },
  support: { name: null, avatarUrl: null, preferences: { theme: 'light' } },
}
const item = (id: string, type: string, over: Loose = {}) => ({
  id,
  sourceId: null,
  lessonId: '',
  type,
  title: id,
  position: 0,
  durationSeconds: null,
  media: null,
  contentJson: null,
  quiz: null,
  ...over,
})
const lesson = (id: string, title: string, artefacts: Loose[] = [], over: Loose = {}) => ({
  id,
  sourceId: null,
  courseId: 'c',
  title,
  summary: null,
  position: 0,
  prerequisiteIds: [],
  artefacts,
  ...over,
})
const option = (text: string, correct = false) => ({ id: text, text, correct })
const quiz = (...questions: Loose[]) => ({
  passMarkPercent: 70,
  maxAttempts: 1,
  timeLimitMinutes: null,
  questions,
})

/** What the API answers to an edit, close enough to follow what the page did. */
function change(method: string, path: string, body: Loose): void {
  const [, kind, id, rest = ''] = /^\/(courses|lessons|artefacts)\/([^/]+)\/?(.*)$/.exec(path) ?? []
  const all = course.lessons as Loose[]
  const mine = all.find((l) => l.id === id)
  const home = all.find((l) => l.artefacts.some((a: Loose) => a.id === id))
  const it = home?.artefacts.find((a: Loose) => a.id === id)
  const order = (rows: Loose[]) => body.ids.map((x: string) => rows.find((r) => r.id === x))
  const drop = (rows: Loose[]) => rows.filter((r) => r.id !== id)
  if (kind === 'courses' && rest === 'lessons') all.push(lesson(`n${++count}`, body.title))
  else if (kind === 'courses' && rest === 'lessons/order') course.lessons = order(all)
  else if (kind === 'courses' && rest === 'prerequisites')
    for (const l of all)
      l.prerequisiteIds = body.links
        .filter((x: Loose) => x.lessonId === l.id)
        .map((x: Loose) => x.prerequisiteId)
  else if (kind === 'courses') Object.assign(course, body)
  else if (kind === 'lessons' && rest === 'artefacts')
    mine.artefacts.push(item(`a${++count}`, body.type, { title: body.title }))
  else if (kind === 'lessons' && rest === 'artefacts/order') mine.artefacts = order(mine.artefacts)
  else if (kind === 'lessons' && rest === 'prerequisites')
    mine.prerequisiteIds = body.prerequisiteIds
  else if (kind === 'lessons' && method === 'DELETE') {
    course.lessons = drop(all)
    for (const l of course.lessons)
      l.prerequisiteIds = l.prerequisiteIds.filter((x: string) => x !== id)
  } else if (kind === 'lessons') Object.assign(mine, body)
  else if (rest === 'lesson') {
    home.artefacts = drop(home.artefacts)
    all.find((l) => l.id === body.lessonId).artefacts.push(it)
  } else if (rest === 'quiz') it.quiz = body
  else if (method === 'DELETE') home.artefacts = drop(home.artefacts)
  else {
    const { mediaAssetId, ...own } = body
    Object.assign(it, own)
    if (mediaAssetId)
      it.media = { id: mediaAssetId, kind: it.type, status: 'processing', filename: mediaAssetId }
  }
}

beforeEach(() => {
  log = []
  count = 0
  held.pieces = []
  tokenStore.set('session')
  course = {
    id: 'c',
    slug: 'c',
    title: 'Bread',
    summary: null,
    descriptionJson: null,
    category: 'food-drink',
    priceCents: 0,
    currency: 'sgd',
    status: 'draft',
    version: { major: 1, minor: 0 },
    showing: 'draft',
    draft: { startedAt: at, startedBy: null },
    changes: null,
    versions: [],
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
    lessons: [],
    checklist: { ok: false, problems: [] },
    lock: null,
    enrolCount: 0,
    publishedAt: null,
    createdAt: at,
    updatedAt: at,
  }
  const answer = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
  held.fetch = async (url, init) => {
    const method = init.method ?? 'GET'
    const path = url.replace(/^.*\/api/, '').replace('/teach/profiles/p', '')
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null
    if (path === '/auth/me')
      return answer({ user: { id: 'me', roles: [], profiles: [], settings: SETTINGS } })
    if (path === '/media/uploads')
      return answer({
        mode: 'mux',
        uploadUrl: 'http://files.test/x',
        asset: { id: `media-${body.filename}`, status: 'pending', durationSeconds: null },
      })
    if (path.startsWith('/media/assets')) return answer({ asset: { status: 'processing' } })
    if (path.endsWith('/lock'))
      return answer(method === 'POST' ? { token: 't', course } : { ok: true })
    if (method !== 'GET') {
      log.push(`${method} ${path} ${body ? JSON.stringify(body) : ''}`.trim())
      change(method, path, body)
    }
    return answer({ course: structuredClone(course) })
  }
})

let root: Root
let router: ReturnType<typeof createMemoryRouter>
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
const named = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim() ?? ''
const within = () =>
  document.querySelector('[role=dialog]') ?? document.querySelector('[role=menu]') ?? document
const find = (name: string) => {
  const all = [...within().querySelectorAll<HTMLElement>('button, a, label, [role=menuitem]')]
  const found = all.find((b) => named(b).startsWith(name))
  if (!found) throw new Error(`no "${name}" in: ${all.map(named).join(' | ')}`)
  return found
}
const press = async (name: string) => {
  await act(async () => {
    const el = find(name)
    // Radix opens a menu on a key as well as on a pointer, and a tab on the mouse going down.
    if (el.getAttribute('aria-haspopup') === 'menu')
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    else {
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
      el.click()
    }
  })
  await wait()
}
type Field = HTMLInputElement | HTMLTextAreaElement
const field = (name: string) => {
  const label = [...document.querySelectorAll('label')].find((l) => l.textContent?.startsWith(name))
  return (document.getElementById(label?.htmlFor ?? '') ??
    document.querySelector(`[aria-label="${name}"]`)) as Field
}
const type = (to: Field, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(to), 'value')?.set?.call(to, value)
    to.dispatchEvent(new Event('input', { bubbles: true }))
  })
const drop = (on: string, ...names: string[]) =>
  act(async () => {
    const event = new Event('drop', { bubbles: true, cancelable: true })
    const files = names.map((name) => new File(['x'], name, { type: 'video/mp4' }))
    Object.assign(event, { dataTransfer: { types: ['Files'], files } })
    const button = [...document.querySelectorAll('button')].find((b) => named(b).startsWith(on))
    button?.dispatchEvent(event)
  })
const titles = () =>
  course.lessons.map((l: Loose) => [l.title, ...l.artefacts.map((a: Loose) => a.title)])
const waits = () => course.lessons.map((l: Loose) => l.prerequisiteIds.join())

async function open(search = '') {
  root = createRoot(document.body.appendChild(document.createElement('div')))
  router = createMemoryRouter(
    [
      { path: '/p/p/courses/:id/draft', element: <CourseBuilder /> },
      { path: '/p/p/courses/:id', element: <p>the course</p> },
    ],
    { initialEntries: [{ pathname: '/p/p/courses/c/draft', search, state: { edit: true } }] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <PreferencesProvider>
        <QueryClientProvider client={client}>
          <PortalAuthProvider api={api} tokenStore={tokenStore} audience="teach">
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </PortalAuthProvider>
        </QueryClientProvider>
      </PreferencesProvider>,
    ),
  )
  await until(() => text().includes('You are editing'))
}
afterEach(async () => {
  await act(async () => root.unmount())
  await new Promise((resolve) => setTimeout(resolve, 0))
  document.body.replaceChildren()
})

describe('a course without lessons', () => {
  it('starts from a pasted outline, in its order and without its numbers', async () => {
    await open()
    expect(text()).toContain('What will you teach first?')
    await type(field('Lessons, one on each line'), '1. Kneading\n\n2) Proving\n- Baking\n')
    await press('Add 3 lessons')
    await until(() => course.lessons.length === 3 && text().includes('3. Baking'))
    expect(titles()).toEqual([['Kneading'], ['Proving'], ['Baking']])
    expect(field('Lesson title').value).toBe('Kneading')
  })

  it('adds the list when someone goes elsewhere, rather than lose it', async () => {
    await open()
    await type(field('Lessons, one on each line'), 'Kneading\nProving')
    await press('Details')
    await until(() => course.lessons.length === 2)
    await wait(50)
    expect(titles()).toEqual([['Kneading'], ['Proving']])
  })

  it('starts from videos, each a lesson with its name', async () => {
    await open()
    await drop('Choose files', 'kneading-by-hand.mp4', 'proving.mp4')
    await until(() => held.pieces.length === 2)
    expect(titles()).toEqual([
      ['Kneading by hand', 'Kneading by hand'],
      ['Proving', 'Proving'],
    ])
  })
})

describe('an upload', () => {
  beforeEach(() => {
    course.lessons = [lesson('l1', 'Kneading', [item('Notes', 'text')]), lesson('l2', 'Proving')]
  })

  it('goes on while someone works elsewhere, and is on the course as soon as it arrived', async () => {
    await open()
    await drop('Add a video', 'kneading.mp4')
    await until(() => held.pieces.length === 1)
    const video = () => course.lessons[0].artefacts[1]
    expect(field('Title').value).toBe('Kneading')
    await press('Notes')
    await press('Map')
    await act(async () => held.pieces[0]?.is('progress', 62))
    await press('Curriculum')
    expect(text()).toContain('62%')
    expect(video().media).toBeNull()
    await act(async () => held.pieces[0]?.is('success'))
    await until(() => video().media !== null)
    expect(video().media.id).toBe('media-kneading.mp4')
    // it is still being processed, and nothing has to wait for that
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
  })

  it('sends two at a time and the third after them', async () => {
    await open()
    await drop('Add a video', 'a.mp4', 'b.mp4', 'c.mp4')
    await until(() => held.pieces.length === 2 && course.lessons[0].artefacts.length === 4)
    await wait(30)
    expect(held.pieces.map((p) => p.name)).toEqual(['a.mp4', 'b.mp4'])
    await act(async () => held.pieces[0]?.is('success'))
    await until(() => held.pieces.length === 3)
    expect(text()).toContain('Uploading, 1 of 3 done')
  })

  it('that failed says so, and can be tried again', async () => {
    await open()
    await drop('Add a video', 'a.mp4')
    await until(() => held.pieces.length === 1)
    await act(async () => held.pieces[0]?.is('error'))
    await until(() => text().includes('“a.mp4” was not uploaded'))
    await drop('Drop a video here', 'again.mp4')
    await until(() => held.pieces.length === 2)
    await act(async () => held.pieces[1]?.is('success'))
    await until(() => course.lessons[0].artefacts[1].media?.id === 'media-again.mp4')
  })

  it('keeps someone on the page until they say that it may stop', async () => {
    await open()
    await drop('Add a video', 'a.mp4')
    await until(() => held.pieces.length === 1)
    await press('Back to Bread')
    await until(() => text().includes('Leave while files are uploading?'))
    await press('Stay')
    expect(router.state.location.pathname).toBe('/p/p/courses/c/draft')
    await press('Back to Bread')
    await press('Leave')
    await until(() => text().includes('the course'))
  })
})

describe('deleting', () => {
  beforeEach(() => {
    course.lessons = [
      lesson('l1', 'Kneading', [item('Notes', 'text'), item('Check', 'quiz')]),
      lesson('l2', 'Proving', [], { prerequisiteIds: ['l1'] }),
      lesson('l3', 'Baking', [], { prerequisiteIds: ['l2'] }),
    ]
  })

  it('can be taken back, and sends nothing until it is too late for that', async () => {
    await open()
    await press('Notes')
    await press('Delete')
    expect(text()).toContain('“Notes” was deleted')
    expect(text()).not.toContain('Reading in')
    expect(log).toEqual([])
    await press('Undo')
    expect(find('Notes')).toBeTruthy()
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(log).toEqual([])
  })

  it('is done when someone finishes, and keeps the lessons one after another', async () => {
    await open()
    await press('2. Proving')
    await press('Actions for Proving')
    await press('Delete lesson')
    expect(text()).not.toContain('2. Proving')
    expect(text()).toContain('2. Baking')
    await press('Done editing')
    await until(() => text().includes('You are reading this draft.'))
    expect(titles()).toEqual([['Kneading', 'Notes', 'Check'], ['Baking']])
    expect(waits()).toEqual(['', 'l1'])
  })
})

describe('finding the way', () => {
  beforeEach(() => {
    course.lessons = [
      lesson('l1', 'Kneading', [item('Notes', 'text')]),
      lesson('l2', 'Proving', [
        item('Check', 'quiz', {
          quiz: quiz(
            { id: 'q1', prompt: 'Why knead?', options: [option('Gluten', true), option('Luck')] },
            { id: 'q2', prompt: 'How long?', options: [option('An hour'), option('A day')] },
          ),
        }),
      ]),
    ]
    course.checklist.problems = [
      { code: 'summary', message: '' },
      { code: 'empty_text', message: '', lessonId: 'l1', artefactId: 'Notes' },
      { code: 'incomplete_quiz', message: '', lessonId: 'l2', artefactId: 'Check' },
    ]
  })

  it('leads from the Publish tab to the very question, text or field', async () => {
    await open('?tab=publish')
    for (const part of [
      '3 things to finish first',
      'Question 2 of “Check” has no right answer',
      'Lesson 2, Proving',
      '“Notes” is empty',
    ])
      expect(text()).toContain(part)
    await press('Pick one')
    expect(field('Question').value).toBe('How long?')
    expect(document.activeElement).toBe(field('Question'))
    await press('Publish')
    // the summary's and the reading's buttons say the same
    await press('Write it')
    expect(document.activeElement).toBe(field('Summary'))
  })

  it('keeps the place between the tabs, and in the address', async () => {
    await open()
    await press('2. Proving')
    await press('Check')
    await press('Map')
    await press('Curriculum')
    expect(text()).toContain('Quiz in Proving')
    expect(router.state.location.search).toContain('item=Check')
  })

  it('moves an item to another lesson and stays with it', async () => {
    await open('?item=Notes')
    await press('Move')
    await press('2. Proving')
    await press('Move')
    await until(() => text().includes('Reading in Proving'))
    expect(log).toEqual(['PUT /artefacts/Notes/lesson {"lessonId":"l2"}'])
  })
})

describe('a quiz', () => {
  beforeEach(() => {
    course.lessons = [lesson('l1', 'Kneading', [item('Check', 'quiz')])]
  })

  it('is written by typing, one answer after another, and saves by itself', async () => {
    await open('?item=Check')
    await type(field('Question'), 'Why knead?')
    for (const answer of ['Gluten', 'Luck']) {
      const spare = field('Another answer')
      spare.focus()
      await type(spare, answer)
      // the same field has become the answer, so the cursor is still in it
      expect(document.activeElement).toBe(spare)
    }
    expect(text()).toContain('Pick the right answer')
    await act(async () => field('Answer 1 is right').click())
    expect(text()).not.toContain('Pick the right answer')
    const saved = () => course.lessons[0].artefacts[0].quiz?.questions[0]
    await until(() => saved()?.options[0]?.correct === true)
    expect(saved().options.map((o: Loose) => o.text)).toEqual(['Gluten', 'Luck'])
  })

  it('copies a question, and brings a deleted one back', async () => {
    course.lessons[0].artefacts[0].quiz = quiz({
      id: 'q1',
      prompt: 'Why knead?',
      options: [option('Gluten', true), option('Luck')],
    })
    await open('?item=Check')
    await press('Copy this question')
    expect(text()).toContain('1. Why knead?')
    expect(find('Question 2')).toBeTruthy()
    await press('Delete this question')
    expect(() => find('Question 2')).toThrow()
    await press('Undo')
    expect(find('Question 2')).toBeTruthy()
  })
})

describe('the order of lessons', () => {
  beforeEach(() => {
    course.lessons = [lesson('l1', 'Kneading'), lesson('l2', 'Proving'), lesson('l3', 'Baking')]
  })

  it('is one choice, which a new lesson keeps', async () => {
    await open('?tab=map')
    await press('One after another')
    await until(() => waits().join(' ') === ' l1 l2')
    await press('Curriculum')
    await press('Add lesson')
    await until(() => waits().join(' ') === ' l1 l2 l3')
    expect(document.activeElement).toBe(field('Lesson title'))
  })

  it('has paths of its own, which can be brought back after another choice', async () => {
    course.lessons[2].prerequisiteIds = ['l1']
    await open('?tab=map')
    await press('3. Baking')
    expect(text()).toContain('Before “Baking”, learners finish')
    await press('Add a lesson')
    await press('2. Proving')
    await until(() => waits()[2] === 'l1,l2')
    await press('Any order')
    await until(() => waits().join('') === '')
    await press('Undo')
    await until(() => waits()[2] === 'l1,l2')
  })

  it('is set on the lesson too, without a choice that would go round in a circle', async () => {
    course.lessons[1].prerequisiteIds = ['l1']
    await open('?lesson=l1')
    const opens = () => field('Opens') as unknown as HTMLSelectElement
    expect([...opens().options].map((o) => o.textContent)).toEqual([
      'Straight away',
      'After lesson 3, Baking',
      'After several lessons: choose on the map',
    ])
  })
})

describe('the preview', () => {
  it('shows the draft as a learner has it, and saves nothing', async () => {
    course.lessons = [
      lesson('l1', 'Kneading', [
        item('Check', 'quiz', {
          quiz: quiz({
            id: 'q1',
            prompt: 'Why knead?',
            options: [option('Gluten', true), option('Luck')],
          }),
        }),
      ]),
    ]
    await open()
    await press('Preview')
    await until(() => text().includes('as a learner will see it'))
    await press('Luck')
    await press('Submit')
    expect(text()).toContain('0%')
    expect(text()).toContain('Not passed')
    await press('Back to the draft')
    expect(text()).toContain('You are editing')
    expect(log).toEqual([])
  })
})
