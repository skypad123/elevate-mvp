import type { organisationFormEn } from './organisationForm.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const organisationFormZh = {
  'organisationForm.eyebrow': '在 Elevate 上授课',
  'organisationForm.title': '开设您的机构',
  'organisationForm.intro':
    '无论您独自授课还是与团队一起授课，都使用同一张表单。提交后，您的课程网站会立即开放；每门课程准备好后，由您自行发布。',
  'organisationForm.reopen.title': '开放此机构',
  'organisationForm.ownerOnly.title': '只有所有者可以开放此机构',
  'organisationForm.ownerOnly.body': '此表单由机构的所有者填写。',
  'organisationForm.backTo': '返回 {name}',
  'organisationForm.public.title': '学员看到的信息',
  'organisationForm.public.description': '除网址外，之后都可以在“设置”中修改。',
  'organisationForm.name.hint': '可以是您本人的姓名、工作室或公司名称，显示在课程和证书上。',
  'organisationForm.headline.hint': '写一句话即可，例如“陶艺家，Jalan Bahar 工作室教师”。',
  'organisationForm.about.hint': '50–3000 个字符。学员会在您的课程页面上看到这段介绍。',
  'organisationForm.plan': '新机构会从 Elevate 提供的默认方案开始。“方案”页面会显示其内容。',
  'organisationForm.agreement':
    '开设机构即表示您确认自己有权代表该机构行事，并同意教师协议：内容归机构所有；内容上线期间，Elevate 享有非排他性的托管许可。',
  'organisationForm.agreementPreviews':
    'Elevate 可能会在课程卡片上展示每门课程中几秒无声的视频片段，作为所有人都能看到的预览；您可以为每门课程更换预览或将其关闭。',
  'organisationForm.submit': '开放我的课程网站',
  'organisationForm.sent.title': '您的课程网站已开放',
  'organisationForm.sent.description': '接下来，请创建您的第一门课程，并由您自行发布。',
  'organisationForm.submit.failed': '无法开设机构',
} satisfies Record<keyof typeof organisationFormEn, string>
