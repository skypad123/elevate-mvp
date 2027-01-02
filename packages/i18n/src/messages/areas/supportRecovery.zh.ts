import type { supportRecoveryEn } from './supportRecovery.en'

// "Officer" (a director of a company, a partner of an LLP) is 负责人: 高级职员 would leave out
// partners.
export const supportRecoveryZh = {
  'recovery.open.email': '更改所有者的邮箱',
  'recovery.open.owner': '指定新所有者',

  'recovery.email.title': '更改所有者的邮箱地址',
  'recovery.email.description':
    '适用于所有者无法再以 {email} 登录的情况。请务必确认请求人的身份：谁能查收新地址的邮件，谁就将取得该机构及其课程和收入。',
  'recovery.email.newEmail': '新邮箱地址',
  'recovery.email.newEmail.hint': '该地址不得属于其他 Elevate 账户。',
  'recovery.email.effects':
    '所有者将在所有设备上被退出登录，此后使用新地址登录。新旧两个地址都会收到邮件通知。此项更改会在您的名下记入审计日志。',
  'recovery.email.confirm': '更改邮箱地址',

  'recovery.owner.title': '指定新所有者',
  'recovery.owner.description':
    '适用于机构所有者（{email}）已离开或无法登录的情况。{company} 的所有者，或其背后公司的一名负责人，必须以书面形式授权此项更改。',
  'recovery.owner.newOwner': '新所有者',
  'recovery.owner.newOwner.hint':
    '按邮箱或姓名搜索。新所有者需要有 Elevate 账户：请让对方先登录一次 Teach。',
  'recovery.owner.searching': '搜索中…',
  'recovery.owner.noMatch': '没有其他账户与“{search}”匹配。',
  'recovery.owner.superadminHere': '本机构的超级管理员',
  'recovery.owner.adminHere': '本机构的管理员',
  'recovery.owner.memberHere': '本机构的普通成员',
  'recovery.owner.newOwner.change': '更换',
  'recovery.owner.authorisation': '书面授权书（PDF）',
  'recovery.owner.authorisation.hint':
    '由现任所有者签署并写明新所有者的信函；如机构背后是公司，则由公司董事或合伙人签署。该文件会随审计记录一并保存。',
  'recovery.owner.removePrevious': '将 {email} 从机构中移除',
  'recovery.owner.removePrevious.hint':
    '如不勾选，原所有者将以超级管理员身份留在机构中。无论是否勾选，原所有者都会被退出登录。',
  'recovery.owner.effects': '双方都会收到邮件通知。此项更改会在您的名下记入审计日志。',
  'recovery.owner.confirm': '更改所有者',

  'recovery.toast.emailChanged': '所有者的邮箱已更改',
  'recovery.toast.ownerChanged': '所有者已更改',
  'recovery.toast.emailed': '已向两个邮箱地址发送通知邮件。',
  'recovery.toast.failed': '所有者恢复失败',
} satisfies Record<keyof typeof supportRecoveryEn, string>
