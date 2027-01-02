import {
  type EarningsView,
  formatSgd,
  type HeldClassView,
  type MoneyBreakdown,
  type ProfilePayoutView,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  formatDate,
  PageHeader,
  Skeleton,
  statusLabel,
  statusTone,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@elevate/web-ui'
import { errorMessage } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import { ArrowLeft, ChevronRight, ExternalLink, Receipt, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CourseStatusBadge } from '../components/course-status'
import {
  FirstSaleCard,
  MonthlyEarningsCard,
  NetEarningsCard,
  SplitBar,
} from '../components/earnings-charts'
import { GivenEarnings } from '../components/given-earnings'
import { formatClassDate, useClassSales } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { useCourseEarnings, useEarnings, useReconciliation, useStripeLinks } from '../lib/queries'

const dateTime: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
}

function Money({ cents, className }: { cents: number; className?: string }) {
  return <span className={cn('tabular-nums', className)}>{formatSgd(cents)}</span>
}

const HELD_WAITING: Record<NonNullable<HeldClassView['waitingFor']>, string> = {
  open_marks: 'Waits until no manual mark in the class can still be disputed',
  cancellation: 'Waits until every refund of the cancellation is done',
  review: 'Elevate is reviewing it: no learner was counted as attended',
}

const PAYOUT_STATUS: Record<string, { label: string; tone: 'neutral' | 'success' | 'danger' }> = {
  pending: { label: 'On its way', tone: 'neutral' },
  paid: { label: 'In your bank', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

/** When a class's money is released, or what it waits for. */
function releaseText(c: HeldClassView): string {
  if (c.waitingFor) return HELD_WAITING[c.waitingFor]
  return c.releaseDueAt
    ? `Released from ${formatDate(c.releaseDueAt, dateTime)}`
    : 'Released once the class has ended'
}

/**
 * For a profile that sells classes: Elevate pays it once a day, so the page shows what is held
 * and when each class is due, any debt not yet covered, and the recent payouts with what each
 * one paid.
 */
function HeldMoney({ e }: { e: EarningsView }) {
  const largest = Math.max(0, ...e.heldClasses.map((c) => c.heldCents))
  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <Card as="section" className="2xl:p-6">
        <h2 className="text-eyebrow text-ink-secondary">Held for classes</h2>
        <p className="mt-1 text-h2 text-ink">{formatSgd(e.heldCents)}</p>
        <p className="mt-1 text-small text-ink-secondary">
          {e.heldClasses.length === 0
            ? 'No class money is held. Your share of a class seat waits in your Stripe account until the class is released.'
            : 'Your share of class seats, kept in your Stripe account until each class is released.'}
        </p>
        {e.heldClasses.length > 0 ? (
          <ul className="mt-5 space-y-4">
            {e.heldClasses.map((c) => (
              <li key={c.classId}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 break-words text-small-strong text-ink">
                    {c.className}
                  </span>
                  <Money cents={c.heldCents} className="shrink-0 text-small-strong text-ink" />
                </div>
                <div className="mt-1.5">
                  <SplitBar
                    b={{ grossCents: c.heldCents, netCents: c.heldCents }}
                    largestCents={largest}
                  />
                </div>
                <p className="mt-1.5 text-note text-ink-secondary">
                  {releaseText(c)}
                  {c.waitingFor && c.releaseDueAt
                    ? `. Not before ${formatDate(c.releaseDueAt, dateTime)}`
                    : null}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {e.debtCents > 0 ? (
          <div className="mt-5 border-t border-border pt-4">
            <div className="flex items-baseline justify-between gap-4 text-small-strong text-danger">
              <span>Owed</span>
              <Money cents={e.debtCents} />
            </div>
            <p className="mt-1 text-note text-ink-secondary">
              Refunds or bank disputes after a payout. Taken from your next payouts first.
            </p>
          </div>
        ) : null}
      </Card>

      <Card as="section" className="2xl:p-6">
        <h2 className="text-eyebrow text-ink-secondary">Payouts to your bank</h2>
        {e.payouts.length === 0 ? (
          <>
            <p className="mt-1 text-h2 text-ink">None yet</p>
            <p className="mt-1 text-small text-ink-secondary">
              Elevate pays you once a day. Each payout is listed here with the sales it paid.
            </p>
          </>
        ) : (
          <ul className="mt-3 space-y-2">
            {e.payouts.map((p) => (
              <PayoutRow key={p.id} payout={p} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

/** One payout, opening to the payments and adjustments it paid. */
function PayoutRow({ payout }: { payout: ProfilePayoutView }) {
  const status = payout.payoutStatus
    ? (PAYOUT_STATUS[payout.payoutStatus] ?? { label: payout.payoutStatus, tone: 'neutral' })
    : { label: 'Sending', tone: 'neutral' as const }
  return (
    <li>
      <details className="group rounded-card border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
          <ChevronRight
            className="size-4 shrink-0 text-ink-tertiary transition-transform group-open:rotate-90"
            aria-hidden
          />
          <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
            <span className="whitespace-nowrap font-semibold text-ink">
              {formatDate(payout.payDate, { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
            <Badge tone={status.tone}>{status.label}</Badge>
          </span>
          <Money cents={payout.amountCents} className="ml-auto font-semibold" />
        </summary>
        <div className="border-t border-border px-4 py-3">
          {payout.payoutStatus === 'failed' ? (
            <p className="mb-2 text-small text-danger">
              This payout did not reach your bank. What it would have paid is paid again in a later
              payout.
            </p>
          ) : null}
          {payout.items.length === 0 ? (
            <p className="text-small text-ink-tertiary">Nothing is listed for this payout.</p>
          ) : (
            <ul className="divide-y divide-border text-small">
              {payout.items.map((item, index) => (
                <li
                  // The same sale can appear in two payouts, never twice in one.
                  // biome-ignore lint/suspicious/noArrayIndexKey: items have no id of their own
                  key={index}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <span className={item.kind === 'payment' ? 'text-ink' : 'text-ink-secondary'}>
                    {item.label}
                  </span>
                  <Money
                    cents={item.amountCents}
                    className={item.amountCents < 0 ? 'text-danger' : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </li>
  )
}

/** A strip across the page: what the check is, what it last found, and the button that runs it. */
function ReconcilePanel({ stripe }: { stripe: EarningsView['stripe'] }) {
  const reconcile = useReconciliation()
  const data = reconcile.data
  return (
    <Card
      as="section"
      className="mt-8 flex flex-col gap-x-10 gap-y-5 lg:flex-row lg:items-center 2xl:px-6"
    >
      <div className="min-w-0 lg:flex-1">
        <h2 className="text-h3 text-ink">Reconcile with Stripe</h2>
        <p className="mt-1 max-w-reading text-small text-ink-secondary">
          {stripe.connected
            ? 'Compares your net earnings here with the transfers Stripe has made to your account.'
            : 'Connect Stripe from the dashboard to reconcile.'}
        </p>
        {reconcile.isError ? (
          <p className="mt-2 text-small text-danger">{errorMessage(reconcile.error)}</p>
        ) : null}
      </div>
      {data && !reconcile.isError ? (
        <div className="min-w-0 lg:shrink-0">
          <dl className="flex flex-wrap gap-y-3 text-small lg:flex-nowrap [&>*:not(:last-child)]:mr-8">
            <div>
              <dt className="whitespace-nowrap text-ink-tertiary">Stripe transfers</dt>
              <dd className="mt-0.5 text-ink">
                <Money cents={data.stripeTransferTotalCents} />
              </dd>
            </div>
            <div>
              <dt className="whitespace-nowrap text-ink-tertiary">Net here</dt>
              <dd className="mt-0.5 text-ink">
                <Money cents={data.ledgerNetCents} />
              </dd>
            </div>
            <div>
              <dt className="whitespace-nowrap text-ink-tertiary">Difference</dt>
              <dd className="mt-0.5">
                {data.differenceCents === 0 ? (
                  <Badge tone="success">Matches Stripe</Badge>
                ) : (
                  <Badge tone="warning">Off by {formatSgd(data.differenceCents)}</Badge>
                )}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-note text-ink-tertiary">
            Checked {formatDate(data.checkedAt, dateTime)}.
          </p>
        </div>
      ) : null}
      {stripe.connected ? (
        <Button
          variant="secondary"
          icon={RefreshCw}
          loading={reconcile.isFetching}
          onClick={() => reconcile.refetch()}
          className="shrink-0 self-start whitespace-nowrap lg:self-auto"
        >
          Check now
        </Button>
      ) : null}
    </Card>
  )
}

/** A course or a class in the tables of what sold. */
type Seller = MoneyBreakdown & { id: string; to: string; title: string; beside: ReactNode }

/**
 * What sold, course by course or class by class, with the longest bar for `largest`. The steps in
 * between are columns only where there is room; a course's own page has them all.
 */
function SalesTable({
  of: what,
  sellers,
  largest,
}: {
  of: 'Course' | 'Class'
  sellers: Seller[]
  largest: number
}) {
  const { path } = useCurrentProfile()
  const navigate = useNavigate()
  const step = 'hidden text-right xl:table-cell'
  // What is between what learners paid and the net. The last two are rare, so they have a column
  // only when one of them has any; without it a row would not add up.
  const steps = [
    { label: 'Stripe fees', of: (c: MoneyBreakdown) => c.stripeFeeCents },
    { label: 'Commission', of: (c: MoneyBreakdown) => c.commissionCents },
    { label: 'Refunds', of: (c: MoneyBreakdown) => c.refundedCents },
    { label: 'Fee returned', of: (c: MoneyBreakdown) => c.feeReturnedCents, rare: true },
    { label: 'Disputes lost', of: (c: MoneyBreakdown) => c.disputeLostCents, rare: true },
  ].filter((column) => !column.rare || sellers.some((c) => column.of(c) !== 0))
  const none = <span className="text-ink-tertiary">—</span>
  return (
    <Table>
      <THead>
        <TR>
          <TH>{what}</TH>
          <TH className="hidden text-right sm:table-cell">Payments</TH>
          <TH className="hidden text-right sm:table-cell">Learners paid</TH>
          {steps.map(({ label }) => (
            <TH key={label} className={step}>
              {label}
            </TH>
          ))}
          <TH className="text-right">Net</TH>
        </TR>
      </THead>
      <TBody>
        {sellers.map((c) => {
          const sold = c.paymentCount > 0
          return (
            <TR key={c.id} className="cursor-pointer" onClick={() => navigate(path(c.to))}>
              <TD className="w-full min-w-44">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    to={path(c.to)}
                    onClick={(event) => event.stopPropagation()}
                    className="font-semibold hover:text-brand-fg"
                  >
                    {c.title}
                  </Link>
                  {c.beside}
                </div>
                {sold ? (
                  <div className="mt-2">
                    <SplitBar b={c} largestCents={largest} />
                  </div>
                ) : null}
                <p className={cn('mt-1.5 text-note text-ink-tertiary', sold && 'sm:hidden')}>
                  {sold
                    ? `${c.paymentCount} payment${c.paymentCount === 1 ? '' : 's'}, ${formatSgd(c.grossCents)} paid`
                    : 'No sales yet'}
                </p>
              </TD>
              <TD className="hidden text-right tabular-nums sm:table-cell">
                {sold ? c.paymentCount : none}
              </TD>
              <TD className="hidden text-right sm:table-cell">
                {sold ? <Money cents={c.grossCents} /> : none}
              </TD>
              {steps.map(({ label, of }) => (
                <TD key={label} className={step}>
                  {sold ? <Money cents={of(c)} className="text-ink-secondary" /> : none}
                </TD>
              ))}
              <TD className="whitespace-nowrap text-right">
                {sold ? <Money cents={c.netCents} className="font-semibold" /> : none}
              </TD>
            </TR>
          )
        })}
      </TBody>
    </Table>
  )
}

export function EarningsPage() {
  const earnings = useEarnings()
  const { path, can, profile } = useCurrentProfile()
  const links = useStripeLinks()
  const sales = useClassSales(!!profile?.classesEnabled && can('payouts.read'))
  // On manual payouts Elevate pays the profile; until then Stripe does, on its own schedule.
  const heldPayouts = sales.data?.payoutMode === 'manual'
  // Stripe links are the owner's; everyone else who can read earnings sees the figures only.
  const canManageStripe = can('stripe.links')

  if (earnings.isPending)
    return (
      <>
        <PageHeader eyebrow="Earnings" title="Earnings" />
        <Skeleton className="h-64 w-full" />
      </>
    )
  if (earnings.isError)
    return (
      <>
        <PageHeader eyebrow="Earnings" title="Earnings" />
        <EmptyState
          tone="danger"
          title="Could not load earnings"
          body={errorMessage(earnings.error)}
        />
      </>
    )
  const e = earnings.data
  if (e.scope === 'given') return <GivenEarnings e={e} />
  const sold = e.totals.paymentCount > 0
  const courses = e.courses.map((c) => ({
    ...c,
    id: c.courseId,
    to: `/earnings/${c.courseId}`,
    title: `${c.title}${c.major ? ` · v${c.major}` : ''}`,
    beside: <CourseStatusBadge status={c.status} />,
  }))
  const classes = e.classes.map((c) => ({
    ...c,
    id: c.classId,
    to: `/classes/${c.classId}?tab=people`,
    title: c.name,
    beside: (
      <span className="text-note text-ink-secondary">
        {c.status === 'cancelled'
          ? 'Cancelled'
          : c.startsAt
            ? formatClassDate(c.startsAt, c.timeZone)
            : 'No date yet'}
      </span>
    ),
  }))
  // One scale for both tables, so that the longest bar is what sold most.
  const largest = Math.max(0, ...[...courses, ...classes].map((c) => c.grossCents))
  return (
    <>
      <PageHeader
        eyebrow="Earnings"
        title="Earnings"
        description={
          heldPayouts
            ? 'What learners paid, what was taken out and what is yours. Elevate pays you once a day; class money is held until each class is released.'
            : 'What learners paid, what was taken out and what is yours. Payouts land in your bank on Stripe’s schedule.'
        }
        actions={
          !canManageStripe ? null : e.stripe.connected ? (
            <Button
              variant="secondary"
              icon={ExternalLink}
              loading={links.busy}
              onClick={links.openDashboard}
            >
              Open Stripe dashboard
            </Button>
          ) : (
            <Button asChild variant="accent">
              <Link to={path()}>Connect Stripe to get paid</Link>
            </Button>
          )
        }
      />
      {sold ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <NetEarningsCard b={e.totals} commissionBps={e.commissionBps} />
          <MonthlyEarningsCard months={e.months} />
        </div>
      ) : (
        <FirstSaleCard commissionBps={e.commissionBps} />
      )}
      {heldPayouts ? <HeldMoney e={e} /> : null}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <h2 className="text-h3 text-ink">By course</h2>
          {sold ? (
            <ul className="flex space-x-5 text-small text-ink-secondary">
              <li className="flex items-center whitespace-nowrap">
                <span aria-hidden className="mr-2 size-3 shrink-0 rounded-sm bg-brand" /> Your net
              </li>
              <li className="flex items-center whitespace-nowrap">
                <span aria-hidden className="mr-2 size-3 shrink-0 rounded-sm bg-ink-secondary" />{' '}
                Taken out
              </li>
            </ul>
          ) : null}
        </div>
        {e.courses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No courses yet"
            body="Earnings appear per course once one is live and learners enrol."
          />
        ) : (
          <SalesTable of="Course" sellers={courses} largest={largest} />
        )}
      </section>
      {classes.length > 0 ? (
        <section className="mt-8">
          <h2 className="mb-3 text-h3 text-ink">By class</h2>
          <SalesTable of="Class" sellers={classes} largest={largest} />
        </section>
      ) : null}

      {e.recent.length > 0 ? (
        <section className="mt-8">
          <h2 className="mb-3 text-h3 text-ink">Recent payments</h2>
          <Table>
            <THead>
              <TR>
                <TH className="hidden lg:table-cell">Date</TH>
                <TH>Course or class</TH>
                <TH className="hidden lg:table-cell">Learner</TH>
                <TH className="hidden text-right sm:table-cell">Learner paid</TH>
                <TH className="text-right">Your net</TH>
                <TH className="hidden sm:table-cell">Status</TH>
              </TR>
            </THead>
            <TBody>
              {e.recent.map((p) => (
                <TR key={p.paymentId}>
                  <TD className="hidden whitespace-nowrap text-ink-secondary lg:table-cell">
                    {formatDate(p.paidAt, dateTime)}
                  </TD>
                  <TD>
                    <span className="font-semibold">{p.title}</span>
                    {/* The columns a narrow window has no room for. */}
                    <span className="block text-note text-ink-tertiary lg:hidden">
                      {formatDate(p.paidAt)}, {p.learner}
                    </span>
                    {p.status !== 'succeeded' ? (
                      <Badge tone={statusTone[p.status]} className="mt-1 sm:hidden">
                        {statusLabel(p.status)}
                      </Badge>
                    ) : null}
                  </TD>
                  <TD className="hidden text-ink-secondary lg:table-cell">{p.learner}</TD>
                  <TD className="hidden text-right sm:table-cell">
                    <Money cents={p.amountCents} />
                  </TD>
                  <TD className="whitespace-nowrap text-right">
                    <Money cents={p.netCents} className="font-semibold" />
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge tone={statusTone[p.status]}>{statusLabel(p.status)}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>
      ) : null}

      <ReconcilePanel stripe={e.stripe} />
    </>
  )
}

export function CourseEarningsPage() {
  const { path } = useCurrentProfile()
  const { courseId = '' } = useParams()
  const query = useCourseEarnings(courseId)
  const t = useT()
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.isError)
    return (
      <EmptyState
        tone="danger"
        title="Could not load this course"
        body={errorMessage(query.error)}
      />
    )
  const { course, payments } = query.data
  return (
    <>
      <Link
        to={path('/earnings')}
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Earnings
      </Link>
      <PageHeader
        eyebrow="Course earnings"
        title={course.major ? `${course.title} · v${course.major}` : course.title}
        description={`Listed at ${formatSgd(course.priceCents)} · ${t(`status.course.${course.status}`)}`}
      />
      {course.paymentCount > 0 ? <NetEarningsCard b={course} /> : null}
      <section className="mt-8">
        <h2 className="mb-3 text-h3 text-ink">Payments</h2>
        {payments.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No payments for this course yet"
            body="Share the course page; every Stripe payment will show up here with its split."
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Learner</TH>
                <TH className="text-right">Charged</TH>
                <TH>Promo</TH>
                <TH className="text-right">Stripe fee</TH>
                <TH className="text-right">Commission</TH>
                <TH className="text-right">Refunded</TH>
                <TH className="text-right">Fee returned</TH>
                <TH className="text-right">Your net</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {payments.map((p) => (
                <TR key={p.paymentId}>
                  <TD className="text-ink-secondary">{formatDate(p.paidAt, dateTime)}</TD>
                  <TD className="text-ink-secondary">{p.learner}</TD>
                  <TD className="text-right">
                    <Money cents={p.amountCents} />
                  </TD>
                  <TD>
                    {p.promoCode ? (
                      <Badge tone="brand">
                        {p.promoCode} · −{formatSgd(p.discountCents)}
                      </Badge>
                    ) : (
                      <span className="text-ink-tertiary">—</span>
                    )}
                  </TD>
                  <TD className="text-right">
                    <Money cents={p.stripeFeeCents} className="text-ink-secondary" />
                  </TD>
                  <TD className="text-right">
                    <Money cents={p.commissionCents} className="text-ink-secondary" />
                  </TD>
                  <TD className="text-right">
                    <Money cents={p.refundedCents} className="text-ink-secondary" />
                  </TD>
                  <TD className="text-right">
                    <Money cents={p.feeReturnedCents} className="text-ink-secondary" />
                  </TD>
                  <TD className="text-right">
                    <Money cents={p.netCents} className="font-semibold" />
                  </TD>
                  <TD>
                    <Badge tone={statusTone[p.status]}>{statusLabel(p.status)}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </section>
    </>
  )
}
