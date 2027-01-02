import type { teachShellEn } from './teachShell.en'

export const teachShellZh = {
  'switcher.label': '机构',
  'switcher.ariaLabel': '切换机构',
  'switcher.placeholder': '您的机构…',
  'switcher.detail.approved': '{role}',
  'switcher.detail.applied': '{role} · 未开放',
  'switcher.detail.rejected': '{role} · 未开放',
  'switcher.detail.staff': '以 Elevate 员工身份',
  'switcher.create': '再开设一个机构',

  'staffBanner.title': '您正在以 Elevate 员工身份操作。',
  'staffBanner.body':
    '这是 {name}，不是您自己的机构。您可以修正内容并查看其页面；价格、发布和收款仍由该机构负责。您所做的每项更改都会记录在您的名下。',
  'staffBanner.sentences': '{first}{second}',

  'profileNotFound.title': '未找到机构',
  'profileNotFound.body': '此机构不存在，或者您的账户不是其成员。',
  'profileNotFound.action': '前往您的机构',

  'start.eyebrow': 'Elevate Teach',
  'start.title': '在 Elevate 上授课',
  'start.left': '您已离开 {name}，目前不属于任何机构。',
  'start.description': '您目前还不属于任何机构。您可以开设自己的机构，或加入邀请您的机构。',
  'start.open.title': '开设机构',
  'start.open.body':
    '适用于个人，也适用于团队。机构拥有自己的课程网站，您可以邀请他人一起参与课程工作。',
  'start.open.action': '开设机构',
  'start.invited.title': '收到了邀请？',
  'start.invited.body':
    '请打开邀请邮件中的链接。如果您是用另一个邮箱地址接受的邀请，需要等机构的所有者确认，确认后您会收到邮件。',
} satisfies Record<keyof typeof teachShellEn, string>
