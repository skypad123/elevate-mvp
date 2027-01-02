import {
  type CheckInMix,
  type ClassDetail,
  type DisputeDecision,
  type DisputeView,
  formatSgd,
  type SeatRefundKind,
  type SeatRefundStatus,
  type SeatRefundView,
  type SeatView,
  UNFINISHED_SEAT_REFUND_STATUSES,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Skeleton,
  StatCard,
  Table,
  TBody,
  TD,
  Textarea,
  TH,
  THead,
  TR,
  useToast,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { type FormEvent, useState } from 'react'
import { sessionLabel } from '../lib/class-plan'
import {
  formatBlockSpan,
  formatClassInstant,
  useClassActions,
  useDisputes,
  type useSeats,
} from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { MANUAL_MARK_REASON_LABEL } from './attendance-dialogs'
import { MoveSeatDialog, RefundSeatDialog } from './seat-dialogs'

/** The check-in mix, in the order the design lists it. `enrolled` is the sum of the rest. */
export const MIX_LABEL: Record<Exclude<keyof CheckInMix, 'enrolled'>, string> = {
  selfCheckIn: 'Self check-in',
  flaggedFromApp: 'Flagged, from the app',
  flaggedOther: 'Flagged, other',
  overturned: 'Overturned',
  markedByHand: 'Marked by hand',
  notArrived: 'Not arrived',
}

type Tone = 'neutral' | 'warning' | 'success' | 'danger'

const SEAT_STATUS: Record<SeatView['status'], { label: string; tone: Tone }> = {
  pending_payment: { label: 'Paying', tone: 'neutral' },
  active: { label: 'Seat', tone: 'success' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

/** A refunded seat whose refund is not done yet, by the refund's state. */
const SEAT_REFUND_PENDING: Record<
  Exclude<SeatRefundStatus, 'done'>,
  { label: string; tone: Tone }
> = {
  waiting: { label: 'Refund waiting', tone: 'warning' },
  pending: { label: 'Refund queued', tone: 'warning' },
  refund_sent: { label: 'Refund sent', tone: 'warning' },
  closed: { label: 'Refund closed', tone: 'neutral' },
  failed: { label: 'Refund failed', tone: 'danger' },
}

const WITHDREW: readonly SeatRefundKind[] = ['learner_withdrew', 'changed_withdrew']

/**
 * A seat's status in words. A seat the learner withdrew from says so, and a refunded seat whose
 * refund is still on its way shows the refund's state instead of "Refunded".
 */
function seatStatus(seat: SeatView): { label: string; tone: Tone } {
  if (seat.status === 'cancelled' && seat.refunds.some((r) => WITHDREW.includes(r.kind)))
    return { label: 'Withdrew', tone: 'neutral' }
  // The refunds are listed oldest first; the last is the one that refunded the seat.
  const latest = seat.refunds.at(-1)
  if (seat.status === 'refunded' && latest && latest.status !== 'done')
    return SEAT_REFUND_PENDING[latest.status]
  return SEAT_STATUS[seat.status]
}

export function SeatStatusBadge({ seat }: { seat: SeatView }) {
  const { label, tone } = seatStatus(seat)
  return <Badge tone={tone}>{label}</Badge>
}

export const REFUND_KIND_LABEL: Record<SeatRefundKind, string> = {
  teacher_cancelled: 'Class cancelled',
  teacher_cancelled_part: 'Class cancelled, part refund',
  changed_withdrew: 'Withdrew after a change',
  learner_withdrew: 'Withdrew',
  discretionary: 'Refund given',
  elevate_cancelled: 'Cancelled by Elevate',
  seat_lost: 'Seat lost while paying',
  dispute_lost: 'Bank dispute lost',
}

const REFUND_STATUS: Record<
  SeatRefundStatus,
  { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }
> = {
  waiting: { label: 'Waiting', tone: 'warning' },
  pending: { label: 'Queued', tone: 'warning' },
  refund_sent: { label: 'Sent to Stripe', tone: 'warning' },
  done: { label: 'Refunded', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'danger' },
}

const WAITING_FOR: Record<string, string> = {
  manual_mark: 'Waits until the learner’s manual mark is settled or disputed.',
  bank_dispute: 'Waits for the learner’s bank to decide a dispute.',
  stripe_fee: 'Waits for Stripe to report its fee.',
}

const CLOSED_REASON: Record<string, string> = {
  mark_settled: 'The manual mark settled, so the learner counts as attended.',
  bank_returned: 'The learner’s bank returned the money.',
  support: 'Closed by Elevate.',
}

/** How the learners have checked in, over every session so far. */
export function MixCards({ mix }: { mix: CheckInMix }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-7">
      <StatCard label="Enrolled" value={mix.enrolled} />
      {(Object.keys(MIX_LABEL) as (keyof typeof MIX_LABEL)[]).map((key) => (
        <StatCard key={key} label={MIX_LABEL[key]} value={mix[key]} />
      ))}
    </div>
  )
}

/** A session's check-in mix on one line, leaving out the counts that are zero. */
export function MixLine({ mix }: { mix: CheckInMix }) {
  const parts = (Object.keys(MIX_LABEL) as (keyof typeof MIX_LABEL)[])
    .filter((key) => mix[key] > 0)
    .map((key) => `${MIX_LABEL[key]} ${mix[key]}`)
  return (
    <span className="text-small">
      {mix.enrolled} enrolled
      {parts.length ? <span className="block text-note">{parts.join(' · ')}</span> : null}
    </span>
  )
}

/** Disputed manual marks, open ones first. Whoever runs the class upholds or voids each. */
export function DisputesSection({ detail }: { detail: ClassDetail }) {
  const disputes = useDisputes(detail.id)
  const actions = useClassActions()
  const { toast } = useToast()
  const [deciding, setDeciding] = useState<{
    dispute: DisputeView
    decision: DisputeDecision
  } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const zone = detail.timeZone
  const blockLabel = (blockId: string) => {
    const index = detail.blocks.findIndex((b) => b.id === blockId)
    const block = detail.blocks[index]
    return block
      ? `${sessionLabel(index, block.name)}, ${formatBlockSpan(block, zone)}`
      : 'A removed session'
  }

  async function decide(e: FormEvent) {
    e.preventDefault()
    if (!deciding || !reason.trim()) return
    setBusy(true)
    try {
      await actions.decide(detail.id, deciding.dispute.disputeEventId, {
        decision: deciding.decision,
        reason: reason.trim(),
      })
      toast({
        tone: 'success',
        title: deciding.decision === 'upheld' ? 'Mark upheld' : 'Mark voided',
      })
      setDeciding(null)
    } catch (error) {
      toast({ tone: 'danger', title: 'Could not decide', description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-h3 text-ink">Disputes</h2>
      <p className="text-small text-ink-secondary">
        A learner can dispute a manual mark for 7 days. Upholding keeps them present. Voiding means
        the mark no longer stands; the instructor can mark them again.
      </p>
      {disputes.isPending ? (
        <Skeleton className="h-24 w-full rounded-card" />
      ) : disputes.isError ? (
        <EmptyState
          tone="danger"
          title="Could not load disputes"
          body={errorMessage(disputes.error)}
        />
      ) : disputes.data.length === 0 ? (
        <p className="text-small text-ink-tertiary">No disputes.</p>
      ) : (
        <ul className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2 3xl:grid-cols-3">
          {disputes.data.map((d) => (
            <li key={d.disputeEventId}>
              <Card className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{d.learnerName}</p>
                    <p className="text-small text-ink-secondary">{blockLabel(d.blockId)}</p>
                  </div>
                  {d.decision ? (
                    <Badge tone={d.decision.decision === 'upheld' ? 'success' : 'danger'}>
                      {d.decision.decision === 'upheld' ? 'Upheld' : 'Voided'}
                    </Badge>
                  ) : (
                    <Badge tone="warning">Waiting for a decision</Badge>
                  )}
                </div>
                <p className="text-small text-ink">
                  Marked present by {d.markedByName}, {formatClassInstant(d.markedAt, zone)}:{' '}
                  {MANUAL_MARK_REASON_LABEL[d.markReasonCode]}
                  {d.markReason ? ` (“${d.markReason}”)` : ''}
                </p>
                <p className="text-small text-ink">
                  Disputed {formatClassInstant(d.disputedAt, zone)}: “{d.disputeReason}”
                </p>
                {d.decision ? (
                  <p className="text-small text-ink-secondary">
                    {d.decision.decision === 'upheld' ? 'Upheld' : 'Voided'} by{' '}
                    {d.decision.decidedByName}, {formatClassInstant(d.decision.decidedAt, zone)}: “
                    {d.decision.reason}”
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setReason('')
                        setDeciding({ dispute: d, decision: 'upheld' })
                      }}
                    >
                      Uphold
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setReason('')
                        setDeciding({ dispute: d, decision: 'voided' })
                      }}
                    >
                      Void
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={!!deciding}
        onOpenChange={(open) => !open && setDeciding(null)}
        title={
          deciding?.decision === 'upheld'
            ? `Uphold the mark for ${deciding.dispute.learnerName}`
            : `Void the mark for ${deciding?.dispute.learnerName ?? ''}`
        }
        description={
          deciding?.decision === 'upheld'
            ? 'The learner stays present, shown as upheld. The decision is final.'
            : 'The learner is no longer present for this session. The instructor can mark them again. The decision is final.'
        }
      >
        <form onSubmit={decide} className="space-y-4">
          <Textarea
            label="Reason"
            hint="Kept on the record with the decision."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={3}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDeciding(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={deciding?.decision === 'voided' ? 'danger' : 'primary'}
              loading={busy}
              disabled={!reason.trim()}
            >
              {deciding?.decision === 'upheld' ? 'Uphold' : 'Void'}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  )
}

/** A seat refund's state in words: its status, and what it waits for or why it was closed. */
function RefundState({ refund, zone }: { refund: SeatRefundView; zone: string }) {
  const status = REFUND_STATUS[refund.status]
  const note =
    refund.status === 'waiting' && refund.waitingFor
      ? WAITING_FOR[refund.waitingFor]
      : refund.status === 'closed' && refund.closedReason
        ? CLOSED_REASON[refund.closedReason]
        : refund.status === 'failed'
          ? 'Stripe refused it. Elevate is looking at it.'
          : refund.status === 'done' && refund.completedAt
            ? `On ${formatClassInstant(refund.completedAt, zone)}.`
            : null
  return (
    <span className="block">
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="font-semibold">{REFUND_KIND_LABEL[refund.kind]}</span>
        <Badge tone={status.tone}>{status.label}</Badge>
        {refund.learnerRefundCents !== null ? (
          <span className="tabular-nums">{formatSgd(refund.learnerRefundCents)}</span>
        ) : null}
      </span>
      {note ? <span className="block text-note text-ink-secondary">{note}</span> : null}
    </span>
  )
}

/**
 * The seats bought in the class, for those who read earnings: each learner's money, attendance
 * as the refund rules count it, and their refunds. Whoever runs the class moves a learner; a
 * discretionary refund needs `class.refund`.
 */
export function SeatsSection({
  detail,
  seats,
}: {
  detail: ClassDetail
  seats: ReturnType<typeof useSeats>
}) {
  const { can } = useCurrentProfile()
  const [moving, setMoving] = useState<SeatView | null>(null)
  const [refunding, setRefunding] = useState<SeatView | null>(null)
  const zone = detail.timeZone
  const manages = can('class.manage') && detail.viewerRuns
  const refunds = can('class.refund') && detail.viewerRuns

  return (
    <section className="space-y-3">
      <h2 className="text-h3 text-ink">Seats</h2>
      <p className="text-small text-ink-secondary">
        A learner counts as attended once they check in themselves, or once a manual mark has gone 7
        days without a dispute. Refunds are sent within 15 minutes.
      </p>
      {seats.isPending ? (
        <Skeleton className="h-24 w-full rounded-card" />
      ) : seats.isError ? (
        <EmptyState
          tone="danger"
          title="Could not load the seats"
          body={errorMessage(seats.error)}
        />
      ) : seats.data.length === 0 ? (
        <p className="text-small text-ink-tertiary">No seats sold yet.</p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Learner</TH>
              <TH>Status</TH>
              <TH className="text-right">Paid</TH>
              <TH className="text-right">Refunded</TH>
              <TH>Attendance</TH>
              <TH>Refund</TH>
              <TH>
                <span className="sr-only">Actions</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {seats.data.map((seat) => {
              const canMove = manages && seat.canMove
              const canRefund = refunds && seat.canRefundUpToCents > 0
              // Nothing has gone back while the latest refund is on its way: no S$0.00.
              const latest = seat.refunds.at(-1)
              const refundPending =
                seat.refundedCents === 0 &&
                !!latest &&
                (UNFINISHED_SEAT_REFUND_STATUSES as readonly string[]).includes(latest.status)
              return (
                <TR key={seat.enrollmentId}>
                  <TD>
                    <span className="font-semibold">{seat.learner.displayName}</span>
                    <span className="block text-note text-ink-secondary">{seat.learner.email}</span>
                    {seat.movedAt ? (
                      <span className="block text-note text-ink-tertiary">
                        Moved here {formatClassInstant(seat.movedAt, zone)}
                      </span>
                    ) : null}
                  </TD>
                  <TD>
                    <SeatStatusBadge seat={seat} />
                    {seat.bankDisputeStatus === 'open' ? (
                      <span className="mt-1 block text-note text-warning">Bank dispute open</span>
                    ) : seat.bankDisputeStatus === 'lost' ? (
                      <span className="mt-1 block text-note text-danger">Bank dispute lost</span>
                    ) : null}
                  </TD>
                  <TD className="text-right">
                    <span className="tabular-nums">{formatSgd(seat.paidCents)}</span>
                    {seat.released ? (
                      <span className="block text-note text-ink-tertiary">Released</span>
                    ) : null}
                  </TD>
                  <TD className="text-right">
                    {refundPending ? (
                      <span className="text-ink-tertiary">—</span>
                    ) : (
                      <span className="tabular-nums text-ink-secondary">
                        {formatSgd(seat.refundedCents)}
                      </span>
                    )}
                  </TD>
                  <TD className="text-small">
                    {seat.counted ? (
                      'Counted as attended'
                    ) : seat.openMarkUntil ? (
                      <>
                        Manual mark open until
                        <span className="block text-note text-ink-secondary">
                          {formatClassInstant(seat.openMarkUntil, zone)}
                        </span>
                      </>
                    ) : (
                      <span className="text-ink-tertiary">Not attended</span>
                    )}
                    {seat.classChangedAt && !seat.counted && seat.status === 'active' ? (
                      <span className="block text-note text-ink-secondary">
                        Can withdraw in full until the class starts
                      </span>
                    ) : null}
                  </TD>
                  <TD className="text-small">
                    {seat.refunds.length > 0 ? (
                      <div className="space-y-1">
                        {seat.refunds.map((refund) => (
                          <RefundState key={refund.id} refund={refund} zone={zone} />
                        ))}
                      </div>
                    ) : (
                      <span className="text-ink-tertiary">—</span>
                    )}
                  </TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-2">
                      {canMove ? (
                        <Button size="sm" variant="secondary" onClick={() => setMoving(seat)}>
                          Move
                        </Button>
                      ) : null}
                      {canRefund ? (
                        <Button size="sm" variant="secondary" onClick={() => setRefunding(seat)}>
                          Refund
                        </Button>
                      ) : null}
                    </div>
                  </TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      )}
      <MoveSeatDialog
        classId={detail.id}
        seat={moving}
        timeZone={zone}
        onClose={() => setMoving(null)}
      />
      <RefundSeatDialog classId={detail.id} seat={refunding} onClose={() => setRefunding(null)} />
    </section>
  )
}
