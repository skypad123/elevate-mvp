/**
 * The vocabulary of organisations, shared by Teach and Support. A segment that is looked up by
 * an enum value is that value as it is stored, so ``t(`status.course.${course.status}`)`` is
 * checked against the enum.
 */
export const domainEn = {
  // A person's role on a teaching profile. Platform roles (staff) are `role.*`.
  'profileRole.owner': 'Owner',
  'profileRole.manager': 'Manager',
  'profileRole.writer': 'Writer',
  'profileRole.owner.summary': 'Everything, including payout settings and who the managers are.',
  'profileRole.manager.summary':
    'Runs the organisation with the owner: courses, prices, publishing, writers and earnings. Payout settings and managers stay with the owner.',
  'profileRole.writer.summary':
    'Creates courses and edits drafts. Cannot change prices, publish courses or put them on hold, or see earnings.',
  // A role and what it can do, with the role in bold: fill both slots with `fillSlots`.
  'profileRole.note': '{role}. {summary}',

  'status.profile.applied': 'Closed',
  'status.profile.approved': 'Open',
  'status.profile.rejected': 'Closed',
  'status.course.draft': 'Not published',
  'status.course.live': 'On sale',
  'status.course.on_hold': 'On hold',
  'status.course.archived': 'Archived',
  'status.course.replaced': 'Replaced',
  'status.payout.onboarding': 'Onboarding',
  'status.payout.active': 'Active',

  // A company
  'entityType.private_limited': 'Private limited company (Pte. Ltd.)',
  'entityType.llp': 'Limited liability partnership (LLP)',
  'company.legalName': 'Legal name',
  'company.legalForm': 'Legal form',
  'company.uen': 'UEN',
  'company.uenValue': 'UEN {uen}',

  // What an organisation shows learners
  'profileField.displayName': 'Display name',
  'profileField.headline': 'Headline',
  'profileField.bio': 'Bio',

  'stripe.account': 'Stripe account',
  'stripe.connect': 'Connect Stripe',
  'stripe.openDashboard': 'Open Stripe dashboard',

  // A course's category, by its slug in COURSE_CATEGORIES (@elevate/core)
  'category.arts-culture': 'Arts & Culture',
  'category.business': 'Business',
  'category.craft-making': 'Craft & Making',
  'category.design': 'Design',
  'category.food-drink': 'Food & Drink',
  'category.language': 'Language',
  'category.music': 'Music',
  'category.photography-film': 'Photography & Film',
  'category.technology': 'Technology',
  'category.wellness': 'Wellness',
} as const
