/** What Teach shows in place of a profile that is not open (ADR 017). */
export const applicationEn = {
  // The small line above the heading: a person's profile, and a company's
  'application.eyebrow.personal': 'Teaching profile',
  'application.eyebrow.company': 'Company profile',
  'application.title': 'This profile is not open yet',
  'application.body':
    'Its course site is down, and it cannot have courses for now. Send its form again to open it. Nobody at Elevate reviews it first.',
  // Above the note Support wrote when it still decided who could teach
  'application.note': 'What Elevate wrote when it still reviewed teachers:',
  // Button: opens the form
  'application.open': 'Open this profile',
  // In place of the button, for a member who is not the owner. {email} is the owner's address
  'application.ownerOnly': 'Only the profile’s owner, {email}, can open it.',
} as const
