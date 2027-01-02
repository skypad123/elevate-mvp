import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useCurrentProfile } from '../lib/profile'

/** The way back from a course: to the list, and from inside a version to the course's page. */
export function CourseTrail({
  course,
  here,
}: {
  course?: { id: string; title: string }
  here?: string
}) {
  const { path } = useCurrentProfile()
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-ink-secondary"
    >
      <Link to={path('/courses')} className="inline-flex items-center gap-1 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Courses
      </Link>
      {course ? (
        <>
          <span aria-hidden>/</span>
          <Link
            to={path(`/courses/${course.id}`)}
            className="min-w-0 break-words font-semibold text-brand-fg hover:underline"
          >
            {course.title}
          </Link>
        </>
      ) : null}
      {here ? (
        <>
          <span aria-hidden>/</span>
          <span aria-current="page">{here}</span>
        </>
      ) : null}
    </nav>
  )
}
