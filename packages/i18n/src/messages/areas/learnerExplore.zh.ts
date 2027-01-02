import type { learnerExploreEn } from './learnerExplore.en'

/** Drafted by Claude; reviewed and signed off by the author. */
export const learnerExploreZh = {
  'learnerExplore.about.more': '展开',
  'learnerExplore.about.less': '收起',

  'learnerExplore.search.placeholder': '搜索课程',
  'learnerExplore.search.label': '搜索课程',

  'learnerExplore.search.both': '搜索班级和课程',
  'learnerExplore.courses.title': '课程',

  'learnerExplore.category.all': '全部',
  'learnerExplore.category.withCount': '{category} · {count}',

  'learnerExplore.count.loading': '加载中',
  'learnerExplore.count.one': '{count} 门课程',
  'learnerExplore.count.other': '{count} 门课程',
  'learnerExplore.count.more': '{count}+ 门课程',

  'learnerExplore.sort.newest': '最新',
  'learnerExplore.sort.popular': '报名最多',

  'learnerExplore.error.title': '无法加载课程',

  'learnerExplore.none.title': '暂无课程',
  'learnerExplore.none.body': '新课程会显示在这里。',

  'learnerExplore.empty.title': '没有符合条件的内容',
  'learnerExplore.empty.body': '请尝试其他搜索词或分类。',
  'learnerExplore.empty.clear': '清除筛选',

  'learnerExplore.loadMore': '加载更多',

  'learnerExplore.card.meta.one': '{enrolled} · {count} 个课时',
  'learnerExplore.card.meta.other': '{enrolled} · {count} 个课时',
} satisfies Record<keyof typeof learnerExploreEn, string>
