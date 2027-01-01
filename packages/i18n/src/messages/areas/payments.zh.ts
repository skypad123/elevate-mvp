import type { paymentsEn } from './payments.en'

export const paymentsZh = {
  'payments.title': '收款',
  'payments.description.enabled': '学员可以向您付款。款项会按 Stripe 的结算周期转入您的银行账户。',
  'payments.description.held':
    '学员可以向您付款。Elevate 每天将您的 Stripe 余额转入您的银行账户，班级课程的款项会保留到每个班级结束后 7 天。',
  'payments.description.nameCheck':
    'Stripe 账户已连接，但学员无法付款：该账户的法定名称与此公司不一致。',
  'payments.description.connect': '连接 Stripe 账户后，学员即可向您付款。大约需要五分钟。',
  'payments.badge.enabled': '收款已开通',
  'payments.badge.nameCheck': '名称不一致',
  'payments.badge.onboarding': '开通未完成',
  'payments.badge.notConnected': '未连接',
  'payments.nameCheck.note':
    'Elevate 已将 Stripe 账户上的法定名称与此教学档案的公司核对，两者不一致。所有者已收到邮件，说明需要在 Stripe 中更改的内容。',
  'payments.ownerOnly': '只有教学档案的所有者才能连接 Stripe 或打开其控制台。',
  'payments.finishOnboarding': '完成 Stripe 开通',
  'payments.commission': '您的课程佣金：{rate}',
  'payments.verifying': 'Stripe 正在验证您的资料。',

  'payments.reauth.title': '请重新登录以继续',
  'payments.reauth.description': '管理收款需要您在过去 24 小时内登录过。',

  'payments.return.checking': '正在检查您的 Stripe 账户…',
  'payments.return.connected.title': 'Stripe 已连接',
  'payments.return.connected.description': '学员现在可以付费购买您的课程了。',
  'payments.return.nameCheck.title': 'Stripe 设置完成',
  'payments.return.nameCheck.description':
    '学员仍无法付款：根据 Elevate 的记录，该账户的法定名称与此公司不一致。所有者已收到相关邮件。',
  'payments.return.incomplete.title': '就快完成了',
  'payments.return.incomplete.description': 'Stripe 还需要一些资料才能开通收款。',
  'payments.return.failed': '无法检查 Stripe 状态',

  'payments.refresh.redirecting': '正在返回 Stripe…',
} satisfies Record<keyof typeof paymentsEn, string>
