import type { supportProfileEn } from './supportProfile.en'

// In a payout account's rows "Charges" is 收款 and "Payouts" is 提现: no two labels of that list
// may read the same, because the list uses them as keys. A {date} reads like 2026年11月12日: a
// space before it after a Chinese character, none after it.
export const supportProfileZh = {
  'profileDetail.loadError': '无法加载此档案',

  'profileDetail.back': '教学机构',
  'profileDetail.eyebrow.personal': '个人档案',
  'profileDetail.eyebrow.corporate': '公司档案',
  'profileDetail.ownedBy': '所有者：{email}',
  'profileDetail.openInTeach': '在 Teach 中打开',

  'profileDetail.stat.courses': '课程',
  'profileDetail.stat.courses.live': '{count} 门已上线',
  'profileDetail.stat.sales': '销量',
  'profileDetail.stat.sales.hint': '付费报名数',
  'profileDetail.stat.netEarnings': '净收入',
  'profileDetail.stat.netEarnings.hint': '已扣除 Stripe 手续费、佣金和退款',
  'profileDetail.stat.applied': '开放日期',

  'profileDetail.application.title': '简介',
  'profileDetail.application.credentials': '资质',
  'profileDetail.application.reviewNote': '过去的审核意见',

  'profileDetail.sample.title': '教学示例',

  'profileDetail.courses.title': '课程',
  'profileDetail.courses.description': '打开课程即可查看全部内容。只有该机构可以修改或发布课程。',
  'profileDetail.courses.empty': '此档案还没有课程。',
  'profileDetail.courses.column.course': '课程',
  'profileDetail.courses.column.price': '价格',
  'profileDetail.courses.column.enrolled': '报名人数',
  'profileDetail.members.title': '成员',
  'profileDetail.members.description': '参与课程工作的管理员和撰稿人，由该机构自行邀请和移除。',
  'profileDetail.members.empty': '除所有者外没有其他成员。',
  'profileDetail.members.column.person': '用户',
  'profileDetail.members.column.added': '添加日期',
  'profileDetail.members.invited': '邀请于 {date}',

  'profileDetail.owner.title': '所有者',
  'profileDetail.owner.description': '唯一持有此档案的人。',
  'profileDetail.owner.open': '查看此用户',
  'profileDetail.owner.recoveryNote': '所有者无法再登录时，只有超级管理员可以办理所有者恢复。',

  'profileDetail.payout.title': '收款账户',
  'profileDetail.payout.description': '此档案用来收款的 Stripe 账户。',
  'profileDetail.payout.none.personal':
    '暂无。所有者尚未开始 Stripe 开通流程，因此该档案的课程还无法购买。',
  'profileDetail.payout.none.corporate':
    '暂无。所有者尚未为公司开始 Stripe 开通流程，因此该档案的课程还无法购买。',
  'profileDetail.payout.kind': '账户类型',
  'profileDetail.payout.kind.company': '公司',
  'profileDetail.payout.kind.individual': '个人',
  'profileDetail.payout.charges': '收款',
  'profileDetail.payout.payouts': '提现',
  'profileDetail.payout.enabled': '已启用',
  'profileDetail.payout.notEnabled': '未启用',
  'profileDetail.payout.legalName.matched': '已于 {date}核对一致',
  'profileDetail.payout.legalName.mismatch': '不一致，记录于 {date}',
  'profileDetail.payout.legalName.notChecked': '未核对',
  'profileDetail.payout.activeSince': '启用日期',
  'profileDetail.payout.firstActive': '首次启用日期',

  'profileDetail.commission.title': '佣金',
  'profileDetail.commission.description': '扣除 Stripe 手续费后，平台从每笔销售中收取的比例。',
  'profileDetail.commission.current': '当前比例',
  'profileDetail.commission.newRate': '新比例（%）',
  'profileDetail.commission.superAdminOnly': '只有超级管理员可以修改佣金。',
  'profileDetail.commission.updated': '佣金已更新',

  'profileDetail.next.rejected':
    '未开放。此机构曾被支持团队拒绝，当时机构还不能自行开放；其所有者可以在 Teach 中开放。',
  'profileDetail.next.noStripe': '学员暂时无法购买其课程：所有者尚未连接 Stripe。',
  'profileDetail.next.chargesOff': '正在等待 Stripe 为该账户启用收款功能。',
  'profileDetail.next.nameCheck':
    '学员无法付款：Stripe 账户上的法定名称被记录为另一家公司。请查看下方的法定名称核对。',
  'profileDetail.commission.invalid': '请输入 0 到 50% 之间的比例。',
  'profileDetail.commission.confirm.title': '要将佣金改为 {rate} 吗？',
  'profileDetail.commission.confirm.description':
    '当前为 {current}。此后的销售按新比例计算，之前的销售保持原比例。',
  'profileDetail.commission.confirm': '修改佣金',
} satisfies Record<keyof typeof supportProfileEn, string>
