import { EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { CourseStatusBadge } from '../../components/course-status'
import { CourseTrail } from '../../components/course-trail'
import { CurriculumEditor } from '../../components/curriculum-editor'
import { DetailsForm } from '../../components/details-form'
import { PrerequisitesEditor } from '../../components/prerequisites-editor'
import { usePublishedCourse } from '../../lib/courses'
import { useCurrentProfile } from '../../lib/profile'
import { SaveTrackerProvider } from '../../lib/save-tracker'
import { currentVersion, versionLabel } from '../../lib/versions'

const TABS = ['curriculum', 'map', 'details']

/** A published version as its learners have it, to look at. It is changed in a draft. */
export function InsideCoursePage() {
  const { id = '' } = useParams()
  const { path } = useCurrentProfile()
  const course = usePublishedCourse(id, true)
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'curriculum'

  if (course.isPending) return <Skeleton className="h-96 w-full" />
  if (course.isError)
    return (
      <EmptyState tone="danger" title="Could not load course" body={errorMessage(course.error)} />
    )
  const c = course.data
  if (!c.publishedAt) return <Navigate to={path(`/courses/${id}`)} replace />
  const label = versionLabel(c.version)
  return (
    <SaveTrackerProvider>
      <CourseTrail course={{ id: currentVersion(c)?.id ?? id, title: c.title }} here={label} />
      <div className="mb-5 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 tabIndex={-1} className="text-h1 text-ink tabular-nums focus:outline-none">
            {label}
          </h1>
          <CourseStatusBadge status={c.status} />
        </div>
        <p className="text-small text-ink-secondary">
          This is what learners have. To change it, go back to the course and open a draft.
        </p>
      </div>
      <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
        </TabsList>
        <TabsContent value="curriculum">
          <CurriculumEditor course={c} locked />
        </TabsContent>
        <TabsContent value="map">
          <PrerequisitesEditor course={c} locked />
        </TabsContent>
        <TabsContent value="details">
          <DetailsForm course={c} locked />
        </TabsContent>
      </Tabs>
    </SaveTrackerProvider>
  )
}
