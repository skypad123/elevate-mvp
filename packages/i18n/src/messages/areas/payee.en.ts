/** The question asked before an organisation's Stripe account is made, in Teach: who is paid. Its company fields are labelled by `company.*`. */
export const payeeEn = {
  // The dialog
  'payee.title': 'Who gets paid?',
  'payee.description':
    'Stripe makes a different account for a person and for a company, and it cannot be changed afterwards.',
  // The label a screen reader gives the two choices
  'payee.choice': 'Who gets paid',
  'payee.individual': 'A person',
  'payee.individual.hint': 'You, under your own name. A sole proprietor chooses this too.',
  'payee.company': 'A company',
  'payee.company.hint': 'A private limited company or an LLP registered in Singapore.',
  // Under the UEN field. {example} is a sample number of the chosen legal form, such as 201912345K
  'payee.uen.hint':
    'The Unique Entity Number, as on the business profile. It looks like {example}.',
  'payee.uen.invalid': 'That is not the UEN of this kind of company. It looks like {example}.',
  'payee.legalName.hint': 'The registered name, exactly as on the business profile.',
  // Button: opens Stripe
  'payee.continue': 'Continue to Stripe',
  // An error under the UEN field
  'payee.uen.inUse':
    'Another organisation already uses this UEN. Contact Elevate Support if that is your company.',
} as const
