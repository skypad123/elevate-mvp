import type { CourseView } from '@elevate/core'
import { Button, Dialog, useToast } from '@elevate/web-ui'
import { Archive, ArchiveRestore, ExternalLink, PencilLine } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCourseActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditSession, useStartEditing } from '../lib/use-edit-session'

type Move = 'unpublish' | 'archive' | 'restore'

const count = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/** An unpublished course: a draft with a published version that its learners keep. */
export const wasPublished = (course: Pick<CourseView, 'status' | 'publishedAt'>) =>
  course.status === 'draft' && course.publishedAt !== null

/**
 * The moves a course can make from where it is, for the page header: unpublish or archive a live
 * course, archive a draft, restore an archived one. Publishing has its own tab, with the checklist.
 * Someone who may not publish sees only the link to the course page.
 */
export function CourseMoves({ course }: { course: CourseView }) {
  const { can, profile } = useCurrentProfile()
  const actions = useCourseActions(course.id)
  const { track, pending } = useSaveTracker()
  const { toast } = useToast()
  const { session } = useEditSession()
  const start = useStartEditing(course.id)
  const [asked, setAsked] = useState<Exclude<Move, 'restore'> | null>(null)
  const [busy, setBusy] = useState<Move | null>(null)
  const mayMove = can('course.publish')

  async function move(to: Move, done: { title: string; description: string }) {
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
            : actions.restoreCourse(),
      )
      toast({ tone: 'success', ...done })
      // They unpublished it to edit it.
      if (to === 'unpublish') await start()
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
      {mayMove && course.status !== 'archived' ? (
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
        <Button icon={PencilLine} onClick={() => setAsked('unpublish')}>
          Unpublish to edit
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
        title="Unpublish this course?"
        description="It goes back to draft, so you can change it and publish it again."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              loading={busy === 'unpublish'}
              onClick={() =>
                void move('unpublish', {
                  title: 'The course is a draft again',
                  description: 'Publish it when your changes are ready.',
                })
              }
            >
              Unpublish
            </Button>
          </>
        }
      >
        <Consequences course={course}>
          <li>It leaves your course site, and nobody new can enrol until you publish it again.</li>
        </Consequences>
      </Dialog>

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

/** Above the builder's tabs: why the course can or cannot be edited, and who sees what. */
export function CourseStateNote({ course }: { course: CourseView }) {
  const { can } = useCurrentProfile()
  const mayMove = can('course.publish')
  const learners = course.enrolCount > 0 ? count(course.enrolCount) : null
  const one = course.enrolCount === 1
  const has = one ? 'has' : 'have'
  const note =
    course.status === 'live'
      ? {
          title: 'This course is live, so it cannot be edited.',
          body: mayMove
            ? 'Unpublish it to make changes.'
            : 'Ask the owner or a manager to unpublish it.',
        }
      : course.status === 'archived'
        ? {
            title: 'This course is archived.',
            body: `${
              mayMove
                ? 'Restore it to draft to edit or publish it.'
                : 'The owner or a manager can restore it to draft.'
            }${learners ? ` Your ${learners} still ${has} it.` : ''}`,
          }
        : wasPublished(course)
          ? {
              title: 'This course is unpublished.',
              body: `${
                learners
                  ? `Your ${learners} still ${has} the version published last, and ${one ? 'gets' : 'get'} the changes when you publish again.`
                  : 'It comes back to your course site when you publish it again.'
              }`,
            }
          : null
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
