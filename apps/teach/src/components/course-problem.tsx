import { Button, EmptyState } from '@elevate/web-ui'
import { ApiError, errorMessage } from '@elevate/web-ui/portal'
import { BookX } from 'lucide-react'
import { Link } from 'react-router'
import { useCurrentProfile } from '../lib/profile'

/**
 * In place of a course that cannot be shown. One that someone was taken off while they had it open
 * answers like one that was deleted (ADR 029), so this names both.
 */
export function CourseProblem({ error }: { error: unknown }) {
  const { path } = useCurrentProfile()
  if (error instanceof ApiError && error.status === 404)
    return (
      <EmptyState
        icon={BookX}
        title="You cannot open this course"
        body="It was deleted, or it is not one of your courses any more."
        action={
          <Button asChild variant="secondary">
            <Link to={path('/courses')}>Back to courses</Link>
          </Button>
        }
      />
    )
  return <EmptyState tone="danger" title="Could not load course" body={errorMessage(error)} />
}
