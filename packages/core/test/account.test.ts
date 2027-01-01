import { describe, expect, it } from 'vitest'
import { accountTabs, openAccountTab } from '../src'

describe('the tabs of a person’s settings', () => {
  it('are themselves and the roles they have, in one order', () => {
    expect(accountTabs({ student: false, teaching: false, support: false })).toEqual(['you'])
    expect(accountTabs({ student: true, teaching: false, support: true })).toEqual([
      'you',
      'student',
      'support',
    ])
  })

  it('open on the one asked for, and never on a role the person does not have', () => {
    const tabs = accountTabs({ student: true, teaching: false, support: false })
    expect(openAccountTab('student', tabs)).toBe('student')
    for (const asked of ['support', 'teaching', 'nonsense', '', null, undefined])
      expect(openAccountTab(asked, tabs)).toBe('you')
  })
})
