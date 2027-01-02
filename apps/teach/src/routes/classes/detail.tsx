import {
  type ClassDetail,
  type ClassPublishProblem,
  COURSE_CATEGORIES,
  formatSgd,
  type NotOnSaleReason,
} from '@elevate/core'
import {
  ActionMenu,
  Button,
  Card,
  CardHeader,
  DescriptionList,
  Dialog,
  EmptyState,
  NativeSelect,
  PageHeader,
  Skeleton,
  Table,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { ApiError, errorMessage } from '@elevate/web-ui/portal'
import {
  ArrowLeft,
  ExternalLink,
  Lock,
  Pause,
  Pencil,
  Send,
  UserRoundCog,
  Users,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { DELIVERY_LABEL } from '../../components/class-fields'
import { Material, type MaterialActions } from '../../components/class-material'
import { useClassMoves, useClassPage, useSaveCourses } from '../../components/class-moves'
import {
  DisputesSection,
  MixCards,
  MixLine,
  SeatStatusBadge,
  SeatsSection,
} from '../../components/class-people'
import { Bar, ClassStatusBadge, DateTile } from '../../components/class-status'
import { JoiningDetailsCard } from '../../components/joining-details-card'
import { CoursesCard } from '../../components/link-courses'
import {
  blocksWithoutAttendance,
  certificateLine,
  materialLine,
  sessionLabel,
} from '../../lib/class-plan'
import { classState } from '../../lib/class-state'
import {
  daysUntil,
  formatBlockSpan,
  formatClassInstant,
  formatClassTime,
  formatTimes,
  placeOf,
  useClass,
  useClassActions,
  usePlan,
  useSeats,
  zoneLabel,
} from '../../lib/classes'
import { useMembers } from '../../lib/members'
import { useCurrentProfile } from '../../lib/profile'

const PUBLISH_PROBLEM: Record<ClassPublishProblem, string> = {
  price_missing: 'Set the price of a seat.',
  no_blocks: 'Add a session.',
  session_undated: 'Give every session a date and time.',
  block_ended: 'A session has already ended. Move it or remove it.',
  instructor_not_member: 'The instructor is no longer the owner or a member of this organisation.',
  venue_address_missing: 'An in-person class needs a venue address.',
}

/** Why learners cannot book a seat in a published class, in words. */
const NOT_ON_SALE: Partial<Record<NotOnSaleReason, string>> = {
  sales_off: 'Class sales are switched off on Elevate for now.',
  too_far_ahead:
    'Its last session ends more than 75 days from now. It goes on sale once it ends within 75 days.',
  profile_not_opted_in:
    'This organisation does not sell classes yet. The owner can start selling classes in Settings.',
  profile_leaving: 'This organisation has stopped selling classes.',
  account_not_payable:
    'The organisation’s Stripe account cannot take payments. The owner can finish it from Settings.',
}

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'material', label: 'Material' },
  { key: 'people', label: 'People' },
  { key: 'details', label: 'Details' },
] as const

/** A class's own page: its sessions, what goes with them, who is in it and its details. */
export function ClassDetailPage() {
  const { id = '' } = useParams()
  const { path } = useCurrentProfile()
  const query = useClass(id)

  const back = (
    <Link
      to={path('/classes')}
      className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
    >
      <ArrowLeft className="size-4" aria-hidden /> Classes
    </Link>
  )
  if (query.isPending)
    return (
      <>
        {back}
        <Skeleton className="h-96 w-full rounded-card" />
      </>
    )
  // A failed read in the background keeps what is on the page.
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
  return (
    <>
      {back}
      <ClassHome key={id} detail={query.data} />
    </>
  )
}

