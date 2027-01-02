import type { CourseView } from '@elevate/core'
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { ArrowLeft, Eye } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useBlocker, useLocation, useNavigate, useParams } from 'react-router'
import { CoursePaths } from '../../components/course-paths'
import { CoursePreview } from '../../components/course-preview'
import { CurriculumEditor } from '../../components/curriculum-editor'
import { DetailsForm } from '../../components/details-form'
import { EditBar } from '../../components/edit-bar'
import { PublishPanel } from '../../components/publish-panel'
import { UndoBar, UploadsPanel } from '../../components/uploads-panel'
import { stableId, useCourse, useProcessing } from '../../lib/courses'
import {
  EditorProvider,
  type EditorTab,
  useEditor,
  useUploads,
  useWithoutDeleted,
} from '../../lib/editor'
import { KINDS } from '../../lib/item-facts'
import { useCurrentProfile } from '../../lib/profile'
import { SaveIndicator, SaveTrackerProvider } from '../../lib/save-tracker'
import {
  EditSessionProvider,
  useEditorKey,
  useEditSession,
  useStartEditing,
} from '../../lib/use-edit-session'
import {
  currentVersion,
  isDraft,
  nextVersion,
  publishedSince,
  versionLabel,
} from '../../lib/versions'

/** One draft of a course, with everything in it. The course's own page is `CoursePage`. */
export function CourseBuilder() {
  const { id = '' } = useParams()
  return (
    <EditSessionProvider key={id} courseId={id}>
      <Builder id={id} />
    </EditSessionProvider>
  )
}

function Builder({ id }: { id: string }) {
  const { path } = useCurrentProfile()
  const course = useCourse(id)
  const shown = useWithoutDeleted(course.data)
  useProcessing(course.data)
  const { phase } = useEditSession().state

  // Someone who pressed a button to edit, or who just made the course, is there to edit it.
  const start = useStartEditing(id)
  const location = useLocation()
  const navigate = useNavigate()
  const toEdit = course.isSuccess && !!(location.state as { edit?: boolean } | null)?.edit
  useEffect(() => {
    if (!toEdit) return
    // Not at once: in development React mounts the page twice, and would ask for the lock twice.
    const soon = setTimeout(() => {
      navigate({ search: location.search }, { replace: true, state: null })
      void start()
    })
    return () => clearTimeout(soon)
  }, [toEdit, navigate, start, location.search])

  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError || !shown)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(course.error)} />
    )
  // Published, or discarded by someone else. After a takeover the page stays, with what was typed.
  if (shown.showing === 'published' && phase === 'reading')
    return course.isFetching ? (
      <Skeleton className="h-96 w-full" />
    ) : (
      <Navigate to={path(`/courses/${id}`)} replace />
    )
  // Only a draft can be edited (ADR 021, ADR 023), and only by the tab that holds its lock (ADR
  // 022). The tabs still show everything in it.
  const locked = !isDraft(shown) || phase !== 'editing'
  return (
    <SaveTrackerProvider>
      <EditorProvider course={shown} locked={locked}>
        <Draft />
      </EditorProvider>
    </SaveTrackerProvider>
  )
}

