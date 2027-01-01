/** Navigation, preferences and the learner's own name. The page that holds them is `userSettings`. */
export const chromeEn = {
  // Portal and tab navigation
  'nav.dashboard': 'Dashboard',
  'nav.courses': 'Courses',
  'nav.earnings': 'Earnings',
  // Under the person's name at the foot of every menu: the two lead to their own settings
  'nav.settings': 'Settings',
  'nav.people': 'People',
  'nav.transactions': 'Transactions',
  'nav.insights': 'Insights',
  'nav.auditLog': 'Audit log',
  'nav.myLearning': 'My Learning',
  'nav.signIn': 'Sign in',
  'nav.signOut': 'Sign out',
  'nav.members': 'Members',
  'nav.profiles': 'Organisations',
  'nav.classes': 'Classes',
  'nav.payouts': 'Payouts',
  // Support, for someone who is signed in but is not staff
  'staffOnly.title': 'Staff only',
  'staffOnly.body': '{email} does not have Support access.',
  'staffOnly.body.noEmail': 'This account does not have Support access.',

  // Preferences (shared by all three portals)
  'prefs.title': 'Preferences',
  'prefs.description': 'How Elevate looks and which language it uses on this device.',
  'prefs.appearance': 'Appearance',
  'prefs.appearance.description': 'System follows your device setting.',
  'prefs.theme.system': 'System',
  'prefs.theme.light': 'Light',
  'prefs.theme.dark': 'Dark',
  'prefs.language': 'Language',
  'prefs.language.description':
    'Applies to every screen of the learner app, and to the translated pages of Teach and Support.',
  'prefs.language.system': 'Follow device',

  // Settings pages
  'settings.teach.description': 'What learners see on your course pages.',
  'account.title': 'Account',
  'account.commission': 'Commission',
  'account.approved': 'Opened',
  'role.superAdmin': 'Super admin',
  'role.supportAgent': 'Support agent',

  // The learner app's settings, on the tab "You"
  'profile.displayName': 'Display name',
  'profile.displayName.hint': 'This is the name printed on your certificates.',
  'profile.name.placeholder': 'Your name',
  'profile.save': 'Save',
  'profile.saved': 'Saved',
} as const