/** When it starts and where, beside its state. */
function startsLine(detail: ClassDetail): string {
  const { firstBlockStartsAt: first, timeZone } = detail
  const where = placeOf(detail)
  if (!first) return `No dates yet · ${where}`
  const day = new Intl.DateTimeFormat('en-SG', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(new Date(first))
  const until = daysUntil(first, timeZone, Date.now())
  return `${until === null ? 'Started' : 'Starts'} ${day}${until ? `, ${until}` : ''} · ${where}`
}

function ClassHome({ detail }: { detail: ClassDetail }) {
  const { path, can } = useCurrentProfile()
  const navigate = useNavigate()
  const actions = useClassActions()
  const { toast } = useToast()
  const moves = useClassMoves(() => navigate(path('/classes')))
  const pageOf = useClassPage()
  const saveCourses = useSaveCourses(detail.id)
  const [params, setParams] = useSearchParams()
  const [problems, setProblems] = useState<string[]>([])
  const [publishing, setPublishing] = useState(false)

  const manages = can('class.manage')
  const readsSeats = can('earnings.read')
  const seats = useSeats(detail.id, readsSeats)
  const cancelled = detail.status === 'cancelled'
  const edits = manages && !cancelled
  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'overview'
  const page = pageOf(detail)
  const entries = moves.entriesOf(detail, { own: true })

  async function publish() {
    setPublishing(true)
    setProblems([])
    try {
      await actions.publish(detail.id)
      toast({ tone: 'success', title: 'Class published' })
    } catch (error) {
      const list =
        error instanceof ApiError && error.code === 'class_not_publishable'
          ? ((error.details as { problems?: string[] } | undefined)?.problems ?? [])
          : []
      setProblems(list)
      if (list.length === 0)
        toast({ tone: 'danger', title: 'Could not publish', description: errorMessage(error) })
    } finally {
      setPublishing(false)
    }
  }

  const courses = (
    <CoursesCard
      courses={detail.courses}
      onSave={edits ? saveCourses : undefined}
      alone={
        edits
          ? 'This class runs on its own. Link one or more courses if you want learners to have their lessons too.'
          : 'This class runs on its own.'
      }
      note={
        edits && detail.courses.some((c) => c.locked)
          ? 'People have a seat, so a course stays linked while its lessons are in a session.'
          : null
      }
    />
  )

  return (
    <>
      <PageHeader
        title={detail.name}
        className="mb-4"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <ClassStatusBadge of={detail} />
            <span>{startsLine(detail)}</span>
          </span>
        }
        actions={
          <>
            {page ? (
              <Button asChild variant="secondary" icon={ExternalLink}>
                <a href={page} target="_blank" rel="noreferrer">
                  View class page
                </a>
              </Button>
            ) : null}
            {edits ? (
              <Button asChild variant="secondary" icon={Pencil}>
                <Link to={path(`/classes/${detail.id}/edit`)}>Edit</Link>
              </Button>
            ) : null}
            {edits && detail.status === 'draft' ? (
              <Button icon={Send} loading={publishing} onClick={() => void publish()}>
                Publish
              </Button>
            ) : null}
            <ActionMenu label={`Actions for ${detail.name}`} entries={entries} />
          </>
        }
      />
      <Notices detail={detail} problems={detail.status === 'draft' ? problems : []} />

      <Tabs
        value={tab}
        onValueChange={(next) =>
          setParams(next === 'overview' ? {} : { tab: next }, { replace: true })
        }
      >
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <WithAside
            aside={
              <>
                <AtAGlance detail={detail} />
                {courses}
              </>
            }
          >
            <Sessions detail={detail} />
            {readsSeats ? (
              <LatestBookings
                detail={detail}
                seats={seats.data}
                onAll={() => setParams({ tab: 'people' }, { replace: true })}
              />
            ) : null}
          </WithAside>
        </TabsContent>

        <TabsContent value="material">
          <WithAside aside={courses}>
            <ClassMaterial detail={detail} manages={manages} />
          </WithAside>
        </TabsContent>

        <TabsContent value="people" className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-h3 text-ink">Check-in</h2>
            <p className="max-w-reading text-small text-ink-secondary">
              Each learner counted once per session, over the sessions whose check-in has opened.
            </p>
            <MixCards mix={detail.mix} />
          </section>
          {readsSeats ? <SeatsSection detail={detail} seats={seats} /> : null}
          {can('attendance.review') ? <DisputesSection detail={detail} /> : null}
        </TabsContent>

        <TabsContent value="details">
          <Details detail={detail} edits={edits} />
        </TabsContent>
      </Tabs>
      {moves.dialog}
    </>
  )
}

