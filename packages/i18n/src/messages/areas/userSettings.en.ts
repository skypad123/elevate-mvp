/** A person's own settings: the page behind their name in the learner app, Teach and Support. */
export const userSettingsEn = {
  'userSettings.title': 'Your settings',
  'userSettings.description': 'For you, and for each role you have on Elevate.',
  // What a screen reader calls the tabs
  'userSettings.tabs': 'Settings by role',
  // The tabs. Only the roles that the person has are shown
  'userSettings.tab.you': 'You',
  'userSettings.tab.student': 'Student',
  'userSettings.tab.teaching': 'Teaching',
  'userSettings.tab.support': 'Support staff',

  // The tab "You"
  'userSettings.name.title': 'Your name',
  'userSettings.name.description':
    'The people you work with see it, and it is printed on certificates you earn.',
  'userSettings.name.saved': 'Name saved',
  // Title of the toast when saving fails; the description is the error itself
  'userSettings.name.saveFailed': 'Could not save your name',
  'userSettings.picture.title': 'Your picture',
  'userSettings.picture.description':
    'Shown beside your name. A square JPG, PNG or WebP works best.',
  'userSettings.signIn.title': 'Signing in',
  // {email} is the person's address
  'userSettings.signIn.description': 'You sign in with {email}.',

  // The tab "Student"
  'userSettings.certificate.title': 'Name on your certificates',
  // {name} is the person's name
  'userSettings.certificate.body': 'Certificates you earn are printed with the name {name}.',
  'userSettings.certificate.none': 'You have no name yet. Add one before you earn a certificate.',
  'userSettings.certificate.change': 'Change your name',
  'userSettings.learning.title': 'Your courses here',
  'userSettings.learning.description': 'Your lessons, classes and certificates on this site.',
  'userSettings.learning.open': 'Go to My Learning',
  'userSettings.student.title': 'Where you learn',
  'userSettings.student.description':
    'Your lessons, classes and certificates are on each course site. You may be asked to sign in there.',
  'userSettings.student.open': 'Open course site',

  // The tab "Teaching"
  'userSettings.teaching.title': 'Your organisations',
  'userSettings.teaching.description':
    'Each organisation has its own settings in Teach. You may be asked to sign in there.',
  'userSettings.teaching.others': 'Your other organisations',
  'userSettings.teaching.others.description': 'Each organisation has its own settings.',
  'userSettings.teaching.open': 'Open settings',
  // The same link for a screen reader. {name} is the organisation
  'userSettings.teaching.open.label': 'Open the settings of {name}',
  'userSettings.student.open.label': 'Open the course site of {name}',

  // The tab "Support staff"
  'userSettings.support.title': 'Your access to Support',
  // {role} is Support agent or Super admin
  'userSettings.support.body': 'You work in Elevate Support as: {role}.',
  'userSettings.support.description':
    'Support keeps its staff settings in its own portal. You may be asked to sign in there.',
  'userSettings.support.open': 'Open Support settings',

  'userSettings.loadFailed': 'Could not load your roles',
} as const
