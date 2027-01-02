import { type CourseStatus, type CourseVersion, formatSgd } from '@elevate/core'
import { Button, Dialog } from '@elevate/web-ui'
import { type ReactNode, useState } from 'react'
import { type CourseMove, useCourseMove } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { versionLabel } from '../lib/versions'

/** What the moves need to know of a course: a row of the list has it, and so has a course's page. */
export type MovingCourse = {
  id: string
  title: string
  status: CourseStatus
  version: CourseVersion
  priceCents: number
  /** The learners of all its versions. */
  enrolCount: number
  publishedAt: string | null
}

type Asked = Exclude<CourseMove, 'restore'>

const learners = (n: number) => `${n} enrolled learner${n === 1 ? '' : 's'}`

/**
 * The moves a course can make from where it is (ADR 025), for the list and for the course's page:
 * on hold and back, archived and back, and deleting one that was never published or a draft. Each
 * one but `restore` says what it does first. Render `dialog` once on the page.
 */
export function useCourseMoves(after?: (move: CourseMove, course: MovingCourse) => void) {
  const { can } = useCurrentProfile()
  const move = useCourseMove()
  const [asked, setAsked] = useState<{ move: Asked; course: MovingCourse } | null>(null)
  const [busy, setBusy] = useState<{ move: CourseMove; id: string } | null>(null)

  async function run(what: CourseMove, course: MovingCourse) {
    setBusy({ move: what, id: course.id })
    try {
      if (await move(what, course)) after?.(what, course)
    } finally {
      setBusy(null)
      setAsked(null)
    }
  }

  const close = () => setAsked(null)
  return {
    /** What this person may do with the course as it is, in the order a menu shows it. */
    movesOf(course: MovingCourse): CourseMove[] {
      const moves: CourseMove[] = []
      if (can('course.publish')) {
        if (course.status === 'live') moves.push('hold', 'archive')
        if (course.status === 'on_hold') moves.push('resume', 'archive')
        if (course.status === 'draft') moves.push('archive')
        if (course.status === 'archived') moves.push('restore')
      }
      if (course.status === 'draft' && can('course.delete')) moves.push('delete')
      return moves
    },
    ask(what: CourseMove, course: MovingCourse) {
      if (what === 'restore') void run(what, course)
      else setAsked({ move: what, course })
    },
    isBusy: (what: CourseMove, id: string) => busy?.move === what && busy.id === id,
    dialog: asked ? (
      <MoveDialog
        {...asked}
        busy={busy !== null}
        onCancel={close}
        onConfirm={() => void run(asked.move, asked.course)}
      />
    ) : null,
  }
}

function MoveDialog({
  move,
  course,
  busy,
  onCancel,
  onConfirm,
}: {
  move: Asked
  course: MovingCourse
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const { profile } = useCurrentProfile()
  const version = versionLabel(course.version)
  const keep = (
    <li>
      {course.enrolCount > 0 ? `Your ${learners(course.enrolCount)}` : 'Anyone enrolled'} can go on
      learning, with all their progress and certificates.
    </li>
  )
  const classes = profile?.classesEnabled ? (
    <li>
      Any scheduled class goes ahead for everyone with a seat. Seats that are left stop selling.
    </li>
  ) : null
  const say: Record<
    Asked,
    { title: string; about: string; confirm: string; danger?: boolean; points: ReactNode }
  > = {
    hold: {
      title: 'Put this course on hold?',
      about: 'Use this when you are not taking new learners for now.',
      confirm: 'Put on hold',
      points: (
        <>
          <li>It leaves your course site, and nobody new can enrol until you reopen it.</li>
          {keep}
          {classes}
          <li>You can still edit a draft and publish it. The course stays on hold.</li>
        </>
      ),
    },
    resume: {
      title: 'Take new learners again?',
      about: `${version} goes back on your course site, and anyone can enrol for ${formatSgd(course.priceCents, { showFree: true })}.`,
      confirm: 'Take new learners',
      points: null,
    },
    archive: {
      title: 'Archive this course?',
      about: course.publishedAt
        ? 'Use this for a course you no longer offer. For a pause, put it on hold instead.'
        : 'Use this for a course you are not going on with for now.',
      confirm: 'Archive',
      points: (
        <>
          <li>It moves to Archived on the Courses page, and nobody can edit it there.</li>
          {course.publishedAt ? (
            <>
              <li>It is not on your course site, and nobody new can enrol.</li>
              {keep}
              {classes}
              <li>If you restore it, it comes back on hold, with any draft it had.</li>
            </>
          ) : (
            <li>If you restore it, it comes back as the draft it is now.</li>
          )}
        </>
      ),
    },
    delete: {
      title: course.version.major > 1 ? `Delete ${version}?` : 'Delete this course?',
      about: `Everything written in it is deleted. This cannot be undone.${
        course.version.major > 1 ? ' The published versions stay as they are.' : ''
      }`,
      confirm: 'Delete',
      danger: true,
      points: null,
    },
    discard: {
      title: 'Discard this draft?',
      about: `Every change since ${version} is deleted. This cannot be undone. What learners have stays as it is.`,
      confirm: 'Discard draft',
      danger: true,
      points: null,
    },
  }
  const { title, about, confirm, danger, points } = say[move]
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={title}
      description={
        <>
          <strong className="block font-semibold text-ink">{course.title}</strong>
          {about}
        </>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>
            {confirm}
          </Button>
        </>
      }
    >
      {points ? (
        <ul className="list-disc space-y-2 pl-5 text-small text-ink-secondary">{points}</ul>
      ) : null}
    </Dialog>
  )
}
