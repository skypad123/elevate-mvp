import type { supportStaffEn } from './supportStaff.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const supportStaffZh = {
  'supportSettings.title': 'Support 设置',
  'supportSettings.description': '这些设置属于整个 Elevate Support。点击您的姓名可打开个人设置。',
  'supportSettings.section.staff': '员工',

  'staff.title': '员工',
  'staff.description': '可以登录 Elevate Support 的人员及其权限。',
  'staff.add': '添加员工',
  'staff.loadError': '无法加载员工列表',
  'staff.readOnly': '只有超级管理员可以添加员工或更改其权限。',

  'staff.column.person': '员工',
  'staff.column.access': '权限',
  'staff.you': '您',
  'staff.accessOf': '{name} 的权限',

  'staff.add.description':
    '对方需要先有 Elevate 账户。如果没有，请让对方登录一次 Support，系统会自动创建账户。',
  'staff.add.noAccount': '没有使用此邮箱地址的账户。',
  'staff.add.already': '此人已在列表中。',

  'staff.change.supportAgent.title': '要将 {name} 设为客服专员吗？',
  'staff.change.supportAgent.effect':
    '对方可以查找教学机构、用户和交易，更改课程网站的网址，以及记录法定名称核对结果。此项更改会记入审计日志。',
  'staff.change.superAdmin.title': '要将 {name} 设为超级管理员吗？',
  'staff.change.superAdmin.effect':
    '除客服专员的权限外，对方还可以更改佣金、办理退款、管理员工、恢复机构所有者，并在任何机构中操作。此项更改会记入审计日志。',
  'staff.change.confirm': '更改权限',
  'staff.remove.title': '要将 {name} 从员工中移除吗？',
  'staff.remove.effect':
    '对方会立即失去 Support 的访问权限，其个人账户仍会保留。此项更改会记入审计日志。',

  'staff.toast.added': '{name} 已成为员工',
  'staff.toast.changed': '权限已更改',
  'staff.toast.removed': '{name} 已不再是员工',
} satisfies Record<keyof typeof supportStaffEn, string>
