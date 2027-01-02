/** Stripe on Teach: the Stripe card, the toasts of its buttons, the pages Stripe sends the owner back to. */
export const paymentsEn = {
  // The Payments card, on the dashboard and on Settings
  'payments.title': 'Payments',
  // Under the title, by the state of the Stripe account: learners can pay; Stripe's side is done
  // but Support recorded that the legal name on the account is another company's; not connected, or not finished
  'payments.description.enabled':
    'Learners can pay you. Payouts land in your bank on Stripe’s schedule.',
  // The same, once the organisation has started selling classes and Elevate times its payouts
  'payments.description.held':
    'Learners can pay you. Elevate pays your Stripe balance to your bank once a day, and holds class money until 7 days after each class.',
  'payments.description.nameCheck':
    'The Stripe account is connected, but learners cannot pay: its legal name is not this company’s.',
  'payments.description.connect':
    'Connect a Stripe account so learners can pay you. Takes about five minutes.',
  // Badges: the same states, and "connected but onboarding not finished"
  'payments.badge.enabled': 'Payments enabled',
  'payments.badge.nameCheck': 'Names do not match',
  'payments.badge.onboarding': 'Onboarding incomplete',
  'payments.badge.notConnected': 'Not connected',
  // Shown while that mismatch is on record
  'payments.nameCheck.note':
    'Elevate compared the legal name on the Stripe account with the company you gave us, and they differ. The owner has an email that says what to change in Stripe.',
  // What someone who is not the owner sees in place of the buttons
  'payments.ownerOnly': 'Only the organisation’s owner can connect Stripe or open its dashboard.',
  // Button: goes back to Stripe's onboarding form, which was started but not finished
  'payments.finishOnboarding': 'Finish Stripe onboarding',
  // {rate} is a percentage, such as 15%
  'payments.commission': 'Commission on your courses: {rate}',
  'payments.verifying': 'Stripe is verifying your details.',

  // Toast when a Stripe button needs a fresh sign-in; the user is then taken to the sign-in page
  'payments.reauth.title': 'Sign in again to continue',
  'payments.reauth.description': 'Managing payouts needs a sign-in from the last 24 hours.',

  // The page Stripe sends the owner back to after onboarding
  // Beside a spinner
  'payments.return.checking': 'Checking your Stripe account…',
  // Toasts, a title and a description each: learners can pay now
  'payments.return.connected.title': 'Stripe connected',
  'payments.return.connected.description': 'Learners can now pay for your courses.',
  // A company: Stripe's side is done, but a mismatch of the legal name is on record
  'payments.return.nameCheck.title': 'Stripe is set up',
  'payments.return.nameCheck.description':
    'Learners still cannot pay: Elevate has it on record that the legal name on the account is not this company’s. The owner has an email about it.',
  // Stripe wants more from the owner
  'payments.return.incomplete.title': 'Almost there',
  'payments.return.incomplete.description':
    'Stripe still needs a few details before payments are enabled.',
  // Title of the toast when the account could not be read; the description is the error itself
  'payments.return.failed': 'Could not check Stripe status',

  // The page Stripe sends the owner to when an onboarding link has expired. Beside a spinner
  'payments.refresh.redirecting': 'Taking you back to Stripe…',
} as const
