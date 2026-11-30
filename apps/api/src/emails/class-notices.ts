import type { Locale } from '@elevate/core'
import { translate } from '@elevate/i18n'
import type { MailMessage } from '../providers/mailer'
import { classScreen } from './class-sales'
import { simpleEmail } from './templates'

/**
 * The learner email sent when a teacher changes a class's details
 * (docs/designs/scheduled-classes-materials.md, "Joining details and change emails"), in the
 * learner's account language (ADR 010). Every address, name and class name in it was typed by a
 * person, so each goes in only through `simpleEmail`, which escapes it. The input has no field
 * for the joining link or note, so neither can reach the email.
 */

/** The venue, the instructor or the joining details of a class where the learner has a seat. */
export function classDetailsChangedEmail(input: {
  to: string
  locale: Locale
  learnerUrl: string
  enrollmentId: string
  className: string
  venue: { before: string; after: string } | null
  instructor: { before: string | null; after: string | null } | null
  joiningChanged: boolean
}): MailMessage {
  const lang = input.locale
  const paragraphs = [
    translate(lang, 'email.classDetailsChanged.changed', { className: input.className }),
  ]
  if (input.venue) {
    paragraphs.push(
      translate(lang, 'email.classDetailsChanged.venueBefore', { address: input.venue.before }),
      translate(lang, 'email.classDetailsChanged.venueAfter', { address: input.venue.after }),
    )
  }
  if (input.instructor) {
    const { before, after } = input.instructor
    paragraphs.push(
      after === null
        ? translate(lang, 'email.classDetailsChanged.instructorNoName')
        : before === null
          ? translate(lang, 'email.classDetailsChanged.instructorNow', { after })
          : translate(lang, 'email.classDetailsChanged.instructor', { before, after }),
    )
  }
  if (input.joiningChanged) {
    paragraphs.push(translate(lang, 'email.classDetailsChanged.joining'))
  }
  return simpleEmail({
    to: input.to,
    locale: lang,
    title: translate(lang, 'email.classDetailsChanged.title', { className: input.className }),
    paragraphs,
    cta: {
      href: classScreen(input.learnerUrl, input.enrollmentId),
      label: translate(lang, 'email.classDetailsChanged.button'),
    },
  })
}
