import type { CourseVersion, CourseVersionView, CourseView } from '@elevate/core'

/** How a version is written everywhere in Teach. */
export const versionLabel = ({ major, minor }: CourseVersion): string => `v${major}.${minor}`

/** Whether this view of the course is a draft that can be edited (ADR 021, ADR 023). */
export const isDraft = (course: Pick<CourseView, 'showing' | 'status'>): boolean =>
  course.showing === 'draft' && course.status !== 'archived'

/** The version that publishing this draft makes. */
export const nextVersion = ({
  version,
  publishedAt,
}: Pick<CourseView, 'version' | 'publishedAt'>): CourseVersion =>
  publishedAt ? { ...version, minor: version.minor + 1 } : version

/** The version that a major version was copied from, as it is now, when it has moved on since. */
export function publishedSince(course: CourseView): CourseVersion | null {
  const own = course.versions.find((v) => v.id === course.id)
  const from = own?.copiedFrom
  const source = from && course.versions.find((v) => v.version.major === from.major)
  return source && source.version.minor > from.minor ? source.version : null
}

/** The version that the course's own page is about: the newest one that was published, if any was. */
export const currentVersion = (course: CourseView): CourseVersionView | undefined =>
  course.versions.find((v) => v.publishedAt && v.status !== 'replaced') ??
  course.versions.find((v) => v.id === course.id)

/** The next major version, while it is being written. */
export const unpublishedMajor = (course: CourseView): CourseVersionView | undefined =>
  course.versions.find((v) => !v.publishedAt)
