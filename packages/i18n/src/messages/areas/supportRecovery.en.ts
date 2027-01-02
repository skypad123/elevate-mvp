/** Support's owner recovery. */
export const supportRecoveryEn = {
  // Owner recovery, for an owner who can no longer sign in; only a super admin sees it.
  // The two buttons under the Owner card that open it
  'recovery.open.email': 'Change the owner’s email',
  'recovery.open.owner': 'Name a new owner',

  // One way: the owner stays and gets a new sign-in address. The dialog's title
  'recovery.email.title': 'Change the owner’s email address',
  // {email} is the address the owner has now, shown in bold
  'recovery.email.description':
    'For an owner who can no longer sign in as {email}. Be sure who is asking: whoever reads the new address gets the organisation, its courses and its earnings.',
  'recovery.email.newEmail': 'New email address',
  'recovery.email.newEmail.hint': 'It must not belong to another Elevate account.',
  // Under the field: what changing the address does
  'recovery.email.effects':
    'The owner is signed out everywhere and signs in with the new address from now on. Both addresses are emailed. The change is recorded in the audit log under your name.',
  // Button
  'recovery.email.confirm': 'Change address',

  // The other way: another person becomes the owner. The dialog's title
  'recovery.owner.title': 'Name a new owner',
  // {email} is the present owner's address, shown in bold; {company} is the organisation's name
  'recovery.owner.description':
    'For an organisation whose owner, {email}, has left or cannot sign in. The owner of {company}, or an officer of the company behind it, must authorise the change in writing.',
  // Label of the search field, and of the person once one is chosen
  'recovery.owner.newOwner': 'New owner',
  'recovery.owner.newOwner.hint':
    'Search by email or name. The new owner needs an Elevate account: ask them to sign in to Teach once.',
  // Under the search field while the search runs
  'recovery.owner.searching': 'Searching…',
  // {search} is what was typed into the search field
  'recovery.owner.noMatch': 'No other account matches “{search}”.',
  // Badge on a person in the results who is already in this organisation
  'recovery.owner.superadminHere': 'Superadmin here',
  'recovery.owner.adminHere': 'Admin here',
  'recovery.owner.memberHere': 'Standard member here',
  // Button beside the chosen person: goes back to the search
  'recovery.owner.newOwner.change': 'Change',
  // The upload of the written authorisation
  'recovery.owner.authorisation': 'Written authorisation (PDF)',
  'recovery.owner.authorisation.hint':
    'A signed letter that names the new owner: from the present owner, or from a director or partner when a company is behind the organisation. It is kept with the audit entry.',
  // Checkbox. {email} is the present owner's address
  'recovery.owner.removePrevious': 'Remove {email} from the organisation',
  // "They" is the present owner
  'recovery.owner.removePrevious.hint':
    'Left unticked, they stay in the organisation as a superadmin. Either way they are signed out.',
  // Under the form: what changing the owner does
  'recovery.owner.effects':
    'Both people are emailed. The change is recorded in the audit log under your name.',
  // Button
  'recovery.owner.confirm': 'Change owner',

  // Toasts. The title after a new address, and after a new owner
  'recovery.toast.emailChanged': 'Owner’s email changed',
  'recovery.toast.ownerChanged': 'Owner changed',
  // The description under either title
  'recovery.toast.emailed': 'Both addresses have been emailed.',
  // Title of the toast when a recovery fails; the description is the error itself
  'recovery.toast.failed': 'Recovery failed',
} as const
