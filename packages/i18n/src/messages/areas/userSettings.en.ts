/** A person's own settings: the page behind their name in the learner app, Teach and Support. */
export const userSettingsEn = {
  'userSettings.title': 'Your settings',
  'userSettings.description':
    'Global settings hold for every role. A role can follow them or have its own.',
  // What a screen reader calls the tabs
  'userSettings.tabs': 'Settings by role',
  // The tabs. Only the roles that the person has are shown
  // What holds for both roles unless one has its own
  'userSettings.tab.global': 'Global',
  'userSettings.tab.student': 'Student',
  'userSettings.tab.teaching': 'Teach',

  // What a screen reader calls the menu beside a tab's settings. {tab} is the tab's name
  'userSettings.sections': 'Settings in {tab}',
  // The entries of that menu, each one kind of setting
  'userSettings.section.name': 'Display name',
  'userSettings.section.picture': 'Picture',
  'userSettings.section.preferences': 'Preferences',
  'userSettings.section.signIn': 'Signing in',
  'userSettings.section.courses': 'My courses',
  'userSettings.section.sites': 'Course sites',
  'userSettings.section.organisations': 'Organisations',
  'userSettings.section.details': 'Details',
  'userSettings.section.branding': 'Picture and logo',
  'userSettings.section.site': 'Course site',
  'userSettings.section.payments': 'Payments',
  'userSettings.section.membership': 'Account',
  'userSettings.section.access': 'Your access',
  'userSettings.section.staff': 'Staff',

  // Display name: one for everywhere, and one that a role may have instead
  'userSettings.name.global': 'Global display name',
  'userSettings.name.global.description': 'Used for every role that has no name of its own.',
  'userSettings.name.student': 'Display name as a student',
  'userSettings.name.student.description':
    'Your teachers see it, and it is printed on the certificates you earn.',
  'userSettings.name.teaching': 'Display name in Teach',
  'userSettings.name.teaching.description':
    'Learners see it on the classes you teach, and your team sees it in Teach.',
  'userSettings.name.support': 'Display name in Support',
  'userSettings.name.support.description':
    'Other staff see it in Support. Your name in Teach and on course sites is separate.',
  // What a screen reader calls the two choices below
  'userSettings.name.choice': 'Which name to use',
  'userSettings.name.own': 'A different name',
  'userSettings.name.now': 'Now: {name}',
  'userSettings.name.none': 'You have no global name yet.',
  'userSettings.name.saved': 'Name saved',
  // Title of the toast when saving fails; the description is the error itself
  'userSettings.name.saveFailed': 'Could not save your name',

  // Preferences: for everywhere, and the ones that a role may have instead
  'userSettings.prefs.global': 'Global preferences',
  'userSettings.prefs.global.description':
    'How Elevate looks and which language it uses, for every role that follows it.',
  'userSettings.prefs.student': 'Preferences as a student',
  'userSettings.prefs.student.description':
    'How course sites look for you, and the language of their pages and emails.',
  'userSettings.prefs.teaching': 'Preferences in Teach',
  'userSettings.prefs.teaching.description':
    'How Teach looks for you, and the language of its pages.',
  'userSettings.prefs.support': 'Preferences in Support',
  'userSettings.prefs.support.description':
    'How Support looks for you, and the language of its pages. They hold only here.',
  // A note on the global ones when a role does not follow them
  'userSettings.prefs.student.own':
    'Course sites use the preferences you chose under Student instead.',
  'userSettings.prefs.teaching.own': 'Teach uses the preferences you chose under Teach instead.',
  'userSettings.prefs.saveFailed': 'Could not save your preferences',

  // A role's setting that follows the global one: the choice itself, and a short form of it
  'userSettings.follow': 'Same as Global',
  'userSettings.follow.short': 'Global',
  // {value} is the global setting, such as Dark or English
  'userSettings.follow.now': 'Same as Global, which is now: {value}.',

  'userSettings.picture.title': 'Your picture',
  'userSettings.picture.description':
    'Shown beside your name. A square JPG, PNG or WebP works best.',
  'userSettings.signIn.title': 'Signing in',
  // {email} is the person's address
  'userSettings.signIn.description': 'You sign in with {email}.',

  // The tab "Student"
  'userSettings.learning.title': 'Your courses here',
  'userSettings.learning.description': 'Your lessons, classes and certificates on this site.',
  'userSettings.learning.open': 'Go to My Learning',
  'userSettings.student.title': 'Where you learn',
  'userSettings.student.description':
    'Your lessons, classes and certificates are on each course site. You may be asked to sign in there.',
  'userSettings.student.open': 'Open course site',

  // The tab "Teach"
  'userSettings.teaching.title': 'Your organisations',
  'userSettings.teaching.description':
    'Each organisation has its own settings in Teach. You may be asked to sign in there.',
  'userSettings.teaching.others': 'Your other organisations',
  'userSettings.teaching.others.description': 'Each organisation has its own settings.',
  'userSettings.teaching.open': 'Open settings',
  // The same link for a screen reader. {name} is the organisation
  'userSettings.teaching.open.label': 'Open the settings of {name}',
  'userSettings.student.open.label': 'Open the course site of {name}',

  // Support's settings, which are one page with no tabs
  'userSettings.support.page.description':
    'These hold only in Support. Your settings in Teach and on course sites are separate.',
  'userSettings.support.title': 'Your access to Support',
  // {role} is Support agent or Super admin
  'userSettings.support.body': 'You work in Elevate Support as: {role}.',

  'userSettings.loadFailed': 'Could not load your roles',
} as const
