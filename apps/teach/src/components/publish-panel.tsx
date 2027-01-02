import type { CourseView, DraftChanges } from '@elevate/core'
import { COURSE_PREVIEW, formatPreviewStart } from '@elevate/core'
import { Button, Card, formatDate, Skeleton, Textarea, useToast, WithAside } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { Check, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useDraftChanges } from '../lib/courses'
import { useEditor, useUploads } from '../lib/editor'
import { minutesOf } from '../lib/item-facts'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { passedChecks, toFinish } from '../lib/to-finish'
import { useEditSession } from '../lib/use-edit-session'
import { nextVersion, versionLabel } from '../lib/versions'
import { ChangeList, changesNothing } from './course-changes'

/** What is left to do, each with a button to the exact place, beside what publishing changes. */
export function PublishPanel() {
  const { course } = useEditor()
  const { session } = useEditSession()
  // What is listed here is the draft as the API has it, so nothing may be waiting.
  useEffect(() => void session.saveAll(), [session])
  // The first publication of a course needs no list of changes.
  const isUpdate = course.publishedAt !== null || course.version.major > 1
  return (
    <WithAside
      className="xl:grid-cols-[minmax(0,1fr)_26rem] 2xl:grid-cols-[minmax(0,1fr)_32rem]"
      aside={isUpdate ? <Changes /> : <FirstPublication />}
    >
      <Checklist />
    </WithAside>
  )
}

