import {
  type ArtefactView,
  COURSE_CATEGORIES,
  COURSE_PREVIEW,
  type CourseView as Course,
  formatPreviewStart,
  formatSgd,
} from '@elevate/core'
import {
  Badge,
  Card,
  CardHeader,
  cn,
  DescriptionList,
  EmptyState,
  formatDate,
  MediaPreview,
  PageHeader,
  RichTextView,
  Skeleton,
  statusLabel,
  statusTone,
  WithAside,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import {
  ArrowLeft,
  CheckCircle2,
  FileAudio,
  FileText,
  Film,
  HelpCircle,
  Lock,
  XCircle,
} from 'lucide-react'
import { Link, useParams } from 'react-router'
import { api } from '../lib/api'
import { useSupportCourse } from '../lib/queries'

const ICON = { video: Film, audio: FileAudio, text: FileText, quiz: HelpCircle } as const

/** One course, as its learners have it: everything in it, and nothing to change. */
export function CourseView() {
  const { courseId = '' } = useParams()
  const query = useSupportCourse(courseId)
  if (query.isPending) return <Skeleton className="h-80 w-full" />
  if (query.isError)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(query.error)} />
    )
  return <CourseBody course={query.data} />
}

function CourseBody({ course }: { course: Course }) {
  const t = useT()
  const lessonTitle = new Map(course.lessons.map((l) => [l.id, l.title]))
  const pictures = [course.thumbnail?.url, course.preview.clipUrl].flatMap((url) => url ?? [])

  return (
    <>
      <Link
        to={`/organisations/${course.profile.id}`}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {course.profile.displayName}
      </Link>
      <PageHeader
        eyebrow={
          COURSE_CATEGORIES.find((c) => c.slug === course.category)?.label ?? course.category
        }
        title={course.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              by {course.profile.displayName} · {formatSgd(course.priceCents, { showFree: true })}
            </span>
            <Badge tone={statusTone[course.status]}>{t(`status.course.${course.status}`)}</Badge>
            <span className="tabular-nums">
              v{course.version.major}.{course.version.minor}
            </span>
            {course.publishedAt ? (
              <span className="text-ink-tertiary">published {formatDate(course.publishedAt)}</span>
            ) : null}
          </span>
        }
      />

      {/* A course that was published and is not live now: who still has what is shown here. */}
      {course.publishedAt && course.status !== 'live' ? (
        <p
          role="status"
          className="mb-6 rounded-card border border-border-strong bg-surface-muted px-4 py-3 text-small text-ink"
        >
          {course.status === 'replaced'
            ? 'A newer version replaced this one. The learners enrolled in it keep it, and it is never on sale again.'
            : `This is the version published last, which enrolled learners still have. The course is ${course.status === 'archived' ? 'archived' : 'on hold'}, so it is off its course site and takes no new learners.`}
        </p>
      ) : null}

      <WithAside
        aside={
          <>
            <Card as="section">
              <CardHeader
                title="Readiness"
                description="The same checklist its teacher sees before publishing."
              />
              {course.checklist.ok ? (
                <p className="flex items-center gap-2 text-small text-success">
                  <CheckCircle2 className="size-4" /> All checks pass
                </p>
              ) : (
                <ul className="space-y-2">
                  {course.checklist.problems.map((p) => (
                    <li
                      key={`${p.code}-${p.lessonId ?? ''}-${p.artefactId ?? ''}`}
                      className="flex items-start gap-2 text-small text-danger"
                    >
                      <XCircle className="mt-0.5 size-4 shrink-0" /> {p.message}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card as="section">
              <CardHeader title="Organisation" />
              <DescriptionList
                items={[
                  {
                    label: 'Name',
                    value: (
                      <Link
                        to={`/organisations/${course.profile.id}`}
                        className="font-semibold text-brand-fg hover:underline"
                      >
                        {course.profile.displayName}
                      </Link>
                    ),
                  },
                  { label: 'Owner', value: course.profile.ownerEmail },
                  {
                    label: 'Payments',
                    value: course.profile.payable ? 'Can be paid' : 'Cannot be paid yet',
                  },
                  { label: 'Lessons', value: course.lessons.length },
                  {
                    label: 'Items',
                    value: course.lessons.reduce((n, l) => n + l.artefacts.length, 0),
                  },
                ]}
              />
            </Card>
          </>
        }
      >
        <Card as="section">
          <CardHeader title="Course page" description="What learners will read before enrolling." />
          <div
            className={cn(
              'grid grid-cols-1 items-start gap-6',
              pictures.length > 0 && 'xl:grid-cols-[20rem_minmax(0,1fr)]',
            )}
          >
            {pictures.length > 0 ? (
              // The pictures the course card shows, beside the words of its page.
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1">
                {pictures.map((url) => (
                  <img
                    key={url}
                    src={url}
                    alt=""
                    className="aspect-[4/3] w-full rounded-card object-cover"
                  />
                ))}
              </div>
            ) : null}
            <div className="min-w-0 max-w-reading space-y-4">
              <p className="text-body-lg text-ink-secondary">{course.summary}</p>
              <RichTextView doc={course.descriptionJson} />
              <p className="text-small text-ink-tertiary">{hoverPreviewLine(course)}</p>
            </div>
          </div>
        </Card>

        <section className="space-y-4">
          <h2 className="text-h2 text-ink">Curriculum</h2>
          {course.lessons.map((lesson, index) => (
            <Card key={lesson.id} as="article" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-eyebrow text-ink-secondary">Lesson {index + 1}</p>
                  <h3 className="text-h3 text-ink">{lesson.title}</h3>
                  {lesson.summary ? (
                    <p className="mt-1 text-small text-ink-secondary">{lesson.summary}</p>
                  ) : null}
                </div>
                {lesson.prerequisiteIds.length ? (
                  <p className="flex items-center gap-1 text-note text-ink-tertiary">
                    <Lock className="size-3.5" /> Requires{' '}
                    {lesson.prerequisiteIds.map((id) => lessonTitle.get(id) ?? '?').join(', ')}
                  </p>
                ) : null}
              </div>
              <ol className="space-y-4">
                {lesson.artefacts.map((artefact) => (
                  <ArtefactPreview key={artefact.id} artefact={artefact} />
                ))}
              </ol>
            </Card>
          ))}
        </section>
      </WithAside>
    </>
  )
}

function ArtefactPreview({ artefact }: { artefact: ArtefactView }) {
  const Icon = ICON[artefact.type]
  return (
    <li className="rounded-card border border-border bg-surface-muted/40 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon className="size-4 text-brand-fg" />
        <span className="font-semibold text-ink">{artefact.title}</span>
        <Badge>{statusLabel(artefact.type)}</Badge>
        {artefact.media ? (
          <Badge tone={statusTone[artefact.media.status]}>
            {statusLabel(artefact.media.status)}
          </Badge>
        ) : null}
        {artefact.durationSeconds ? (
          <span className="ml-auto text-note text-ink-tertiary">
            {Math.max(1, Math.round(artefact.durationSeconds / 60))} min
          </span>
        ) : null}
      </div>
      {(artefact.type === 'video' || artefact.type === 'audio') && artefact.media ? (
        artefact.media.status === 'ready' ? (
          <MediaPreview api={api} assetId={artefact.media.id} className="max-w-reading" />
        ) : (
          <p className="text-small text-ink-tertiary">Media is {artefact.media.status}.</p>
        )
      ) : null}
      {artefact.type === 'text' ? (
        <RichTextView doc={artefact.contentJson} className="max-w-reading" />
      ) : null}
      {artefact.type === 'quiz' && artefact.quiz ? (
        <div className="space-y-3">
          <p className="text-note text-ink-tertiary">
            Pass mark {artefact.quiz.passMarkPercent}% · {artefact.quiz.maxAttempts} attempt
            {artefact.quiz.maxAttempts === 1 ? '' : 's'}
            {artefact.quiz.timeLimitMinutes ? ` · ${artefact.quiz.timeLimitMinutes} min limit` : ''}
          </p>
          <ol className="grid grid-cols-1 gap-x-8 gap-y-4 xl:grid-cols-2">
            {artefact.quiz.questions.map((q, i) => (
              <li key={q.id} className="text-small">
                <p className="font-semibold text-ink">
                  {i + 1}. {q.prompt}
                </p>
                <ul className="mt-1 space-y-0.5 pl-4">
                  {q.options.map((o) => (
                    <li
                      key={o.id}
                      className={o.correct ? 'font-semibold text-success' : 'text-ink-secondary'}
                    >
                      {o.correct ? '✓ ' : '· '}
                      {o.text}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </li>
  )
}

/** Whether the course card's hover preview is on, and which video and second the rule picks. */
function hoverPreviewLine(course: Course): string {
  const { preview } = course
  if (!preview.enabled) return 'Hover preview: off'
  const resolved = preview.resolved
  const video = resolved ? preview.videos.find((v) => v.mediaId === resolved.mediaId) : undefined
  if (!resolved || !video) return 'Hover preview: none (no video)'
  return `Hover preview: ${COURSE_PREVIEW.lengthSeconds} seconds of ${video.lessonTitle}: ${video.itemTitle}, from ${formatPreviewStart(resolved.startSeconds)}`
}
