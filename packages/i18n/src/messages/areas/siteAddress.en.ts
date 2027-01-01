/** The address of a profile's course site: asked for in Teach, settled in Support (ADR 016). */
export const siteAddressEn = {
  'siteAddress.label': 'Course site address',
  // Under the box, once what is typed can be an address. {address} is the whole address, like
  // "fern-tan.learn.example.com"
  'siteAddress.hint.address': 'Learners will find these courses at {address}.',
  'siteAddress.hint.rules': 'Small letters, numbers and hyphens, like fern-tan.',

  // What is wrong with a typed address, by `SiteSlugProblem`
  'siteAddress.problem.too_short': 'Use at least 3 characters.',
  'siteAddress.problem.too_long': 'Use at most 40 characters.',
  'siteAddress.problem.characters':
    'Use small letters, numbers and single hyphens, with no hyphen at either end.',
  'siteAddress.problem.reserved': 'Elevate keeps this name for itself. Choose another one.',
  'siteAddress.taken': 'Another organisation already has that address. Choose another one.',
  // The name of the organisation has no letters an address can use, so one has to be typed
  'siteAddress.needed': 'Choose an address for the course site.',

  // The card in Teach's settings and on Support's organisation page
  'siteAddress.card.title': 'Course site',
  'siteAddress.card.description':
    "Learners see this organisation's live courses here, and no others.",
  'siteAddress.copy': 'Copy address',
  'siteAddress.copied': 'Address copied',
  'siteAddress.copyFailed': 'Could not copy the address',
  'siteAddress.open': 'Open the site',
  // Teach only: who can change it
  'siteAddress.changeNote':
    'Need a different address? Contact Elevate Support. Links to the old one stop working.',

  // Support, for a closed organisation
  'siteAddress.support.none': 'No site while the organisation is closed.',
  'siteAddress.support.change': 'Change address',
  'siteAddress.support.change.title': 'Change the course site address',
  'siteAddress.support.change.warning':
    'The old address stops working at once. Links already emailed, printed or shared will not open, and learners sign in again at the new one. Their courses and progress stay.',
  'siteAddress.support.change.done': 'Address changed',
} as const
