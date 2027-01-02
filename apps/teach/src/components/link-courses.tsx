import type { ClassCourseLink, ClassCourseRef, CourseSummary } from '@elevate/core'
import { ActionMenu, Button, Card, CardHeader, cn, Dialog, Input, Skeleton } from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { BookOpen, Check, ExternalLink, Link2, Unlink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCourses } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { versionLabel } from '../lib/versions'
import { CourseStatusBadge } from './course-status'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function CourseThumb({ url, className }: { url: string | null; className?: string }) {
  return (
    <span
      className={cn(
        'flex aspect-[4/3] w-16 shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-sunken text-ink-tertiary',
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <BookOpen className="size-5" aria-hidden />
      )}
    </span>
  )
}

/** A course that can be ticked: one of the organisation's, or an older version linked already. */
type Choice = Pick<ClassCourseRef, 'id' | 'title' | 'status'> & {
  thumbnailUrl: string | null
  about: string
  locked: boolean
}

const choiceOf = (course: CourseSummary): Choice => ({
  id: course.id,
  title: course.title,
  status: course.status,
  thumbnailUrl: course.thumbnailUrl,
  about: `${versionLabel(course.version)} · ${plural(course.lessonCount, 'lesson')}`,
  locked: false,
})

const majorOf = (course: ClassCourseRef) => (course.major === null ? '' : `v${course.major} · `)

/**
 * Picks the courses a class or a class template is linked to: none, one or several (ADR 027). Any
 * published course can be linked, on hold too. One whose lessons someone with a seat uses stays.
 */
