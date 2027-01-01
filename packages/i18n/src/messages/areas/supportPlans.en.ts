/** Support's pages for subscription plans, and the plan card of an organisation (ADR 018). The words shared with Teach are in `plan`. */
export const supportPlansEn = {
  'nav.plans': 'Plans',
  'plans.title': 'Subscription plans',
  'plans.description':
    'What organisations can be on: its price, seats and storage. Nobody is charged for a plan yet.',
  'plans.new': 'New plan',
  'plans.loadError': 'Could not load the plans',
  'plans.superAdminOnly': 'Only super admins can change plans.',
  // The tabs above the list
  'plans.tab.all': 'All',
  'plans.tab.global': 'For everyone',
  'plans.tab.custom': 'Custom',
  'plans.empty.title': 'No plans here',
  'plans.empty.custom':
    'A custom plan is for one organisation. Make one with New plan, or from the organisation’s page.',
  'plans.column.plan': 'Plan',
  'plans.column.monthly': 'Monthly',
  'plans.column.yearly': 'Yearly',
  'plans.column.organisations': 'Organisations',
  // In place of a price nobody has set
  'plans.notSet': 'Not set',
  // Badge on the plan new organisations start on
  'plans.default': 'New organisations start here',
  // Under the name of a custom plan. {name} is an organisation
  'plans.onlyFor': 'Only for {name}',
  // Under the status. {date} is a date and a time in Singapore
  'plans.when.scheduled': 'Publishes {date}',
  'plans.when.published': 'Since {date}',
  'plans.when.ending': 'Ends {date}',
  'plans.when.discontinued': 'Ended {date}',

  // One plan's page
  'planDetail.back': 'Plans',
  'planDetail.eyebrow': 'Subscription plan',
  'planDetail.terms': 'What it gives',
  'planDetail.who': 'Who can choose it',
  'planDetail.who.all': 'Every organisation',
  'planDetail.edit': 'Edit',
  'planDetail.publish': 'Publish',
  'planDetail.reschedule': 'Change the time',
  'planDetail.withdraw': 'Back to draft',
  'planDetail.discontinue': 'Discontinue',
  'planDetail.keep': 'Keep it',
  'planDetail.republish': 'Publish again',
  'planDetail.makeDefault': 'Start new organisations on it',
  'planDetail.delete': 'Delete draft',
  // Why the plan new organisations start on has no Discontinue button
  'planDetail.defaultNote':
    'New organisations start on this plan, so it cannot be discontinued. Choose another plan for them first.',
  // The organisations on it
  'planDetail.organisations.title': 'Organisations on this plan',
  'planDetail.organisations.empty': 'No organisation is on it.',
  'planDetail.organisations.since': 'On it since',
  // Badge beside a number that is above the plan's limit
  'planDetail.over': 'Over',
  // The history of the plan, from the audit log
  'planDetail.history.title': 'Changes',
  // {name} is a staff member's address; {date} a date and time
  'planDetail.history.by': '{name}, {date}',
  'planDetail.history.someone': 'Someone',
  'planChange.create': 'Made the draft',
  'planChange.update': 'Changed the plan',
  'planChange.publish': 'Published it',
  'planChange.schedule': 'Scheduled it',
  'planChange.withdraw': 'Took it back to draft',
  'planChange.discontinue': 'Discontinued it',
  'planChange.schedule_discontinue': 'Set when it ends',
  'planChange.resume': 'Kept it or published it again',
  'planChange.default': 'Made it the plan new organisations start on',
  // {name} is an organisation
  'planChange.moved': 'Moved {name} here',
  // The value of something that changed: {from} and {to} are what it was and what it is
  'planChange.fromTo': '{label}: {from} to {to}',

  // The dialogs. {name} is the plan's name
  'planDialog.publish.title': 'Publish {name}?',
  'planDialog.publish.all': 'Every organisation sees it in Teach and can move to it.',
  'planDialog.publish.one': 'Only {organisation} sees it in Teach and can move to it.',
  'planDialog.discontinue.title': 'Discontinue {name}?',
  // {count} is a number of organisations
  'planDialog.discontinue.description':
    'No organisation can move to it any more. Organisations on it now: {count}. They keep it as it is.',
  'planDialog.default.title': 'Start new organisations on {name}?',
  'planDialog.default.description':
    'Every organisation that opens from now on starts on it. The ones there are stay on their plan.',
  'planDialog.delete.title': 'Delete {name}?',
  'planDialog.delete.description': 'The draft is deleted for good. No organisation has been on it.',
  'planDialog.withdraw.title': 'Take {name} back to draft?',
  'planDialog.withdraw.description': 'It will not publish itself. You can publish it later.',
  'planDialog.resume.title': 'Keep offering {name}?',
  'planDialog.resume.description': 'Organisations can move to it again, and no end is set.',
  // When: the two choices, and the fields for a time
  'planDialog.when': 'When',
  'planDialog.now': 'Now',
  'planDialog.later': 'At a set time',
  'planDialog.date': 'Date',
  'planDialog.time': 'Time (Singapore)',
  'planDialog.timePassed': 'Choose a time that is still to come.',
  'planDialog.schedule': 'Set the time',
  // Toast after any of these
  'planDialog.done': 'Plan updated',
  'planDialog.deleted': 'Draft deleted',

  // The form
  'planForm.new.title': 'New plan',
  'planForm.new.description':
    'It starts as a draft that only Support sees. You publish it afterwards.',
  'planForm.edit.title': 'Edit {name}',
  // Above the form of a plan that organisations are on. {count} is a number
  'planForm.edit.effect':
    'Organisations on this plan: {count}. They get the new terms as soon as you save.',
  'planForm.edit.keepTerms':
    'To leave them as they are, discontinue this plan and publish another.',
  // {count} is a number of organisations
  'planForm.edit.over':
    'Organisations over these limits: {count}. They keep everything, but cannot invite or upload until they are back under.',
  'planForm.about': 'About the plan',
  'planForm.about.description': 'Organisations see the name and the description.',
  'planForm.name': 'Name',
  'planForm.description': 'Description',
  'planForm.description.hint': 'One or two sentences. Optional.',
  'planForm.who': 'Who can choose it',
  'planForm.who.all': 'Every organisation',
  'planForm.who.one': 'One organisation',
  'planForm.who.locked': 'Settled once the plan is published.',
  'planForm.organisation': 'Organisation',
  'planForm.organisation.search': 'Search by name or owner',
  'planForm.organisation.change': 'Change',
  'planForm.organisation.none': 'No organisation matches “{search}”.',
  'planForm.price': 'Price',
  'planForm.price.description':
    'In Singapore dollars. Leave a price empty if the plan is not offered that way.',
  'planForm.monthly': 'Monthly price (S$)',
  'planForm.yearly': 'Yearly price (S$)',
  'planForm.price.invalid': 'Enter an amount such as 49 or 49.90.',
  'planForm.limits': 'Limits',
  'planForm.limits.description': 'Leave a limit empty for none.',
  'planForm.seats': 'Organisation seats',
  'planForm.seats.hint': 'The owner, managers and writers, and open invitations.',
  'planForm.seats.invalid': 'Enter a whole number from 1.',
  'planForm.storage': 'Total storage (GB)',
  'planForm.storage.hint': 'Every file of its courses, classes and pages.',
  'planForm.storage.invalid': 'Enter a size in GB, such as 50.',
  'planForm.create': 'Save draft',
  'planForm.save': 'Save changes',
  'planForm.created': 'Draft saved',
  'planForm.saved': 'Plan saved',
  'planForm.failed': 'Could not save the plan',

  // The plan card on an organisation's page
  'organisationPlan.title': 'Plan',
  'organisationPlan.description': 'What the organisation is on, and what it uses of it.',
  'organisationPlan.pays': 'Would pay',
  'organisationPlan.since': 'Since',
  'organisationPlan.change': 'Change plan',
  'organisationPlan.custom': 'Make a custom plan',
  'organisationPlan.dialog.title': 'Change the plan of {name}',
  'organisationPlan.dialog.description':
    'It counts at once and the owner is emailed. Nothing is deleted and nobody loses access.',
  'organisationPlan.dialog.none': 'There is no other published plan for this organisation.',
  'organisationPlan.dialog.plan': 'New plan',
  'organisationPlan.done': 'Plan changed',
  'organisationPlan.over': 'It uses more than this plan gives.',
} as const
