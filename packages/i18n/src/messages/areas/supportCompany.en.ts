/** Support's company card and legal-name check. */
export const supportCompanyEn = {
  // The Company card of an organisation that is paid as a company: the company's details as its owner gave them.
  // Its Legal name, UEN and Legal form rows use the shared `company.*` and `entityType.*` keys.
  'companyCard.title': 'Company',
  // Under the title
  'companyCard.description':
    'As its owner stated it. Elevate does not compare it with the company register.',
  // The rows below are for companies from when Support still decided (ADR 017), and only when set.
  // Label of the date on which Support checked the company
  'companyCard.checked': 'Checked',
  // The value beside that label when it is known who checked: {name} is that staff member's
  // email address. When it is not known, the date stands alone.
  'companyCard.checked.by': '{date} by {name}',
  // Label of the reason Support gave for rejecting the application
  'companyCard.rejectionReason': 'Rejection reason',
  // Label of the registry document the company uploaded (its business profile from ACRA)
  'companyCard.registryDocument': 'Business profile',

  // The Legal-name check card of an open organisation that is paid as a company: the legal name Stripe holds for
  // the company's account, beside the company on the organisation
  'nameCheck.title': 'Legal-name check',
  'nameCheck.description':
    'Compare the legal name on the company’s Stripe account with this company. Payments do not wait for it, but a recorded mismatch stops them.',
  // Badge beside the title: where the check stands
  'nameCheck.state.match': 'Names match',
  'nameCheck.state.mismatch': 'Names do not match',
  'nameCheck.state.waiting': 'Not checked',
  'nameCheck.state.notStarted': 'Not started',
  // Shown instead of the two names while the company has no Stripe account
  'nameCheck.notStarted':
    'The company has not started Stripe onboarding, so there is no Stripe name to compare yet.',

  // The two names, side by side. Caption of the box with the legal name Stripe holds
  'nameCheck.stripeName': 'On the Stripe account',
  // In that box when Stripe's API gave no name, so it has to be read in the Stripe dashboard
  'nameCheck.stripeName.notReturned': 'Stripe returned no legal name',
  // In that box when the name Stripe holds is empty
  'nameCheck.stripeName.none': 'No legal name yet',
  // Link under the Stripe name, after the account's id: opens the account in the Stripe dashboard
  'nameCheck.openInStripe': 'Open in Stripe',
  // Caption of the box with the company's legal name; its UEN is under it (`company.uenValue`)
  'nameCheck.companyName': 'The company the owner gave',

  // The field for the name as read in the Stripe dashboard, shown when Stripe's API gave none
  'nameCheck.dashboardName': 'Legal name shown in the Stripe dashboard',
  'nameCheck.dashboardName.hint':
    'Stripe’s API returned no legal name for this account. Open the account in Stripe, and type the legal name exactly as it is shown there. It is kept with the audit entry.',

  // The box that shows the last decision while it is a mismatch. Its first line, in bold, without
  // a full stop: {name} is the email address of the staff member who recorded the mismatch
  'nameCheck.mismatch.recorded': 'Recorded as a mismatch on {date}',
  'nameCheck.mismatch.recordedBy': 'Recorded as a mismatch on {date} by {name}',
  // Its second line; the note itself follows on the next line. {name} is the legal name Stripe
  // showed when the mismatch was recorded
  'nameCheck.mismatch.stripeShowed': 'Stripe showed “{name}”. The owner was sent this note:',
  // The same line when Stripe showed no legal name
  'nameCheck.mismatch.stripeShowedNothing':
    'Stripe showed “no legal name”. The owner was sent this note:',

  // The paragraph under the names: two sentences, put together by `nameCheck.sentences`.
  // First, what is recorded. {name} is the email address of the staff member who recorded the match
  'nameCheck.record.match': 'Recorded as a match on {date}.',
  'nameCheck.record.matchBy': 'Recorded as a match on {date} by {name}.',
  // While the last decision is a mismatch
  'nameCheck.record.checkAgain':
    'Check again when the owner says the Stripe account has been corrected.',
  'nameCheck.record.none': 'No check is recorded yet.',
  // Second, what that means for the company's payout account: it can be paid; Stripe does not allow
  // charges; Stripe does, but a mismatch is on record
  'nameCheck.account.active': 'The account is active, so the company’s courses can be bought.',
  'nameCheck.account.chargesOff':
    'Stripe has not enabled charges for this account, so the company cannot be paid yet.',
  'nameCheck.account.chargesOn':
    'The mismatch stops the company’s payments until a match is recorded.',
  // Joins the two: {first} is a `nameCheck.record.*` sentence, {second} a `nameCheck.account.*` one
  'nameCheck.sentences': '{first} {second}',

  // Buttons under the paragraph; each opens a dialog that records the decision
  'nameCheck.action.match': 'Names match',
  'nameCheck.action.mismatch': 'Names do not match',
  // The second button once a match has been recorded
  'nameCheck.action.noLongerMatch': 'Names no longer match',

  // The dialog that records a match
  'nameCheck.matchDialog.title': 'Record that the names match?',
  'nameCheck.matchDialog.description':
    'The check is recorded under your name. If a mismatch was on record, it no longer stops payments.',
  // Label of the company's legal name, under the Stripe account's (`stripe.account`)
  'nameCheck.matchDialog.company': 'Company',
  // Button
  'nameCheck.matchDialog.confirm': 'Record a match',

  // The dialog that records a mismatch
  'nameCheck.mismatchDialog.title': 'Record that the names do not match',
  'nameCheck.mismatchDialog.description':
    'The company cannot be paid until a match is recorded. Your note is emailed to the owner, so say what to change in Stripe.',
  // Label of the note field
  'nameCheck.mismatchDialog.note': 'What does not match (sent to the owner)',
  // Button
  'nameCheck.mismatchDialog.confirm': 'Record a mismatch',

  // Toasts once a decision is recorded: the title, then the description under it
  'nameCheck.toast.match': 'Match recorded',
  // The payout account is active now
  'nameCheck.toast.match.active': 'The company can be paid.',
  // Stripe has not enabled charges yet
  'nameCheck.toast.match.waiting': 'The company can be paid as soon as Stripe enables charges.',
  'nameCheck.toast.mismatch': 'Mismatch recorded',
  'nameCheck.toast.mismatch.emailed': 'The owner has been emailed your note.',
  // Title of the toast when the decision could not be recorded; the description is the error itself
  'nameCheck.toast.failed': 'Could not record the check',

  // Under the mismatch note. {count} is the number of characters typed so far.
  'nameCheck.mismatchDialog.note.hint':
    'At least 10 characters ({count} so far). It is emailed to the owner, so say what to change in Stripe.',
  // Beside the disabled buttons while the Stripe name has not been typed in
  'nameCheck.needName': 'Enter the name shown in Stripe first.',
  // The dialog for taking back a recorded match
  'nameCheck.noLongerDialog.title': 'Record that the names no longer match?',
  'nameCheck.noLongerDialog.description':
    'The company stops taking payments until a new match is recorded. Your note is emailed to the owner, so say what to change in Stripe.',
} as const