function Notice({
  tone = 'warning',
  title,
  children,
}: {
  tone?: 'warning' | 'danger' | 'neutral'
  title?: string
  children?: ReactNode
}) {
  const look = {
    warning: 'border-warning bg-warning-tint',
    danger: 'border-danger bg-danger-tint',
    neutral: 'border-border bg-surface-muted',
  }[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`mb-4 space-y-1 rounded-card border px-4 py-3 text-small text-ink ${look}`}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      {children}
    </div>
  )
}

/** What needs to be known or done before anything else on the page. */
function Notices({ detail, problems }: { detail: ClassDetail; problems: string[] }) {
  const { path, can } = useCurrentProfile()
  const actions = useClassActions()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const zone = detail.timeZone
  const manages = can('class.manage')
  const state = classState(detail, Date.now())
  const why = detail.notOnSaleReason && NOT_ON_SALE[detail.notOnSaleReason]
  const unattended = blocksWithoutAttendance(detail, Date.now())

  async function resume() {
    setBusy(true)
    try {
      await actions.setOnHold(detail.id, false)
      toast({ tone: 'success', title: 'Taking bookings again' })
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not reopen the class',
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {state === 'cancelled' ? (
        <Notice
          tone="neutral"
          title={`This class was cancelled${
            detail.cancelledAt ? ` on ${formatClassInstant(detail.cancelledAt, zone)}` : ''
          }.`}
        >
          {detail.cancelReason ? <p>Reason: “{detail.cancelReason}”</p> : null}
          <p className="text-ink-secondary">
            {can('earnings.read')
              ? 'Each learner’s refund and its state are under People.'
              : 'Elevate sends the learners’ refunds.'}
          </p>
        </Notice>
      ) : null}
      {state === 'on_hold' ? (
        <Notice tone="neutral">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-start gap-2">
              <Pause className="mt-0.5 size-4 shrink-0" aria-hidden />
              On hold: it is not on your course site, and nobody new can book. Everyone with a seat
              keeps it.
            </p>
            {manages ? (
              <Button variant="secondary" size="sm" loading={busy} onClick={() => void resume()}>
                Take bookings again
              </Button>
            ) : null}
          </div>
        </Notice>
      ) : null}
      {state === 'not_on_sale' && why ? <Notice title="Not on sale">{why}</Notice> : null}
      {problems.length > 0 ? (
        <Notice tone="danger" title="Before you can publish:">
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{PUBLISH_PROBLEM[p as ClassPublishProblem] ?? p}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {unattended.map((block) => (
        <Notice key={block.id}>
          <p>
            {block.label} ({formatBlockSpan(block, zone)}) has ended with no attendance. While it
            stays in the schedule, nobody in this class can earn the certificate.{' '}
            {block.removable
              ? 'If it was not held, remove it and give the reason.'
              : 'Check-in attempts were made for it, so it cannot be removed.'}
          </p>
          {block.removable && manages ? (
            <Link
              to={path(`/classes/${detail.id}/edit`)}
              className="inline-block font-semibold text-brand-fg hover:underline"
            >
              Edit the sessions
            </Link>
          ) : null}
        </Notice>
      ))}
      {detail.delivery === 'remote' &&
      detail.status === 'published' &&
      state !== 'ended' &&
      !detail.joiningDetailsSet ? (
        <Notice>
          This online class has no joining link yet. Learners with a seat see that it is still to
          come. Add it under Details.
        </Notice>
      ) : null}
    </>
  )
}

/** The sessions with the way into each one's roster. */
function Sessions({ detail }: { detail: ClassDetail }) {
  const { path, can } = useCurrentProfile()
  const plan = usePlan(detail.id)
  const zone = detail.timeZone
  const now = Date.now()
  const readsRosters = detail.viewerIsInstructor || can('attendance.read')
  const material = (blockId: string) => {
    const set = plan.data?.sets.find((s) => s.blockId === blockId)
    return set ? materialLine(set.lessons.length, set.files.length) : ''
  }
  // The next one to run is the one its instructor is here for.
  const next = detail.blocks.find((b) => b.endsAt && Date.parse(b.endsAt) > now)?.id
  const opened = (at: string | null) => at !== null && Date.parse(at) <= now

  const roster = (block: ClassDetail['blocks'][number]) =>
    readsRosters && block.startsAt && detail.status !== 'draft' ? (
      <Button
        asChild
        size="sm"
        variant={block.id === next ? 'primary' : 'secondary'}
        icon={block.id === next ? Users : undefined}
      >
        <Link to={path(`/classes/${detail.id}/blocks/${block.id}`)}>Open roster</Link>
      </Button>
    ) : null

  return (
    <section className="space-y-3">
      <h2 className="text-small-strong text-ink-secondary">Sessions</h2>
      <Table>
        <THead>
          <tr>
            <TH className="w-full">When</TH>
            <TH className="hidden md:table-cell">Check-in</TH>
            <TH className="hidden md:table-cell">Material</TH>
            {readsRosters ? (
              <TH className="hidden sm:table-cell">
                <span className="sr-only">Roster</span>
              </TH>
            ) : null}
          </tr>
        </THead>
        <TBody>
          {detail.blocks.map((block, index) => (
            <TR key={block.id}>
              <TD>
                <div className="flex items-center gap-4">
                  <DateTile at={block.startsAt} timeZone={zone} />
                  <div className="min-w-0">
                    <p className="break-words text-body-strong text-ink">
                      {sessionLabel(index, block.name)}
                    </p>
                    <p className="text-ink-secondary">{formatTimes(block, zone)}</p>
                    {block.frozen ? (
                      <p className="inline-flex items-center gap-1 text-note text-ink-tertiary">
                        <Lock className="size-3" aria-hidden /> Times fixed
                      </p>
                    ) : null}
                    <p className="text-note text-ink-secondary md:hidden">{material(block.id)}</p>
                  </div>
                </div>
                <div className="mt-3 empty:hidden sm:hidden [&>*]:w-full">{roster(block)}</div>
              </TD>
              <TD className="hidden whitespace-nowrap text-ink-secondary md:table-cell">
                {!block.checkInOpensAt ? (
                  <span className="text-ink-tertiary">None yet</span>
                ) : opened(block.checkInOpensAt) ? (
                  <MixLine mix={block.mix} />
                ) : (
                  `Opens ${formatClassTime(block.checkInOpensAt, zone)}`
                )}
              </TD>
              <TD className="hidden whitespace-nowrap text-ink-secondary md:table-cell">
                {material(block.id)}
              </TD>
              {readsRosters ? (
                <TD className="hidden text-right sm:table-cell">{roster(block)}</TD>
              ) : null}
            </TR>
          ))}
        </TBody>
      </Table>
    </section>
  )
}

/** Who paid last, for those who may see money. */
function LatestBookings({
  detail,
  seats,
  onAll,
}: {
  detail: ClassDetail
  /** Undefined until they are here; People says what went wrong if they never are. */
  seats: ReturnType<typeof useSeats>['data']
  onAll: () => void
}) {
  if (!seats) return null
  const paid = seats
    .filter((s) => s.paidAt)
    .sort((a, b) => Date.parse(b.paidAt ?? '') - Date.parse(a.paidAt ?? ''))
  if (paid.length === 0)
    return detail.status === 'draft' ? null : (
      <section className="space-y-3">
        <h2 className="text-small-strong text-ink-secondary">Latest bookings</h2>
        <p className="text-small text-ink-tertiary">Nobody has booked yet.</p>
      </section>
    )
  return (
    <section className="space-y-3">
      <h2 className="text-small-strong text-ink-secondary">Latest bookings</h2>
      <Table>
        <THead>
          <tr>
            <TH className="w-full">Learner</TH>
            <TH className="hidden sm:table-cell">Booked</TH>
            <TH className="text-right">Paid</TH>
            <TH className="text-right">Status</TH>
          </tr>
        </THead>
        <TBody>
          {paid.slice(0, 3).map((seat) => (
            <TR key={seat.enrollmentId}>
              <TD className="font-semibold">{seat.learner.displayName}</TD>
              <TD className="hidden whitespace-nowrap text-ink-secondary sm:table-cell">
                {seat.paidAt ? formatClassInstant(seat.paidAt, detail.timeZone) : ''}
              </TD>
              <TD className="whitespace-nowrap text-right tabular-nums">
                {formatSgd(seat.paidCents)}
              </TD>
              <TD className="text-right">
                <SeatStatusBadge seat={seat} />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {seats.length > 3 ? (
        <Button variant="ghost" size="sm" onClick={onAll}>
          See all {seats.length} people
        </Button>
      ) : null}
    </section>
  )
}

/** The class in a few lines, as someone who books it sees it. */
function AtAGlance({ detail }: { detail: ClassDetail }) {
  return (
    <Card as="section" aria-label="About this class" className="space-y-5">
      {detail.thumbnailUrl ? (
        <img
          src={detail.thumbnailUrl}
          alt=""
          className="aspect-video w-full rounded-control object-cover"
        />
      ) : null}
      <div>
        <div className="flex items-baseline justify-between gap-4 text-small">
          <span className="text-ink-secondary">Seats sold</span>
          <span className="font-semibold text-ink tabular-nums">
            {detail.enrolledCount} of {detail.seats}
          </span>
        </div>
        <Bar share={detail.enrolledCount / detail.seats} className="mt-2" />
      </div>
      <DescriptionList
        items={[
          {
            label: 'Price',
            value: detail.priceCents > 0 ? formatSgd(detail.priceCents) : 'No price yet',
          },
          { label: 'Instructor', value: detail.instructor.displayName },
          {
            label: 'Certificate',
            value: certificateLine(detail.blocks.length, detail.plan.lessons),
          },
        ]}
      />
    </Card>
  )
}

function ClassMaterial({ detail, manages }: { detail: ClassDetail; manages: boolean }) {
  const plan = usePlan(detail.id)
  const actions = useClassActions()
  const { id } = detail
  const material: MaterialActions = {
    saveLessons: (input) => actions.savePlanLessons(id, input),
    addFile: (input) => actions.addClassFile(id, input),
    updateFile: (fileId, input) => actions.updateClassFile(id, fileId, input),
    removeFile: (fileId) => actions.removeClassFile(id, fileId),
  }
  if (plan.isPending) return <Skeleton className="h-96 w-full rounded-card" />
  if (plan.isError && !plan.data)
    return (
      <EmptyState
        tone="danger"
        title="Could not load the material"
        body={errorMessage(plan.error)}
      />
    )
  return (
    <>
      {detail.status === 'cancelled' ? (
        <Notice tone="neutral">
          This class was cancelled, so only files can still be removed here.
        </Notice>
      ) : null}
      <Material plan={plan.data} timeZone={detail.timeZone} manages={manages} actions={material} />
    </>
  )
}

function Details({ detail, edits }: { detail: ClassDetail; edits: boolean }) {
  const { path } = useCurrentProfile()
  const [reassigning, setReassigning] = useState(false)
  const zone = detail.timeZone
  const inPerson = detail.delivery === 'in_person'
  const category = COURSE_CATEGORIES.find((k) => k.slug === detail.category)?.label
  const about = (
    <Card as="section">
      <CardHeader
        title="About the class"
        action={
          edits ? (
            <Button asChild variant="secondary" size="sm" icon={Pencil}>
              <Link to={path(`/classes/${detail.id}/edit`)}>Edit</Link>
            </Button>
          ) : undefined
        }
      />
      <p className="max-w-reading whitespace-pre-line break-words text-body text-ink">
        {detail.description || (
          <span className="text-ink-tertiary">
            No description yet. Say what people will do and who it is for.
          </span>
        )}
      </p>
      <DescriptionList
        spread
        className="mt-6 border-t border-border pt-5"
        items={[
          { label: 'Category', value: category ?? detail.category },
          {
            label: 'Price for one seat',
            value: detail.priceCents > 0 ? formatSgd(detail.priceCents) : 'No price yet',
          },
          {
            label: 'Seats',
            value: `${detail.enrolledCount} sold of ${detail.seats}${
              detail.seatsTaken > detail.enrolledCount
                ? `, and ${detail.seatsTaken - detail.enrolledCount} being paid for now`
                : ''
            }`,
          },
          { label: 'How it meets', value: DELIVERY_LABEL[detail.delivery] },
          ...(inPerson
            ? [
                { label: 'Venue', value: detail.venueAddress || 'No address yet' },
                {
                  label: 'Venue position',
                  value: detail.venue
                    ? `Set ${formatClassInstant(detail.venue.setAt, zone)}, accurate to ${Math.round(detail.venue.accuracyM)} m`
                    : 'Not set. The instructor sets it from the roster, at the venue.',
                },
              ]
            : []),
          {
            label: 'Instructor',
            value: (
              <>
                {detail.instructor.displayName}
                {detail.viewerIsInstructor ? ' (you)' : ''}
              </>
            ),
          },
          {
            label: 'Certificate',
            value: certificateLine(detail.blocks.length, detail.plan.lessons),
          },
          { label: 'Time zone', value: `${zoneLabel(zone)} (${zone})` },
          ...(detail.publishedAt
            ? [{ label: 'Published', value: formatClassInstant(detail.publishedAt, zone) }]
            : []),
        ]}
      />
      {edits ? (
        <Button
          variant="secondary"
          size="sm"
          icon={UserRoundCog}
          className="mt-6"
          onClick={() => setReassigning(true)}
        >
          Change instructor
        </Button>
      ) : null}
    </Card>
  )
  return (
    <>
      {inPerson ? (
        about
      ) : (
        <WithAside aside={<JoiningDetailsCard detail={detail} />}>{about}</WithAside>
      )}
      <ReassignDialog detail={detail} open={reassigning} onOpenChange={setReassigning} />
    </>
  )
}

/** Moves the class to another instructor: the owner or a current member. */
function ReassignDialog({
  detail,
  open,
  onOpenChange,
}: {
  detail: ClassDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { profile, can } = useCurrentProfile()
  const members = useMembers(open && can('members.read'))
  const actions = useClassActions()
  const { toast } = useToast()
  const [userId, setUserId] = useState(detail.instructor.userId)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setUserId(detail.instructor.userId)
  }, [open, detail.instructor.userId])

  const owner = profile?.owner
  const options = [
    ...(owner ? [{ userId: owner.id, label: `${owner.name ?? owner.email} (owner)` }] : []),
    ...(members.data?.members ?? []).map((m) => ({
      userId: m.userId,
      label: `${m.name ?? m.email} (${m.role})`,
    })),
  ]

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await actions.setInstructor(detail.id, userId)
      toast({ tone: 'success', title: 'Instructor changed' })
      onOpenChange(false)
    } catch (error) {
      toast({
        tone: 'danger',
        title: 'Could not change the instructor',
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Change instructor"
      description={
        detail.status === 'published'
          ? 'Only the instructor runs the sessions and corrects attendance. The change is recorded. Learners with a seat are emailed the new instructor’s name.'
          : 'Only the instructor runs the sessions and corrects attendance. The change is recorded.'
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <NativeSelect label="Instructor" value={userId} onChange={(e) => setUserId(e.target.value)}>
          {options.some((o) => o.userId === detail.instructor.userId) ? null : (
            <option value={detail.instructor.userId}>{detail.instructor.displayName}</option>
          )}
          {options.map((o) => (
            <option key={o.userId} value={o.userId}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={userId === detail.instructor.userId}>
            Change instructor
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
