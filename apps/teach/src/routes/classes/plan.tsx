import type { ClassDetail, ClassPlanView } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  NativeSelect,
  PageHeader,
  Skeleton,
  useToast,
} from '@elevate/web-ui'
import { ApiError, errorMessage } from '@elevate/web-ui/portal'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ClassFiles } from '../../components/class-files'
import {
  BEFORE,
  type Changes,
  changeLesson,
  coverageLine,
  groupLessons,
  LESSON_SET_STARTED,
  lessonChoices,
  lessonsBody,
  NONE,
  type PlanLesson,
  type PlanSet,
  planSets,
  pruneChanges,
  type SetKey,
} from '../../lib/class-plan'
import {
  classRefusal,
  formatBlockSpan,
  useClass,
  useClassActions,
  usePlan,
} from '../../lib/classes'
import { useCurrentProfile } from '../../lib/profile'

/**
 * `classes/:id/plan`: what each block of a class covers, and its files
 * (docs/designs/scheduled-classes-materials.md, entry 6.6).
 */
export function ClassPlanPage() {
  const { id = '' } = useParams()
  const { path } = useCurrentProfile()
  const query = useClass(id)
  const plan = usePlan(id)

  const back = (
    <Link
      to={path(`/classes/${id}`)}
      className="mb-4 inline-flex items-center gap-1.5 text-small font-semibold text-brand-fg hover:underline"
    >
      <ArrowLeft className="size-4" />
      {query.data?.name ?? 'Class'}
    </Link>
  )
  if (query.isPending || plan.isPending)
    return (
      <>
        {back}
        <Skeleton className="h-96 w-full rounded-card" />
      </>
    )
  // A failed background read keeps its last data: PlanView stays mounted so unsaved lesson
  // changes survive, and the action that caused the read has already shown its error.
  if (query.isError && !query.data)
    return (
      <>
        {back}
        <EmptyState
          tone="danger"
          title={
            query.error instanceof ApiError && query.error.status === 404
              ? 'Class not found'
              : 'Could not load the class'
          }
          body={errorMessage(query.error)}
        />
      </>
    )
  if (plan.isError && !plan.data)
    return (
      <>
        {back}
        <EmptyState tone="danger" title="Could not load the plan" body={errorMessage(plan.error)} />
      </>
    )
  return (
    <>
      {back}
      <PlanView detail={query.data} plan={plan.data} refetch={() => void plan.refetch()} />
    </>
  )
}

