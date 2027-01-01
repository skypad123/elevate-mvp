import type { supportProfilesEn } from './supportProfiles.en'

/** Drafted by Claude; not yet reviewed by the author. */
export const supportProfilesZh = {
  'profiles.eyebrow': '教学机构',
  'profiles.title': '教学机构',
  'profiles.description':
    '在 Elevate 上授课的所有个人和公司，以及他们的课程网站、课程和收款情况。他们自行开设档案并发布课程。',

  'profiles.tab.all': '全部',
  'profiles.tab.companies': '公司',
  'profiles.tab.people': '个人',

  'profiles.search.placeholder': '搜索名称、所有者、UEN 或法定名称',
  'profiles.search.label': '搜索教学机构',

  'profiles.loadError': '无法加载教学机构',
  'profiles.empty.title': '这里没有教学机构',
  'profiles.empty.search': '没有与该搜索匹配的教学机构。',
  'profiles.empty.list': '此列表暂时为空。',
  'profiles.loadMore': '加载更多',

  'profiles.column.profile': '教学机构',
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
