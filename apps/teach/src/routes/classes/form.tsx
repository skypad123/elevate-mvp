import {
  CLASS_TIME_ZONE,
  type ClassDelivery,
  type ClassDetail,
  type CreateClass,
  classEnded,
  MAX_REMOVAL_REASON,
  type UpdateClass,
} from '@elevate/core'
import {
  Button,
  Dialog,
  EmptyState,
  FieldGrid,
  FormSection,
  focusFirstInvalid,
  Input,
  NativeSelect,
  PageHeader,
  Skeleton,
  Textarea,
  useToast,
} from '@elevate/web-ui'
import { ApiError, errorMessage, fieldErrors } from '@elevate/web-ui/portal'
import { ArrowLeft, CalendarDays } from 'lucide-react'
import { type FormEvent, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  blockProblemText,
  blocksFromRows,
  ClassScheduleEditor,
  emptyRow,
  rowIsComplete,
  rowsFromBlocks,
  type ScheduleRow,
  scheduleProblems,
} from '../../components/class-schedule-editor'
import { REFUSAL_TEXT, removedBlocks } from '../../lib/class-plan'
import {
  classRefusal,
  formatBlockSpan,
  formatClassInstant,
  useClass,
  useClassActions,
} from '../../lib/classes'
import { useCourses } from '../../lib/courses'
import { useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'
import { DELIVERY_LABEL } from './list'

/** `classes/new` and `classes/:id/edit`. Only the owner and managers set up a class. */
export function ClassFormPage() {
  const { id = '' } = useParams()
  const { can, path } = useCurrentProfile()
  const existing = useClass(id)

  if (!can('class.manage'))
    return (
      <>
        <PageHeader eyebrow="Classes" title="Set up a class" />
        <EmptyState
          icon={CalendarDays}
          title="Only the owner or a manager can set up a class"
          body="You can still run the blocks of a class you are assigned to instruct."
          action={
            <Button asChild variant="secondary">
              <Link to={path('/classes')}>Back to classes</Link>
            </Button>
          }
        />
      </>
    )
  if (!id) return <ClassForm initial={null} />
  if (existing.isPending) return <Skeleton className="h-96 w-full rounded-card" />
  if (existing.isError)
    return (
      <EmptyState
        tone="danger"
        title="Could not load the class"
        body={errorMessage(existing.error)}
      />
    )
  // Keyed, so opening another class starts from its own values.
  return <ClassForm key={existing.data.id} initial={existing.data} />
}

type Values = {
  courseId: string
  name: string
  delivery: ClassDelivery
  venueAddress: string
  seats: string
  instructorUserId: string
}

function valuesOf(detail: ClassDetail | null, ownerId: string): Values {
  return {
    courseId: detail?.courseId ?? '',
    name: detail?.name ?? '',
    delivery: detail?.delivery ?? 'in_person',
    venueAddress: detail?.venueAddress ?? '',
    seats: detail ? String(detail.seats) : '20',
    instructorUserId: detail?.instructor.userId ?? ownerId,
  }
}

/** The blocks' times, ignoring their order: what a learner's right to withdraw in full follows. */
function timesKey(blocks: readonly { date: string; startTime: string; endTime: string }[]): string {
  return blocks
    .map((b) => `${b.date} ${b.startTime}-${b.endTime}`)
    .sort()
    .join('|')
}

/** The API's sentence for a Part 3 code (entry 6.2's table). */
const refusal = (code: string): string => REFUSAL_TEXT[code] ?? code

/** The details of an `ApiError` as a plain record, when it has one. */
function detailsOf(error: unknown): Record<string, unknown> {
  return error instanceof ApiError && error.details && typeof error.details === 'object'
    ? (error.details as Record<string, unknown>)
    : {}
}

function ClassForm({ initial }: { initial: ClassDetail | null }) {
  const { path, profile, can } = useCurrentProfile()
  const navigate = useNavigate()
  const { toast } = useToast()
  const actions = useClassActions()
  const courses = useCourses()
  const members = useMembers(can('members.read'))
  const formRef = useRef<HTMLFormElement>(null)

  const timeZone = initial?.timeZone ?? CLASS_TIME_ZONE
  const published = initial?.status === 'published'
  const ownerId = profile?.owner.id ?? ''
  const [values, setValues] = useState<Values>(() => valuesOf(initial, ownerId))
  const startRows = useMemo(
    () => (initial ? rowsFromBlocks(initial.blocks, timeZone) : [emptyRow()]),
    [initial, timeZone],
  )
  const [rows, setRows] = useState<ScheduleRow[]>(startRows)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [rowErrors, setRowErrors] = useState<Map<string, string>>(new Map())
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  /** An edit held back until the change to the blocks' times is confirmed. */
  const [confirming, setConfirming] = useState<UpdateClass | null>(null)
  /** One reason for every block the save removes (S42). */
  const [removalReason, setRemovalReason] = useState('')
  /** The API asked for a reason: the class was published after the form opened on its draft. */
  const [reasonForced, setReasonForced] = useState(false)

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }))
  const changeRows = (next: ScheduleRow[]) => {
    setRows(next)
    // What the API said was about the rows as they were sent.
    setRowErrors(new Map())
  }

  // Courses on sale, and the class's own course when it is no longer on sale.
  // A version that a newer one replaced is not in the list of courses at all.
  const onSaleOrOwn = (courses.data ?? []).filter(
    (c) => c.status === 'live' || c.id === initial?.courseId,
  )
  const courseOptions =
    initial && courses.isSuccess && !onSaleOrOwn.some((c) => c.id === initial.courseId)
      ? [
          { id: initial.courseId, title: initial.courseTitle, status: 'replaced' as const },
          ...onSaleOrOwn,
        ]
      : onSaleOrOwn
  // The owner and the profile's current members.
  const owner = profile?.owner
  const instructorOptions = [
    ...(owner ? [{ userId: owner.id, label: `${owner.name ?? owner.email} (owner)` }] : []),
    ...(members.data?.members ?? []).map((m) => ({
      userId: m.userId,
      label: `${m.name ?? m.email} (${m.role})`,
    })),
  ]
  if (
    initial &&
    (values.instructorUserId || ownerId) === initial.instructor.userId &&
    !instructorOptions.some((o) => o.userId === initial.instructor.userId)
  ) {
    instructorOptions.push({
      userId: initial.instructor.userId,
      label: `${initial.instructor.displayName} (no longer a member)`,
    })
  }

  const local = scheduleProblems(rows, timeZone)
  const shownRowProblems = new Map<string, string>()
  for (const row of rows) {
    const mine = rowErrors.get(row.key) ?? local.get(row.key)
    // An unfinished row is not pointed out until the form is sent.
    if (mine && (tried || rowErrors.has(row.key) || rowIsComplete(row))) {
      shownRowProblems.set(row.key, mine)
    }
  }
  const removed = initial
    ? removedBlocks(
        initial.blocks.map((b) => b.id),
        rows.map((r) => r.id),
      )
    : []
  const needsReason = removed.length > 0 && (published || reasonForced)
  const ended = published && initial !== null && classEnded(initial.blocks, Date.now())

  // Until the profile has loaded there is no owner to default to.
  const instructorUserId = values.instructorUserId || ownerId

  function requestBody(): CreateClass {
    return {
      courseId: values.courseId,
      name: values.name.trim(),
      delivery: values.delivery,
      ...(values.delivery === 'in_person' || values.venueAddress.trim()
        ? { venueAddress: values.venueAddress.trim() }
        : {}),
      seats: Number.parseInt(values.seats, 10),
      instructorUserId,
      blocks: blocksFromRows(rows),
    }
  }

  /** Only what changed, so the audit of an edit to a published class names the right fields. */
  function patchBody(detail: ClassDetail): UpdateClass {
    const body = requestBody()
    const before = valuesOf(detail, ownerId)
    const patch: UpdateClass = {}
    if (body.courseId !== before.courseId) patch.courseId = body.courseId
    if (body.name !== before.name) patch.name = body.name
    if (body.delivery !== before.delivery) patch.delivery = body.delivery
    if ((body.venueAddress ?? '') !== before.venueAddress) {
      patch.venueAddress = body.venueAddress ?? ''
    }
    if (String(body.seats) !== before.seats) patch.seats = body.seats
    if (body.instructorUserId !== before.instructorUserId) {
      patch.instructorUserId = body.instructorUserId
    }
    if (JSON.stringify(body.blocks) !== JSON.stringify(blocksFromRows(startRows))) {
      patch.blocks = body.blocks
    }
    return patch
  }

  /** Puts what the API refused next to the field or the block it is about. */
  function showRefusal(error: unknown) {
    const fields = fieldErrors(error)
    const byRow = new Map<string, string>()
    for (const [key, message] of Object.entries(fields)) {
      const match = /^blocks\.(\d+)/.exec(key)
      const row = match ? rows[Number(match[1])] : undefined
      if (row && !byRow.has(row.key)) byRow.set(row.key, message)
    }
    const details = detailsOf(error)
    const code = error instanceof ApiError ? error.code : ''
    if (code === 'blocks_invalid' && Array.isArray(details.problems)) {
      for (const p of details.problems as { index: number; problem: string }[]) {
        const row = rows[p.index]
        if (row && !byRow.has(row.key)) byRow.set(row.key, blockProblemText(p.problem))
      }
    }
    if ((code === 'block_frozen' || code === 'block_has_attempts') && error instanceof ApiError) {
      const row = rows.find((r) => r.id === details.blockId)
      if (row) byRow.set(row.key, error.message)
    }
    if (code === 'block_set_open') {
      const row = rows.find((r) => r.id === details.blockId)
      if (row) byRow.set(row.key, refusal('block_set_open'))
    }
    if (code === 'schedule_locked') fields.schedule = refusal('schedule_locked')
    if (code === 'removal_reason_required') {
      fields.removalReason = refusal('removal_reason_required')
      setReasonForced(true)
    }
    if (code === 'venue_address_missing') fields.venueAddress = refusal('venue_address_missing')
    if (code === 'instructor_not_member') fields.instructorUserId = errorMessage(error)
    if (code === 'capacity_below_taken' && typeof details.taken === 'number') {
      fields.seats = `${details.taken} seats are taken, so the class needs at least that many.`
    }
    setErrors(fields)
    setRowErrors(byRow)
    toast({
      tone: 'danger',
      title: initial ? 'Could not save the class' : 'Could not create the class',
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
    setErrors({})
    setRowErrors(new Map())
    if (local.size > 0) {
      focusFirstInvalid(formRef.current)
      return
    }
    if (initial) {
      const problems: Record<string, string> = {}
      if (published && values.delivery === 'in_person' && !values.venueAddress.trim()) {
        problems.venueAddress = refusal('venue_address_missing')
      }
      if (needsReason && !removalReason.trim()) {
        problems.removalReason = refusal('removal_reason_required')
      }
      if (Object.keys(problems).length > 0) {
        setErrors(problems)
        focusFirstInvalid(formRef.current)
        return
      }
      const patch = patchBody(initial)
      if (needsReason) patch.removalReason = removalReason.trim()
      // Changing a block's time gives every seat not counted as attended the right to withdraw
      // with a full refund, at the profile's cost, so it is confirmed first.
      if (
        patch.blocks &&
        initial.seatsWithChangeRight > 0 &&
        timesKey(patch.blocks) !== timesKey(blocksFromRows(startRows))
      ) {
        setConfirming(patch)
        return
      }
      await save(initial, patch)
      return
    }
    setBusy(true)
    try {
      const created = await actions.create(requestBody())
      toast({ tone: 'success', title: 'Draft class created' })
      navigate(path(`/classes/${created.id}`))
    } catch (error) {
      showRefusal(error)
    } finally {
      setBusy(false)
    }
  }

  async function save(detail: ClassDetail, patch: UpdateClass) {
    setBusy(true)
    try {
      if (Object.keys(patch).length > 0) await actions.update(detail.id, patch)
      toast({ tone: 'success', title: 'Class saved' })
      navigate(path(`/classes/${detail.id}`))
    } catch (error) {
      showRefusal(error)
    } finally {
      setBusy(false)
    }
  }

  const back = initial ? path(`/classes/${initial.id}`) : path('/classes')

  return (
    <>
      <Link
        to={back}
        className="mb-4 inline-flex items-center gap-1.5 text-small font-semibold text-brand-fg hover:underline"
      >
        <ArrowLeft className="size-4" />
        {initial ? initial.name : 'Classes'}
      </Link>
      <PageHeader
        eyebrow="Classes"
        title={initial ? 'Edit class' : 'New class'}
        description={
          published
            ? 'This class is published. Its course and delivery are fixed. A block’s times cannot change once it has attendance, or once it has started with lessons or files that learners can open.'
            : 'The class stays a draft until you publish it from its page.'
        }
      />
      <form ref={formRef} onSubmit={submit} className="space-y-6" noValidate>
        <FormSection
          title="Details"
          description="What the class teaches, who runs it, and how many learners it takes."
        >
          <FieldGrid>
            <NativeSelect
              label="Course"
              value={values.courseId}
              onChange={(e) => set('courseId', e.target.value)}
              disabled={published}
              hint={
                published
                  ? 'The course of a published class cannot change.'
                  : initial && initial.plan.lessons > 0
                    ? initial.plan.lessons === 1
                      ? 'Only courses on sale are listed. This class’s plan has 1 lesson. If you change the course, saving takes it out of the plan; class files stay.'
                      : `Only courses on sale are listed. This class’s plan has ${initial.plan.lessons} lessons. If you change the course, saving takes them out of the plan; class files stay.`
                    : 'Only courses on sale are listed.'
              }
              error={errors.courseId}
              required
            >
              <option value="" disabled>
                {courses.isPending ? 'Loading courses…' : 'Choose a course'}
              </option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                  {c.status === 'live' ? '' : ' (not on sale)'}
                </option>
              ))}
            </NativeSelect>
            <Input
              label="Name"
              hint='Shown to the instructor and the learners, for example "March weekend class".'
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              maxLength={120}
              error={errors.name}
              required
            />
            <NativeSelect
              label="Delivery"
              value={values.delivery}
              onChange={(e) => set('delivery', e.target.value as ClassDelivery)}
              disabled={published}
              hint={published ? 'The delivery of a published class cannot change.' : undefined}
              error={errors.delivery}
            >
              {(['in_person', 'remote'] as const).map((d) => (
                <option key={d} value={d}>
                  {DELIVERY_LABEL[d]}
                </option>
              ))}
            </NativeSelect>
            <Input
              type="number"
              label="Seats"
              min={1}
              max={500}
              step={1}
              value={values.seats}
              onChange={(e) => set('seats', e.target.value)}
              error={errors.seats}
              required
            />
            {values.delivery === 'in_person' ? (
              <Input
                label="Venue address"
                hint={
                  published
                    ? 'Changing the address emails every learner with a seat the old address and the new one. A published class must keep an address.'
                    : "Needed before publishing. The venue's position is set later, on the roster screen, from the instructor's device."
                }
                value={values.venueAddress}
                onChange={(e) => set('venueAddress', e.target.value)}
                maxLength={300}
                error={errors.venueAddress}
              />
            ) : null}
            <NativeSelect
              label="Instructor"
              value={instructorUserId}
              onChange={(e) => set('instructorUserId', e.target.value)}
              hint="Only the instructor runs the blocks and corrects attendance."
              error={errors.instructorUserId}
              required
            >
              {instructorOptions.length === 0 ? (
                <option value="">Loading…</option>
              ) : (
                instructorOptions.map((o) => (
                  <option key={o.userId} value={o.userId}>
                    {o.label}
                  </option>
                ))
              )}
            </NativeSelect>
          </FieldGrid>
        </FormSection>

        <FormSection
          title="Schedule"
          description="Each block is one sitting. Check-in opens 30 minutes before a block starts and closes 30 minutes after it ends."
        >
          {errors.schedule ? (
            <p role="alert" className="text-small text-danger">
              {errors.schedule}
            </p>
          ) : null}
          {ended ? (
            <div
              role="status"
              className="rounded-control border border-border bg-surface-muted px-3 py-2 text-small text-ink"
            >
              This class has ended. A block cannot be added now, and no block’s times can change. A
              block with no check-in attempt and no manual mark can still be removed, with a reason.
            </div>
          ) : null}
          <ClassScheduleEditor
            rows={rows}
            onChange={changeRows}
            timeZone={timeZone}
            problems={shownRowProblems}
            disabled={busy}
          />
          {initial && removed.length > 0 ? (
            <div
              role="status"
              className="space-y-1 rounded-control border border-warning bg-warning-tint px-3 py-2 text-small text-ink"
            >
              {removed.map((entry) => {
                const block = initial.blocks.find((b) => b.id === entry.id)
                const time = block ? formatBlockSpan(block, timeZone) : ''
                return (
                  <p key={entry.id}>
                    {published
                      ? `Block ${entry.number} (${time}) will be removed. Any lessons and files planned for it move to “Before the class”, where every learner with a seat can open them at once.`
                      : `Block ${entry.number} (${time}) will be removed. Any lessons and files planned for it move to “Before the class”.`}
                  </p>
                )
              })}
            </div>
          ) : null}
          {needsReason ? (
            <Textarea
              label={
                removed.length > 1
                  ? 'Reason for removing the blocks'
                  : 'Reason for removing the block'
              }
              hint="Learners with a seat are emailed the new schedule with this reason. It is kept on the record."
              value={removalReason}
              onChange={(e) => setRemovalReason(e.target.value)}
              required
              rows={3}
              maxLength={MAX_REMOVAL_REASON}
              error={errors.removalReason}
            />
          ) : null}
        </FormSection>

        <div className="flex justify-end gap-2">
          <Button asChild variant="ghost">
            <Link to={back}>Cancel</Link>
          </Button>
          <Button type="submit" loading={busy}>
            {initial ? 'Save changes' : 'Create draft'}
          </Button>
        </div>
      </form>
      {initial ? (
        <Dialog
          open={confirming !== null}
          onOpenChange={(open) => !open && setConfirming(null)}
          title="Change the class’s times?"
          description={
            initial.seatsWithChangeRight === 1
              ? '1 learner has a seat and has not attended. They are emailed the new times, and can then withdraw with a full refund until the class starts. You bear Stripe’s fee on that refund.'
              : `${initial.seatsWithChangeRight} learners have a seat and have not attended. Each is emailed the new times, and can then withdraw with a full refund until the class starts. You bear Stripe’s fee on each of those refunds.`
          }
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
                  if (patch) void save(initial, patch)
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
