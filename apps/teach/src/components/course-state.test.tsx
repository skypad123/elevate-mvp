import type { CourseView } from '@elevate/core'
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SaveTrackerProvider } from '../lib/save-tracker'
import { CourseMoves, CourseStateNote } from './course-state'

const access = vi.hoisted(() => ({ publish: true }))
vi.mock('../lib/profile', () => ({
  useCurrentProfile: () => ({
    profileId: 'p1',
    path: (to = '') => `/p/p1${to}`,
    can: (capability: string) => capability !== 'course.publish' || access.publish,
    profile: { siteUrl: 'https://studio.example.com', classesEnabled: true },
  }),
}))
// The real one reads the API's address from the page, and these tests have no page.
vi.mock('../lib/courses', () => ({
  useCourseActions: () => ({}),
  useVersionActions: () => ({}),
}))
vi.mock('../lib/use-edit-session', () => ({
  useEditSession: () => ({ session: {} }),
  useStartEditing: () => () => {},
}))

const course = (over: Partial<CourseView>) =>
  ({
    id: 'c1',
    slug: 'sourdough',
    status: 'draft',
    version: { major: 1, minor: 2 },
    showing: over.publishedAt && over.status === 'live' ? 'published' : 'draft',
    versions: [],
    publishedAt: null,
    enrolCount: 0,
    ...over,
  }) as CourseView
const text = (node: ReactNode) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PreferencesProvider>
        <ToastProvider>
          <SaveTrackerProvider>{node}</SaveTrackerProvider>
        </ToastProvider>
      </PreferencesProvider>
    </MemoryRouter>,
  ).replace(/<[^>]*>/g, ' ')
const moves = (over: Partial<CourseView>) =>
  [
    'View course page',
    'Archive',
    'Take off sale',
    'New major version',
    'Discard draft',
    'Edit',
    'Restore to draft',
  ].filter((label) => text(<CourseMoves course={course(over)} />).includes(label))
const PUBLISHED = '2026-12-01T00:00:00.000Z'

beforeEach(() => {
  access.publish = true
})

describe('the moves of a course', () => {
  it('offers what each state allows', () => {
    expect(moves({ status: 'draft' })).toEqual(['Archive'])
    expect(moves({ status: 'live', publishedAt: PUBLISHED })).toEqual([
      'View course page',
      'Archive',
      'Take off sale',
      'New major version',
      'Edit',
    ])
    expect(moves({ status: 'live', showing: 'draft', publishedAt: PUBLISHED })).toEqual([
      'View course page',
      'Archive',
      'Take off sale',
      'New major version',
      'Discard draft',
    ])
    // off sale: its draft is there already
    expect(moves({ status: 'draft', publishedAt: PUBLISHED })).toEqual([
      'Archive',
      'New major version',
      'Discard draft',
    ])
    expect(moves({ status: 'replaced', showing: 'published', publishedAt: PUBLISHED })).toEqual([
      'Edit',
    ])
    expect(moves({ status: 'archived', publishedAt: PUBLISHED })).toEqual(['Restore to draft'])
  })

  it('offers someone who may not publish to edit, and no more', () => {
    access.publish = false
    expect(moves({ status: 'draft' })).toEqual([])
    expect(moves({ status: 'live', publishedAt: PUBLISHED })).toEqual(['View course page', 'Edit'])
    expect(moves({ status: 'archived' })).toEqual([])
  })
})

describe('the note above the builder', () => {
  const note = (over: Partial<CourseView>) => text(<CourseStateNote course={course(over)} />)

  it('says nothing about a draft that was never published', () => {
    expect(note({})).not.toContain('This course')
  })

  it('says who keeps the published version while a course is unpublished', () => {
    expect(note({ publishedAt: PUBLISHED, enrolCount: 1 })).toContain(
      'Your 1 enrolled learner still has',
    )
    expect(note({ publishedAt: PUBLISHED, enrolCount: 12 })).toContain(
      'Your 12 enrolled learners still have',
    )
  })

  it('tells a writer whom to ask', () => {
    access.publish = false
    expect(note({ status: 'archived', publishedAt: PUBLISHED })).toContain(
      'The owner or a manager can restore it',
    )
  })

  it('says what a draft beside a live course is, and what it cannot do', () => {
    const draft = note({ status: 'live', showing: 'draft', publishedAt: PUBLISHED })
    expect(draft).toContain('draft of v1.3')
    expect(draft).toContain('stays on sale as v1.2')
    expect(draft).toContain('can be changed but not deleted')
  })
})
