import type { applicationEn } from './application.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const applicationZh = {
  'application.eyebrow.personal': '教学档案',
  'application.eyebrow.company': '公司档案',
  'application.title': '此教学档案尚未开放',
  'application.body':
    '其课程网站尚未开放，目前也不能创建课程。重新提交表单即可开放，无需经过 Elevate 审核。',
  'application.note': 'Elevate 过去审核教师时留下的意见：',
  'application.open': '开放此档案',
  'application.ownerOnly': '只有教学档案的所有者（{email}）才能开放此档案。',
} satisfies Record<keyof typeof applicationEn, string>
