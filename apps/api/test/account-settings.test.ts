import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { learnerLocale, studentName, teachingName } from '../src/lib/account-settings'
import { createTestApp, type TestApp } from './helpers/test-app'

/** A person's Global settings and each role's own ones (ADR 020). */
describe('settings for everywhere and for a role', () => {
  let t: TestApp
  beforeAll(async () => {
    t = await createTestApp()
  })
  afterAll(async () => {
    await t.close()
  })

  const FOLLOWS = { name: null, preferences: { theme: null, locale: null } }
  const row = async (email: string) => {
    const user = await t.db.query.users.findFirst({ where: { email } })
    if (!user) throw new Error(`no user ${email}`)
    return user
  }
  const patch = (token: string | undefined, body: object) =>
    t.api('PATCH', '/api/me', { token, body })

  it('follow Global until a role is given its own, and again once that is cleared', async () => {
    const email = 'roles@example.com'
    const { token, body } = await t.signIn(email, 'teach')
    expect(body.user.settings).toEqual({
      global: { theme: 'system', locale: 'system' },
      student: FOLLOWS,
      teaching: FOLLOWS,
    })

    const set = await patch(token, {
      name: 'Ada Lim',
      global: { theme: 'dark', locale: 'zh' },
      teaching: { name: 'Coach Ada', theme: 'system' },
    })
    expect(set.status).toBe(200)
    expect(set.body.user).toMatchObject({
      name: 'Ada Lim',
      locale: 'zh',
      localeChosen: true,
      settings: {
        global: { theme: 'dark', locale: 'zh' },
        student: FOLLOWS,
        teaching: { name: 'Coach Ada', preferences: { theme: 'system', locale: null } },
      },
    })
    expect(teachingName(await row(email))).toBe('Coach Ada')
    expect(studentName(await row(email))).toBe('Ada Lim')

    // A change to one setting leaves the others as they were.
    await patch(token, { student: { locale: 'en' } })
    const cleared = await patch(token, { teaching: { name: null, theme: null } })
    expect(cleared.body.user.settings).toEqual({
      global: { theme: 'dark', locale: 'zh' },
      student: { name: null, preferences: { theme: null, locale: 'en' } },
      teaching: FOLLOWS,
    })
    expect(teachingName(await row(email))).toBe('Ada Lim')
  })

  it('writes to a learner in their language as a student, and else in the global one', async () => {
    const email = 'language@example.com'
    const { token } = await t.signIn(email)
    await patch(token, { global: { locale: 'zh' } })
    expect(learnerLocale(await row(email))).toBe('zh')
    await patch(token, { student: { locale: 'en' } })
    expect(learnerLocale(await row(email))).toBe('en')
    // "Follow device" is not a language an email can be in.
    await patch(token, { student: { locale: 'system' } })
    expect(learnerLocale(await row(email))).toBe('zh')
    // Following the device everywhere keeps the last language, and says that nobody chose it.
    const device = await patch(token, { global: { locale: 'system' } })
    expect(device.body.user).toMatchObject({ locale: 'zh', localeChosen: false })
    expect(device.body.user.settings.global.locale).toBe('system')
  })

  it('puts a language chosen at sign-in where the one in force comes from', async () => {
    const email = 'chosen-at-sign-in@example.com'
    const { token } = await t.signIn(email)
    await patch(token, { global: { locale: 'zh' }, student: { locale: 'zh' } })
    const again = await t.signIn(email, 'learner', { locale: 'en', localeChosen: true })
    expect(again.body.user.settings).toMatchObject({
      global: { locale: 'zh' },
      student: { preferences: { locale: 'en' } },
    })
  })

  it('keeps two changes made at once', async () => {
    const email = 'at-once@example.com'
    const { token } = await t.signIn(email)
    await Promise.all([
      patch(token, { student: { theme: 'dark' } }),
      patch(token, { teaching: { theme: 'light' } }),
      patch(token, { global: { theme: 'dark' } }),
    ])
    const { preferences } = await row(email)
    expect(preferences).toMatchObject({
      theme: 'dark',
      student: { theme: 'dark' },
      teaching: { theme: 'light' },
    })
  })

  it('refuses what is not a setting, and reads past a stored value that no longer is one', async () => {
    const email = 'strange@example.com'
    const { token } = await t.signIn(email)
    for (const body of [
      { global: { theme: 'neon' } },
      { global: { theme: null } },
      { student: { name: '' } },
      { teaching: { locale: 'fr' } },
    ])
      expect((await patch(token, body)).status, JSON.stringify(body)).toBe(400)
    await t.db
      .update(s.users)
      .set({ preferences: { theme: 'neon', student: { theme: 'neon' } } as never })
      .where(eq(s.users.email, email))
    const me = await t.api('GET', '/api/auth/me', { token })
    expect(me.body.user.settings).toMatchObject({
      global: { theme: 'system' },
      student: FOLLOWS,
    })
  })
})
