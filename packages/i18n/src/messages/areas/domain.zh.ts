import type { domainEn } from './domain.en'

export const domainZh = {
  'profileRole.owner': '所有者',
  'profileRole.superadmin': '超级管理员',
  'profileRole.admin': '管理员',
  'profileRole.member': '普通成员',
  'profileRole.owner.summary': '拥有全部权限，包括银行资料、条款以及超级管理员的任免。',
  'profileRole.superadmin.summary':
    '与所有者一起查看和管理全部内容。银行资料、条款以及超级管理员的任免仍由所有者负责。',
  'profileRole.admin.summary':
    '负责获分配的课程和班级，包括内容、价格、发布、退款和销售，也可新建课程和班级。',
  'profileRole.member.summary': '编辑获分配的课程，并打开自己任教的班级，看不到销售。',
  'profileRole.note': '{role}：{summary}',

  'status.profile.applied': '未开放',
  'status.profile.approved': '已开放',
  'status.profile.rejected': '未开放',
  'status.course.draft': '未发布',
  'status.course.live': '在售',
  'status.course.on_hold': '暂停招生',
  'status.course.archived': '已归档',
  'status.course.replaced': '已被新版本取代',
  'status.payout.onboarding': '开通中',
  'status.payout.active': '已启用',

  'entityType.private_limited': '私人有限公司（Pte. Ltd.）',
  'entityType.llp': '有限责任合伙企业（LLP）',
  'company.legalName': '法定名称',
  'company.legalForm': '企业类型',
  'company.uen': 'UEN',
  'company.uenValue': 'UEN {uen}',

  'profileField.displayName': '显示名称',
  'profileField.headline': '一句话简介',
  'profileField.bio': '简介',

  'stripe.account': 'Stripe 账户',
  'stripe.connect': '连接 Stripe',
  'stripe.openDashboard': '打开 Stripe 控制台',

  'category.arts-culture': '艺术与文化',
  'category.business': '商业',
  'category.craft-making': '手工与制作',
  'category.design': '设计',
  'category.food-drink': '美食与饮品',
  'category.language': '语言',
  'category.music': '音乐',
  'category.photography-film': '摄影与影视',
  'category.technology': '科技',
  'category.wellness': '身心健康',
} satisfies Record<keyof typeof domainEn, string>
