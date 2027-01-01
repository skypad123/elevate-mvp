/** The form that opens a company profile, in Teach. */
export const companyApplyEn = {
  // Shown instead of the form when a member who is not the owner opens it
  'companyApply.ownerOnly.title': 'Only the owner can open this profile',
  'companyApply.ownerOnly.body': 'The form of this company profile is for its owner.',

  // The top of the form. The small line above the heading
  'companyApply.eyebrow': 'Teach as a company',
  'companyApply.title': 'A profile for your company.',
  'companyApply.intro':
    'For a private limited company or a limited liability partnership registered in Singapore. Courses are sold under the company’s name and paid to the company’s own Stripe account. The course site opens as soon as you send this, and you publish each course yourself.',
  // {link} is `companyApply.personalInstead.link`, which opens the form for a person
  'companyApply.personalInstead': 'Teaching under your own name, or as a sole proprietor? {link}.',
  'companyApply.personalInstead.link': 'Open a personal profile instead',

  // Section: the company. Its field labels are `company.legalForm`, `company.uen` and
  // `company.legalName`; the legal forms to choose from are `entityType.*`.
  'companyApply.company.title': 'The company',
  // Under the UEN field. {example} is a sample number of the chosen legal form, such as 201912345K
  'companyApply.uen.hint':
    'The Unique Entity Number, as on the business profile. It looks like {example}.',
  // The error under the UEN field when the number does not have the format of the chosen legal form
  'companyApply.uen.invalid':
    'That is not the UEN of this kind of company. It looks like {example}.',
  // Under the legal name field
  'companyApply.legalName.hint': 'The registered name, exactly as on the business profile.',

  // Section: what learners see. The label of the headline field is `profileField.headline`.
  'companyApply.public.title': 'How learners see it',
  // Field label: the name the company teaches under
  'companyApply.publicName': 'Public name',
  'companyApply.publicName.hint': 'Shown on courses and certificates. It can be the trading name.',
  // Under the headline field. The words in quotation marks are an example of a headline
  'companyApply.headline.hint': 'One line, e.g. “Studio ceramics classes by working potters”.',
  // Field label: a longer text about the company
  'companyApply.about': 'About',
  'companyApply.about.hint': '50–3000 characters. Learners read this on the course pages.',

  // Agreement wording, beside the button. "It" in "while it is listed" is the content
  'companyApply.agreement':
    'By opening a profile you confirm that you may act for this company, and agree to the teacher agreement: the company owns its content; Elevate holds a non-exclusive hosting licence while it is listed.',
  // Agreement wording, under the first agreement sentence. "Its course card" is the card of the course on Explore
  'companyApply.agreementPreviews':
    "Elevate may show a few silent seconds of video from each of the company's courses on its course card, as a preview that anyone can see; you can change the preview or turn it off for each course.",
  // The button that sends the form
  'companyApply.submit': 'Open the course site',
  // Toast once the profile is open: its title and its description
  'companyApply.sent.title': 'The course site is open',
  'companyApply.sent.description': 'Build the first course next. You publish it yourself.',
  // Title of the toast when sending fails; the description is the error itself
  'companyApply.submit.failed': 'Could not open the profile',

  // A link above the form for someone who already has a profile. {name} is that profile's name.
  'companyApply.backTo': 'Back to {name}',
} as const
