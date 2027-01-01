import { describe, expect, it } from 'vitest'
import {
  type AccountSettings,
  accountTabs,
  avatarIn,
  changeInForce,
  nameIn,
  openAccountTab,
  openSection,
  preferencesIn,
  updateMeSchema,
} from '../src'

describe('the tabs of a person’s settings', () => {
  it('are Global, the role of the portal, then the other one', () => {
    expect(accountTabs('student', true)).toEqual(['global', 'student', 'teaching'])
    expect(accountTabs('teaching', true)).toEqual(['global', 'teaching', 'student'])
  })

  it('always have both roles in Teach, and Teach on a course site only for someone who teaches', () => {
    expect(accountTabs('teaching', false)).toEqual(['global', 'teaching', 'student'])
    expect(accountTabs('student', false)).toEqual(['global', 'student'])
  })

  it('open on the one asked for, and never on one that is not there', () => {
    const tabs = accountTabs('student', false)
    expect(openAccountTab('student', tabs)).toBe('student')
    for (const asked of ['support', 'teaching', 'nonsense', '', null, undefined])
      expect(openAccountTab(asked, tabs)).toBe('global')
  })
})

describe('a part of a tab', () => {
  it('is the one asked for, or the first', () => {
    expect(openSection('b', ['a', 'b'])).toBe('b')
    for (const asked of ['c', '', null, undefined]) expect(openSection(asked, ['a', 'b'])).toBe('a')
    expect(openSection('a', [])).toBeUndefined()
  })
})

describe('a role’s own name and preferences', () => {
  const settings = (own: Partial<AccountSettings> = {}): AccountSettings => ({
    global: { theme: 'dark', locale: 'en' },
    student: { name: null, preferences: { theme: null, locale: null } },
    teaching: { name: null, preferences: { theme: null, locale: null } },
    support: { name: null, avatarUrl: null, preferences: { theme: 'light' } },
    ...own,
  })
  const ownTeaching = settings({
    teaching: { name: 'Coach Ada', preferences: { theme: 'system', locale: null } },
  })

  it('follow Global until the role has its own, one by one', () => {
    const user = (s: AccountSettings) => ({ name: 'Ada Lim', settings: s })
    expect(nameIn(user(settings()), 'teaching')).toBe('Ada Lim')
    expect(nameIn(user(ownTeaching), 'teaching')).toBe('Coach Ada')
    expect(nameIn(user(ownTeaching), 'student')).toBe('Ada Lim')

    expect(preferencesIn(settings(), 'student')).toEqual({ theme: 'dark', locale: 'en' })
    // "System" is a value of its own, not "follow Global".
    expect(preferencesIn(ownTeaching, 'teaching')).toEqual({ theme: 'system', locale: 'en' })
  })

  it('take a choice made elsewhere only where they already have their own', () => {
    const chosen = { theme: 'light', locale: 'zh' } as const
    expect(changeInForce(settings(), 'teaching', chosen)).toEqual({ global: chosen })
    expect(changeInForce(ownTeaching, 'teaching', chosen)).toEqual({
      global: { locale: 'zh' },
      teaching: { theme: 'light' },
    })
    expect(changeInForce(ownTeaching, 'teaching', {})).toEqual({})
  })

  it('leave Support alone, which follows nothing', () => {
    const user = { name: 'Ada Lim', avatarUrl: 'ada.png', settings: settings() }
    expect(nameIn(user, 'support')).toBeNull()
    expect(avatarIn(user, 'support')).toBeNull()
    expect(avatarIn(user, 'teaching')).toBe('ada.png')
    expect(preferencesIn(user.settings, 'support')).toEqual({ theme: 'light', locale: 'system' })
    expect(changeInForce(settings(), 'support', { theme: 'dark' })).toEqual({
      support: { theme: 'dark' },
    })
    // Support has no language to choose.
    expect(changeInForce(settings(), 'support', { theme: 'dark', locale: 'zh' })).toEqual({
      support: { theme: 'dark' },
    })
    expect(changeInForce(settings(), 'support', { locale: 'zh' })).toEqual({})
    expect(changeInForce(settings(), 'support', {})).toEqual({})
  })

  it('are cleared with null, which Global never takes', () => {
    const clear = { name: null, theme: null, locale: null }
    expect(updateMeSchema.parse({ student: clear })).toEqual({ student: clear })
    expect(updateMeSchema.safeParse({ global: { theme: null } }).success).toBe(false)
    expect(updateMeSchema.safeParse({ name: null }).success).toBe(false)
    expect(updateMeSchema.safeParse({ teaching: { name: '  ' } }).success).toBe(false)
  })
})
