/** Teach's Members pages. */
export const membersEn = {
  // Page header
  'members.eyebrow': 'Members',
  'members.title': 'Members',
  'members.description': 'Who works in this organisation, and what each person can open.',
  // Shown instead of a page to someone whose role may not see the members
  'members.noAccess.title': 'Members are for the owner and superadmins',
  'members.noAccess.body': 'They invite people and choose what each one can open.',
  // The table of the owner and the members
  'members.list.loadFailed': 'Could not load members',
  // Table header: the name and email of a person
  'members.list.person': 'Person',
  // Table header: the date the person was added to the organisation
  'members.list.added': 'Added',
  // Under the date in the Added column. {name} is whoever added the member.
  'members.list.addedBy': 'by {name}',
  // Under the table when the owner is the only person in the organisation
  'members.list.empty': 'Nobody else yet. Invite someone to work on your courses and classes.',
  // What a person can open: a table header, for members and for invitations
  'members.opens': 'Can open',
  'members.opens.later': 'Will be able to open',
  'members.opens.everything': 'Everything',
  'members.opens.everyCourse': 'Every course',
  'members.opens.everyClass': 'Every class',
  'members.opens.courses.one': '{count} course',
  'members.opens.courses.other': '{count} courses',
  'members.opens.classes.one': '{count} class',
  'members.opens.classes.other': '{count} classes',
  // Names of some courses and classes, and how many others there are
  'members.opens.more': '{names} and {count} more',
  // The two together: “3 courses, 5 classes”. And what stands between two names.
  'members.opens.both': '{courses}, {classes}',
  'members.opens.comma': ', ',
  'members.opens.teaches.one': 'Teaches {count} class',
  'members.opens.teaches.other': 'Teaches {count} classes',
  // Badge: no course or class was chosen for this person
  'members.opens.nothing': 'Nothing chosen yet',
  'members.opens.nothing.note': 'They can sign in, but see no courses or classes.',
  // Buttons at the end of a row: they open the page where that is changed. {name} is for a screen reader.
  'members.change': 'Change',
  'members.change.of': 'Change {name}',
  'members.choose': 'Choose courses',
  // The table of invitations that have not been taken up yet
  'members.invitations.title': 'Invitations',
  // Table header: the address the invitation went to
  'members.invitations.sentTo': 'Sent to',
  // Under the address. {name} is whoever sent the invitation.
  'members.invitations.invitedBy': 'invited by {name}',
  // Badge: the link was used from another address, so the person has to be confirmed
  'members.invitations.needsConfirmation': 'Needs confirmation',
  // Under that badge. {email} is the address the link was used from.
  'members.invitations.acceptedElsewhere':
    'Accepted from another address: {email}. They cannot open anything until you confirm.',
  // The same, when that address is not known
  'members.invitations.acceptedElsewhere.unknown':
    'Accepted from another address. They cannot open anything until you confirm.',
  // {date} is the day the link stops working.
  'members.invitations.expires': 'Link works until {date}',
  // Buttons on an invitation. Confirm: the person who used the link is let in.
  'members.invitations.confirm': 'Confirm',
  'members.invitations.resend': 'Send again',
  'members.invitations.revoke': 'Revoke',
  // The cards that explain the roles, for the person who chooses them
  'members.roles.title': 'What each role can do',
  'members.roles.top': 'Owner and superadmin',
  'members.roles.top.note': 'One owner, and as many superadmins as you need.',
  'members.roles.top.can1': 'Every course, class, sale and payout',
  'members.roles.top.can2': 'Invites people and chooses what they open',
  'members.roles.top.cannot': 'Only the owner: bank details, terms and choosing superadmins',
  'members.roles.admin.note': 'Runs the courses and classes you choose.',
  'members.roles.admin.can1': 'Edits, prices, publishes and refunds those, and creates new ones',
  'members.roles.admin.can2': 'Sees the sales of those, and no others',
  'members.roles.admin.cannot': 'No payouts, plan, members or organisation settings',
  'members.roles.member.note': 'Works on the courses you choose.',
  'members.roles.member.can1': 'Edits the drafts of those courses',
  'members.roles.member.can2': 'Takes attendance in the classes they teach',
  'members.roles.member.cannot': 'No sales or earnings, and no publishing',
  // The choice of a role, when inviting or changing someone: one line under each name
  'members.role.superadmin': 'Everything, like the owner, apart from bank details.',
  'members.role.admin': 'Runs the courses and classes you choose, and sees their sales.',
  'members.role.member': 'Edits the courses you choose. Sees no sales.',
  // In place of the first of those, to a superadmin
  'members.role.superadmin.ownerOnly': 'Only the owner chooses superadmins.',
  // The page that invites someone
  'members.invite': 'Invite someone',
  'members.invite.hint': 'The link works for 7 days.',
  'members.invite.submit': 'Send invitation',
  // The lists of courses and classes to choose from
  'members.pick.courses': 'Courses',
  'members.pick.classes': 'Classes',
  // How many are ticked, beside the heading of the list
  'members.pick.count': '{picked} of {total}',
  'members.pick.findCourse': 'Find a course',
  'members.pick.findClass': 'Find a class',
  'members.pick.everyCourse': 'Every course, including new ones',
  'members.pick.everyClass': 'Every class, including new ones',
  'members.pick.noCourses': 'There are no courses yet. You can choose some later.',
  'members.pick.noClasses': 'There are no classes yet. You can choose some later.',
  'members.pick.notFound': 'Nothing with that name.',
  // Under the title of a course. {status} is On sale, Not published and so on.
  'members.pick.learners.one': '{status} · {count} learner',
  'members.pick.learners.other': '{status} · {count} learners',
  // Under the name of a class. {name} is its instructor.
  'members.pick.taughtBy': 'Taught by {name}',
  // Badges: a class that is over, and what saving will change
  'members.pick.ended': 'Ended',
  'members.pick.cancelled': 'Cancelled',
  'members.pick.added': 'Added',
  'members.pick.takenAway': 'Taken away',
  // The card with the classes a standard member teaches
  'members.teaches.title': 'Classes they teach',
  'members.teaches.note':
    'A standard member opens a class only by teaching it. To change this, change the instructor in the class.',
  'members.teaches.none': 'None at the moment.',
  'members.teaches.sessions.one': '{count} session',
  'members.teaches.sessions.other': '{count} sessions',
  'members.teaches.open': 'Open class',
  // The line above the buttons of an invitation: what it gives. {what} is like “3 courses, 5 classes”.
  'members.summary.superadmin':
    'They see and run everything. Only the owner handles bank details, accepts terms and chooses superadmins.',
  'members.summary.lead': 'They can open {what}.',
  'members.summary.admin':
    'They publish, set prices, give refunds and see the sales of these. Nothing else shows for them.',
  'members.summary.member':
    'They edit the drafts of these, and open the classes they teach. They see no sales.',
  'members.summary.nothing':
    'Nothing is chosen yet. You can send the invitation now and choose later.',
  // The same line on the page of someone who is a member: what saving changes
  'members.changes.none': 'No changes yet.',
  'members.changes.one': '{count} change.',
  'members.changes.other': '{count} changes.',
  'members.changes.role': 'New role: {role}.',
  'members.changes.adds': 'Adds {names}.',
  'members.changes.removes': 'Takes away {names}.',
  'members.changes.email': 'They get an email.',
  // Shown when a course that the person is editing now would be taken away. The first part is in bold.
  'members.editing': '{name} is editing {course} now.',
  'members.editing.note':
    'Everything typed so far is saved. After you save, the draft closes for them.',
  // The page of one member: when they were added, and by whom
  'members.person.added': 'added {date}',
  'members.person.addedBy': 'added {date} by {name}',
  'members.person.notFound': 'This person is not in the organisation',
  'members.person.readOnly': 'Only the owner can change a superadmin.',
  // The button that removes them, and the dialog that asks first. {name} is their name or email.
  'members.remove': 'Remove from organisation',
  'members.remove.title': 'Remove {name}?',
  'members.remove.description':
    'They lose access to this organisation at once. Courses and files they worked on stay with the organisation.',
  // Toasts: a line shown for a few seconds once an action is done. {name} is a name or an email.
  'members.toast.saved': 'Saved for {name}',
  'members.toast.confirmed': '{name} is in the organisation now',
  'members.toast.resent': 'Sent again to {email}',
  'members.toast.revoked': 'Invitation revoked',
  'members.toast.removed': '{name} was removed',
  'members.toast.invited': 'Invitation sent to {email}',
  'members.toast.invited.description': 'The link in the email works for 7 days.',
  // An invitation could not be sent. The error itself is shown under this title.
  'members.toast.inviteFailed': 'Could not send',
  // The page of an invitation that is still open
  'members.invitation.title': 'Invitation to {email}',
  'members.invitation.notFound': 'This invitation is no longer open',
  'members.invitation.role':
    'Their role is {role}. To change it, revoke this invitation and send a new one.',
  // Confirming an invitation that was accepted from another address
  'members.confirmInvite.title': 'Give {email} access?',
  // {invited} is the address the invitation went to, {accepted} the one that used the link
  'members.confirmInvite.description':
    'The invitation was sent to {invited} and accepted from {accepted}. Confirm only if you know this is the person you meant to invite.',
  'members.confirmInvite.description.unknown':
    'The invitation was sent to {invited} and accepted from another address. Confirm only if you know who accepted it.',
  // Revoking an invitation
  'members.revoke.title': 'Revoke the invitation to {email}?',
  'members.revoke.description':
    'The link in the email stops working at once. You can invite them again later.',
} as const
