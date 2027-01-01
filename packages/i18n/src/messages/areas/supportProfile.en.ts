/** Support's page for one organisation: a teaching profile. */
export const supportProfileEn = {
  // Title shown in place of the page when it could not be loaded; the error itself is under it
  'profileDetail.loadError': 'Could not load this profile',

  // Page header
  // Link back to the list of organisations
  'profileDetail.back': 'Organisations',
  // Above the profile's name, by the type of profile
  'profileDetail.eyebrow.personal': 'Personal profile',
  'profileDetail.eyebrow.corporate': 'Corporate profile',
  // {email} is the owner's email address
  'profileDetail.ownedBy': 'Owned by {email}',
  // Button: opens the profile in the Teach portal, in a new tab
  'profileDetail.openInTeach': 'Open in Teach',

  // Four figures under the header, each a label above a number or a date
  'profileDetail.stat.courses': 'Courses',
  // Under the number of courses. {count} is how many of them are live
  'profileDetail.stat.courses.live': '{count} live',
  // The number of payments the profile has received, and what that number counts
  'profileDetail.stat.sales': 'Sales',
  'profileDetail.stat.sales.hint': 'Paid enrolments',
  // An amount of money, and what has been taken off it
  'profileDetail.stat.netEarnings': 'Net earnings',
  'profileDetail.stat.netEarnings.hint': 'After Stripe fees, commission and refunds',
  // Above a date: when the profile opened
  'profileDetail.stat.applied': 'Opened',

  // The card of what learners read about the organisation. Headline and Bio use shared keys
  'profileDetail.application.title': 'About',
  // The next two rows, and the Teaching sample card, are for profiles from when Support still
  // decided who could teach (ADR 017), and only when there is something in them
  'profileDetail.application.credentials': 'Credentials',
  'profileDetail.application.reviewNote': 'Note from the review',

  // A video or a link the teacher sent to show how they teach
  'profileDetail.sample.title': 'Teaching sample',

  // The Courses card
  'profileDetail.courses.title': 'Courses',
  'profileDetail.courses.description':
    'Open a course to read all of it. Only the organisation can change or publish it.',
  'profileDetail.courses.empty': 'This profile has no courses yet.',
  // Table headers. Status uses a shared key
  'profileDetail.courses.column.course': 'Course',
  'profileDetail.courses.column.price': 'Price',
  // Above a column of numbers: how many learners have enrolled
  'profileDetail.courses.column.enrolled': 'Enrolled',
  // The Members card: the managers and writers beside the owner. {date} is a date
  'profileDetail.members.title': 'Members',
  'profileDetail.members.description':
    'Managers and writers who work on its courses. The organisation invites and removes them.',
  'profileDetail.members.empty': 'Nobody beside the owner.',
  'profileDetail.members.column.person': 'Person',
  'profileDetail.members.column.added': 'Added',
  // In the Added column, for someone who has not accepted an invitation yet
  'profileDetail.members.invited': 'Invited {date}',

  // The Owner card. Name and Email use shared keys
  'profileDetail.owner.title': 'Owner',
  'profileDetail.owner.description': 'The one person who holds this profile.',
  // Link to the owner's page in People
  'profileDetail.owner.open': 'Open this person',
  // What staff who are not super admins see in place of the owner-recovery button
  'profileDetail.owner.recoveryNote':
    'Only super admins can recover an owner who can no longer sign in.',

  // The Payout accounts card
  'profileDetail.payout.title': 'Payout accounts',
  'profileDetail.payout.description': 'The Stripe accounts this profile is paid through.',
  // In place of the accounts when there is none: for a personal profile, and for a company's
  'profileDetail.payout.none.personal':
    'None yet. The owner has not started Stripe onboarding, so the profile’s courses cannot be bought.',
  'profileDetail.payout.none.corporate':
    'None yet. The owner has not started Stripe onboarding for the company, so the profile’s courses cannot be bought.',
  // One account is a list of labels and values. Status, Stripe account and Legal name use shared
  // keys. No two labels of the list may read the same
  // Label, and its two values: whether the Stripe account is a company's or a person's
  'profileDetail.payout.kind': 'Kind',
  'profileDetail.payout.kind.company': 'Company',
  'profileDetail.payout.kind.individual': 'Individual',
  // Label: whether Stripe lets the account take payments from learners
  'profileDetail.payout.charges': 'Charges',
  // Label: whether Stripe lets the account pay its balance out to the bank
  'profileDetail.payout.payouts': 'Payouts',
  // The value of Charges and of Payouts
  'profileDetail.payout.enabled': 'Enabled',
  'profileDetail.payout.notEnabled': 'Not enabled',
  // The value of Legal name, on a company's account: Support recorded on {date} that the legal
  // name Stripe holds is the company's or is not, or has not checked it
  'profileDetail.payout.legalName.matched': 'Matched {date}',
  'profileDetail.payout.legalName.mismatch': 'Does not match, recorded {date}',
  'profileDetail.payout.legalName.notChecked': 'Not checked',
  // Label of the date the account became active: while it is active, and while it is not
  'profileDetail.payout.activeSince': 'Active since',
  'profileDetail.payout.firstActive': 'First active',

  // The Commission card
  'profileDetail.commission.title': 'Commission',
  'profileDetail.commission.description': 'Platform share of each sale after Stripe fees.',
  // Label of the profile's rate today, such as 15%
  'profileDetail.commission.current': 'Current',
  // Label of a number field, beside the Save button
  'profileDetail.commission.newRate': 'New rate (%)',
  // What staff who are not super admins see in place of the field
  'profileDetail.commission.superAdminOnly': 'Only super admins can change commission.',
  // Toast once a new rate is saved
  'profileDetail.commission.updated': 'Commission updated',

  // One line under the title: what has to happen next for this profile
  'profileDetail.next.rejected':
    'Closed. Support turned it down before organisations could open on their own; its owner can open it in Teach.',
  'profileDetail.next.noStripe':
    'Learners cannot buy its courses yet: the owner has not connected Stripe.',
  'profileDetail.next.chargesOff': 'Waiting for Stripe to enable charges on the account.',
  'profileDetail.next.nameCheck':
    'Learners cannot pay: the legal name on the Stripe account is on record as another company’s. See the legal-name check below.',
  'profileDetail.commission.invalid': 'Enter a rate from 0 to 50%.',
  // {rate} and {current} are percentages such as 15%
  'profileDetail.commission.confirm.title': 'Change the commission to {rate}?',
  'profileDetail.commission.confirm.description':
    'It is {current} now. Sales from now on use the new rate; earlier sales keep theirs.',
  'profileDetail.commission.confirm': 'Change commission',
} as const
