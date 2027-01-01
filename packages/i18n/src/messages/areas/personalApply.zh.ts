import type { personalApplyEn } from './personalApply.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const personalApplyZh = {
  'personalApply.eyebrow': '成为教师',
  'personalApply.title': '传授您亲身实践的技艺。',
  'personalApply.intro':
    '请向学员介绍您是谁、教什么。提交后，您的课程网站会立即开放；每门课程准备好后，由您自行发布。',
  'personalApply.companyInstead':
    '此表单适用于以个人名义授课的人士，包括独资经营者。以私人有限公司或有限责任合伙企业的名义授课？请{link}。',
  'personalApply.companyInstead.link': '改为开设公司档案',

  'personalApply.loadFailed.title': '无法加载您的教学档案',

  'personalApply.about.title': '关于您',
  'personalApply.displayName.hint': '显示在您的课程和证书上。',
  'personalApply.headline.hint': '写一句话即可，例如“陶艺家，Jalan Bahar 工作室教师”。',
  'personalApply.bio.hint': '50–3000 个字符。学员会在您的课程页面上看到这段介绍。',

  'personalApply.agreement':
    '开设教学档案即表示您同意教师协议：内容归您所有；内容上线期间，Elevate 享有非排他性的托管许可。',
  'personalApply.agreementPreviews':
    'Elevate 可能会在课程卡片上展示每门课程中几秒无声的视频片段，作为所有人都能看到的预览；您可以为每门课程更换预览或将其关闭。',
  'personalApply.submit': '开放我的课程网站',
  'personalApply.sent.title': '您的课程网站已开放',
  'personalApply.sent.description': '接下来，请创建您的第一门课程，并由您自行发布。',
  'personalApply.submit.failed': '无法开设教学档案',
} satisfies Record<keyof typeof personalApplyEn, string>