export function LinkCoursesDialog({
  open,
  onOpenChange,
  linked,
  onSave,
  what = 'class',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  linked: readonly (ClassCourseRef & Partial<ClassCourseLink>)[]
  /** Answers false when it was refused, and has said why. */
  onSave: (courseIds: string[]) => Promise<boolean>
  what?: 'class' | 'template'
}) {
  const courses = useCourses()
  const [picked, setPicked] = useState<readonly string[]>([])
  const [find, setFind] = useState('')
  const [busy, setBusy] = useState(false)
  const before = linked.map((c) => c.id).join()
  useEffect(() => {
    if (!open) return
    setPicked(before ? before.split(',') : [])
    setFind('')
  }, [open, before])

  const own = (courses.data ?? []).filter((c) => c.status === 'live' || c.status === 'on_hold')
  const older = linked.filter((c) => !own.some((o) => o.id === c.id))
  const choices: Choice[] = [
    ...own.map((c) => ({
      ...choiceOf(c),
      locked: linked.find((l) => l.id === c.id)?.locked ?? false,
    })),
    ...older.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      thumbnailUrl: null,
      about: `${majorOf(c)}${plural(c.lessons ?? 0, 'lesson')}`,
      locked: c.locked ?? false,
    })),
  ]
  const wanted = find.trim().toLowerCase()
  const shown = choices.filter((c) => c.title.toLowerCase().includes(wanted))
  const changed = picked.join() !== before

  async function save() {
    setBusy(true)
    const done = await onSave([...picked])
    setBusy(false)
    if (done) onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Link courses to this ${what}`}
      className="flex max-h-[calc(100dvh-32px)] max-w-2xl flex-col overflow-y-auto"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button icon={Link2} loading={busy} disabled={!changed} onClick={() => void save()}>
            {before || picked.length === 0
              ? 'Save courses'
              : `Link ${plural(picked.length, 'course')}`}
          </Button>
        </>
      }
    >
      {courses.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : courses.isError ? (
        <p className="text-small text-danger">{errorMessage(courses.error)}</p>
      ) : choices.length === 0 ? (
        <p className="text-small text-ink-secondary">
          None of your courses is published yet. You can link one here once it is.
        </p>
      ) : (
        <div className="space-y-4">
          {choices.length > 4 ? (
            <Input
              type="search"
              aria-label="Find a course by its title"
              placeholder="Find a course"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          ) : null}
          <ul className="max-h-80 space-y-2 overflow-y-auto p-0.5">
            {shown.map((course) => {
              const on = picked.includes(course.id)
              return (
                <li key={course.id}>
                  <label
                    className={cn(
                      'flex items-center gap-4 rounded-control border p-3 transition-colors',
                      on ? 'border-brand bg-brand-tint/40' : 'border-border bg-surface',
                      course.locked ? 'cursor-default' : 'cursor-pointer',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-[var(--brand)]"
                      checked={on}
                      disabled={course.locked}
                      onChange={() =>
                        setPicked(
                          on ? picked.filter((id) => id !== course.id) : [...picked, course.id],
                        )
                      }
                    />
                    <CourseThumb url={course.thumbnailUrl} className="hidden sm:flex" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-small-strong text-ink">
                        {course.title}
                      </span>
                      <span className="block text-note text-ink-secondary">{course.about}</span>
                      {course.locked ? (
                        <span className="block text-note text-ink-secondary">
                          Stays linked: people with a seat use its lessons.
                        </span>
                      ) : null}
                    </span>
                    <CourseStatusBadge status={course.status} />
                  </label>
                </li>
              )
            })}
            {shown.length === 0 ? (
              <li className="text-small text-ink-secondary">No course with that title.</li>
            ) : null}
          </ul>
          <ul className="space-y-2 border-t border-border pt-4 text-small text-ink">
            {[
              'You choose which lessons go with which session.',
              what === 'class'
                ? 'The class shows on each course’s page, with its own price.'
                : 'Each class made from the template shows on these courses’ pages.',
              what === 'class'
                ? 'If a course goes on hold or is archived, the class carries on.'
                : 'If a course gets a new major version, the template moves to it.',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-brand-fg" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  )
}

/** The courses a class or a template is linked to, and how much of each it uses. */
export function CoursesCard({
  courses,
  onSave,
  note,
  alone,
  what = 'class',
}: {
  courses: readonly ClassCourseLink[]
  /** Left out for someone who may only look. */
  onSave?: (courseIds: string[]) => Promise<boolean>
  note?: string | null
  /** What it says when no course is linked. */
  alone: string
  what?: 'class' | 'template'
}) {
  const { path } = useCurrentProfile()
  const navigate = useNavigate()
  const all = useCourses()
  const [open, setOpen] = useState(false)
  const thumbOf = (id: string) => all.data?.find((c) => c.id === id)?.thumbnailUrl ?? null
  return (
    <Card as="section">
      <CardHeader
        title="Courses"
        description={
          courses.length === 0
            ? alone
            : 'Learners with a seat can open the lessons you put in a session, and only those.'
        }
      />
      {courses.length > 0 ? (
        <ul className="divide-y divide-border">
          {courses.map((course) => (
            <li key={course.id} className="flex items-start gap-3 py-3 first:pt-0">
              <CourseThumb url={thumbOf(course.id)} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-small-strong text-ink">{course.title}</p>
                <p className="text-note text-ink-secondary">
                  {majorOf(course)}
                  {course.planned} of {plural(course.lessons, 'lesson')} used
                </p>
                {course.status === 'on_hold' || course.status === 'archived' ? (
                  <p className="mt-1">
                    <CourseStatusBadge status={course.status} />
                  </p>
                ) : null}
              </div>
              <ActionMenu
                label={`Actions for ${course.title}`}
                entries={[
                  {
                    key: 'open',
                    label: 'Open course',
                    icon: ExternalLink,
                    onSelect: () => navigate(path(`/courses/${course.id}`)),
                  },
                  ...(onSave
                    ? [
                        {
                          key: 'unlink',
                          label: 'Unlink',
                          icon: Unlink,
                          disabled: course.locked,
                          detail: course.locked
                            ? 'People with a seat use its lessons.'
                            : course.planned > 0
                              ? `Takes its ${plural(course.planned, 'lesson')} out of the sessions.`
                              : undefined,
                          onSelect: () =>
                            void onSave(courses.filter((c) => c.id !== course.id).map((c) => c.id)),
                        },
                      ]
                    : []),
                ]}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {onSave ? (
        <Button
          variant="secondary"
          icon={Link2}
          className="mt-3 w-full"
          onClick={() => setOpen(true)}
        >
          {courses.length === 0 ? 'Link courses' : 'Link another course'}
        </Button>
      ) : null}
      {note ? <p className="mt-3 text-note text-ink-secondary">{note}</p> : null}
      {onSave ? (
        <LinkCoursesDialog
          open={open}
          onOpenChange={setOpen}
          linked={courses}
          onSave={onSave}
          what={what}
        />
      ) : null}
    </Card>
  )
}
