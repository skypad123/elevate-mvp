/** The home page of a teacher's course site, and the course card. */
export const learnerExploreEn = {
  // The toggle under a long introduction by the teacher
  'learnerExplore.about.more': 'Read more',
  'learnerExplore.about.less': 'Show less',

  'learnerExplore.search.placeholder': 'Search courses',
  // The search field's accessible name
  'learnerExplore.search.label': 'Search courses',

  // The same field on a site that has classes too
  'learnerExplore.search.both': 'Search classes and courses',
  // The heading over the courses, on a site that has classes too
  'learnerExplore.courses.title': 'Courses',

  // The category chip that clears the category filter
  'learnerExplore.category.all': 'All',
  // A category chip: {category} is the category's name, {count} the number of courses and classes
  // in it
  'learnerExplore.category.withCount': '{category} · {count}',

  // The result count while the list is loading
  'learnerExplore.count.loading': 'Loading',
  'learnerExplore.count.one': '{count} course',
  'learnerExplore.count.other': '{count} courses',
  // More pages exist, so {count} is at least a full page (12) and never 1
  'learnerExplore.count.more': '{count}+ courses',

  // Sort chips, by the stored sort value
  'learnerExplore.sort.newest': 'Newest',
  'learnerExplore.sort.popular': 'Most enrolled',

  'learnerExplore.error.title': 'Could not load courses',

  // A site whose teacher has no live course yet
  'learnerExplore.none.title': 'No courses yet',
  'learnerExplore.none.body': 'New courses will show here.',

  // A search or a category that finds no course, and no class either
  'learnerExplore.empty.title': 'Nothing matches',
  'learnerExplore.empty.body': 'Try another search or category.',
  'learnerExplore.empty.clear': 'Clear filters',

  'learnerExplore.loadMore': 'Load more',

  // The course card's footer: {enrolled} is the number of learners (shown beside a people icon),
  // {count} the number of lessons
  'learnerExplore.card.meta.one': '{enrolled} · {count} lesson',
  'learnerExplore.card.meta.other': '{enrolled} · {count} lessons',
} as const
