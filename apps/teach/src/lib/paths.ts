import { type CourseView, type LessonView, type PrerequisiteEdge, validateDag } from '@elevate/core'

/**
 * In what order learners may take the lessons. Nothing stores it: it is read from the
 * prerequisites, so a course from before it had these names has one of them too.
 */
export type PathMode = 'any' | 'sequence' | 'own'

type Lesson = Pick<LessonView, 'id' | 'prerequisiteIds'>

export const linksOf = (lessons: readonly Lesson[]): PrerequisiteEdge[] =>
  lessons.flatMap((l) =>
    l.prerequisiteIds.map((prerequisiteId) => ({ lessonId: l.id, prerequisiteId })),
  )

/** Each lesson after the one before it. */
export const inSequence = (lessons: readonly Lesson[]): PrerequisiteEdge[] =>
  lessons.slice(1).map((l, i) => ({ lessonId: l.id, prerequisiteId: lessons[i]?.id ?? '' }))

export function pathMode(lessons: readonly Lesson[]): PathMode {
  if (lessons.every((l) => l.prerequisiteIds.length === 0)) return 'any'
  const inOrder = lessons.every((l, i) =>
    i === 0
      ? l.prerequisiteIds.length === 0
      : l.prerequisiteIds.length === 1 && l.prerequisiteIds[0] === lessons[i - 1]?.id,
  )
  return inOrder ? 'sequence' : 'own'
}

/** Whether `lessonId` can wait for `prerequisiteId` without the two waiting for each other. */
export const canFollow = (
  lessons: readonly Lesson[],
  lessonId: string,
  prerequisiteId: string,
): boolean =>
  validateDag(
    lessons.map((l) => l.id),
    [...linksOf(lessons), { lessonId, prerequisiteId }],
  ).ok

/** "Opens straight away", "After 2 and 3": by the lessons' numbers. */
export function opensWhen(lessons: readonly Lesson[], lesson: Lesson): string {
  const numbers = lessons.flatMap((l, i) =>
    lesson.prerequisiteIds.includes(l.id) ? [String(i + 1)] : [],
  )
  if (numbers.length === 0) return 'Opens straight away'
  const last = numbers.pop()
  return `After ${numbers.length ? `${numbers.join(', ')} and ` : ''}${last}`
}

/** What keeps the lessons one after another once a lesson was added, moved or deleted. */
export const sequenceAgain = (before: CourseView, after: CourseView): PrerequisiteEdge[] | null =>
  pathMode(before.lessons) === 'sequence' && pathMode(after.lessons) !== 'sequence'
    ? inSequence(after.lessons)
    : null
