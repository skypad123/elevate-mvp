import { translate } from '@elevate/i18n'
import { describe, expect, it } from 'vitest'
import { classDetailsChangedEmail } from '../src/emails/class-notices'
import {
  type ClassForEmail,
  classReceiptEmail,
  classTimesChangedEmail,
  manualMarkEmail,
  seatMovedEmail,
} from '../src/emails/class-sales'
import { escapeHtml, magicLinkEmail, simpleEmail } from '../src/emails/templates'

const signIn = (locale: 'en' | 'zh') =>
  magicLinkEmail({
    to: 'learner@example.com',
    link: 'http://learner.test/verify?token=abc&lang=zh',
    code: '123456',
    portalName: 'Elevate',
    expiresMinutes: 15,
    locale,
  })

// The Chinese text comes from the catalog, so these hold while it is still being written (the
// catalog test reports it missing) and check the real Chinese once it is there.
describe('learner email templates', () => {
  it.each(['en', 'zh'] as const)('builds the sign-in code email in %s', (locale) => {
    const mail = signIn(locale)
    expect(mail.subject).toBe(
      translate(locale, 'email.signIn.subject', { portal: 'Elevate', code: '123 456' }),
    )
    expect(mail.html).toContain(`<html lang="${locale}">`)
    expect(mail.html).toContain('<meta charset="utf-8">')
    for (const sentence of [
      translate(locale, 'email.signIn.title', { portal: 'Elevate' }),
      translate(locale, 'email.signIn.body', { minutes: 15 }),
      translate(locale, 'email.signIn.button'),
      translate(locale, 'email.signIn.codeIntro'),
      translate(locale, 'email.footer.ignore'),
    ])
      expect(mail.html).toContain(escapeHtml(sentence))
    expect(mail.text).toContain(translate(locale, 'email.signIn.text.code', { code: '123456' }))
    expect(mail.text).toContain(translate(locale, 'email.footer.ignore'))
    expect(mail.text).toContain('http://learner.test/verify?token=abc&lang=zh')
  })

  it('keeps the English sign-in email as it was', () => {
    const mail = signIn('en')
    expect(mail.subject).toBe('Your Elevate sign-in code: 123 456')
    expect(mail.text).toBe(
      'Sign in to Elevate\n\nOpen this link (valid for 15 minutes, single use):\nhttp://learner.test/verify?token=abc&lang=zh\n\nOr enter this code in the app: 123456\n\nIf you did not request this email you can ignore it.',
    )
  })

  it('writes the language and the footer of a simple email, English by default', () => {
    const zh = simpleEmail({ to: 'a@example.com', title: 'T', paragraphs: ['P'], locale: 'zh' })
    expect(zh.html).toContain('<html lang="zh">')
    expect(zh.html).toContain(escapeHtml(translate('zh', 'email.footer.ignore')))
    const en = simpleEmail({ to: 'a@example.com', title: 'T', paragraphs: ['P'] })
    expect(en.html).toContain('<html lang="en">')
    expect(en.html).toContain('If you did not request this email you can ignore it.')
  })

  it.each(['en', 'zh'] as const)("writes the button's line of the text part in %s", (locale) => {
    const mail = simpleEmail({
      to: 'a@example.com',
      locale,
      title: 'T',
      paragraphs: ['P'],
      cta: { href: 'http://learner.test/learn/1', label: 'Go' },
    })
    expect(
      mail.text.endsWith(
        translate(locale, 'email.text.cta', { label: 'Go', url: 'http://learner.test/learn/1' }),
      ),
    ).toBe(true)
    if (locale === 'en') expect(mail.text.endsWith('Go: http://learner.test/learn/1')).toBe(true)
  })

  it.each(['en', 'zh'] as const)('escapes a course title typed by a teacher, in %s', (locale) => {
    const course = '<script>alert(1)</script>'
    const mail = simpleEmail({
      to: 'a@example.com',
      locale,
      title: translate(locale, 'email.receipt.title', { course }),
      paragraphs: [
        translate(locale, 'email.certificate.congrats', { name: 'A', course, teacher: 'T' }),
      ],
    })
    expect(mail.html).not.toContain('<script>')
    expect(mail.html).toContain('&lt;script&gt;')
  })
})

/**
 * The class emails that Part 3 adds or changes (docs/designs/scheduled-classes-materials.md,
 * "Joining details and change emails"; S11, S13, S35, D12, D14). Each is built from literal
 * inputs and compared with the catalog; no database is used.
 */
