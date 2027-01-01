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
import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { CourseMoves, CourseStateNote } from '../../components/course-state'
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

type Tab = 'curriculum' | 'map' | 'details' | 'publish'
const TABS: Tab[] = ['curriculum', 'map', 'details', 'publish']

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

  // Someone who just made the course is there to edit it.
  const start = useStartEditing(id)
  const location = useLocation()
  const navigate = useNavigate()
  const fresh = course.isSuccess && !!(location.state as { edit?: boolean } | null)?.edit
  useEffect(() => {
    if (!fresh) return
    navigate('.', { replace: true, state: null })
    void start()
  }, [fresh, navigate, start])

  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(course.error)} />
    )
  const c = course.data
  // Only a draft can be edited (ADR 021), and only by the tab that holds its lock (ADR 022). The
  // tabs still show everything in the course.
  const locked = c.status !== 'draft' || phase !== 'editing'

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
        actions={<CourseMoves course={c} />}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[c.status]}>{statusLabel(c.status)}</Badge>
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
