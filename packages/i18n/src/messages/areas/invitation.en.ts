/** The page an invitation link opens. */
export const invitationEn = {
  // The link does not lead to an invitation
  'invitation.notFound.title': 'Invitation not found',
  'invitation.notFound.body':
    'This link is not a valid invitation. Check that the whole link was copied from the email.',

  // Shown once the invitation was accepted from an address other than the one it was sent to.
  // {profile} is the name of the organisation.
  'invitation.almostThere.title': 'Almost there',
  'invitation.almostThere.body':
    'You accepted the invitation to {profile} from a different address from the one it was sent to. The owner has been asked to confirm that it is you. You will get an email when they do.',

  // An invitation that cannot be used any more: a title and the reason, by what happened to it
  'invitation.closed.expired.title': 'This invitation has expired',
  'invitation.closed.expired.body':
    'Invitations work for 7 days. Ask whoever invited you to send a new one.',
  'invitation.closed.revoked.title': 'This invitation is no longer valid',
  'invitation.closed.revoked.body':
    'It was withdrawn, or replaced by a newer one. Check your inbox for a later email, or ask for a new invitation.',
  'invitation.closed.accepted.title': 'This invitation was already used',
  'invitation.closed.accepted.body':
    'If it was you, the organisation is in Elevate Teach under your account.',
  'invitation.closed.awaiting_confirmation.title': 'Waiting for the owner',
  'invitation.closed.awaiting_confirmation.body':
    'This invitation was used from a different address from the one it was sent to. The organisation’s owner has been asked to confirm.',
  // Button under it, for a reader who is signed in
  'invitation.goToTeach': 'Go to Elevate Teach',

  // An invitation that can be accepted
  // Badge above the heading
  'invitation.badge': 'Invitation',
  // The heading, by the role offered. {profile} is the name of the organisation.
  'invitation.join.superadmin': 'Join {profile} as a superadmin',
  'invitation.join.admin': 'Join {profile} as an admin',
  'invitation.join.member': 'Join {profile} as a standard member',
  // Under the heading. {name} is whoever sent the invitation; "its" is the organisation's
  'invitation.invitedBy': '{name} invited you to work on its courses on Elevate.',
  // The same, when the account that sent the invitation no longer exists
  'invitation.invitedBy.someone': 'You were invited to work on its courses on Elevate.',
  // Button for a reader who is signed in. {email} is the address they are signed in with.
  'invitation.accept': 'Accept as {email}',
  // Under that button. {signOut} is a button inside the sentence; its text is nav.signOut.
  'invitation.notYou': 'Not you? {signOut} and sign in with the address you want to use.',
  // Button for a reader who is not signed in
  'invitation.signInToAccept': 'Sign in to accept',
  'invitation.newHere':
    'New to Elevate? Signing in with your email creates your account. There is no password to choose.',
  // The last line of the card. {date} is the day the invitation stops working.
  'invitation.expires': 'This invitation expires on {date}.',

  // Toast after accepting. {profile} is the organisation's name.
  'invitation.toast.joined.superadmin': 'You joined {profile} as a superadmin',
  'invitation.toast.joined.admin': 'You joined {profile} as an admin',
  'invitation.toast.joined.member': 'You joined {profile} as a standard member',
  // The toast's second line, for a standard member
  'invitation.toast.joined.member.note':
    'You can edit the drafts of your courses. Whoever runs a course publishes it.',
} as const
