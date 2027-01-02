import {
  CLASS_TIME_ZONE,
  type ClassDetail,
  classEnded,
  MAX_REMOVAL_REASON,
  type UpdateClass,
} from '@elevate/core'
import {
  Button,
  Dialog,
  EmptyState,
  FieldGrid,
  focusFirstInvalid,
  PageHeader,
  Skeleton,
  Textarea,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { ApiError, errorMessage, fieldErrors } from '@elevate/web-ui/portal'
import { ArrowLeft, CalendarDays, Link2 } from 'lucide-react'
import { type FormEvent, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  AboutFields,
  bodyOf,
  type ClassFields,
  FormCard,
  fieldsOf,
  InstructorField,
  MoneyFields,
  PlaceFields,
  SitePreview,
} from '../../components/class-fields'
import { LinkCoursesDialog } from '../../components/link-courses'
import { DatedSoFar, SessionRows } from '../../components/session-rows'
import { materialLine, REFUSAL_TEXT, removedBlocks, sessionLabel } from '../../lib/class-plan'
import {
  classRefusal,
  formatBlockSpan,
  formatClassInstant,
  useClass,
  useClassActions,
  useClasses,
  usePlan,
} from '../../lib/classes'
import { useCourses } from '../../lib/courses'
import { useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import {
  blocksOf,
  isDated,
  isUndated,
  newRow,
  problemText,
  rowNotes,
  rowProblems,
  rowsOf,
  type SessionRow,
  timesKey,
} from '../../lib/session-rows'

/** `classes/new` and `classes/:id/edit`. Only the owner and managers set up a class. */
export function ClassFormPage() {
  const { id = '' } = useParams()
  const { can, path, profile } = useCurrentProfile()
  const existing = useClass(id)
  const plan = usePlan(id)

  if (!can('class.manage'))
    return (
      <>
        <PageHeader eyebrow="Classes" title="Set up a class" />
        <EmptyState
          icon={CalendarDays}
          title="Only the owner or a manager can set up a class"
          body="You can still run the sessions of a class you are assigned to instruct."
          action={
            <Button asChild variant="secondary">
              <Link to={path('/classes')}>Back to classes</Link>
            </Button>
          }
        />
      </>
    )
  const failed = existing.error ?? plan.error
  if (id && failed)
    return <EmptyState tone="danger" title="Could not load the class" body={errorMessage(failed)} />
  // Until the organisation has loaded there is no owner to start with as the instructor.
  if (!profile || (id && !(existing.data && plan.data)))
    return <Skeleton className="h-96 w-full rounded-card" />
  if (!existing.data || !plan.data) return <ClassForm initial={null} start={[newRow()]} />
  const material = new Map(
    plan.data.sets.map((s) => [s.blockId, materialLine(s.lessons.length, s.files.length)]),
  )
  const start = rowsOf(existing.data.blocks, existing.data.timeZone).map((row) => ({
    ...row,
    material: material.get(row.id ?? null) ?? '',
  }))
  // Keyed, so opening another class starts from its own values.
  return <ClassForm key={id} initial={existing.data} start={start} />
}

/** The API's sentence for a code that has one. */
const refusal = (code: string): string => REFUSAL_TEXT[code] ?? code

/** The details of an `ApiError` as a plain record, when it has one. */
function detailsOf(error: unknown): Record<string, unknown> {
  return error instanceof ApiError && error.details && typeof error.details === 'object'
    ? (error.details as Record<string, unknown>)
    : {}
}

const people = (n: number, one: string, many: string) =>
  n === 1 ? `1 person ${one}` : `${n} people ${many}`

function ClassForm({ initial, start }: { initial: ClassDetail | null; start: SessionRow[] }) {
  const { path, profile, can } = useCurrentProfile()
  const navigate = useNavigate()
  const { toast } = useToast()
  const actions = useClassActions()
  const classes = useClasses()
  const members = useMembers(can('members.read'))
  const allCourses = useCourses()
  const [params] = useSearchParams()
  const formRef = useRef<HTMLFormElement>(null)

  const timeZone = initial?.timeZone ?? CLASS_TIME_ZONE
  const published = initial?.status === 'published'
  const before = useMemo(
    () => fieldsOf(initial, profile?.owner.id ?? ''),
    [initial, profile?.owner.id],
  )
  // The form keeps the sessions it opened with: the class is read again behind it.
  const [startRows] = useState(start)
  const [fields, setFields] = useState<ClassFields>(before)
  const [rows, setRows] = useState<SessionRow[]>(startRows)
  const [courseIds, setCourseIds] = useState<string[]>(() => params.getAll('course'))
  const [linking, setLinking] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  /** What the API said of a row as it was sent. */
  const [refused, setRefused] = useState<Map<string, string>>(new Map())
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  /** An edit held back until the change to the times is confirmed. */
  const [confirming, setConfirming] = useState<UpdateClass | null>(null)
  /** One reason for every session the save removes (S42). */
  const [removalReason, setRemovalReason] = useState('')
  /** The API asked for a reason: the class was published after the form opened on its draft. */
  const [reasonForced, setReasonForced] = useState(false)

  const change = (patch: Partial<ClassFields>) => setFields((now) => ({ ...now, ...patch }))
  const part = { fields, change, errors }

  const owner = profile?.owner
  const nameOf = (userId: string) =>
    (userId === initial?.instructor.userId
      ? initial.instructor.displayName
      : userId === owner?.id
        ? owner.name
        : members.data?.members.find((m) => m.userId === userId)?.name) ?? ''
  const instructorName = nameOf(fields.instructorUserId)

  const local = rowProblems(rows, timeZone, published)
  const problems = new Map<string, string>()
  for (const row of rows) {
    const mine = refused.get(row.key) ?? local.get(row.key)
    // A row that is half filled in is not pointed out until the form is sent.
    if (mine && (tried || refused.has(row.key) || isDated(row))) problems.set(row.key, mine)
  }
  const notes = rowNotes(rows, timeZone, {
    instructor: { userId: fields.instructorUserId, name: instructorName || 'The instructor' },
    classes: classes.data ?? [],
    classId: initial?.id ?? null,
  })

  const removed = initial
    ? removedBlocks(
        initial.blocks.map((b) => b.id),
        rows.map((r) => r.id),
      )
    : []
  const needsReason = removed.length > 0 && (published || reasonForced)
  const ended =
    published &&
    classEnded(
      initial.blocks.flatMap((b) => (b.endsAt ? [{ endsAt: b.endsAt }] : [])),
      Date.now(),
    )

  /** Only what changed, so the record of an edit to a published class names the right fields. */
  function patchOf(): UpdateClass {
    const now = bodyOf(fields).body
    const was = bodyOf(before).body
    const changed = Object.entries(now).filter(
      ([key, value]) => value !== was[key as keyof typeof was],
    )
    return {
      ...Object.fromEntries(changed),
      ...(JSON.stringify(blocksOf(rows)) === JSON.stringify(blocksOf(startRows))
        ? {}
        : { blocks: blocksOf(rows) }),
    }
  }

  /** Puts what the API refused next to the field or the session it is about. */
  function showRefusal(error: unknown) {
    const found = fieldErrors(error)
    const byRow = new Map<string, string>()
    const say = (row: SessionRow | undefined, message: string) => {
      if (row && !byRow.has(row.key)) byRow.set(row.key, message)
    }
    for (const [key, message] of Object.entries(found)) {
      const match = /^blocks\.(\d+)/.exec(key)
      if (match) say(rows[Number(match[1])], message)
    }
    const details = detailsOf(error)
    const code = error instanceof ApiError ? error.code : ''
    const about = rows.find((r) => r.id === details.blockId)
    if (code === 'blocks_invalid' && Array.isArray(details.problems))
      for (const p of details.problems as { index: number; problem: string }[])
        say(rows[p.index], problemText(p.problem))
    if (code === 'block_frozen' || code === 'block_has_attempts') say(about, errorMessage(error))
    if (code === 'block_set_open') say(about, refusal(code))
    if (code === 'schedule_locked') found.schedule = refusal(code)
    if (code === 'removal_reason_required') {
      found.removalReason = refusal(code)
      setReasonForced(true)
    }
    if (code === 'venue_address_missing') found.venueAddress = refusal(code)
    if (code === 'price_missing') found.priceCents = errorMessage(error)
    if (code === 'instructor_not_member') found.instructorUserId = errorMessage(error)
    if (code === 'capacity_below_taken' && typeof details.taken === 'number')
      found.seats = `${details.taken} seats are taken, so the class needs at least that many.`
    setErrors(found)
    setRefused(byRow)
    toast({
      tone: 'danger',
      title: 'Could not save the class',
      description:
        code === 'class_too_late_for_seat' && typeof details.latestEndsAt === 'string'
          ? `The class must end by ${formatClassInstant(details.latestEndsAt, timeZone)}, 75 days after a learner’s payment.`
          : classRefusal(error),
    })
    focusFirstInvalid(formRef.current)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    setRefused(new Map())
    const { body, errors: found } = bodyOf(fields)
    if (published && fields.delivery === 'in_person' && !fields.venueAddress.trim())
      found.venueAddress = refusal('venue_address_missing')
    if (needsReason && !removalReason.trim())
      found.removalReason = refusal('removal_reason_required')
    setErrors(found)
    if (Object.keys(found).length > 0 || local.size > 0) {
      focusFirstInvalid(formRef.current)
      return
    }
    if (!initial) {
      await save(async () => actions.create({ ...body, courseIds, blocks: blocksOf(rows) }))
      return
    }
    const patch = patchOf()
    if (needsReason) patch.removalReason = removalReason.trim()
    // New times give every seat not counted as attended the right to withdraw with a full
    // refund, at the organisation's cost, so they are confirmed first.
    if (initial.seatsWithChangeRight > 0 && timesKey(rows) !== timesKey(startRows)) {
      setConfirming(patch)
      return
    }
    await saveChanges(patch)
  }

  const saveChanges = (patch: UpdateClass) =>
    save(async () =>
      initial && Object.keys(patch).length > 0 ? actions.update(initial.id, patch) : initial,
    )

  async function save(write: () => Promise<ClassDetail | null>) {
    setBusy(true)
    try {
      const saved = await write()
      toast({ tone: 'success', title: initial ? 'Class saved' : 'Draft class saved' })
      navigate(path(saved ? `/classes/${saved.id}` : '/classes'))
    } catch (error) {
      showRefusal(error)
    } finally {
      setBusy(false)
    }
  }

  const back = initial ? path(`/classes/${initial.id}`) : path('/classes')
  const buttons = (
    <>
      <Button asChild variant="ghost">
        <Link to={back}>Cancel</Link>
      </Button>
      <Button type="submit" form="class-form" loading={busy} disabled={uploading}>
        {initial ? 'Save changes' : 'Save draft'}
      </Button>
    </>
  )
  const linked = (allCourses.data ?? []).filter((c) => courseIds.includes(c.id))
  const showDated = rows.some((r) => r.material !== undefined || isUndated(r)) && rows.length > 1

  return (
    <>
      <Link
        to={back}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> {initial ? initial.name : 'Classes'}
      </Link>
      <PageHeader
        eyebrow="Classes"
        title={initial ? 'Edit class' : 'New class'}
        className="mb-6"
        actions={buttons}
      />
      <form id="class-form" ref={formRef} onSubmit={submit} noValidate>
        <WithAside
          aside={
            <SitePreview
              fields={fields}
              change={change}
              rows={rows}
              instructorName={instructorName}
              onBusy={setUploading}
              foot={
                published
                  ? 'Changes show as soon as you save them.'
                  : 'Nobody sees it until you publish.'
              }
            />
          }
        >
          <FormCard title="About the class">
            <AboutFields {...part} />
          </FormCard>

          <FormCard
            title="Sessions"
            about="Give each session its own date and time. Check-in opens 30 minutes before it starts."
            action={showDated ? <DatedSoFar rows={rows} /> : undefined}
          >
            {errors.schedule ? (
              <p role="alert" className="text-small text-danger">
                {errors.schedule}
              </p>
            ) : null}
            {ended ? (
              <p
                role="status"
                className="rounded-control border border-border bg-surface-muted px-3 py-2 text-small text-ink"
              >
                This class has ended, so no session can be added or given new times. One with no
                attendance can still be removed, with a reason.
              </p>
            ) : null}
            <SessionRows
              rows={rows}
              onChange={(next) => {
                setRows(next)
                setRefused(new Map())
              }}
              timeZone={timeZone}
              problems={problems}
              notes={notes}
              disabled={busy}
            />
            {initial && removed.length > 0 ? (
              <div
                role="status"
                className="space-y-1 rounded-control border border-warning bg-warning-tint px-3 py-2 text-small text-ink"
              >
                {removed.map((entry) => {
                  const block = initial.blocks.find((b) => b.id === entry.id)
                  if (!block) return null
                  const when = block.startsAt ? ` (${formatBlockSpan(block, timeZone)})` : ''
                  return (
                    <p key={entry.id}>
                      {sessionLabel(entry.number - 1, block.name)}
                      {when} will be removed. Its lessons and files move to “Before the class”
                      {published ? ', where everyone with a seat can open them at once.' : '.'}
                    </p>
                  )
                })}
              </div>
            ) : null}
            {needsReason ? (
              <Textarea
                label="Reason for removing it"
                hint="Everyone with a seat is emailed the new dates with this reason. It is kept on the record."
                value={removalReason}
                onChange={(e) => setRemovalReason(e.target.value)}
                required
                rows={3}
                maxLength={MAX_REMOVAL_REASON}
                error={errors.removalReason}
              />
            ) : null}
          </FormCard>

          <FormCard title="People and place">
            <FieldGrid>
              <InstructorField {...part} current={initial?.instructor ?? null} />
              <PlaceFields {...part} published={published} />
            </FieldGrid>
          </FormCard>

          <FormCard title="Seats and price">
            <MoneyFields {...part} />
          </FormCard>

          {initial ? null : (
            <FormCard
              title="Courses (optional)"
              about={
                linked.length === 0
                  ? 'This class runs on its own. Link one or more courses to give learners their lessons and show the class on their pages.'
                  : 'Once the draft is saved, choose which of their lessons go with which session.'
              }
              action={
                <Button variant="secondary" icon={Link2} onClick={() => setLinking(true)}>
                  {linked.length === 0 ? 'Link courses' : 'Change courses'}
                </Button>
              }
            >
              {linked.length > 0 ? (
                <ul className="list-disc pl-5 text-small text-ink">
                  {linked.map((c) => (
                    <li key={c.id}>{c.title}</li>
                  ))}
                </ul>
              ) : null}
            </FormCard>
          )}
          <div className="flex justify-end gap-2">{buttons}</div>
        </WithAside>
      </form>

      <LinkCoursesDialog
        open={linking}
        onOpenChange={setLinking}
        linked={linked.map((c) => ({
          id: c.id,
          title: c.title,
          slug: c.slug,
          status: c.status,
          major: null,
        }))}
        onSave={async (ids) => {
          setCourseIds(ids)
          return true
        }}
      />
      {initial ? (
        <Dialog
          open={confirming !== null}
          onOpenChange={(open) => !open && setConfirming(null)}
          title="Change the class’s times?"
          description={`${people(
            initial.seatsWithChangeRight,
            'has a seat and has not attended. They are',
            'have a seat and have not attended. Each is',
          )} emailed the new times, and can then withdraw with a full refund until the class starts. You bear Stripe’s fee on such a refund.`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(null)}>
                Keep the times
              </Button>
              <Button
                loading={busy}
                onClick={() => {
                  const patch = confirming
                  setConfirming(null)
                  if (patch) void saveChanges(patch)
                }}
              >
                Change the times
              </Button>
            </>
          }
        />
      ) : null}
    </>
  )
}
