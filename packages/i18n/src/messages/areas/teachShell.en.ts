/** Teach's frame around every page: the organisation switcher, the staff banner, organisation not found. */
export const teachShellEn = {
  // The organisation switcher: a button in the sidebar (and in the header of the set-up pages) that
  // opens a menu of the user's organisations
  'switcher.label': 'Organisation',
  // What a screen reader calls the button and the menu
  'switcher.ariaLabel': 'Switch organisation',
  // Shown on the button while no organisation is open
  'switcher.placeholder': 'Your organisations…',
  // The second line of each entry. {role} is the name of the role, such as Admin.
  'switcher.detail.approved': '{role}',
  'switcher.detail.applied': '{role} · not open',
  'switcher.detail.rejected': '{role} · not open',
  // The organisation on screen, when Elevate staff have opened an organisation they do not belong to
  'switcher.detail.staff': 'As Elevate staff',
  // The last entry: opens the form for a new organisation
  'switcher.create': 'Open another organisation',

  // The banner Elevate staff see above every page of an organisation that is not theirs
  // In bold, and followed by the body in the same paragraph
  'staffBanner.title': 'You are acting as Elevate staff.',
  // {name} is the organisation's display name
  'staffBanner.body':
    'This is {name}, not your own organisation. You can fix content and read its pages; prices, publishing and payouts stay with its people. Every change you make is recorded under your name.',
  // Joins the two: {first} is the title, {second} the body
  'staffBanner.sentences': '{first} {second}',

  // Shown instead of the page when the organisation in the address does not exist or is not the user's
  'profileNotFound.title': 'Organisation not found',
  'profileNotFound.body': 'This organisation does not exist, or your account is not part of it.',
  // Button: opens the organisation the user last used, or the application form if they have none
  'profileNotFound.action': 'Go to your organisations',

  // The page for someone signed in who is in no organisation yet
  'start.eyebrow': 'Elevate Teach',
  'start.title': 'Teach on Elevate',
  // Shown instead of the title's description right after the person left their last organisation
  'start.left': 'You left {name}. You are not in any organisation now.',
  'start.description':
    'You are not in any organisation yet. Open one of your own, or join an organisation you were invited to.',
  'start.open.title': 'Open an organisation',
  'start.open.body':
    'For one person or for a whole team. It gets its own course site, and you can invite people to work on the courses with you.',
  'start.open.action': 'Open an organisation',
  'start.invited.title': 'Invited to an organisation?',
  'start.invited.body':
    'Open the link in the invitation email. If you accepted it from another address, the organisation’s owner has to confirm first; you will get an email when they do.',

  // The dashboard of an organisation. {name} is the organisation's display name.
  'dashboard.welcome': 'Welcome, {name}',
  'dashboard.stat.live': 'Courses on sale',
  'dashboard.stat.live.hint': 'Taking new learners',
  'dashboard.stat.sales': 'Sales',
  'dashboard.stat.sales.hint': 'Paid enrolments across your courses',
  'dashboard.stat.net': 'Net earnings',
  'dashboard.stat.net.hint': 'After Stripe fees and commission · see earnings',
  'dashboard.stat.drafts': 'Drafts',
  'dashboard.stat.drafts.hint': 'Courses you can edit now',
  'dashboard.courses.description': 'Build a course, then publish it yourself.',
  // The same card for someone who cannot create courses (a standard member)
  'dashboard.courses.description.member':
    'Edit the drafts of your courses. Whoever runs a course publishes it.',
  'dashboard.courses.loadFailed': 'Could not load courses',
  'dashboard.courses.empty.title': 'No courses yet',
  'dashboard.courses.empty.body': 'Create a course, add lessons and content, then publish it.',
  // Instead of the two above, for someone who was given no course. {name} is the owner's name.
  'dashboard.courses.nothing.title': 'Nothing is assigned to you yet',
  'dashboard.courses.nothing.site': 'View the course site',
  'dashboard.courses.nothing.body.admin':
    '{name}, the owner, chooses which courses and classes you run. You can also start a course of your own, and it is yours to run from then on.',
  'dashboard.courses.nothing.body.member':
    '{name}, the owner, chooses which courses you work on. They show here as soon as that is done.',
  'dashboard.courses.open': 'Go to courses',
  'dashboard.courses.all': 'All {count} courses',
} as const
