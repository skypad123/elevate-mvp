import type { termsEn } from './terms.en'

export const termsZh = {
  'organisationSettings.section.terms': '条款',
  'terms.read': '阅读条款',
  'terms.version': '版本 {version}',
  'terms.agree': '我已阅读机构条款，并代表该机构接受。',
  'terms.agree.required': '请勾选方框以接受条款。',
  'terms.accept': '接受条款',
  'terms.accept.done': '已接受条款',
  'terms.accept.failed': '无法接受条款',
  'terms.changed': '条款已更新，请重新加载本页查看。',
  'terms.gate.title': '请接受机构条款',
  'terms.gate.body': '在所有者接受现行条款之前，任何人都不能在 Teach 中使用 {name}。',
  'terms.waiting.title': '等待所有者接受',
  'terms.waiting.body': '{email} 需要先接受机构条款，之后才能在 Teach 中使用 {name}。',
  'terms.accepted': '{name} 于 {date} 接受了这些条款。',
  'terms.accepted.unnamed': '这些条款于 {date} 被接受。',
} satisfies Record<keyof typeof termsEn, string>
