import {
  Button,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { ArrowLeft } from 'lucide-react'
import { Navigate, useParams } from 'react-router'
import { CoursePaths } from '../../components/course-paths'
import { CourseStatusBadge } from '../../components/course-status'
import { CourseTrail } from '../../components/course-trail'
import { CurriculumEditor } from '../../components/curriculum-editor'
import { DetailsForm } from '../../components/details-form'
import { stableId, usePublishedCourse } from '../../lib/courses'
import { EditorProvider, type EditorTab, useEditor } from '../../lib/editor'
import { useCurrentProfile } from '../../lib/profile'
import { SaveTrackerProvider } from '../../lib/save-tracker'
import { currentVersion, versionLabel } from '../../lib/versions'

/** A published version as its learners have it, to look at. It is changed in a draft. */
export function InsideCoursePage() {
  const { id = '' } = useParams()
  const { path } = useCurrentProfile()
  const course = usePublishedCourse(id, true)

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
      <EditorProvider course={c} locked>
        <Inside />
      </EditorProvider>
    </SaveTrackerProvider>
  )
}

function Inside() {
  const { place, go } = useEditor()
  return (
    <Tabs
      value={place.tab === 'publish' ? 'curriculum' : place.tab}
      onValueChange={(tab) => go({ tab: tab as EditorTab })}
    >
      <TabsList>
        <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
        <TabsTrigger value="map">Map</TabsTrigger>
        <TabsTrigger value="details">Details</TabsTrigger>
      </TabsList>
      <TabsContent value="curriculum">
        <UpToLessons />
        <CurriculumEditor />
      </TabsContent>
      <TabsContent value="map">
        <CoursePaths />
      </TabsContent>
      <TabsContent value="details">
        <DetailsForm />
      </TabsContent>
    </Tabs>
  )
}

/** A phone shows the lessons or what is in one, so there it needs a way back to them. */
function UpToLessons() {
  const { place, go } = useEditor()
  if (place.atStart) return null
  const { lesson, item } = place
  return (
    <Button
      variant="ghost"
      size="sm"
      icon={ArrowLeft}
      className="mb-3 max-w-full lg:hidden"
      onClick={() => go({ lesson: item && lesson ? stableId(lesson) : '' })}
    >
      <span className="truncate">{item && lesson ? lesson.title : 'Lessons'}</span>
    </Button>
  )
}
