import type { teachSettingsEn } from './teachSettings.en'

export const teachSettingsZh = {
  'organisationSettings.title': '机构设置',
  'organisationSettings.description': '这些设置属于机构 {name}。点击您的姓名可打开个人设置。',
  'organisationSettings.section.details': '详细信息',
  'organisationSettings.section.branding': '图片和标志',
  'organisationSettings.section.site': '课程网站',
  'organisationSettings.section.plan': '方案',
  'organisationSettings.section.payments': '收款',
  'organisationSettings.section.membership': '账户',

  'settings.teach.save': '保存更改',
  'settings.teach.saved': '机构已保存',
  'settings.teach.saveFailed': '保存失败',

  'settings.teach.details': '机构详细信息',
  'settings.teach.picture': '头像',
  'settings.teach.picture.description':
    '显示在课程页面上您的名称旁边。建议使用正方形的 JPG、PNG 或 WebP 图片。',
  'settings.teach.picture.remove': '移除头像',
  'settings.teach.picture.upload': '上传头像',
  'settings.teach.picture.replace': '更换头像',
  'settings.teach.picture.saved': '头像已保存',
  'settings.teach.picture.removed': '头像已移除',
  'settings.teach.picture.saveFailed': '头像保存失败',

  'membership.yourRole': '您的角色：{role}',
  'membership.leave': '离开此机构',
  'membership.leave.title': '要离开 {name} 吗？',
  'membership.leave.description':
    '您将立即失去对此机构及其课程的访问权限。您撰写的内容会保留在机构中。如需重新加入，需要获得新的邀请。',
  'membership.leave.stay': '暂不离开',
  'membership.leave.confirm': '离开',
  'membership.leave.done': '您已离开 {name}',
  'membership.leave.failed': '离开失败',

  'account.owner': '所有者',

  'settings.teach.readOnly': '只有所有者或超级管理员可以更改学员看到的机构信息。',

  // The class-sales card: drafted by Claude; signed off by the author on 2026-11-27, but for the
  // description, notPayable, leftBefore, start and started texts, drafted on 2027-01-02.
  'classSales.title': '班级销售',
  'classSales.badge.off': '未销售',
  'classSales.badge.switching': '正在完成设置',
  'classSales.badge.on': '正在销售班级',
  'classSales.badge.leaving': '正在停止',
  'classSales.loadFailed': '无法加载班级销售状态。',

  'classSales.switching':
    'Elevate 正在把您的 Stripe 账户切换为由 Elevate 结算。这需要几分钟。完成后，您的班级即开放报名。',

  'classSales.description': '销售定期班级的名额。开始销售后，您的所有结算都改由 Elevate 安排时间。',
  'classSales.notPayable': '请先通过 Stripe 完成结算设置，然后才能开始销售班级。',
  'classSales.leftBefore': '您已停止销售班级。您可以重新开始。',
  'classSales.start': '开始销售班级',
  'classSales.start.title': '要开始销售班级吗？',
  'classSales.start.description':
    '从现在起，Elevate 每天将您的 Stripe 余额结算到您的银行账户一次，适用于每一笔销售（包括自定进度的课程），班级款项则暂缓至每个班级结束 7 天后。其他事项见机构条款。',
  'classSales.start.done': '您现在可以销售班级了',
  'classSales.start.switching': '正在完成设置。',
  'classSales.start.failed': '无法开始销售班级',
  'classSales.started':
    '您于 {date} 开始销售班级。您已发布的班级可以销售，Elevate 每天向您结算一次。',
  'classSales.leave': '停止销售班级',
  'classSales.leave.title': '要停止销售班级吗？',
  'classSales.leave.description':
    '从现在起，您的所有班级都不再开放报名。已售出的名额不受影响：这些班级照常进行，其款项按条款暂缓结算和支付。30 天后，或者如果届时仍有班级款项在暂缓结算，则在更晚的时候，Elevate 会向您支付应付款项，并将结算交回 Stripe 自己的结算周期。',
  'classSales.leave.keep': '继续销售',
  'classSales.leave.confirm': '停止销售班级',
  'classSales.leave.done': '您已停止销售班级',
  'classSales.leave.failed': '无法停止销售班级',
  'classSales.leaving':
    '您已于 {requested} 停止销售班级。您的所有班级都不再开放报名。在 {leaveOn}，或者如果届时仍有班级款项在暂缓结算，则在更晚的时候，Elevate 会向您支付应付款项，并将结算交回 Stripe 自己的结算周期。完成后我们会发邮件通知您。',
} satisfies Record<keyof typeof teachSettingsEn, string>
