/** Support's list of the organisations that teach on Elevate: the teaching profiles, each one person's or one company's. */
export const supportProfilesEn = {
  // Page header
  'profiles.eyebrow': 'Organisations',
  'profiles.title': 'Teaching organisations',
  'profiles.description':
    'Everyone who teaches on Elevate, a person or a company, with their course site, courses and payments. They open and publish on their own.',

  // Tabs that filter the list: every organisation, the companies, the people
  'profiles.tab.all': 'All',
  'profiles.tab.companies': 'Companies',
  'profiles.tab.people': 'People',

  // The search box: its placeholder, and what a screen reader calls it
  'profiles.search.placeholder': 'Search name, owner, UEN or legal name',
  'profiles.search.label': 'Search organisations',

  // Shown in place of the table. Title when the list could not be loaded; the error itself is shown under it
  'profiles.loadError': 'Could not load organisations',
  // Title when there is nothing to list, and the line under it: after a search, and without one
  'profiles.empty.title': 'No organisations here',
  'profiles.empty.search': 'No organisation matches that search.',
  'profiles.empty.list': 'This list is empty for now.',
  // Button under the table: shows the next rows
  'profiles.loadMore': 'Load more',

  // Table headers. Owner and Commission use shared keys
  'profiles.column.profile': 'Organisation',
  // The address of its course site
  'profiles.column.site': 'Course site',
  'profiles.column.courses': 'Live courses',
  // Under that header: {live} of its {total} courses are live
  'profiles.courses': '{live} of {total}',
  // How many times learners have enrolled, over all its courses
  'profiles.column.enrolled': 'Enrolments',
  // How many managers and writers it has beside its owner
  'profiles.column.members': 'Members',
  // Whether learners can pay it yet
  'profiles.column.payments': 'Payments',
  // Above a column of dates: when it opened
  'profiles.column.opened': 'Opened',

  // Badges in the Payments column: it can take payments, or cannot yet
  'profiles.payable.yes': 'Can be paid',
  'profiles.payable.no': 'Not yet',
} as const
