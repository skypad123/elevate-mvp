/** What Teach shows in place of a profile that is not open (ADR 017). */
export const applicationEn = {
  // The small line above the heading
  'application.eyebrow': 'Organisation',
  'application.title': 'This organisation is not open yet',
  'application.body':
    'Its course site is down, and it cannot have courses for now. Send its form again to open it. Nobody at Elevate reviews it first.',
  // Above the note Support wrote when it still decided who could teach
  'application.note': 'What Elevate wrote when it still reviewed teachers:',
  // Button: opens the form
  'application.open': 'Open this organisation',
  // In place of the button, for a member who is not the owner. {email} is the owner's address
  'application.ownerOnly': 'Only the organisation’s owner, {email}, can open it.',
} as const
