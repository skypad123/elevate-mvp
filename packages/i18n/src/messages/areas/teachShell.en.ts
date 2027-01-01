/** Teach's frame around every page: the organisation switcher, the staff banner, organisation not found. */
export const teachShellEn = {
  // The organisation switcher: a button in the sidebar (and in the header of the set-up pages) that
  // opens a menu of the user's organisations
  'switcher.label': 'Organisation',
  // What a screen reader calls the button and the menu
  'switcher.ariaLabel': 'Switch organisation',
  // Shown on the button while no organisation is open
  'switcher.placeholder': 'Your organisations…',
  // The second line of each entry. {role} is Owner, Manager or Writer.
  'switcher.detail.approved': '{role}',
  'switcher.detail.applied': '{role} · not open',
  'switcher.detail.rejected': '{role} · not open',
  // The organisation on screen, when Elevate staff have opened an organisation they do not belong to
  'switcher.detail.staff': 'As Elevate staff',
  // The last entry: opens the form for a new organisation
  'switcher.create': 'Open another organisation',

  // The count beside "Courses" in the navigation, read out by screen readers
  'teachNav.changesWaiting.one': '1 course has changes waiting for approval',
  'teachNav.changesWaiting.other': '{count} courses have changes waiting for approval',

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
  'dashboard.stat.live': 'Live courses',
  'dashboard.stat.live.hint': 'Published and on sale',
  'dashboard.stat.sales': 'Sales',
  'dashboard.stat.sales.hint': 'Paid enrolments across your courses',
  'dashboard.stat.net': 'Net earnings',
  'dashboard.stat.net.hint': 'After Stripe fees and commission · see earnings',
  'dashboard.stat.waiting': 'Changes waiting',
  'dashboard.stat.waiting.hint': 'Live courses with edits that need approval',
  // A card for the owner and managers, listing live courses with a writer's edits to approve
  'dashboard.review.title': 'Waiting for your approval',
  'dashboard.review.description':
    'A writer changed these live courses. Learners see the changes once you approve them.',
  'dashboard.review.action': 'Review changes',
  'dashboard.courses.description': 'Build a course, then publish it yourself.',
  // The same card for someone who cannot create courses (a writer)
  'dashboard.courses.description.writer':
    'Edit this organisation’s courses. Changes to a live course wait for approval.',
  'dashboard.courses.loadFailed': 'Could not load courses',
  'dashboard.courses.empty.title': 'No courses yet',
  'dashboard.courses.empty.body': 'Create a course, add lessons and content, then publish it.',
  'dashboard.courses.empty.body.writer':
    'This organisation has no courses yet. The owner or a manager creates them.',
  'dashboard.courses.open': 'Go to courses',
  'dashboard.courses.all': 'All {count} courses',
  // Badge on a course with a writer's edits waiting
  'dashboard.courses.changesWaiting': 'Changes waiting',
} as const
