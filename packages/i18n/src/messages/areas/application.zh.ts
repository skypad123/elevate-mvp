import type { applicationEn } from './application.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const applicationZh = {
  'application.eyebrow': '机构',
  'application.title': '此机构尚未开放',
  'application.body':
    '其课程网站尚未开放，目前也不能创建课程。重新提交表单即可开放，无需经过 Elevate 审核。',
  'application.note': 'Elevate 过去审核教师时留下的意见：',
  'application.open': '开放此机构',
  'application.ownerOnly': '只有机构的所有者（{email}）才能开放此机构。',
} satisfies Record<keyof typeof applicationEn, string>
