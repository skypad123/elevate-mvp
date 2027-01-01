import type { payeeEn } from './payee.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const payeeZh = {
  'payee.title': '由谁收款？',
  'payee.description': 'Stripe 会为个人和公司分别创建不同的账户，之后无法更改。',
  'payee.choice': '收款方',
  'payee.individual': '个人',
  'payee.individual.hint': '以您本人的名义收款。独资经营者也选择此项。',
  'payee.company': '公司',
  'payee.company.hint': '在新加坡注册的私人有限公司或有限责任合伙企业。',
  'payee.uen.hint': '即机构识别号码，请按商业档案上的填写，格式如 {example}。',
  'payee.uen.invalid': '这不是此类公司的 UEN，格式应如 {example}。',
  'payee.legalName.hint': '注册名称，须与商业档案上的完全一致。',
  'payee.continue': '前往 Stripe',
  'payee.uen.inUse': '已有其他机构使用此 UEN。如果这是您的公司，请联系 Elevate 支持团队。',
} satisfies Record<keyof typeof payeeEn, string>
