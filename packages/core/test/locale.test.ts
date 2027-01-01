import { describe, expect, it } from 'vitest'
import { resolveLocale } from '../src/domain/locale'

describe('resolveLocale', () => {
  it('lets a choice win over ?lang and the device', () => {
    expect(resolveLocale({ chosen: 'en', param: 'zh', deviceLanguages: ['zh-CN'] })).toBe('en')
    expect(resolveLocale({ chosen: 'zh', deviceLanguages: ['en-SG'] })).toBe('zh')
  })

  it('uses a valid ?lang before the device', () => {
    expect(resolveLocale({ chosen: 'system', param: 'zh', deviceLanguages: ['en-SG'] })).toBe('zh')
    expect(resolveLocale({ chosen: 'system', param: 'fr', deviceLanguages: ['en-SG'] })).toBe('en')
    expect(resolveLocale({ chosen: 'system', param: null, deviceLanguages: ['zh'] })).toBe('zh')
  })

  it.each([
    [['zh-TW'], 'zh'],
    [['zh-Hant-HK'], 'zh'],
    [['zh'], 'zh'],
    [['ZH-sg'], 'zh'],
    [['zh-SG', 'en'], 'zh'],
    [['en-SG', 'zh-CN'], 'en'],
    [['ms-MY'], 'en'],
    [[], 'en'],
  ] as const)('reads only the first device language: %j gives %s', (deviceLanguages, want) => {
    expect(resolveLocale({ chosen: 'system', deviceLanguages })).toBe(want)
  })
})
