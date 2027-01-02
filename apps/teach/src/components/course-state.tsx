import type { CourseView } from '@elevate/core'
import { Button, Dialog, useToast } from '@elevate/web-ui'
import { Archive, ArchiveRestore, ExternalLink, EyeOff, PencilLine, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCourseActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditSession, useStartEditing } from '../lib/use-edit-session'
import { nextVersion, publishedSince, versionLabel } from '../lib/versions'
import { NewMajorVersion } from './versions-panel'

type Move = 'unpublish' | 'archive' | 'restore' | 'edit' | 'discard'

const count = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/** An unpublished course: a draft with a published version that its learners keep. */
export const wasPublished = (course: Pick<CourseView, 'status' | 'publishedAt'>) =>
  course.status === 'draft' && course.publishedAt !== null

/**
 * The moves a course can make from where it is, for the page header: open or discard the draft of a
 * published course, start its next major version, take a live one off sale, archive it, restore an
 * archived one. Publishing has its own tab, with the checklist. Someone who may not publish can open
 * a draft, and no more.
 *
 * `published` switches the page between the draft and what learners have; it is null when there is
 * only one of them.
 */
export function CourseMoves({
  course,
  published,
}: {
  course: CourseView
  published?: { shown: boolean; show: (published: boolean) => void } | null
}) {
  const { can, profile } = useCurrentProfile()
  const actions = useCourseActions(course.id)
  const { track, pending } = useSaveTracker()
  const { toast } = useToast()
  const { session } = useEditSession()
  const start = useStartEditing(course.id)
  const [asked, setAsked] = useState<'unpublish' | 'archive' | 'discard' | null>(null)
  const [busy, setBusy] = useState<Move | null>(null)
  const mayMove = can('course.publish')
  // A published course that is on sale or replaced, which gets changes from a draft beside it.
  const beside = course.status === 'live' || course.status === 'replaced'
  const draft = beside && course.showing === 'draft'

  async function edit() {
    setBusy('edit')
    try {
      await track(actions.startDraft())
      await start()
    } catch {
      // toasted by actions
    } finally {
      setBusy(null)
    }
  }

  async function move(to: Exclude<Move, 'edit'>, done: { title: string; description: string }) {
    setBusy(to)
    try {
      const left = to === 'archive' ? await session.saveAll() : []
      if (left.length > 0) {
        toast({
          tone: 'danger',
          title: 'Not archived',
          description: `Not saved: ${left.join(', ')}. Check it and try again.`,
        })
        return
      }
      await track(
        to === 'unpublish'
          ? actions.unpublishCourse()
          : to === 'archive'
            ? actions.archiveCourse()
            : to === 'discard'
              ? actions.discardDraft()
              : actions.restoreCourse(),
      )
      toast({ tone: 'success', ...done })
    } catch {
      // toasted by actions
    } finally {
      setBusy(null)
      setAsked(null)
    }
  }

  return (
    <>
      {course.status === 'live' ? (
        <Button asChild variant="ghost">
          <a
            href={`${profile?.siteUrl ?? ''}/course/${course.slug}`}
            target="_blank"
            rel="noreferrer"
          >
            View course page <ExternalLink className="size-4" />
          </a>
        </Button>
      ) : null}
      {published ? (
        <Button variant="ghost" onClick={() => published.show(!published.shown)}>
          {published.shown ? 'Back to the draft' : `Show ${versionLabel(course.version)}`}
        </Button>
      ) : null}
      {mayMove && course.status !== 'archived' && course.status !== 'replaced' ? (
        <Button
          variant={course.status === 'live' ? 'ghost' : 'secondary'}
          icon={Archive}
          disabled={pending > 0}
          onClick={() => setAsked('archive')}
        >
          Archive
        </Button>
      ) : null}
      {mayMove && course.status === 'live' ? (
        <Button variant="ghost" icon={EyeOff} onClick={() => setAsked('unpublish')}>
          Take off sale
        </Button>
      ) : null}
      {published?.shown ? null : <NewMajorVersion course={course} />}
      {mayMove && (draft || (course.status === 'draft' && course.publishedAt)) ? (
        <Button
          variant="ghost"
          icon={Trash2}
          disabled={pending > 0}
          onClick={() => setAsked('discard')}
        >
          Discard draft
        </Button>
      ) : null}
      {can('course.editDraft') && beside && !draft && !published?.shown ? (
        <Button icon={PencilLine} loading={busy === 'edit'} onClick={() => void edit()}>
          Edit
        </Button>
      ) : null}
      {mayMove && course.status === 'archived' ? (
        <Button
          icon={ArchiveRestore}
          loading={busy === 'restore'}
          onClick={() =>
            void move('restore', {
              title: 'Back in your drafts',
              description: 'You can edit the course, and publish it when it is ready.',
            })
          }
        >
          Restore to draft
        </Button>
      ) : null}

      <Dialog
        open={asked === 'unpublish'}
        onOpenChange={(open) => !open && setAsked(null)}
        title="Take this course off sale?"
        description="You do not need this to change the course: press Edit, and it stays on sale."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              loading={busy === 'unpublish'}
              onClick={() =>
                void move('unpublish', {
                  title: 'The course is off sale',
                  description: 'Publish it to put it back.',
                })
              }
            >
              Take off sale
            </Button>
          </>
        }
      >
        <Consequences course={course}>
          <li>It leaves your course site, and nobody new can enrol until you publish it again.</li>
          <li>A draft you are working on stays as it is.</li>
        </Consequences>
      </Dialog>

      <Dialog
        open={asked === 'discard'}
        onOpenChange={(open) => !open && setAsked(null)}
        title="Discard this draft?"
        description={`Every change since ${versionLabel(course.version)} is deleted. This cannot be undone. What learners have stays as it is.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy === 'discard'}
              onClick={() =>
                void move('discard', {
                  title: 'The draft is discarded',
                  description: `The course is as it was in ${versionLabel(course.version)}.`,
                })
              }
            >
              Discard draft
            </Button>
          </>
        }
      />

      <Dialog
        open={asked === 'archive'}
        onOpenChange={(open) => !open && setAsked(null)}
        title="Archive this course?"
        description="Use this for a course you no longer offer. You can restore it to draft later."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              loading={busy === 'archive'}
              onClick={() =>
                void move('archive', {
                  title: 'The course is archived',
                  description: 'You find it under Archived on the Courses page.',
                })
              }
            >
              Archive
            </Button>
          </>
        }
      >
        <Consequences course={course}>
          <li>
            {course.status === 'live'
              ? 'It leaves your course site and your list of courses, and nobody new can enrol.'
              : 'It leaves your list of courses, with everything in it kept.'}
          </li>
        </Consequences>
      </Dialog>
    </>
  )
}

/** What taking a course down means for the people who have it. Nothing, which has to be said. */
function Consequences({ course, children }: { course: CourseView; children: ReactNode }) {
  const { profile } = useCurrentProfile()
  return (
    <ul className="list-disc space-y-2 pl-5 text-small text-ink-secondary">
      {children}
      {course.publishedAt ? (
        <>
          <li>
            {course.enrolCount > 0 ? `Your ${count(course.enrolCount)}` : 'Anyone enrolled'} can go
            on learning, with the version published last and all their progress and certificates.
          </li>
          {profile?.classesEnabled ? (
            <li>Any scheduled class goes ahead for everyone with a seat. No new seats are sold.</li>
          ) : null}
        </>
      ) : null}
    </ul>
  )
}

/** Why a published lesson has no delete button (ADR 023). */
const STAYS =
  'Lessons and items that are published can be changed but not deleted. To leave one out, start a new major version.'

/** Above the builder's tabs: why the course can or cannot be edited, and who sees what. */
export function CourseStateNote({ course }: { course: CourseView }) {
  const { can } = useCurrentProfile()
  const mayMove = can('course.publish')
  const learners = course.enrolCount > 0 ? count(course.enrolCount) : null
  const one = course.enrolCount === 1
  const has = one ? 'has' : 'have'
  const now = versionLabel(course.version)
  const since = publishedSince(course)

  function noteOf(): { title: string; body: string } | null {
    if (course.status === 'archived')
      return {
        title: 'This course is archived.',
        body: `${
          mayMove
            ? 'Restore it to draft to edit or publish it.'
            : 'The owner or a manager can restore it to draft.'
        }${learners ? ` Your ${learners} still ${has} it.` : ''}`,
      }
    if (!course.publishedAt) {
      const from = course.versions.find((v) => v.id === course.id)?.copiedFrom
      if (!from) return null
      return {
        title: `This is the next major version, copied from ${versionLabel(from)}.`,
        body: `Nobody sees it until you publish it, and everyone who has v${from.major} keeps v${from.major}.${
          since
            ? ` ${versionLabel(since)} was published after this copy was made, so its changes are not in here.`
            : ''
        }`,
      }
    }
    if (course.status === 'draft')
      return {
        title: 'This course is off sale.',
        body: `${
          learners
            ? `Your ${learners} still ${has} the version published last, and ${one ? 'gets' : 'get'} the changes when you publish again.`
            : 'It comes back to your course site when you publish it again.'
        } ${STAYS}`,
      }
    if (course.showing === 'draft')
      return {
        title: `This is the draft of ${versionLabel(nextVersion(course))}.`,
        body: `${
          course.status === 'live' ? `The course stays on sale as ${now}` : `Learners have ${now}`
        } until you publish the draft. ${STAYS}`,
      }
    if (course.status === 'replaced')
      return {
        title: 'A newer version replaced this one.',
        body: `${learners ? `Your ${learners} ${one ? 'keeps' : 'keep'} it.` : 'Nobody is enrolled in it.'} It is not on sale, and you can still correct it.`,
      }
    return {
      title: `This is ${now}, as learners have it.`,
      body: 'Press Edit to change it. They see nothing of your changes until they are published.',
    }
  }

  const note = noteOf()
  if (!note) return null
  return (
    <div
      role="status"
      className="mb-6 rounded-card border border-border-strong bg-surface-muted px-4 py-3 text-small text-ink"
    >
      <strong className="font-semibold">{note.title}</strong> {note.body}
    </div>
  )
}
