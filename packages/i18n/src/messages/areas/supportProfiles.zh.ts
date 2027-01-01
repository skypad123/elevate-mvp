import type { supportProfilesEn } from './supportProfiles.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const supportProfilesZh = {
  'profiles.eyebrow': '教学机构',
  'profiles.title': '教学机构',
  'profiles.description':
    '在 Elevate 上授课的所有机构，以及它们的方案、课程网站、课程和收款情况。它们自行开设并发布课程。',

  'profiles.search.placeholder': '搜索名称、所有者、UEN 或法定名称',
  'profiles.search.label': '搜索教学机构',
  'profiles.plan.label': '按方案筛选',
  'profiles.plan.all': '所有方案',

  'profiles.loadError': '无法加载教学机构',
  'profiles.empty.title': '这里没有教学机构',
  'profiles.empty.search': '没有与该搜索匹配的教学机构。',
  'profiles.empty.list': '此列表暂时为空。',
  'profiles.loadMore': '加载更多',

  'profiles.column.profile': '教学机构',
  'profiles.column.plan': '方案',
  'profiles.column.site': '课程网站',
  'profiles.column.courses': '已上线课程',
  'profiles.courses': '{live} / {total}',
  'profiles.column.enrolled': '报名数',
  'profiles.column.members': '成员',
  'profiles.column.payments': '收款',
  'profiles.column.opened': '开放日期',

  'profiles.payable.yes': '可收款',
  'profiles.payable.no': '暂不可收款',
} satisfies Record<keyof typeof supportProfilesEn, string>
