import type { learnerCommonEn } from './learnerCommon.en'

/** Drafted by Claude; reviewed and signed off by the author. */
export const learnerCommonZh = {
  'learnerCommon.language.label': '语言',

  'learnerCommon.error.generic': '出了点问题，请重试。',
  'learnerCommon.error.unreachable': '无法连接 Elevate，请检查网络连接。',
  'learnerCommon.error.retry': '重试',

  'learnerCommon.duration.minutes': '{minutes} 分钟',
  'learnerCommon.duration.hours': '{hours} 小时',
  'learnerCommon.duration.hoursMinutes': '{hours} 小时 {minutes} 分钟',

  'learnerCommon.list.separator': '、',

  'learnerCommon.price.free': '免费',

  'learnerCommon.poweredBy': '由 Elevate 提供技术支持',

  'learnerCommon.site.notFound.title': '此网址没有课程网站',
  'learnerCommon.site.notFound.body': '请检查网址，或向您的教师索取正确的链接。',
  'learnerCommon.site.loadFailed': '无法打开此网站',

  'learnerCommon.notFound.title': '找不到此页面',
  'learnerCommon.notFound.body': '此链接可能已失效，或课程已下架。',
  'learnerCommon.notFound.back': '返回课程列表',

  'learnerCommon.rootError.title': '出了点问题',
  'learnerCommon.rootError.body': '发生意外错误，此页面无法继续显示。',
} satisfies Record<keyof typeof learnerCommonEn, string>
