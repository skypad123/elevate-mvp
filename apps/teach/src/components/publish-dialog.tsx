import { type CourseView, type DraftChanges, formatSgd } from '@elevate/core'
import { Button, Dialog, formatDate, Skeleton, Textarea } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useDraftChanges } from '../lib/courses'
import { nextVersion, versionLabel } from '../lib/versions'

const DETAIL_LABEL: Record<DraftChanges['details'][number], string> = {
  title: 'Title',
  summary: 'Summary',
  description: 'Description',
  category: 'Category',
  thumbnail: 'Cover image',
  preview: 'Hover preview',
}
const KIND_LABEL: Record<DraftChanges['added'][number]['kind'], string> = {
  lesson: 'Lesson',
  video: 'Video',
  audio: 'Audio',
  text: 'Text',
  quiz: 'Quiz',
}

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
  const nothing = found && !found.replaces && isNothing(found)
  // An unpublished course goes back on sale as it was; a live one has nothing to publish.
  const back = nothing && course.status === 'draft'
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={back ? 'Put this course back on sale?' : `Publish ${label}?`}
      className="max-h-[calc(100vh-32px)] overflow-y-auto"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            loading={busy}
            disabled={!found || (nothing && !back)}
            onClick={() => onPublish(note.trim())}
          >
            {back ? 'Put back on sale' : `Publish ${label}`}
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
          ) : back ? (
            <p>Nothing changed since {versionLabel(course.version)}, so it keeps that number.</p>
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
          {nothing ? null : <p>Publishing cannot be undone.</p>}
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

const isNothing = (c: DraftChanges) =>
  c.added.length + c.changed.length + c.details.length === 0 &&
  !c.price &&
  !c.order &&
  !c.prerequisites

function ChangeList({ changes }: { changes: DraftChanges }) {
  const { added, changed, details, price, order, prerequisites } = changes
  return (
    <ul className="max-h-60 space-y-2 overflow-y-auto">
      {added.length > 0 ? <Change label="New">{names(added)}</Change> : null}
      {changed.length > 0 ? <Change label="Changed">{names(changed)}</Change> : null}
      {details.length > 0 ? (
        <Change label="Details">{details.map((d) => DETAIL_LABEL[d]).join(', ')}</Change>
      ) : null}
      {price ? (
        <Change label="Price">
          {formatSgd(price.from, { showFree: true })} to {formatSgd(price.to, { showFree: true })},
          for new learners
        </Change>
      ) : null}
      {order ? <Change label="Order">Lessons or items are in a new order</Change> : null}
      {prerequisites ? <Change label="Map">The prerequisites between lessons</Change> : null}
    </ul>
  )
}

const names = (items: DraftChanges['added']) =>
  items.map(({ kind, title }) => `${KIND_LABEL[kind]}: ${title}`).join(', ')

function Change({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="break-words">
      <strong className="font-semibold">{label}</strong> · {children}
    </li>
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
