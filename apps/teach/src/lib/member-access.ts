/** What someone can open, as it is chosen on the Members pages; pure, so that a node test reaches it. */
import type { MemberAccess, MemberAccessView, MembershipRole } from '@elevate/core'

export const NO_ACCESS: MemberAccess = {
  allCourses: false,
  allClasses: false,
  courseGroupIds: [],
  classIds: [],
}

export const chosenFrom = (view: MemberAccessView): MemberAccess => ({
  allCourses: view.allCourses,
  allClasses: view.allClasses,
  courseGroupIds: view.courses.map((c) => c.versionGroupId),
  classIds: view.classes.map((c) => c.classId),
})

/** What a role takes of a choice: a superadmin has everything, a standard member no classes. */
export function forRole(role: MembershipRole, access: MemberAccess): MemberAccess {
  if (role === 'superadmin') return NO_ACCESS
  return {
    allCourses: access.allCourses,
    allClasses: role === 'admin' && access.allClasses,
    courseGroupIds: access.allCourses ? [] : access.courseGroupIds,
    classIds: role === 'admin' && !access.allClasses ? access.classIds : [],
  }
}

/** Whether nothing was given, for a role that is given something. */
export const nothingChosen = (role: MembershipRole, view: MemberAccessView): boolean =>
  role !== 'superadmin' &&
  !view.allCourses &&
  !view.allClasses &&
  view.courses.length + view.classes.length === 0

export type AccessItem = { id: string; name: string }
export type AccessChange = {
  added: string[]
  removed: string[]
  everyCourse: 'added' | 'removed' | null
  everyClass: 'added' | 'removed' | null
  count: number
}

const turned = (before: boolean, after: boolean) =>
  before === after ? null : after ? ('added' as const) : ('removed' as const)

/** What saving changes, by name. A single course given instead of every one counts as a change. */
export function accessChange(
  before: MemberAccess,
  after: MemberAccess,
  courses: readonly AccessItem[],
  classes: readonly AccessItem[],
): AccessChange {
  const names = (items: readonly AccessItem[], ids: string[], others: string[]) =>
    ids
      .filter((id) => !others.includes(id))
      .map((id) => items.find((i) => i.id === id)?.name)
      .filter((name): name is string => name !== undefined)
  const added = [
    ...names(courses, after.courseGroupIds, before.courseGroupIds),
    ...names(classes, after.classIds, before.classIds),
  ]
  // Nothing is taken away from someone who gets every course instead of some.
  const removed = [
    ...(after.allCourses ? [] : names(courses, before.courseGroupIds, after.courseGroupIds)),
    ...(after.allClasses ? [] : names(classes, before.classIds, after.classIds)),
  ]
  const everyCourse = turned(before.allCourses, after.allCourses)
  const everyClass = turned(before.allClasses, after.allClasses)
  return {
    added,
    removed,
    everyCourse,
    everyClass,
    count: added.length + removed.length + (everyCourse ? 1 : 0) + (everyClass ? 1 : 0),
  }
}