function Draft() {
  const { course, place, go } = useEditor()
  const { session } = useEditSession()
  const detailsKey = useEditorKey('details', course)
  const [previewing, setPreviewing] = useState(false)
  const left = course.checklist.problems.length
  const preview = async () => {
    // What is shown is what was saved, and the last words may be a moment old.
    await session.saveAll({ patient: false })
    setPreviewing(true)
  }
  return (
    <>
      <EditBar
        course={course}
        heading={<Heading />}
        saved={<SaveIndicator />}
        actions={
          <Button variant="ghost" size="sm" icon={Eye} onClick={() => void preview()}>
            Preview
          </Button>
        }
      />
      <Tabs value={place.tab} onValueChange={(tab) => go({ tab: tab as EditorTab })}>
        {/* A phone that is inside a lesson has its whole screen for it. */}
        <TabsList className={place.tab === 'curriculum' && !place.atStart ? 'max-lg:hidden' : ''}>
          <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="publish">
            Publish
            {left > 0 ? (
              <Badge className="ml-2">
                {left}
                <span className="max-sm:sr-only"> to finish</span>
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="curriculum">
          <CurriculumEditor />
        </TabsContent>
        <TabsContent value="map">
          <CoursePaths />
        </TabsContent>
        <TabsContent value="details">
          <DetailsForm key={detailsKey} />
        </TabsContent>
        <TabsContent value="publish">
          <PublishPanel />
        </TabsContent>
      </Tabs>
      <DraftNote course={course} />
      <UploadsPanel />
      <UndoBar />
      <StayForUploads />
      {previewing ? (
        <CoursePreview
          course={course}
          start={{ lessonId: place.lesson?.id ?? null, itemId: place.item?.id ?? null }}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
    </>
  )
}

/**
 * The course, which draft of it this is, and the way back: to the course, or on a phone, which
 * shows one thing at a time, from an item to its lesson and from a lesson to the list.
 */
function Heading() {
  const { course, place, go } = useEditor()
  const { path } = useCurrentProfile()
  const label = `Draft ${versionLabel(nextVersion(course))}`
  const { lesson, item } = place
  const inside = place.tab === 'curriculum' && !place.atStart && lesson
  const back =
    'flex size-9 shrink-0 items-center justify-center rounded-control text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
  const number = lesson ? course.lessons.indexOf(lesson) + 1 : 0
  return (
    <>
      {inside ? (
        <div className="flex w-full min-w-0 items-center gap-2 lg:hidden">
          <button
            type="button"
            className={back}
            aria-label={item ? `Back to ${lesson.title}` : 'Back to the lessons'}
            onClick={() => go({ lesson: item ? stableId(lesson) : '' })}
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="truncate text-h3 text-ink">{item ? item.title : lesson.title}</p>
            <p className="truncate text-note text-ink-secondary">
              {item ? `${KINDS[item.type].label} in lesson ${number}` : `Lesson ${number}`} ·{' '}
              {label}
            </p>
          </div>
        </div>
      ) : null}
      <div
        className={`flex min-w-0 max-w-full items-center gap-2 ${inside ? 'max-lg:hidden' : ''}`}
      >
        <Link
          to={path(`/courses/${currentVersion(course)?.id ?? course.id}`)}
          className={back}
          aria-label={`Back to ${course.title}`}
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 tabIndex={-1} className="min-w-0 truncate text-h3 text-ink focus:outline-none">
          {course.title}
        </h1>
        <Badge tone="brand" className="tabular-nums">
          {label}
        </Badge>
      </div>
    </>
  )
}

/** Leaving would stop the files that are on their way, so it asks first. */
function StayForUploads() {
  const busy = useUploads().some((u) => u.state === 'uploading' || u.state === 'waiting')
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      busy && currentLocation.pathname !== nextLocation.pathname,
  )
  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => !open && blocker.reset?.()}
      title="Leave while files are uploading?"
      description="The files that have not arrived yet are not added to your course. Everything else is saved."
      footer={
        <>
          <Button variant="ghost" onClick={() => blocker.proceed?.()}>
            Leave
          </Button>
          <Button onClick={() => blocker.reset?.()}>Stay</Button>
        </>
      }
    />
  )
}

/** Who sees what until this draft is published, and what cannot be done in it. */
function DraftNote({ course }: { course: CourseView }) {
  const from = course.versions.find((v) => v.id === course.id)?.copiedFrom
  const since = publishedSince(course)
  const note =
    course.status === 'archived'
      ? 'This course is archived. Restore it to edit it.'
      : course.publishedAt
        ? `Learners have ${versionLabel(course.version)} until you publish. What is published can be changed here, but not deleted: for that, start a new edition.`
        : from
          ? `A full copy of ${versionLabel(from)}. Everyone who has v${from.major} keeps it when you publish.${
              since
                ? ` ${versionLabel(since)} was published after this copy was made, so its changes are not in here.`
                : ''
            }`
          : null
  return note ? <p className="mt-8 max-w-reading text-note text-ink-tertiary">{note}</p> : null
}
