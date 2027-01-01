/** Subscription plans: the words Teach and Support share, and Teach's Plan page (ADR 018). */
export const planEn = {
  'nav.plan': 'Plan',
  // How much a plan costs. {price} is an amount such as S$49.00
  'plan.price.monthly': '{price} a month',
  'plan.price.yearly': '{price} a year',
  'plan.price.notSet': 'Price not set',
  'plan.interval.monthly': 'Monthly',
  'plan.interval.yearly': 'Yearly',
  // What a plan gives. {count} is a number, {size} a size such as 50 GB
  'plan.seats': 'Seats',
  'plan.seats.one': '1 seat',
  'plan.seats.other': '{count} seats',
  'plan.seats.none': 'No limit on seats',
  'plan.storage': 'Storage',
  'plan.storage.size': '{size} of storage',
  'plan.storage.none': 'No limit on storage',
  // In a table or a list, in place of a limit there is none of
  'plan.noLimit': 'No limit',
  // What is used. {used} and {limit} are numbers or sizes
  'plan.used.of': '{used} of {limit}',
  'plan.used': '{used} used',
  // A plan's status
  'status.plan.draft': 'Draft',
  'status.plan.scheduled': 'Scheduled',
  'status.plan.published': 'Published',
  'status.plan.ending': 'Ending',
  'status.plan.discontinued': 'Discontinued',

  // Teach's Plan page. {name} is the plan's name
  'plan.title': '{name} plan',
  'plan.description': 'What your organisation’s plan gives you, and how much of it you use.',
  'plan.loadFailed': 'Could not load your plan',
  'plan.noAccess.title': 'The plan is for the owner and managers',
  'plan.noAccess.body': 'Ask them if you need more people or more space.',
  // The card of the plan it is on now
  'plan.current.title': 'Your plan',
  'plan.current.since': 'Since {date}',
  // Badge on a plan made for this one organisation
  'plan.custom': 'Made for you',
  // Under the price, for as long as nobody is charged for a plan
  'plan.notCharged': 'Elevate does not charge for plans yet.',
  // When the plan is no longer offered, or stops being offered on {date}
  'plan.current.ending': 'This plan stops being offered on {date}. You keep it after that.',
  'plan.current.discontinued':
    'This plan is no longer offered. You keep it as it is until you choose another.',
  // Label of the choice between monthly and yearly, and the sentence for someone who cannot change it
  'plan.interval.label': 'How you would pay',
  'plan.ownerOnly': 'Only the owner can change the plan.',
  // What is used. {people} and {invitations} are numbers
  'plan.usage.seats.detail':
    '{people} in the organisation, the owner included · {invitations} invited',
  'plan.usage.seats.hint':
    'An open invitation holds a seat until it is used, withdrawn or expires. Learners take none.',
  'plan.usage.storage.hint':
    'The files of your courses and classes, and your organisation’s own pictures.',
  'plan.usage.storage.empty': 'No files yet.',
  // The files by kind. {size} is such as 1.2 GB
  'plan.kind.video': 'Video',
  'plan.kind.audio': 'Audio',
  'plan.kind.image': 'Pictures',
  'plan.kind.document': 'Documents',
  // The notice at the top when more is used than the plan gives
  'plan.over.title': 'You use more than your plan gives',
  'plan.over.seats':
    'Seats taken: {used}. Your plan gives {limit}. Nobody loses access, but you cannot invite anyone until fewer are taken or the plan changes.',
  'plan.over.storage':
    'Nothing is deleted. You can upload again once your files are back under {limit}.',
  // The plans it can move to
  'plan.options.title': 'Other plans',
  'plan.options.empty': 'There is no other plan to choose for now.',
  // On a plan that stops being offered on {date}
  'plan.options.ending': 'Offered until {date}. You keep it after that if you are on it.',
  'plan.options.choose': 'Choose {name}',
  // The dialog before a change. {name} is the new plan's name
  'plan.change.title': 'Move to the {name} plan?',
  'plan.change.description': 'It counts at once. Your courses, people and files stay as they are.',
  'plan.change.over':
    'You use more seats or storage than this plan gives. You keep all of it, but cannot add more of what is over.',
  'plan.change.confirm': 'Change plan',
  'plan.change.done': 'You are on the {name} plan',
  'plan.change.interval.done': 'Payment choice saved',
  'plan.change.failed': 'Could not change the plan',
  // The files card
  'plan.files.title': 'Files',
  'plan.files.description': 'Largest first. Delete what you no longer use to get its space back.',
  'plan.files.all': 'All files',
  'plan.files.unused': 'Not in use',
  'plan.files.empty': 'No files yet.',
  'plan.files.empty.unused': 'Every file is in use.',
  'plan.files.column.file': 'File',
  'plan.files.column.size': 'Size',
  'plan.files.column.added': 'Added',
  'plan.files.inUse': 'In use',
  'plan.files.more': 'Show more',
  'plan.files.delete': 'Delete',
  // What a screen reader calls that button. {name} is the file's name
  'plan.files.delete.label': 'Delete {name}',
  'plan.files.delete.title': 'Delete this file?',
  'plan.files.delete.description':
    '{name} is deleted for good and {size} is free again. Nothing uses it.',
  'plan.files.delete.done': 'File deleted',
  'plan.files.delete.failed': 'Could not delete the file',
  // The plans the organisation has been on
  'plan.history.title': 'History',
  // {from} and {to} are dates
  'plan.history.now': 'Since {from}',
  'plan.history.past': '{from} to {to}',
  'plan.history.by': 'Chosen by {name}',
  'plan.history.byElevate': 'Set by Elevate',
  // Under the title of Members' invitation card, and what it says when every seat is taken
  'plan.members.seats': '{used} of {limit} seats taken',
  'plan.members.full':
    'Every seat on your plan is taken. Remove someone or withdraw an invitation to invite another person.',
  // A link to the Plan page
  'plan.see': 'See your plan',
  // In the uploader, when a file does not fit. {left} and {limit} are sizes such as 2.1 GB
  'ui.upload.storageLimit': 'This file does not fit: {left} of your plan’s {limit} is left.',
} as const
