/** The form that opens a personal profile, in Teach: one person teaching under their own name. Its field labels for the display name, headline and bio are `profileField.*`. */
export const personalApplyEn = {
  // The top of the form. The small line above the heading
  'personalApply.eyebrow': 'Become a teacher',
  // The heading. "Practise" means the craft or skill the person works at
  'personalApply.title': 'Teach what you practise.',
  'personalApply.intro':
    'Tell learners who you are and what you teach. Your course site opens as soon as you send this, and you publish each course yourself when it is ready.',
  // {link} is `personalApply.companyInstead.link`, which opens the form for a company
  'personalApply.companyInstead':
    'This form is for a person teaching under their own name, a sole proprietor included. Teaching as a private limited company or an LLP? {link}.',
  'personalApply.companyInstead.link': 'Open a company profile instead',

  // Shown instead of the form when a closed profile cannot be loaded. The body is the
  // error itself, and the button is `common.tryAgain`
  'personalApply.loadFailed.title': 'Could not load your profile',

  // Section: about the person
  'personalApply.about.title': 'About you',
  // Under the display name field
  'personalApply.displayName.hint': 'Shown on your courses and certificates.',
  // Under the headline field. The words in quotation marks are an example of a headline;
  // Jalan Bahar is a place in Singapore
  'personalApply.headline.hint': 'One line, e.g. “Ceramicist and studio teacher, Jalan Bahar”.',
  // Under the bio field
  'personalApply.bio.hint': '50–3000 characters. Learners read this on your course pages.',

  // Agreement wording, beside the button. "It" in "while it is listed" is the content
  'personalApply.agreement':
    'By opening a profile you agree to the teacher agreement: you own your content; Elevate holds a non-exclusive hosting licence while it is listed.',
  // Agreement wording, under the first agreement sentence. "Its course card" is the card of the course on Explore
  'personalApply.agreementPreviews':
    'Elevate may show a few silent seconds of video from each of your courses on its course card, as a preview that anyone can see; you can change the preview or turn it off for each course.',
  // The button that sends the form
  'personalApply.submit': 'Open my course site',
  // Toast once the profile is open: its title and its description
  'personalApply.sent.title': 'Your course site is open',
  'personalApply.sent.description': 'Build your first course next. You publish it yourself.',
  // Title of the toast when sending fails; the description is the error itself
  'personalApply.submit.failed': 'Could not open your profile',
} as const
