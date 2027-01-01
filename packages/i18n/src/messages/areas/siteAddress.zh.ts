import type { siteAddressEn } from './siteAddress.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const siteAddressZh = {
  'siteAddress.label': '课程网站网址',
  'siteAddress.hint.address': '学员将在 {address} 看到这些课程。',
  'siteAddress.hint.rules': '只能使用小写字母、数字和连字符，例如 fern-tan。',

  'siteAddress.problem.too_short': '至少需要 3 个字符。',
  'siteAddress.problem.too_long': '最多 40 个字符。',
  'siteAddress.problem.characters': '只能使用小写字母、数字和单个连字符，且首尾不能是连字符。',
  'siteAddress.problem.reserved': '此名称由 Elevate 保留，请另选一个。',
  'siteAddress.taken': '此网址已被其他教学档案使用，请另选一个。',

  'siteAddress.card.title': '课程网站',
  'siteAddress.card.description': '学员在这里只会看到此教学档案已上线的课程。',
  'siteAddress.copy': '复制网址',
  'siteAddress.copied': '网址已复制',
  'siteAddress.copyFailed': '无法复制网址',
  'siteAddress.open': '打开网站',
  'siteAddress.changeNote': '需要更换网址？请联系 Elevate 支持团队。更换后，旧链接将失效。',

  'siteAddress.support.asked': '申请的网址：{address}。教学档案获批后，网站即会开放。',
  'siteAddress.support.none': '未申请网址。批准教学档案时由您指定。',
  'siteAddress.support.change': '更换网址',
  'siteAddress.support.change.title': '更换课程网站网址',
  'siteAddress.support.change.warning':
    '旧网址会立即失效。已通过邮件发送、印刷或分享的链接将无法打开，学员需要在新网址重新登录。他们的课程和学习进度不受影响。',
  'siteAddress.support.change.done': '网址已更换',
} satisfies Record<keyof typeof siteAddressEn, string>