function PlanView({
  detail,
  plan,
  refetch,
}: {
  detail: ClassDetail
  plan: ClassPlanView
  refetch: () => void
}) {
  const { can } = useCurrentProfile()
  const actions = useClassActions()
  const { toast } = useToast()
  const [changes, setChanges] = useState<Changes>(() => new Map())
  const [refused, setRefused] = useState<ReadonlyMap<string, string>>(() => new Map())
  const [busy, setBusy] = useState(false)

  const manages = can('class.manage')
  const cancelled = detail.status === 'cancelled'
  const readOnly = !manages || !plan.editable
  const zone = detail.timeZone
  const sets = planSets(plan)
  // Only what still differs from the saved plan; a new plan view keeps every such change.
  const current = pruneChanges(plan, changes)
  const groups = groupLessons(plan, current)
  const dirty = current.size > 0

  const choose = (lesson: PlanLesson, key: SetKey) => {
    setChanges(changeLesson(plan, current, lesson.id, key))
    setRefused((prev) => {
      if (!prev.has(lesson.id)) return prev
      const next = new Map(prev)
      next.delete(lesson.id)
      return next
    })
  }

  function discard() {
    setChanges(new Map())
    setRefused(new Map())
  }

  async function save() {
    setRefused(new Map())
    setBusy(true)
    try {
      await actions.savePlanLessons(detail.id, lessonsBody(plan, current))
      setChanges(new Map())
      toast({ tone: 'success', title: 'Plan saved' })
    } catch (error) {
      const lessonIds =
        error instanceof ApiError && error.code === 'plan_set_started'
          ? (error.details as { lessonIds?: unknown } | undefined)?.lessonIds
          : undefined
      if (Array.isArray(lessonIds)) {
        const ids = lessonIds.filter((x): x is string => typeof x === 'string')
        // Those lessons go back to their saved sets, each with the reason under it.
        const next = new Map(current)
        for (const lessonId of ids) next.delete(lessonId)
        setChanges(next)
        setRefused(new Map(ids.map((lessonId) => [lessonId, LESSON_SET_STARTED])))
      }
      toast({
        tone: 'danger',
        title: 'Could not save the plan',
        description: classRefusal(error),
      })
      refetch()
    } finally {
      setBusy(false)
    }
  }

  const row = (lesson: PlanLesson) => {
    const { locked, allowed } = lessonChoices(plan, lesson, readOnly)
    const value = current.get(lesson.id) ?? lesson.saved
    const reason = refused.get(lesson.id)
    return (
      <li key={lesson.id} className="py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 xl:flex-col xl:items-stretch">
          <span className="min-w-40 flex-1 text-body text-ink xl:flex-none">
            {lesson.title}
            {current.has(lesson.id) ? (
              <Badge tone="warning" className="ml-2 align-middle">
                Not saved
              </Badge>
            ) : null}
          </span>
          <NativeSelect
            aria-label={`Set for ${lesson.title}`}
            value={value}
            onChange={(e) => choose(lesson, e.target.value)}
            disabled={locked || busy}
            wrapperClassName="w-full sm:w-80 xl:w-full"
          >
            {sets.map((set) => (
              <option key={set.key} value={set.key} disabled={!allowed.includes(set.key)}>
                {optionLabel(set, zone)}
              </option>
            ))}
            <option value={NONE} disabled={!allowed.includes(NONE)}>
              Not in this class
            </option>
          </NativeSelect>
        </div>
        {reason ? (
          <p role="alert" className="mt-1 text-small text-danger">
            {reason}
          </p>
        ) : null}
      </li>
    )
  }

  const unplanned = groups.get(NONE) ?? []

  return (
    <>
      <PageHeader
        eyebrow={detail.name}
        title="Plan"
        description="Choose what each block covers. A block’s lessons and files open for every learner with a seat when the block starts, whether or not the learner attends. A lesson in no set is not part of this class."
      />
      <p className="-mt-4 mb-6 text-body text-ink">
        {coverageLine(plan.coverage.planned, plan.coverage.course)}.
      </p>

      {cancelled ? (
        <div
          role="status"
          className="mb-6 rounded-card border border-border bg-surface-muted px-4 py-3 text-small text-ink"
        >
          This class was cancelled, so its plan cannot change. A file can still be removed.
        </div>
      ) : null}

      {/* A board: the sets stand beside each other, so a lesson can be seen moving between them. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2 3xl:grid-cols-3 [&>*]:min-w-0">
        {sets.map((set) => {
          const lessons = groups.get(set.key) ?? []
          return (
            <Card as="section" key={set.key}>
              <CardHeader
                title={set.label}
                description={
                  set.startsAt && set.endsAt
                    ? formatBlockSpan({ startsAt: set.startsAt, endsAt: set.endsAt }, zone)
                    : undefined
                }
              />
              {set.key === BEFORE ? (
                <div className="mb-4 rounded-control border border-warning bg-warning-tint px-3 py-2 text-small text-ink">
                  Every learner with a seat can read this set as soon as they have paid. That is
                  before the withdrawal deadline, so a learner can read or download it and still
                  withdraw.
                </div>
              ) : null}
              {set.started ? (
                <p className="mb-4 text-small text-ink-secondary">
                  Learners can already open this set. A lesson or file in it can move only to
                  another set that is already open, and a lesson cannot be taken out of the class.
                </p>
              ) : null}
              {lessons.length === 0 ? (
                <p className="text-small text-ink-tertiary">No lessons in this set.</p>
              ) : (
                <ul className="divide-y divide-border">{lessons.map(row)}</ul>
              )}
              <ClassFiles
                classId={detail.id}
                set={set}
                sets={sets}
                manages={manages}
                cancelled={cancelled}
                total={plan.filesCount}
                max={plan.maxFiles}
              />
            </Card>
          )
        })}

        <Card as="section">
          <CardHeader title="Not in this class" />
          {unplanned.length === 0 ? (
            <p className="text-small text-ink-tertiary">
              Every lesson of the course is in this class.
            </p>
          ) : (
            <>
              <p className="mb-2 text-small text-ink-secondary">
                These lessons of the course are not part of this class. Learners cannot open them
                through a seat, and they are not counted in a seat’s progress.
              </p>
              <ul className="divide-y divide-border">{unplanned.map(row)}</ul>
            </>
          )}
        </Card>
      </div>

      {dirty ? (
        <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap justify-end gap-2 rounded-card border border-border bg-surface px-4 py-3 shadow-float">
          <Button variant="ghost" disabled={busy} onClick={discard}>
            Discard changes
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Save plan
          </Button>
        </div>
      ) : null}
    </>
  )
}

/** "Before the class", or "Block 2, Sat 7 Mar 2026, 09:30–12:30 SGT". */
function optionLabel(set: PlanSet, zone: string): string {
  if (set.blockId === null || !set.startsAt || !set.endsAt) return set.label
  return `${set.label}, ${formatBlockSpan({ startsAt: set.startsAt, endsAt: set.endsAt }, zone)}`
}
