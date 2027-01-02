/**
 * The class certificate email (docs/designs/scheduled-classes-materials.md, S14), sent in the
 * account's language when a class certificate is issued. Every name and title in it (the
 * learner's, the class's and the teacher's) was typed by a person and goes in only
 * through `simpleEmail`, which escapes it. The email carries no joining link (S11).
 */
import type { Locale } from '@elevate/core'
import { intlLocale, translate } from '@elevate/i18n'
import type { MailMessage } from '../providers/mailer'
import { classScreen } from './class-sales'
import { simpleEmail } from './templates'

/** A day in the class's time zone, such as "3 March 2027". */
function formatDate(locale: Locale, timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(at)
}

export function classCertificateEmail(input: {
  to: string
  locale: Locale
  learnerUrl: string
  enrollmentId: string
  learnerName: string
  teacher: string
  /** Whether the class had lessons to complete; without any, attendance alone earned it. */
  hadLessons: boolean
  class: { name: string; timeZone: string; sessions: { startsAt: string; endsAt: string }[] }
  verifyUrl: string
}): MailMessage {
  const lang = input.locale
  const cls = input.class
  const paragraphs = [
    translate(
      lang,
      input.hadLessons
        ? 'email.classCertificate.congrats'
        : 'email.classCertificate.congratsNoLessons',
      { name: input.learnerName, className: cls.name, teacher: input.teacher },
    ),
  ]
  if (cls.sessions.length > 0) {
    const first = Math.min(...cls.sessions.map((b) => new Date(b.startsAt).getTime()))
    const last = Math.max(...cls.sessions.map((b) => new Date(b.endsAt).getTime()))
    const start = formatDate(lang, cls.timeZone, new Date(first))
    const end = formatDate(lang, cls.timeZone, new Date(last))
    paragraphs.push(
      start === end
        ? translate(lang, 'email.classCertificate.date', { date: start })
        : translate(lang, 'email.classCertificate.dates', { start, end }),
    )
  }
  paragraphs.push(translate(lang, 'email.certificate.verify', { url: input.verifyUrl }))
  return simpleEmail({
    to: input.to,
    locale: lang,
    title: translate(lang, 'email.classCertificate.title', { className: cls.name }),
    paragraphs,
    cta: {
      href: `${classScreen(input.learnerUrl, input.enrollmentId)}/certificate`,
      label: translate(lang, 'email.certificate.button'),
    },
  })
}
