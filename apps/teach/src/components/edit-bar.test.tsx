import type { CourseView, DraftLockView } from '@elevate/core'
import { ToastProvider } from '@elevate/web-ui'
import { PreferencesProvider } from '@elevate/web-ui/preferences'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditState } from '../lib/edit-session'
import { EditBar } from './edit-bar'

const seen = vi.hoisted(() => ({ publish: true, edit: true, state: {} as unknown }))
vi.mock('../lib/profile', () => ({
  useCurrentProfile: () => ({
    can: (capability: string) => (capability === 'course.publish' ? seen.publish : seen.edit),
  }),
}))
vi.mock('../lib/use-edit-session', () => ({
  useEditSession: () => ({ session: {}, state: seen.state }),
  useStartEditing: () => () => {},
}))
vi.mock('@elevate/web-ui/portal', () => ({ usePortalAuth: () => ({ user: { id: 'me' } }) }))

const READING: EditState = {
  phase: 'reading',
  holder: null,
  unsaved: [],
  uploading: false,
  idled: false,
}
const mei: DraftLockView = {
  userId: 'mei',
  name: 'Mei',
  acquiredAt: '2027-01-02T02:00:00.000Z',
  lastSavedAt: null,
}
const bar = (lock: DraftLockView | null, state: Partial<EditState> = {}, status = 'draft') => {
  seen.state = { ...READING, ...state }
  return renderToStaticMarkup(
    <PreferencesProvider>
      <ToastProvider>
        <EditBar
          course={
            {
              id: 'c1',
              status,
              showing: status === 'live' ? 'published' : 'draft',
              lock,
            } as CourseView
          }
        />
      </ToastProvider>
    </PreferencesProvider>,
  ).replace(/<[^>]*>/g, ' ')
}
beforeEach(() => {
  seen.publish = true
  seen.edit = true
})

describe('the bar that says who is editing', () => {
  it('offers to start when nobody is', () => {
    expect(bar(null)).toContain('Start editing')
  })
  it('names who is editing, and lets only those who may publish take over', () => {
    expect(bar(mei)).toContain('Mei is editing')
    expect(bar(mei)).toContain('Take over')
    expect(bar(mei)).not.toContain('Start editing')
    seen.publish = false
    expect(bar(mei)).toContain('Mei is editing')
    expect(bar(mei)).not.toContain('Take over')
  })
  it('lets a standard member move their own lock to this tab', () => {
    seen.publish = false
    expect(bar({ ...mei, userId: 'me' })).toContain('Edit here instead')
  })
  it('offers to finish, and to leave something behind only when it did not save', () => {
    expect(bar(mei, { phase: 'editing' })).toContain('Done editing')
    expect(bar(mei, { phase: 'editing' })).not.toContain('Finish without saving')
    const stuck = bar(mei, { phase: 'editing', unsaved: ['Quick check'] })
    expect(stuck).toContain('Finish without saving')
    expect(stuck).toContain('Not saved: Quick check.')
  })
  it('says who took over', () => {
    expect(bar(mei, { phase: 'lost', holder: 'Priya' })).toContain('Priya took over')
  })
  it('is not there for a course that is not a draft, or for someone who may not edit', () => {
    expect(bar(null, {}, 'live').trim()).toBe('')
    seen.edit = false
    expect(bar(null)).not.toContain('Start editing')
  })
})
