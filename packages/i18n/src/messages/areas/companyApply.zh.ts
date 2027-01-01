import type { companyApplyEn } from './companyApply.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const companyApplyZh = {
  'companyApply.ownerOnly.title': '只有所有者可以开放此档案',
  'companyApply.ownerOnly.body': '此公司档案的表单由其所有者填写。',

  'companyApply.eyebrow': '以公司身份授课',
  'companyApply.title': '为您的公司创建教学档案',
  'companyApply.intro':
    '适用于在新加坡注册的私人有限公司或有限责任合伙企业。课程以公司名义出售，款项支付到公司自己的 Stripe 账户。提交后，课程网站会立即开放；每门课程由您自行发布。',
  'companyApply.personalInstead': '以个人名义授课，或者您是独资经营者？请{link}。',
  'companyApply.personalInstead.link': '改为开设个人档案',

  'companyApply.company.title': '公司信息',
  'companyApply.uen.hint': '即机构识别号码，请按商业档案上的填写，格式如 {example}。',
  'companyApply.uen.invalid': '这不是此类公司的 UEN，格式应如 {example}。',
  'companyApply.legalName.hint': '注册名称，须与商业档案上的完全一致。',

  'companyApply.public.title': '向学员展示的信息',
  'companyApply.publicName': '公开名称',
  'companyApply.publicName.hint': '显示在课程和证书上，可以使用商号。',
  'companyApply.headline.hint': '写一句话即可，例如“职业陶艺师亲授的工作室陶艺课”。',
  'companyApply.about': '公司简介',
  'companyApply.about.hint': '50–3000 个字符。学员会在课程页面上看到这段介绍。',

  'companyApply.agreement':
    '开设教学档案即表示您确认自己有权代表该公司行事，并同意教师协议：内容归公司所有；内容上线期间，Elevate 享有非排他性的托管许可。',
  'companyApply.agreementPreviews':
    'Elevate 可能会在课程卡片上展示公司每门课程中几秒无声的视频片段，作为所有人都能看到的预览；您可以为每门课程更换预览或将其关闭。',
  'companyApply.submit': '开放课程网站',
  'companyApply.sent.title': '课程网站已开放',
  'companyApply.sent.description': '接下来，请创建第一门课程，并由您自行发布。',
  'companyApply.submit.failed': '无法开设教学档案',

  'companyApply.backTo': '返回 {name}',
} satisfies Record<keyof typeof companyApplyEn, string>
