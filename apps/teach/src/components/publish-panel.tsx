import {
  COURSE_PREVIEW,
  type CourseView,
  formatPreviewStart,
  type PublishProblem,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  statusLabel,
  statusTone,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { CheckCircle2, Send, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCourseActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useEditSession } from '../lib/use-edit-session'
import { isDraft, nextVersion, versionLabel } from '../lib/versions'
import { PublishDialog } from './publish-dialog'

type Tab = 'curriculum' | 'map' | 'details' | 'publish'

const TAB_FOR_CODE: Record<PublishProblem['code'], Tab | 'settings'> = {
  title: 'details',
  summary: 'details',
  category: 'details',
  description: 'details',
  thumbnail: 'details',
  price: 'details',
  no_lessons: 'curriculum',
  empty_lesson: 'curriculum',
  media_not_ready: 'curriculum',
  empty_text: 'curriculum',
  empty_quiz: 'curriculum',
  incomplete_quiz: 'curriculum',
  prerequisites: 'map',
  stripe: 'settings',
}

export function PublishPanel({
  course,
  onGoTo,
}: {
  course: CourseView
  onGoTo: (tab: Tab) => void
}) {
  const actions = useCourseActions(course.id)
  const { path, can } = useCurrentProfile()
  const { track, pending } = useSaveTracker()
  const { toast } = useToast()
  const { session, state } = useEditSession()
  // Publishing under someone would end their turn with work unsaved, and the API refuses it.
  const editor = state.phase === 'reading' && course.lock ? course.lock.name : null
  const [busy, setBusy] = useState(false)
  const { checklist } = course
  const draft = isDraft(course)
  // The first publication of a course needs no list of changes.
  const asks = course.publishedAt !== null || course.version.major > 1
  const [asking, setAsking] = useState(false)
  const lessonTitle = new Map(course.lessons.map((l) => [l.id, l.title]))
  const totalItems = course.lessons.reduce((n, l) => n + l.artefacts.length, 0)
  const previewLine = cardPreviewLine(course)
  const totalMinutes = Math.round(
    course.lessons.reduce(
      (n, l) => n + l.artefacts.reduce((m, a) => m + (a.durationSeconds ?? 0), 0),
      0,
    ) / 60,
  )

  /** Saves what is typed. Says so, and answers false, when something cannot be saved. */
  async function saved(): Promise<boolean> {
    const left = await session.saveAll()
    if (left.length === 0) return true
    toast({
      tone: 'danger',
      title: 'Not published',
      description: `Not saved: ${left.join(', ')}. Check it and publish again.`,
    })
    return false
  }

  async function press() {
    setBusy(true)
    try {
      if (!(await saved())) return
      if (asks) setAsking(true)
      else await publish()
    } finally {
      setBusy(false)
    }
  }

  async function publish(note?: string) {
    setBusy(true)
    try {
      const done = await track(actions.publishCourse(note))
      setAsking(false)
      toast({
        tone: 'success',
        title: asks ? `${versionLabel(done.version)} is published` : 'Your course is live',
        description:
          done.status === 'replaced'
            ? 'The learners who have this version have your changes.'
            : asks
              ? 'It is on your course site now.'
              : 'Learners can find it on your course site now.',
      })
    } catch {
      // toasted by actions
    } finally {
      setBusy(false)
    }
  }

  return (
    <WithAside
      aside={
        <Card as="section" className="space-y-4">
          <CardHeader
            title="Status"
            action={<Badge tone={statusTone[course.status]}>{statusLabel(course.status)}</Badge>}
          />
          <p className="text-small text-ink-secondary">
            {course.lessons.length} lesson{course.lessons.length === 1 ? '' : 's'} · {totalItems}{' '}
            item{totalItems === 1 ? '' : 's'}
            {totalMinutes ? ` · about ${totalMinutes} min` : ''}
          </p>
          {previewLine ? (
            <div className="space-y-2">
              <p className="text-small text-ink-secondary">{previewLine}</p>
              <Button variant="ghost" size="sm" onClick={() => onGoTo('details')}>
                Change
              </Button>
            </div>
          ) : null}
          {!draft ? (
            <p className="text-small text-ink-secondary">
              {course.status === 'live'
                ? 'Learners find it on your course site and can enrol.'
                : course.status === 'replaced'
                  ? 'Only the learners who already have this version see it.'
                  : 'It is not on your course site. Restore it to draft before you publish it.'}
            </p>
          ) : can('course.publish') ? (
            <div className="space-y-2">
              <Button
                variant="accent"
                size="lg"
                className="w-full"
                icon={Send}
                loading={busy}
                // A save on its way belongs to what is published.
                disabled={!checklist.ok || pending > 0 || editor !== null}
                onClick={() => void press()}
              >
                {asks ? `Publish ${versionLabel(nextVersion(course))}` : 'Publish'}
              </Button>
              <p className="text-note text-ink-tertiary">
                {editor
                  ? `${editor} is editing. Wait until they are done, or take over, to publish.`
                  : asks
                    ? 'You see what it changes, and for whom, before anything is published.'
                    : 'It goes on your course site at once. You can change it later while it stays on sale.'}
              </p>
            </div>
          ) : (
            <p className="text-small text-ink-secondary">
              Publishing a course is for the owner or a manager.
            </p>
          )}
        </Card>
      }
    >
      <Card as="section">
        <CardHeader
          title="Readiness checklist"
          description="Everything here must pass before you can publish."
        />
        {checklist.ok ? (
          <p className="flex items-center gap-2 text-body text-success">
            <CheckCircle2 className="size-5" /> {draft ? 'Ready to publish.' : 'Everything passes.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {checklist.problems.map((p) => {
              const target = TAB_FOR_CODE[p.code]
              return (
                <li
                  key={`${p.code}-${p.lessonId ?? ''}-${p.artefactId ?? ''}`}
                  className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2"
                >
                  <span className="flex items-start gap-2 text-small text-ink">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />
                    <span>
                      {p.message}
                      {p.lessonId ? (
                        <span className="text-ink-tertiary"> · {lessonTitle.get(p.lessonId)}</span>
                      ) : null}
                    </span>
                  </span>
                  {target === 'settings' ? (
                    <Button asChild variant="ghost" size="sm">
                      <Link to={path('/settings?section=payments')}>Open settings</Link>
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => onGoTo(target)}>
                      Fix
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {asking ? (
        <PublishDialog
          course={course}
          busy={busy}
          onCancel={() => setAsking(false)}
          onPublish={(note) => void publish(note)}
        />
      ) : null}
    </WithAside>
  )
}

/**
 * What the course card's hover preview will show, before the course is published. It reads `enabled`
 * and `resolved`, not `state`, so it is the same while Elevate has previews switched off. No line when no clip would be made.
 */
function cardPreviewLine(course: CourseView): string | null {
  if (!isDraft(course)) return null
  const { preview } = course
  if (!preview.enabled) return 'Card preview: off.'
  const resolved = preview.resolved
  const video = resolved ? preview.videos.find((v) => v.mediaId === resolved.mediaId) : undefined
  if (!resolved || !video || video.changesLeft <= 0) return null
  return `Card preview: ${COURSE_PREVIEW.lengthSeconds} seconds of ${video.lessonTitle}: ${video.itemTitle}, from ${formatPreviewStart(resolved.startSeconds)}. Anyone can see it once the course is live.`
}
