import { COURSE_CATEGORIES } from '@elevate/core'
import {
  Badge,
  EmptyState,
  formatDate,
  PageHeader,
  Skeleton,
  statusLabel,
  statusTone,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { CourseMoves, CourseStateNote } from '../../components/course-state'
import { CurriculumEditor } from '../../components/curriculum-editor'
import { DetailsForm } from '../../components/details-form'
import { EditBar } from '../../components/edit-bar'
import { PrerequisitesEditor } from '../../components/prerequisites-editor'
import { PublishPanel } from '../../components/publish-panel'
import { VersionsPanel } from '../../components/versions-panel'
import { useCourse, usePublishedCourse } from '../../lib/courses'
import { useCurrentProfile } from '../../lib/profile'
import { SaveIndicator, SaveTrackerProvider } from '../../lib/save-tracker'
import {
  EditSessionProvider,
  useEditorKey,
  useEditSession,
  useStartEditing,
} from '../../lib/use-edit-session'
import { isDraft, versionLabel } from '../../lib/versions'

type Tab = 'curriculum' | 'map' | 'details' | 'publish' | 'versions'
const TABS: Tab[] = ['curriculum', 'map', 'details', 'publish', 'versions']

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
  // Someone who reads a draft can look at what learners have instead. Editing goes on in the draft.
  const [wantsPublished, setWantsPublished] = useState(false)
  const hasBoth =
    course.data?.showing === 'draft' &&
    course.data.publishedAt !== null &&
    course.data.status !== 'archived' &&
    phase === 'reading'
  const published = usePublishedCourse(id, hasBoth && wantsPublished)
  const shown = hasBoth && wantsPublished ? (published.data ?? course.data) : course.data
  const detailsKey = useEditorKey('details', shown)

  // Someone who just made the course is there to edit it.
  const start = useStartEditing(id)
  const location = useLocation()
  const navigate = useNavigate()
  const fresh = course.isSuccess && !!(location.state as { edit?: boolean } | null)?.edit
  useEffect(() => {
    if (!fresh) return
    // Not at once: in development React mounts the page twice, and would ask for the lock twice.
    const soon = setTimeout(() => {
      navigate('.', { replace: true, state: null })
      void start()
    })
    return () => clearTimeout(soon)
  }, [fresh, navigate, start])

  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError || !shown)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(course.error)} />
    )
  const c = shown
  // Only a draft can be edited (ADR 021, ADR 023), and only by the tab that holds its lock (ADR
  // 022). The tabs still show everything in the course.
  const locked = !isDraft(c) || phase !== 'editing'

  return (
    <SaveTrackerProvider>
      <Link
        to={path('/courses')}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Courses
      </Link>
      <PageHeader
        eyebrow={COURSE_CATEGORIES.find((k) => k.slug === c.category)?.label ?? c.category}
        title={c.title}
        actions={
          <CourseMoves
            course={c}
            published={
              hasBoth ? { shown: c.showing === 'published', show: setWantsPublished } : null
            }
          />
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[c.status]}>{statusLabel(c.status)}</Badge>
            {c.publishedAt || c.version.major > 1 ? (
              <span className="font-semibold text-ink tabular-nums">{versionLabel(c.version)}</span>
            ) : null}
            <span className="text-ink-tertiary">
              {c.enrolCount} enrolled · updated {formatDate(c.updatedAt)}
            </span>
            <SaveIndicator />
          </span>
        }
      />
      <CourseStateNote course={c} />
      <EditBar course={c} />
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
          {c.publishedAt || c.versions.length > 1 ? (
            <TabsTrigger value="versions">Versions</TabsTrigger>
          ) : null}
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
        <TabsContent value="versions">
          <VersionsPanel course={c} />
        </TabsContent>
      </Tabs>
    </SaveTrackerProvider>
  )
}