describe('class emails of Part 3', () => {
  const learnerUrl = 'http://learner.test'
  const enrollmentId = 'enrol-1'
  const classPage = `${learnerUrl}/class/${enrollmentId}`
  const venue = { before: '1 Clay Street', after: '9 Kiln Lane' }
  const block = {
    startsAt: new Date('2026-12-01T01:00:00.000Z'),
    endsAt: new Date('2026-12-01T04:00:00.000Z'),
  }
  const remoteClass: ClassForEmail = {
    name: 'Online wheel',
    delivery: 'remote',
    venueAddress: null,
    timeZone: 'Asia/Singapore',
    blocks: [block],
  }

  const details = (
    locale: 'en' | 'zh',
    changes: Partial<Parameters<typeof classDetailsChangedEmail>[0]> = {},
  ) =>
    classDetailsChangedEmail({
      to: 'learner@example.com',
      locale,
      learnerUrl,
      enrollmentId,
      className: 'Evening wheel',
      venue: null,
      instructor: null,
      joiningChanged: false,
      ...changes,
    })

  const timesChanged = (locale: 'en' | 'zh', removedReason: string | null) =>
    classTimesChangedEmail({
      to: 'learner@example.com',
      locale,
      learnerUrl,
      enrollmentId,
      className: 'Evening wheel',
      timeZone: 'Asia/Singapore',
      before: [block],
      after: [
        {
          startsAt: new Date(block.startsAt.getTime() + 86_400_000),
          endsAt: new Date(block.endsAt.getTime() + 86_400_000),
        },
      ],
      canWithdraw: true,
      removedReason,
    })

  const seatMoved = (locale: 'en' | 'zh', c = remoteClass) =>
    seatMovedEmail({
      to: 'learner@example.com',
      locale,
      learnerUrl,
      enrollmentId,
      fromClass: 'Morning wheel',
      courseTitle: 'Wheel throwing',
      class: c,
    })

  it.each(['en', 'zh'] as const)(
    'builds the details-changed email with only the paragraphs it is given, in %s',
    (locale) => {
      const k = (key: Parameters<typeof translate>[1], vars?: Record<string, string>) =>
        translate(locale, key, vars)
      const title = k('email.classDetailsChanged.title', { className: 'Evening wheel' })
      const changed = k('email.classDetailsChanged.changed', { className: 'Evening wheel' })
      const before = k('email.classDetailsChanged.venueBefore', { address: venue.before })
      const after = k('email.classDetailsChanged.venueAfter', { address: venue.after })
      const instructor = k('email.classDetailsChanged.instructor', {
        before: 'Ada Tan',
        after: 'Ben Lim',
      })
      const joining = k('email.classDetailsChanged.joining')

      const bare = details(locale)
      expect(bare.subject).toBe(title)
      expect(bare.text).toContain(changed)
      for (const absent of [before, after, instructor, joining]) {
        expect(bare.text).not.toContain(absent)
      }

      const venueOnly = details(locale, { venue })
      expect(venueOnly.text).toContain(before)
      expect(venueOnly.text).toContain(after)
      expect(venueOnly.text).not.toContain(instructor)
      expect(venueOnly.text).not.toContain(joining)

      const joiningOnly = details(locale, { joiningChanged: true })
      expect(joiningOnly.text).toContain(joining)
      expect(joiningOnly.text).not.toContain(before)
      expect(joiningOnly.text).not.toContain(after)
      expect(joiningOnly.text).not.toContain(instructor)

      const all = details(locale, {
        venue,
        instructor: { before: 'Ada Tan', after: 'Ben Lim' },
        joiningChanged: true,
      })
      expect(all.subject).toBe(title)
      const at = (sentence: string) => all.text.indexOf(sentence)
      expect(at(changed)).toBeGreaterThan(-1)
      expect(at(before)).toBeGreaterThan(at(changed))
      expect(at(after)).toBeGreaterThan(at(before))
      expect(at(instructor)).toBeGreaterThan(at(after))
      expect(at(joining)).toBeGreaterThan(at(instructor))
    },
  )

  it.each(['en', 'zh'] as const)(
    'words the instructor paragraph by the names it has, in %s',
    (locale) => {
      const both = details(locale, { instructor: { before: 'Ada Tan', after: 'Ben Lim' } })
      expect(both.text).toContain(
        translate(locale, 'email.classDetailsChanged.instructor', {
          before: 'Ada Tan',
          after: 'Ben Lim',
        }),
      )
      const onlyNew = details(locale, { instructor: { before: null, after: 'Ben Lim' } })
      expect(onlyNew.text).toContain(
        translate(locale, 'email.classDetailsChanged.instructorNow', { after: 'Ben Lim' }),
      )
      const noNew = details(locale, { instructor: { before: 'Ada Tan', after: null } })
      expect(noNew.text).toContain(translate(locale, 'email.classDetailsChanged.instructorNoName'))
      expect(noNew.text).not.toContain('Ada Tan')
    },
  )

  it.each(['en', 'zh'] as const)(
    'escapes a typed address, name and class name, in %s',
    (locale) => {
      const evil = '<script>alert(1)</script>'
      const mail = details(locale, {
        className: evil,
        venue: { before: evil, after: evil },
        instructor: { before: evil, after: evil },
      })
      expect(mail.html).not.toContain('<script>')
      expect(mail.html).toContain('&lt;script&gt;')
    },
  )

  it.each(['en', 'zh'] as const)('links only to the class page, in %s', (locale) => {
    const mail = details(locale, {
      venue,
      instructor: { before: 'Ada Tan', after: 'Ben Lim' },
      joiningChanged: true,
    })
    expect(mail.text.match(/https?:\/\/\S+/g)).toEqual([classPage])
  })

  it.each(['en', 'zh'] as const)(
    'gives the changed-times email the reason for a removal after the new times, in %s',
    (locale) => {
      const reason = 'The venue was closed that day'
      const reasonLine = translate(locale, 'email.classTimesChanged.removedReason', { reason })
      const withdraw = translate(locale, 'email.classTimesChanged.withdraw')
      const afterHeading = translate(locale, 'email.classTimesChanged.after', {
        timeZone: '\u0000',
      }).split('\u0000')[0] as string

      const none = timesChanged(locale, null)
      expect(none.text).not.toContain(
        translate(locale, 'email.classTimesChanged.removedReason', { reason: '\u0000' }).split(
          '\u0000',
        )[0] as string,
      )

      const given = timesChanged(locale, reason).text
      expect(given.indexOf(afterHeading)).toBeGreaterThan(-1)
      expect(given.indexOf(reasonLine)).toBeGreaterThan(given.indexOf(afterHeading))
      expect(given.indexOf(withdraw)).toBeGreaterThan(given.indexOf(reasonLine))

      const evil = timesChanged(locale, '<script>alert(1)</script>')
      expect(evil.html).not.toContain('<script>')
      expect(evil.html).toContain('&lt;script&gt;')
    },
  )

  it.each(['en', 'zh'] as const)(
    'says in the manual-mark email what a dispute does, in %s',
    (locale) => {
      const mail = manualMarkEmail({
        to: 'learner@example.com',
        locale,
        learnerUrl,
        enrollmentId,
        className: 'Evening wheel',
        timeZone: 'Asia/Singapore',
        block,
        disputeUntil: new Date('2026-12-08T01:00:00.000Z'),
      })
      const dispute = translate(locale, 'email.manualMark.dispute', { date: '\u0000' }).split(
        '\u0000',
      )[0] as string
      const certificate = translate(locale, 'email.manualMark.certificate')
      expect(mail.text.indexOf(dispute)).toBeGreaterThan(-1)
      expect(mail.text.indexOf(certificate)).toBeGreaterThan(mail.text.indexOf(dispute))
    },
  )

  it.each(['en', 'zh'] as const)(
    'tells a moved learner about the new class’s materials, in %s',
    (locale) => {
      const mail = seatMoved(locale, {
        ...remoteClass,
        delivery: 'in_person',
        venueAddress: '9 Kiln Lane',
      })
      const materials = translate(locale, 'email.seatMoved.materials')
      const withdraw = translate(locale, 'email.seatMoved.withdraw')
      expect(mail.text.indexOf(materials)).toBeGreaterThan(-1)
      expect(mail.text.indexOf(withdraw)).toBeGreaterThan(mail.text.indexOf(materials))
    },
  )

  it.each(['en', 'zh'] as const)(
    'words a remote class in the receipt and the moved-seat email, in %s',
    (locale) => {
      const online = translate(locale, 'email.classReceipt.online')
      const receipt = classReceiptEmail({
        to: 'learner@example.com',
        locale,
        learnerUrl,
        enrollmentId,
        class: remoteClass,
        courseTitle: 'Wheel throwing',
        teacher: 'Mei Lin',
        amountCents: 50000,
        receiptUrl: null,
      })
      expect(receipt.text).toContain(online)
      expect(seatMoved(locale).text).toContain(online)
    },
  )
})
