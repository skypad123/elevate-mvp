/** Support's Settings page, and its Staff card: who can sign in to Support, and what they can do there. */
export const supportStaffEn = {
  // The page's own title, and the line under it
  'supportSettings.title': 'Support settings',
  'supportSettings.description':
    'These belong to Elevate Support as a whole. Your own settings open from your name.',
  // The entry of the page's menu
  'supportSettings.section.staff': 'Staff',

  'staff.title': 'Staff',
  'staff.description': 'Who can sign in to Elevate Support, and what they can do here.',
  // Button, and the title of the dialog it opens
  'staff.add': 'Add staff',
  'staff.loadError': 'Could not load staff',
  // Under the list, for staff who are not super admins
  'staff.readOnly': 'Only super admins can add staff or change their access.',

  // Table headers. The access of a person is `role.supportAgent` or `role.superAdmin`
  'staff.column.person': 'Person',
  'staff.column.access': 'Access',
  // Beside the name of the person who is signed in
  'staff.you': 'You',
  // What a screen reader calls the select that changes someone's access. {name} is their name or email
  'staff.accessOf': 'Access of {name}',

  // The dialog that adds someone. Under its title
  'staff.add.description':
    'They need an Elevate account first. If they have none, ask them to sign in to Support once; it makes one for them.',
  // Errors under the email box
  'staff.add.noAccount': 'No account has this email address.',
  'staff.add.already': 'This person is already on the list.',

  // The dialog before someone's access changes, by the access they get. {name} is their name or email
  'staff.change.supportAgent.title': 'Make {name} a support agent?',
  'staff.change.supportAgent.effect':
    'They can look up organisations, people and transactions, change a course site’s address and record legal-name checks. The change is recorded in the audit log.',
  'staff.change.superAdmin.title': 'Make {name} a super admin?',
  'staff.change.superAdmin.effect':
    'On top of what a support agent does, they can change commission, issue refunds, manage staff, recover organisation owners and act inside any organisation. The change is recorded in the audit log.',
  // Button that confirms either
  'staff.change.confirm': 'Change access',
  // The dialog that takes all access away
  'staff.remove.title': 'Remove {name} from staff?',
  'staff.remove.effect':
    'They lose access to Support at once. Their own account stays. The change is recorded in the audit log.',

  // Toasts
  'staff.toast.added': '{name} is now on staff',
  'staff.toast.changed': 'Access changed',
  'staff.toast.removed': '{name} is no longer on staff',
} as const
