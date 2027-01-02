/**
 * The vocabulary of organisations, shared by Teach and Support. A segment that is looked up by
 * an enum value is that value as it is stored, so ``t(`status.course.${course.status}`)`` is
 * checked against the enum.
 */
export const domainEn = {
  // A person's role on a teaching profile. Platform roles (staff) are `role.*`.
  'profileRole.owner': 'Owner',
  'profileRole.superadmin': 'Superadmin',
  'profileRole.admin': 'Admin',
  'profileRole.member': 'Standard member',
  // What a role can do, for the person who has it or is offered it
  'profileRole.owner.summary':
    'Everything, including bank details, the terms and who the superadmins are.',
  'profileRole.superadmin.summary':
    'Sees and runs everything with the owner. Bank details, the terms and choosing superadmins stay with the owner.',
  'profileRole.admin.summary':
    'Runs the courses and classes they are given: content, prices, publishing, refunds and sales. Creates new ones.',
  'profileRole.member.summary':
    'Edits the courses they are given, and opens the classes they teach. Sees no sales.',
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
