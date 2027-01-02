import { COURSE_CATEGORIES, type CourseSummary, type CreateCourse, formatSgd } from '@elevate/core'
import {
  type ActionEntry,
  ActionMenu,
  Button,
  Dialog,
  EmptyState,
  formatDate,
  Input,
  NativeSelect,
  PageHeader,
  Skeleton,
  Table,
  Tabs,
  TabsList,
  TabsTrigger,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
  useToast,
} from '@elevate/web-ui'
import { errorMessage, fieldErrors } from '@elevate/web-ui/portal'
import { useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ExternalLink,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCourseMoves } from '../../components/course-moves'
import { CourseStatusBadge } from '../../components/course-status'
import { NothingAssigned, useIsGiven } from '../../components/nothing-assigned'
import { type CourseMove, courseKeys, createCourse, useCourses } from '../../lib/courses'
import { useCurrentProfile } from '../../lib/profile'
import { versionLabel } from '../../lib/versions'

/** The filters, by their value in the address. Archived courses are only under their own. */
const FILTERS: Array<{ key: string; label: string; holds: (c: CourseSummary) => boolean }> = [
  { key: 'current', label: 'Current', holds: (c) => c.status !== 'archived' },
  { key: 'on-sale', label: 'On sale', holds: (c) => c.status === 'live' },
  { key: 'on-hold', label: 'On hold', holds: (c) => c.status === 'on_hold' },
  { key: 'not-published', label: 'Not published', holds: (c) => c.status === 'draft' },
  { key: 'archived', label: 'Archived', holds: (c) => c.status === 'archived' },
]

