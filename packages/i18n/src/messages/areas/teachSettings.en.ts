/** Teach's Settings page: the organisation form, the picture, the member's own role, the account card. */
export const teachSettingsEn = {
  // The page's own title and the line under it. {name} is the organisation
  'organisationSettings.title': 'Organisation settings',
  'organisationSettings.description':
    'These belong to the organisation {name}. Your own settings open from your name.',
  // The entries of the page's menu, each one kind of setting
  'organisationSettings.section.details': 'Details',
  'organisationSettings.section.branding': 'Picture and logo',
  'organisationSettings.section.site': 'Course site',
  'organisationSettings.section.plan': 'Plan',
  'organisationSettings.section.payments': 'Payments',
  'organisationSettings.section.membership': 'Account',

  // The profile form. Its field labels are `profileField.*`.
  // Button
  'settings.teach.save': 'Save changes',
  // Toast once the form is saved
  'settings.teach.saved': 'Organisation saved',
  // Title of the toast when saving fails; the description is the error itself
  'settings.teach.saveFailed': 'Could not save',

  // The organisation picture card
  'settings.teach.details': 'Organisation details',
  'settings.teach.picture': 'Organisation picture',
  'settings.teach.picture.description':
    'Shown beside your name on course pages. A square JPG, PNG or WebP works best.',
  // Button
  'settings.teach.picture.remove': 'Remove picture',
  // The label above the uploader: when the organisation has no picture, and when it has one
  'settings.teach.picture.upload': 'Upload a picture',
  'settings.teach.picture.replace': 'Replace picture',
  // Toasts
  'settings.teach.picture.saved': 'Picture saved',
  'settings.teach.picture.removed': 'Picture removed',
  // Title of the toast when saving the picture fails; the description is the error itself
  'settings.teach.picture.saveFailed': 'Could not save picture',

  // The card a manager or writer sees: their role, and the way to leave the organisation
  // Card title. {role} is the name of the role: Manager or Writer
  'membership.yourRole': 'Your role: {role}',
  // Button: opens the dialog below
  'membership.leave': 'Leave this organisation',
  // The dialog. {name} is the organisation's display name
  'membership.leave.title': 'Leave {name}?',
  'membership.leave.description':
    'You lose access to this organisation and its courses at once. What you wrote stays with the organisation. To come back you need a new invitation.',
  // Its buttons: close the dialog and stay a member, or leave
  'membership.leave.stay': 'Stay',
  'membership.leave.confirm': 'Leave',
  // Toast after leaving. {name} is the organisation's display name
  'membership.leave.done': 'You left {name}',
  // Title of the toast when leaving fails; the description is the error itself
  'membership.leave.failed': 'Could not leave',

  // In the Account card: the label beside the email address of the organisation's owner
  'account.owner': 'Owner',

  // Above the organisation form, for someone who can read it but not change it (a writer, staff)
  'settings.teach.readOnly':
    'Only the owner or a manager can change what learners see about this organisation.',

  // ── The class-sales card, for the owner ──
  // Card title
  'classSales.title': 'Class sales',
  // The badge beside the title, one per state
  'classSales.badge.off': 'Not selling',
  'classSales.badge.switching': 'Finishing set-up',
  'classSales.badge.on': 'Selling classes',
  'classSales.badge.leaving': 'Stopping',
  'classSales.loadFailed': 'Could not load class sales.',

  // While the Stripe account is being switched to payouts made by Elevate
  'classSales.switching':
    'Elevate is switching your Stripe account to payouts made by Elevate. This takes a few minutes. Your classes go on sale when it is done.',

  // Starting. Button, then the dialog it opens. {date} is when the owner started
  'classSales.description':
    'Sell seats in your scheduled classes. Selling them moves all your payouts to Elevate’s timing.',
  'classSales.notPayable':
    'Finish setting up payouts with Stripe before you start selling classes.',
  'classSales.leftBefore': 'You stopped selling classes. You can start again.',
  'classSales.start': 'Start selling classes',
  'classSales.start.title': 'Start selling classes?',
  'classSales.start.description':
    'From now on Elevate pays your Stripe balance to your bank once a day, for every sale, self-paced courses included, and holds class money until 7 days after each class. The organisation terms set out the rest.',
  'classSales.start.done': 'You can now sell classes',
  'classSales.start.switching': 'Finishing set-up.',
  'classSales.start.failed': 'Could not start selling classes',
  'classSales.started':
    'You started selling classes on {date}. Your published classes can be sold, and Elevate pays you once a day.',
  // Leaving. Button, then the dialog it opens
  'classSales.leave': 'Stop selling classes',
  'classSales.leave.title': 'Stop selling classes?',
  'classSales.leave.description':
    'From now on none of your classes is on sale. Seats already sold are not affected: those classes run, and their money is held and paid as the terms say. Thirty days from now, or later if money from a class is still held then, Elevate pays you what is due and hands your payouts back to Stripe’s own schedule.',
  // The dialog's buttons: close it and keep selling, or stop
  'classSales.leave.keep': 'Keep selling',
  'classSales.leave.confirm': 'Stop selling classes',
  // Toast once notice is given
  'classSales.leave.done': 'You have stopped selling classes',
  // Title of the toast when giving notice fails; the description is the error itself
  'classSales.leave.failed': 'Could not stop selling classes',
  // The notice state. {requested} is when notice was given; {leaveOn} is 30 days later
  'classSales.leaving':
    'You stopped selling classes on {requested}. None of your classes is on sale. On {leaveOn}, or later if money from a class is still held then, Elevate pays you what is due and hands your payouts back to Stripe’s own schedule. We email you when that is done.',
} as const
