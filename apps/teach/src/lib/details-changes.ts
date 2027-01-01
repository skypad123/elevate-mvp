import {
  type CourseView,
  parseSgdToCents,
  type RichTextDoc,
  type UpdateCourse,
} from '@elevate/core'

/** The Details tab's fields as they are typed. */
export type DetailsFields = {
  title: string
  summary: string
  category: string
  price: string
  description: RichTextDoc | null
}

export const detailsOf = (course: CourseView): DetailsFields => ({
  title: course.title,
  summary: course.summary ?? '',
  category: course.category,
  price: (course.priceCents / 100).toFixed(2),
  description: course.descriptionJson,
})

/** The database gives a document back with its keys in another order, which is not a change. */
const sorted = (_key: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value
const sameDoc = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted)

/**
 * What the form changes about the course as it was last saved. A title or price that cannot be
 * saved yet is left out and makes it `invalid`; the other fields do not wait for it.
 */
export function detailsChanges(
  course: CourseView,
  form: DetailsFields,
): { patch: UpdateCourse; priceCents: number | null; invalid: boolean } {
  const patch: UpdateCourse = {}
  const title = form.title.trim()
  const summary = form.summary.trim() || null
  const cents = parseSgdToCents(form.price)
  const titleFits = title.length >= 3 && title.length <= 120
  if (titleFits && title !== course.title) patch.title = title
  if (summary !== course.summary) patch.summary = summary
  if (form.category !== course.category) patch.category = form.category as UpdateCourse['category']
  if (!sameDoc(form.description, course.descriptionJson)) patch.descriptionJson = form.description
  return {
    patch,
    priceCents: cents !== null && cents !== course.priceCents ? cents : null,
    invalid: !titleFits || cents === null,
  }
}
