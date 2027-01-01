/** The form that opens an organisation, in Teach. Its field labels are `profileField.*` and `siteAddress.*`. */
export const organisationFormEn = {
  // The small line above the heading
  'organisationForm.eyebrow': 'Teach on Elevate',
  'organisationForm.title': 'Open your organisation',
  'organisationForm.intro':
    'One form for everyone, whether you teach alone or with a team. Your course site opens as soon as you send this, and you publish each course yourself when it is ready.',
  // The heading and the text when the form opens an organisation that is still closed
  'organisationForm.reopen.title': 'Open this organisation',
  // Shown instead of the form when a member who is not the owner opens it
  'organisationForm.ownerOnly.title': 'Only the owner can open this organisation',
  'organisationForm.ownerOnly.body': 'Its form is for its owner.',
  // A link above the form for someone who already has an organisation. {name} is that organisation's name
  'organisationForm.backTo': 'Back to {name}',
  // The one section of the form
  'organisationForm.public.title': 'What learners see',
  'organisationForm.public.description':
    'You can change all of it later in Settings, except the address.',
  // Under the name field
  'organisationForm.name.hint':
    'Your own name, a studio or a company. Shown on your courses and certificates.',
  // Under the headline field. The words in quotation marks are an example; Jalan Bahar is a place in Singapore
  'organisationForm.headline.hint': 'One line, e.g. “Ceramicist and studio teacher, Jalan Bahar”.',
  'organisationForm.about.hint': '50–3000 characters. Learners read this on your course pages.',
  // Under the section: the plan the organisation starts on is not chosen here
  'organisationForm.plan':
    'You start on the plan Elevate gives every new organisation. You find what it includes under Settings.',
  // Agreement wording, beside the button. "It" in "while it is listed" is the content
  'organisationForm.agreement':
    'By opening an organisation you confirm that you may act for it, and agree to the teacher agreement: the organisation owns its content; Elevate holds a non-exclusive hosting licence while it is listed.',
  // Agreement wording, under the first sentence. "Its course card" is the card of the course on the course site
  'organisationForm.agreementPreviews':
    'Elevate may show a few silent seconds of video from each of your courses on its course card, as a preview that anyone can see; you can change the preview or turn it off for each course.',
  'organisationForm.submit': 'Open my course site',
  // Toast once it is open: its title and its description
  'organisationForm.sent.title': 'Your course site is open',
  'organisationForm.sent.description': 'Build your first course next. You publish it yourself.',
  // Title of the toast when sending fails; the description is the error itself
  'organisationForm.submit.failed': 'Could not open your organisation',
} as const
