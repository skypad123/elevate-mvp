import type { CourseView, DraftChanges } from '@elevate/core'
import { Button, Dialog, formatDate, Skeleton, Textarea } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { useState } from 'react'
import { useDraftChanges } from '../lib/courses'
import { nextVersion, versionLabel } from '../lib/versions'
import { ChangeList, changesNothing } from './course-changes'

const learners = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/** What publishing will change, and for whom, with a note for the organisation's own log. */
export function PublishDialog({
  course,
  busy,
  onCancel,
  onPublish,
}: {
  course: CourseView
  busy: boolean
  onCancel: () => void
  onPublish: (note: string) => void
}) {
  const changes = useDraftChanges(course.id)
  const [note, setNote] = useState('')
  const found = changes.data
  const label = versionLabel(found?.version ?? nextVersion(course))
  const nothing = found && !found.replaces && changesNothing(found)
  // Publishing never ends a hold, and the next major version takes it over (ADR 025).
  const held = course.versions.some((v) => v.status === 'on_hold')
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={`Publish ${label}?`}
      className="max-h-[calc(100vh-32px)] overflow-y-auto"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            loading={busy}
            disabled={!found || nothing}
            onClick={() => onPublish(note.trim())}
          >
            Publish {label}
          </Button>
        </>
      }
    >
      {changes.isPending || (changes.isFetching && !found) ? (
        <Skeleton className="h-24 w-full" />
      ) : changes.isError ? (
        <p className="text-small text-danger">{errorMessage(changes.error)}</p>
      ) : (
        <div className="space-y-4 text-small text-ink">
          {found?.replaces ? (
            <Replaces course={course} replaces={found.replaces} />
          ) : nothing ? (
            <p>This draft changes nothing yet.</p>
          ) : found ? (
            <>
              <p>
                {course.enrolCount > 0
                  ? `Your ${learners(course.enrolCount)} ${course.enrolCount === 1 ? 'gets' : 'get'} these changes at once.`
                  : 'Everyone who enrols gets these changes.'}
              </p>
              <ChangeList changes={found} />
            </>
          ) : null}
          {nothing ? null : (
            <p>
              {held
                ? 'The course stays on hold, so nobody new can enrol until you reopen it. '
                : null}
              Publishing cannot be undone.
            </p>
          )}
          {nothing ? null : (
            <Textarea
              label="What changed (optional)"
              hint="For your organisation’s version log. Learners do not see it."
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </div>
      )}
    </Dialog>
  )
}

function Replaces({
  course,
  replaces,
}: {
  course: CourseView
  replaces: NonNullable<DraftChanges['replaces']>
}) {
  const { major } = replaces.version
  return (
    <>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          New learners get v{course.version.major}, at the same address as v{major}.
        </li>
        <li>
          {replaces.enrolCount > 0 ? `Your ${learners(replaces.enrolCount)}` : 'Anyone enrolled'} in
          v{major} {replaces.enrolCount === 1 ? 'keeps' : 'keep'} it, with all their progress and
          certificates.
        </li>
        <li>v{major} can never go back on sale. You can still correct it.</li>
      </ul>
      {replaces.classes.length > 0 ? (
        <div className="space-y-1">
          <p>
            These classes of v{major} go ahead for everyone with a seat, and stop selling the seats
            that are left:
          </p>
          <ul className="list-disc pl-5">
            {replaces.classes.map((c) => (
              <li key={c.id}>
                {c.name ?? 'Class'}
                {c.startsAt ? `, ${formatDate(c.startsAt)}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}
