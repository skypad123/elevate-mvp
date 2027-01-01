import { describe, expect, it } from 'vitest'
import {
  type AccountSettings,
  accountTabs,
  changeInForce,
  nameIn,
  openAccountTab,
  openSection,
  preferencesIn,
  updateMeSchema,
} from '../src'

describe('the tabs of a person’s settings', () => {
  it('are Global and the roles they have, in one order', () => {
    expect(accountTabs({ student: false, teaching: false, support: false })).toEqual(['global'])
    expect(accountTabs({ student: true, teaching: false, support: true })).toEqual([
      'global',
      'student',
      'support',
    ])
  })

  it('open on the one asked for, and never on a role the person does not have', () => {
    const tabs = accountTabs({ student: true, teaching: false, support: false })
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
    expect(nameIn(user(ownTeaching), null)).toBe('Ada Lim')

    expect(preferencesIn(settings(), 'student')).toEqual({ theme: 'dark', locale: 'en' })
    // "System" is a value of its own, not "follow Global".
    expect(preferencesIn(ownTeaching, 'teaching')).toEqual({ theme: 'system', locale: 'en' })
    expect(preferencesIn(ownTeaching, null)).toEqual({ theme: 'dark', locale: 'en' })
  })

  it('take a choice made elsewhere only where they already have their own', () => {
    const chosen = { theme: 'light', locale: 'zh' } as const
    expect(changeInForce(settings(), 'teaching', chosen)).toEqual({ global: chosen })
    expect(changeInForce(ownTeaching, 'teaching', chosen)).toEqual({
      global: { locale: 'zh' },
      teaching: { theme: 'light' },
    })
    expect(changeInForce(ownTeaching, null, chosen)).toEqual({ global: chosen })
    expect(changeInForce(ownTeaching, 'teaching', {})).toEqual({})
  })

  it('are cleared with null, which Global never takes', () => {
    const clear = { name: null, theme: null, locale: null }
    expect(updateMeSchema.parse({ student: clear })).toEqual({ student: clear })
    expect(updateMeSchema.safeParse({ global: { theme: null } }).success).toBe(false)
    expect(updateMeSchema.safeParse({ name: null }).success).toBe(false)
    expect(updateMeSchema.safeParse({ teaching: { name: '  ' } }).success).toBe(false)
  })
})
