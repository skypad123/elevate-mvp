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

  'dashboard.welcome': '欢迎，{name}',
  'dashboard.stat.live': '在售课程',
  'dashboard.stat.live.hint': '正在招收新学员',
  'dashboard.stat.sales': '销量',
  'dashboard.stat.sales.hint': '您所有课程的付费报名数',
  'dashboard.stat.net': '净收入',
  'dashboard.stat.net.hint': '已扣除 Stripe 手续费和佣金 · 查看收入',
  'dashboard.stat.drafts': '草稿',
  'dashboard.stat.drafts.hint': '您现在可以编辑的课程',
  'dashboard.courses.description': '编写课程，然后自行发布。',
  'dashboard.courses.description.member': '编辑您所负责课程的草稿，由负责该课程的人发布。',
  'dashboard.courses.loadFailed': '无法加载课程',
  'dashboard.courses.empty.title': '还没有课程',
  'dashboard.courses.empty.body': '创建课程，添加课时和内容，然后发布。',
  'dashboard.courses.nothing.title': '尚未为您分配内容',
  'dashboard.courses.nothing.site': '查看课程网站',
  'dashboard.courses.nothing.body.admin':
    '由所有者 {name} 选择您负责的课程和班级。您也可以新建自己的课程，并由您负责。',
  'dashboard.courses.nothing.body.member':
    '由所有者 {name} 选择您参与的课程。选择完成后，课程会显示在这里。',
  'dashboard.courses.open': '前往课程',
  'dashboard.courses.all': '全部 {count} 门课程',
} satisfies Record<keyof typeof teachShellEn, string>
