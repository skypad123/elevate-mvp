import type { CourseView } from '@elevate/core'
import { EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { CourseTrail } from '../../components/course-trail'
import { CurriculumEditor } from '../../components/curriculum-editor'
import { DetailsForm } from '../../components/details-form'
import { EditBar } from '../../components/edit-bar'
import { PrerequisitesEditor } from '../../components/prerequisites-editor'
import { PublishPanel } from '../../components/publish-panel'
import { useCourse } from '../../lib/courses'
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

type Tab = 'curriculum' | 'map' | 'details' | 'publish'
const TABS: Tab[] = ['curriculum', 'map', 'details', 'publish']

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
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t === params.get('tab')) ?? 'curriculum') as Tab
  const setTab = (next: string) => setParams({ tab: next }, { replace: true })
  const { phase } = useEditSession().state
  const detailsKey = useEditorKey('details', course.data)

  // Someone who pressed a button to edit, or who just made the course, is there to edit it.
  const start = useStartEditing(id)
  const location = useLocation()
  const navigate = useNavigate()
  const toEdit = course.isSuccess && !!(location.state as { edit?: boolean } | null)?.edit
  useEffect(() => {
    if (!toEdit) return
    // Not at once: in development React mounts the page twice, and would ask for the lock twice.
    const soon = setTimeout(() => {
      navigate('.', { replace: true, state: null })
      void start()
    })
    return () => clearTimeout(soon)
  }, [toEdit, navigate, start])

  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(course.error)} />
    )
  const c = course.data
  // Published, or discarded by someone else. After a takeover the page stays, with what was typed.
  if (c.showing === 'published' && phase === 'reading')
    return course.isFetching ? (
      <Skeleton className="h-96 w-full" />
    ) : (
      <Navigate to={path(`/courses/${id}`)} replace />
    )
  // Only a draft can be edited (ADR 021, ADR 023), and only by the tab that holds its lock (ADR
  // 022). The tabs still show everything in it.
  const locked = !isDraft(c) || phase !== 'editing'
  const label = versionLabel(nextVersion(c))
  const home = currentVersion(c)

  return (
    <SaveTrackerProvider>
      <CourseTrail course={{ id: home?.id ?? id, title: c.title }} here={`Draft ${label}`} />
      <EditBar
        course={c}
        heading={
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 tabIndex={-1} className="text-h1 text-ink tabular-nums focus:outline-none">
              Draft {label}
            </h1>
            <SaveIndicator />
          </div>
        }
      />
      <DraftNote course={c} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger
            value="publish"
            className={
              !c.checklist.ok
                ? 'after:ml-1.5 after:inline-block after:size-1.5 after:rounded-full after:bg-accent-line'
                : ''
            }
          >
            Publish
          </TabsTrigger>
        </TabsList>
        <TabsContent value="curriculum">
          <CurriculumEditor course={c} locked={locked} />
        </TabsContent>
        <TabsContent value="map">
          <PrerequisitesEditor course={c} locked={locked} />
        </TabsContent>
        <TabsContent value="details">
          <DetailsForm key={detailsKey} course={c} locked={locked} />
        </TabsContent>
        <TabsContent value="publish">
          <PublishPanel course={c} onGoTo={setTab} />
        </TabsContent>
      </Tabs>
    </SaveTrackerProvider>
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
  return note ? (
    <p className="mb-5 max-w-reading text-small text-ink-secondary 2xl:max-w-4xl">{note}</p>
  ) : null
}