function Checklist() {
  const { course, go } = useEditor()
  const { path } = useCurrentProfile()
  const todo = toFinish(course, useUploads())
  const passed = passedChecks(course)
  return (
    <>
      {todo.length ? (
        <Card as="section" padded={false}>
          <div className="p-card-pad">
            <h2 className="text-h2 text-ink">
              {todo.length === 1 ? '1 thing' : `${todo.length} things`} to finish first
            </h2>
            <p className="mt-1 text-small text-ink-secondary">Each button opens the exact place.</p>
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {todo.map(({ key, icon: Icon, title, where, action, to }) => (
              <li key={key} className="flex items-center gap-4 px-card-pad py-3.5">
                <Icon className="size-5 shrink-0 text-ink-secondary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-body-strong text-ink">{title}</p>
                  {where ? (
                    <p className="break-words text-note text-ink-tertiary">{where}</p>
                  ) : null}
                </div>
                {to ? (
                  <Button variant="secondary" size="sm" className="shrink-0" onClick={() => go(to)}>
                    {action}
                  </Button>
                ) : (
                  <Button asChild variant="secondary" size="sm" className="shrink-0">
                    <Link to={path('/settings?section=payments')}>{action}</Link>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card as="section" className="flex items-start gap-3 text-small text-ink">
        <Check className="mt-0.5 size-5 shrink-0 text-brand-fg" aria-hidden />
        <p>
          <strong className="font-semibold">
            {todo.length === 0
              ? 'Ready to publish.'
              : `${passed.length} ${passed.length === 1 ? 'check passes' : 'checks pass'}:`}
          </strong>{' '}
          <span className="text-ink-secondary">
            {todo.length === 0 ? 'Every check passes.' : `${passed.join(', ')}.`}
          </span>
        </p>
      </Card>
    </>
  )
}

/** Publishes what was saved, and says how it went. */
function usePublish() {
  const { course, actions } = useEditor()
  const { track } = useSaveTracker()
  const { toast } = useToast()
  const { session } = useEditSession()
  const [busy, setBusy] = useState(false)
  const isUpdate = course.publishedAt !== null || course.version.major > 1
  const publish = async (note?: string) => {
    setBusy(true)
    try {
      const left = await session.saveAll()
      if (left.length > 0) {
        toast({
          tone: 'danger',
          title: 'Not published',
          description: `Not saved: ${left.join(', ')}. Check it and publish again.`,
        })
        return
      }
      const done = await track(actions.publishCourse(note))
      toast({
        tone: 'success',
        title: isUpdate ? `${versionLabel(done.version)} is published` : 'Your course is live',
        description:
          done.status === 'replaced'
            ? 'The learners who have this version have your changes.'
            : done.status === 'on_hold'
              ? 'The course is still on hold, so nobody new can enrol yet.'
              : isUpdate
                ? 'It is on your course site now.'
                : 'Learners can find it on your course site now.',
      })
    } catch {
      // toasted by actions
    } finally {
      setBusy(false)
    }
  }
  return { busy, publish }
}

/** The button, and why it cannot be pressed when it cannot. */
function PublishButton({
  label,
  busy,
  disabled,
  about,
  onPress,
}: {
  label: string
  busy: boolean
  disabled?: boolean
  about: string
  onPress: () => void
}) {
  const { course } = useEditor()
  const { can } = useCurrentProfile()
  const { pending } = useSaveTracker()
  const { state } = useEditSession()
  // Publishing under someone would end their turn with work unsaved, and the API refuses it.
  const editor = state.phase === 'reading' && course.lock ? course.lock.name : null
  const left = course.checklist.problems.length
  if (!can('course.publish'))
    return (
      <p className="text-small text-ink-secondary">
        Publishing a course is for the owner or a manager.
      </p>
    )
  return (
    <div className="space-y-2">
      <Button
        variant="accent"
        size="lg"
        className="w-full"
        icon={Send}
        loading={busy}
        // A save on its way belongs to what is published.
        disabled={disabled || left > 0 || !course.checklist.ok || pending > 0 || editor !== null}
        onClick={onPress}
      >
        {label}
      </Button>
      <p className="text-note text-ink-tertiary">
        {editor
          ? `${editor} is editing. Wait until they are done, or take over, to publish.`
          : left > 0
            ? `You can publish when ${left === 1 ? 'the one thing is' : `the ${left} things are`} done.`
            : about}
      </p>
    </div>
  )
}

function FirstPublication() {
  const { course } = useEditor()
  const { busy, publish } = usePublish()
  const items = course.lessons.reduce((n, l) => n + l.artefacts.length, 0)
  const minutes = course.lessons.reduce((n, l) => n + minutesOf(l), 0)
  return (
    <Card as="section" className="space-y-4">
      <div>
        <h2 className="text-h2 text-ink">Publish {versionLabel(nextVersion(course))}</h2>
        <p className="mt-1 text-small text-ink-secondary">
          {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'} · {items} item
          {items === 1 ? '' : 's'}
          {minutes ? ` · about ${minutes} min` : ''}
        </p>
      </div>
      <PreviewLine course={course} />
      <PublishButton
        label="Publish"
        busy={busy}
        about="It goes on your course site at once. You can change it later while it stays on sale."
        onPress={() => void publish()}
      />
    </Card>
  )
}

const learners = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/** What publishing changes, and for whom, with a note for the organisation's own log. */
function Changes() {
  const { course } = useEditor()
  const { can } = useCurrentProfile()
  const changes = useDraftChanges(course.id)
  const { busy, publish } = usePublish()
  const [note, setNote] = useState('')
  const found = changes.data
  const label = versionLabel(found?.version ?? nextVersion(course))
  const nothing = !!found && !found.replaces && changesNothing(found)
  // Publishing never ends a hold, and the next major version takes it over (ADR 025).
  const held = course.versions.some((v) => v.status === 'on_hold')
  return (
    <Card as="section" className="space-y-4 text-small text-ink">
      <h2 className="text-h2 text-ink">What {label} changes</h2>
      {changes.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : changes.isError ? (
        <p className="text-danger">{errorMessage(changes.error)}</p>
      ) : found?.replaces ? (
        <Replaces course={course} replaces={found.replaces} />
      ) : nothing ? (
        <p>This draft changes nothing yet.</p>
      ) : found ? (
        <>
          <p className="text-ink-secondary">
            {course.enrolCount > 0
              ? `Your ${learners(course.enrolCount)} ${course.enrolCount === 1 ? 'gets' : 'get'} it when you publish, and ${course.enrolCount === 1 ? 'keeps' : 'keep'} their progress.`
              : 'Everyone who enrols gets these changes.'}
          </p>
          <ChangeList changes={found} />
        </>
      ) : null}
      <PreviewLine course={course} />
      {can('course.publish') && !nothing ? (
        <Textarea
          label="Note for your team (optional)"
          hint="It goes in the history of your versions. Learners do not see it."
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      ) : null}
      <PublishButton
        label={`Publish ${label}`}
        busy={busy}
        disabled={!found || nothing || changes.isFetching}
        about={`${held ? 'The course stays on hold, so nobody new can enrol until you reopen it. ' : ''}Publishing cannot be undone.`}
        onPress={() => void publish(note.trim())}
      />
    </Card>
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

/**
 * What the course card's moving preview will show, before the course is published. It reads
 * `enabled` and `resolved`, not `state`, so it is the same while Elevate has previews switched off.
 * No line when no clip would be made.
 */
function PreviewLine({ course }: { course: CourseView }) {
  const { go } = useEditor()
  const { preview } = course
  const { resolved } = preview
  const video = resolved ? preview.videos.find((v) => v.mediaId === resolved.mediaId) : undefined
  const line = !preview.enabled
    ? 'The course card has no moving preview.'
    : resolved && video && video.changesLeft > 0
      ? `The course card plays ${COURSE_PREVIEW.lengthSeconds} seconds of ${video.itemTitle}, from ${formatPreviewStart(resolved.startSeconds)}. Anyone can see it.`
      : null
  return line ? (
    <p className="text-small text-ink-secondary">
      {line}{' '}
      <button
        type="button"
        className="font-semibold text-brand-fg hover:underline"
        onClick={() => go({ tab: 'details' })}
      >
        Change
      </button>
    </p>
  ) : null
}