export function CoursesPage() {
  const courses = useCourses()
  const { can } = useCurrentProfile()
  // Staff fix existing content; starting a course is the teacher's to do.
  const canCreate = can('course.create')
  const isGiven = useIsGiven()
  const [params, setParams] = useSearchParams()
  // The dashboard's New course button comes here with the form open.
  const [open, setOpen] = useState(canCreate && params.has('new'))
  const [find, setFind] = useState('')
  const all = courses.data ?? []
  const filters = FILTERS.map((f) => ({ ...f, count: all.filter(f.holds).length })).filter(
    // One that holds nothing is only in the way, unless the address names it.
    (f) => f.key === 'current' || f.count > 0 || f.key === params.get('show'),
  )
  const filter = filters.find((f) => f.key === params.get('show')) ?? filters[0]
  const wanted = find.trim().toLowerCase()
  const shown = all.filter(
    (c) => filter?.holds(c) && (!wanted || c.title.toLowerCase().includes(wanted)),
  )
  return (
    <>
      <PageHeader
        eyebrow="Courses"
        title="Your courses"
        className="mb-5"
        actions={
          canCreate ? (
            <Button icon={Plus} onClick={() => setOpen(true)}>
              New course
            </Button>
          ) : undefined
        }
      />
      {courses.isPending ? (
        <Skeleton className="h-96 w-full rounded-card" />
      ) : courses.isError ? (
        <EmptyState
          tone="danger"
          title="Could not load courses"
          body={errorMessage(courses.error)}
        />
      ) : all.length === 0 && isGiven ? (
        <NothingAssigned icon={BookOpen} />
      ) : all.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses yet"
          body="Start with a title and a category. You can change both later."
          action={
            canCreate ? (
              <Button icon={Plus} onClick={() => setOpen(true)}>
                Create your first course
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Toolbar className="items-end">
            <Tabs
              className="min-w-0 max-w-full"
              value={filter?.key}
              onValueChange={(next) =>
                setParams(next === 'current' ? {} : { show: next }, { replace: true })
              }
            >
              <TabsList className="border-b-0">
                {filters.map((f) => (
                  <TabsTrigger key={f.key} value={f.key}>
                    {f.label} ({f.count})
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Input
              type="search"
              aria-label="Find a course by its title"
              placeholder="Find a course"
              wrapperClassName="w-full sm:w-72"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </Toolbar>
          {shown.length > 0 ? (
            <CourseTable courses={shown} />
          ) : (
            <EmptyState
              icon={BookOpen}
              title={wanted ? 'No course with that title' : 'No courses here'}
              body={
                wanted
                  ? 'Try other words, or look under another filter.'
                  : 'Courses you no longer offer are under Archived.'
              }
            />
          )}
        </>
      )}
      <NewCourseDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

const MENU: Record<Exclude<CourseMove, 'discard'>, Omit<ActionEntry, 'key' | 'onSelect'>> = {
  hold: {
    label: 'Put on hold',
    icon: Pause,
    detail: 'No new learners for now. It leaves your course site until you reopen it.',
  },
  resume: {
    label: 'Take new learners',
    icon: Play,
    detail: 'Puts it back on your course site.',
  },
  archive: {
    label: 'Archive',
    icon: Archive,
    detail: 'For a course you no longer offer. It moves out of this list.',
  },
  restore: { label: 'Restore', icon: ArchiveRestore },
  delete: { label: 'Delete', icon: Trash2, danger: true, detail: 'This cannot be undone.' },
}

function CourseTable({ courses }: { courses: CourseSummary[] }) {
  const { path, profile } = useCurrentProfile()
  const moves = useCourseMoves()
  const entriesOf = (course: CourseSummary): ActionEntry[] => [
    ...moves.movesOf(course).flatMap((move) =>
      move === 'discard'
        ? []
        : [
            {
              ...MENU[move],
              // A draft that was never published is only put away.
              ...(move === 'archive' && course.status === 'draft'
                ? { detail: 'Puts it away. You can restore it.' }
                : {}),
              key: move,
              onSelect: () => moves.ask(move, course),
            },
          ],
    ),
    ...(course.status === 'live'
      ? [
          {
            key: 'view',
            label: 'View course page',
            icon: ExternalLink,
            detail: 'Opens your course site.',
            href: `${profile?.siteUrl ?? ''}/course/${course.slug}`,
          },
        ]
      : []),
  ]
  return (
    <>
      <Table>
        <THead>
          <tr>
            <TH className="w-full">Course</TH>
            <TH className="hidden md:table-cell">Status</TH>
            <TH className="hidden xl:table-cell">Published</TH>
            <TH className="hidden lg:table-cell">Draft</TH>
            <TH className="hidden text-right xl:table-cell">Learners</TH>
            <TH className="hidden 2xl:table-cell">Last changed</TH>
            <TH>
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {courses.map((c) => (
            <TR key={c.id}>
              <TD className="min-w-52">
                <Link
                  to={path(`/courses/${c.id}`)}
                  className="group flex items-center gap-4 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span className="hidden aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-sunken text-ink-tertiary sm:flex">
                    {c.thumbnailUrl ? (
                      <img src={c.thumbnailUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <BookOpen className="size-6" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words text-body-strong text-ink group-hover:underline">
                      {c.title}
                    </span>
                    <span className="block text-note text-ink-tertiary">
                      {c.lessonCount} lesson{c.lessonCount === 1 ? '' : 's'} ·{' '}
                      {formatSgd(c.priceCents, { showFree: true })}
                    </span>
                  </span>
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
                  <CourseStatusBadge status={c.status} />
                </div>
                <div className="mt-2 lg:hidden">
                  <Drafts course={c} />
                </div>
              </TD>
              <TD className="hidden md:table-cell">
                <CourseStatusBadge status={c.status} />
              </TD>
              <TD className="hidden font-semibold tabular-nums xl:table-cell">
                {c.publishedAt ? versionLabel(c.version) : <None />}
              </TD>
              <TD className="hidden whitespace-nowrap lg:table-cell">
                {c.drafts.length > 0 ? <Drafts course={c} /> : <None />}
              </TD>
              <TD className="hidden text-right tabular-nums xl:table-cell">{c.enrolCount}</TD>
              <TD className="hidden whitespace-nowrap text-ink-secondary tabular-nums 2xl:table-cell">
                {formatDate(c.updatedAt)}
              </TD>
              <TD className="text-right align-top md:align-middle">
                {moves.movesOf(c).includes('restore') ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={ArchiveRestore}
                    loading={moves.isBusy('restore', c.id)}
                    onClick={() => moves.ask('restore', c)}
                  >
                    Restore
                  </Button>
                ) : (
                  <ActionMenu label={`Actions for ${c.title}`} entries={entriesOf(c)} />
                )}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {moves.dialog}
    </>
  )
}

const None = () => <span className="font-normal text-ink-tertiary">None</span>

/** The drafts of a course, each with the way in and who is in it. */
function Drafts({ course }: { course: CourseSummary }) {
  const { path } = useCurrentProfile()
  if (course.drafts.length === 0) return null
  return (
    <ul className="space-y-1.5">
      {course.drafts.map((draft) => (
        <li key={`${draft.courseId}-${versionLabel(draft.version)}`}>
          <Link
            to={path(`/courses/${draft.courseId}/draft`)}
            className="font-semibold text-brand-fg tabular-nums hover:underline"
          >
            Draft {versionLabel(draft.version)}
          </Link>
          <span className="flex items-center gap-1 text-note text-ink-tertiary">
            {draft.editor ? (
              <>
                <Lock className="size-3.5 shrink-0" aria-hidden /> {draft.editor} is editing now
              </>
            ) : (
              `Started ${draft.startedBy ? `by ${draft.startedBy}, ` : ''}${formatDate(draft.startedAt)}`
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

function NewCourseDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { profileId, path } = useCurrentProfile()
  const { toast } = useToast()
  const [form, setForm] = useState<CreateCourse>({ title: '', category: 'craft-making' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      const course = await createCourse(profileId, form)
      await queryClient.invalidateQueries({ queryKey: courseKeys.list(profileId) })
      onOpenChange(false)
      navigate(path(`/courses/${course.id}/draft`), { state: { edit: true } })
    } catch (error) {
      setErrors(fieldErrors(error))
      toast({ tone: 'danger', title: 'Could not create course', description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New course"
      description="A working title is fine. Everything can be changed in the draft."
    >
      <form onSubmit={submit} className="space-y-4">
        <Input
          label="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          error={errors.title}
          autoFocus
          required
          minLength={3}
        />
        <NativeSelect
          label="Category"
          value={form.category}
          onChange={(e) =>
            setForm({ ...form, category: e.target.value as CreateCourse['category'] })
          }
          error={errors.category}
        >
          {COURSE_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create and open draft
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
