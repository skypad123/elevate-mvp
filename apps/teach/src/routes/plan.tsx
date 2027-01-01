import {
  type BillingInterval,
  formatBytes,
  type OrganisationFile,
  type OrganisationPlanView,
  overLimit,
  type PlanView,
  planIntervals,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardGrid,
  CardHeader,
  Columns,
  Dialog,
  EmptyState,
  PageHeader,
  SegmentedControl,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  UsageMeter,
  useToast,
  WithAside,
} from '@elevate/web-ui'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { CircleAlert, HardDrive, Layers, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { priceOf, useFiles, usePlan, usePlanActions } from '../lib/plan'
import { useCurrentProfile } from '../lib/profile'

/**
 * The organisation's plan (ADR 018): what it gives, how much of it is used, the plans it can move
 * to and the files that take the space. The owner changes the plan; a manager sees it and can
 * delete files. Nobody is charged, and the page says so.
 */
export function PlanPage() {
  const { can } = useCurrentProfile()
  const t = useT()
  const errorMessage = useErrorMessage()
  const query = usePlan()
  if (!can('plan.read'))
    return (
      <EmptyState icon={Layers} title={t('plan.noAccess.title')} body={t('plan.noAccess.body')} />
    )
  if (query.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  if (query.isError)
    return (
      <EmptyState
        tone="danger"
        title={t('plan.loadFailed')}
        body={errorMessage(query.error)}
        action={
          <Button variant="secondary" onClick={() => query.refetch()}>
            {t('common.tryAgain')}
          </Button>
        }
      />
    )
  const view = query.data
  return (
    <>
      <PageHeader
        eyebrow={t('nav.plan')}
        title={t('plan.title', { name: view.plan.name })}
        description={t('plan.description')}
      />
      <OverNotice view={view} />
      <WithAside
        // Where the two columns are one, the plan itself comes first.
        className="[&>*:last-child]:order-first lg:[&>*:last-child]:order-none"
        aside={<CurrentPlan view={view} />}
      >
        <Columns className="3xl:grid-cols-2">
          <SeatsCard view={view} />
          <StorageCard view={view} />
        </Columns>
        <OptionsCard view={view} />
        <FilesCard />
        <HistoryCard view={view} />
      </WithAside>
    </>
  )
}

/** More is used than the plan gives: what that stops, and that nothing is taken away. */
function OverNotice({ view }: { view: OrganisationPlanView }) {
  const t = useT()
  const { seats, storage } = view.usage
  const lines = [
    ...(seats.limit !== null && overLimit(seats.limit, seats.used)
      ? [t('plan.over.seats', { used: seats.used, limit: seats.limit })]
      : []),
    ...(storage.limitBytes !== null && overLimit(storage.limitBytes, storage.usedBytes)
      ? [t('plan.over.storage', { limit: formatBytes(storage.limitBytes) })]
      : []),
  ]
  if (lines.length === 0) return null
  return (
    <div
      role="status"
      className="mb-6 flex gap-3 rounded-card border border-warning bg-warning-tint px-4 py-3 text-small text-ink"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="font-semibold">{t('plan.over.title')}</p>
        {lines.map((line) => (
          <p key={line} className="mt-0.5 max-w-reading">
            {line}
          </p>
        ))}
      </div>
    </div>
  )
}

/** What a plan costs, both ways where it has both prices. */
function Price({ plan }: { plan: PlanView }) {
  const t = useT()
  const intervals = planIntervals(plan)
  if (intervals.length === 0)
    return <p className="text-small text-ink-secondary">{t('plan.price.notSet')}</p>
  return (
    <div>
      {intervals.map((interval, index) => (
        <p
          key={interval}
          className={
            index === 0
              ? 'text-h3 tabular-nums text-ink'
              : 'mt-0.5 text-small tabular-nums text-ink-secondary'
          }
        >
          {t(`plan.price.${interval}`, { price: priceOf(plan, interval) ?? '' })}
        </p>
      ))}
    </div>
  )
}

/** Its seats and storage, one line each. */
function Limits({ plan }: { plan: PlanView }) {
  const t = useT()
  return (
    <ul className="space-y-1.5 text-small text-ink">
      <li className="flex items-center gap-2">
        <Users className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
        {plan.seats === null
          ? t('plan.seats.none')
          : plan.seats === 1
            ? t('plan.seats.one')
            : t('plan.seats.other', { count: plan.seats })}
      </li>
      <li className="flex items-center gap-2">
        <HardDrive className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
        {plan.storageBytes === null
          ? t('plan.storage.none')
          : t('plan.storage.size', { size: formatBytes(plan.storageBytes) })}
      </li>
    </ul>
  )
}

function CurrentPlan({ view }: { view: OrganisationPlanView }) {
  const { plan, billingInterval } = view
  const { can } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { choose } = usePlanActions()
  const [busy, setBusy] = useState(false)
  const intervals = planIntervals(plan)

  async function payBy(interval: BillingInterval) {
    if (interval === billingInterval) return
    setBusy(true)
    try {
      await choose({ planId: plan.id, billingInterval: interval })
      toast({ tone: 'success', title: t('plan.change.interval.done') })
    } catch (error) {
      toast({ tone: 'danger', title: t('plan.change.failed'), description: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title={t('plan.current.title')}
        description={t('plan.current.since', { date: formatDate(view.since) })}
      />
      <div className="space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-h2 text-ink">
          {plan.name}
          {plan.custom ? <Badge tone="brand">{t('plan.custom')}</Badge> : null}
        </p>
        {plan.description ? (
          <p className="text-small text-ink-secondary">{plan.description}</p>
        ) : null}
      </div>
      <Price plan={plan} />
      <Limits plan={plan} />
      {plan.status === 'discontinued' ? (
        <p className="text-small text-ink-secondary">{t('plan.current.discontinued')}</p>
      ) : plan.discontinueAt ? (
        <p className="text-small text-ink-secondary">
          {t('plan.current.ending', { date: formatDate(plan.discontinueAt) })}
        </p>
      ) : null}
      {/* One price is no choice, unless none has been made since the plan got its price. */}
      {can('plan.manage') &&
      (intervals.length > 1 || (intervals.length > 0 && !billingInterval)) ? (
        <div>
          <p id="pay-by" className="mb-1.5 text-small font-semibold text-ink">
            {t('plan.interval.label')}
          </p>
          <SegmentedControl
            aria-labelledby="pay-by"
            value={(billingInterval ?? '') as BillingInterval}
            onValueChange={(interval) => void payBy(interval)}
            disabled={busy}
            options={intervals.map((value) => ({ value, label: t(`plan.interval.${value}`) }))}
          />
        </div>
      ) : null}
      <p className="text-note text-ink-tertiary">{t('plan.notCharged')}</p>
    </Card>
  )
}

function SeatsCard({ view }: { view: OrganisationPlanView }) {
  const t = useT()
  const { used, limit, people, invitations } = view.usage.seats
  return (
    <Card as="section">
      <UsageMeter
        label={t('plan.seats')}
        used={used}
        limit={limit}
        text={limit === null ? t('plan.used', { used }) : t('plan.used.of', { used, limit })}
        hint={
          <>
            <p className="text-small text-ink-secondary">
              {t('plan.usage.seats.detail', { people, invitations })}
            </p>
            <p className="mt-1">{t('plan.usage.seats.hint')}</p>
          </>
        }
      />
    </Card>
  )
}

function StorageCard({ view }: { view: OrganisationPlanView }) {
  const t = useT()
  const { usedBytes, limitBytes, kinds } = view.usage.storage
  const used = formatBytes(usedBytes)
  return (
    <Card as="section">
      <UsageMeter
        label={t('plan.storage')}
        used={usedBytes}
        limit={limitBytes}
        text={
          limitBytes === null
            ? t('plan.used', { used })
            : t('plan.used.of', { used, limit: formatBytes(limitBytes) })
        }
        hint={
          <>
            {kinds.length === 0 ? (
              <p className="text-small text-ink-secondary">{t('plan.usage.storage.empty')}</p>
            ) : (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-secondary">
                {kinds.map((kind) => (
                  <li key={kind.kind}>
                    {t(`plan.kind.${kind.kind}`)}{' '}
                    <span className="tabular-nums text-ink">{formatBytes(kind.bytes)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1">{t('plan.usage.storage.hint')}</p>
          </>
        }
      />
    </Card>
  )
}

function OptionsCard({ view }: { view: OrganisationPlanView }) {
  const { can } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  const [chosen, setChosen] = useState<PlanView | null>(null)
  return (
    <Card as="section">
      <CardHeader
        title={t('plan.options.title')}
        description={can('plan.manage') ? undefined : t('plan.ownerOnly')}
      />
      {view.options.length === 0 ? (
        <p className="text-small text-ink-tertiary">{t('plan.options.empty')}</p>
      ) : (
        <CardGrid>
          {view.options.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col gap-4 rounded-card border border-border-strong p-4"
            >
              <div className="space-y-1">
                <h3 className="flex flex-wrap items-center gap-2 text-h3 text-ink">
                  {plan.name}
                  {plan.custom ? <Badge tone="brand">{t('plan.custom')}</Badge> : null}
                </h3>
                {plan.description ? (
                  <p className="text-small text-ink-secondary">{plan.description}</p>
                ) : null}
              </div>
              <Price plan={plan} />
              <div className="flex-1 space-y-3">
                <Limits plan={plan} />
                {plan.discontinueAt ? (
                  <p className="text-small text-ink-secondary">
                    {t('plan.options.ending', { date: formatDate(plan.discontinueAt) })}
                  </p>
                ) : null}
              </div>
              {can('plan.manage') ? (
                <div>
                  <Button variant="secondary" size="sm" onClick={() => setChosen(plan)}>
                    {t('plan.options.choose', { name: plan.name })}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </CardGrid>
      )}
      {/* Mounted only while open, so each choice starts afresh. */}
      {chosen ? <ChangeDialog view={view} plan={chosen} onClose={() => setChosen(null)} /> : null}
    </Card>
  )
}

function ChangeDialog({
  view,
  plan,
  onClose,
}: {
  view: OrganisationPlanView
  plan: PlanView
  onClose: () => void
}) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { choose } = usePlanActions()
  const intervals = planIntervals(plan)
  const [interval, setInterval] = useState<BillingInterval | null>(
    intervals.find((value) => value === view.billingInterval) ?? intervals[0] ?? null,
  )
  const [busy, setBusy] = useState(false)
  const over =
    overLimit(plan.seats, view.usage.seats.used) ||
    overLimit(plan.storageBytes, view.usage.storage.usedBytes)

  async function change() {
    setBusy(true)
    try {
      await choose({ planId: plan.id, billingInterval: interval })
      toast({ tone: 'success', title: t('plan.change.done', { name: plan.name }) })
      onClose()
    } catch (error) {
      toast({ tone: 'danger', title: t('plan.change.failed'), description: errorMessage(error) })
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('plan.change.title', { name: plan.name })}
      description={t('plan.change.description')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={() => void change()}>
            {t('plan.change.confirm')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {intervals.length > 1 && interval ? (
          <div>
            <p id="change-pay-by" className="mb-1.5 text-small font-semibold text-ink">
              {t('plan.interval.label')}
            </p>
            <SegmentedControl
              aria-labelledby="change-pay-by"
              value={interval}
              onValueChange={setInterval}
              options={intervals.map((value) => ({ value, label: t(`plan.interval.${value}`) }))}
            />
          </div>
        ) : null}
        {interval ? (
          <p className="text-h3 tabular-nums text-ink">
            {t(`plan.price.${interval}`, { price: priceOf(plan, interval) ?? '' })}
          </p>
        ) : null}
        <Limits plan={plan} />
        {over ? (
          <p className="flex gap-2 text-small text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {t('plan.change.over')}
          </p>
        ) : null}
        <p className="text-note text-ink-tertiary">{t('plan.notCharged')}</p>
      </div>
    </Dialog>
  )
}

function HistoryCard({ view }: { view: OrganisationPlanView }) {
  const t = useT()
  const formatDate = useFormatDate()
  return (
    <Card as="section">
      <CardHeader title={t('plan.history.title')} />
      <ol className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 2xl:grid-cols-3">
        {view.history.map((period) => (
          <li key={period.id} className="text-small">
            <p className="font-semibold text-ink">
              {period.planName}
              {period.billingInterval ? (
                <span className="font-normal text-ink-secondary">
                  {' · '}
                  {t(`plan.interval.${period.billingInterval}`)}
                </span>
              ) : null}
            </p>
            <p className="text-ink-secondary">
              {period.endedAt
                ? t('plan.history.past', {
                    from: formatDate(period.startedAt),
                    to: formatDate(period.endedAt),
                  })
                : t('plan.history.now', { from: formatDate(period.startedAt) })}
            </p>
            <p className="text-note text-ink-tertiary">
              {period.startedBy
                ? t('plan.history.by', { name: period.startedBy })
                : t('plan.history.byElevate')}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function FilesCard() {
  const { can } = useCurrentProfile()
  const t = useT()
  const formatDate = useFormatDate()
  const errorMessage = useErrorMessage()
  const { toast } = useToast()
  const { deleteFile } = usePlanActions()
  const [filter, setFilter] = useState<'all' | 'unused'>('all')
  const [deleting, setDeleting] = useState<OrganisationFile | null>(null)
  const [busy, setBusy] = useState(false)
  const query = useFiles(filter === 'unused')
  const files = query.data?.pages.flatMap((page) => page.items) ?? []
  const nameOf = (file: OrganisationFile) => file.filename ?? t(`plan.kind.${file.kind}`)

  async function remove(file: OrganisationFile) {
    setBusy(true)
    try {
      await deleteFile(file.id)
      toast({ tone: 'success', title: t('plan.files.delete.done') })
      setDeleting(null)
    } catch (error) {
      toast({
        tone: 'danger',
        title: t('plan.files.delete.failed'),
        description: errorMessage(error),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section">
      <CardHeader
        className="flex-wrap"
        title={t('plan.files.title')}
        description={t('plan.files.description')}
        action={
          <SegmentedControl
            aria-label={t('plan.files.title')}
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: 'all', label: t('plan.files.all') },
              { value: 'unused', label: t('plan.files.unused') },
            ]}
          />
        }
      />
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <p role="alert" className="text-small text-danger">
          {errorMessage(query.error)}
        </p>
      ) : files.length === 0 ? (
        <p className="text-small text-ink-tertiary">
          {filter === 'unused' ? t('plan.files.empty.unused') : t('plan.files.empty')}
        </p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{t('plan.files.column.file')}</TH>
              <TH className="text-right">{t('plan.files.column.size')}</TH>
              <TH className="hidden sm:table-cell">{t('plan.files.column.added')}</TH>
              <TH>
                <span className="sr-only">{t('plan.files.delete')}</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {files.map((file) => (
              <TR key={file.id}>
                <TD>
                  <p className="font-semibold text-ink [overflow-wrap:anywhere]">{nameOf(file)}</p>
                  <p className="text-note text-ink-tertiary">{t(`plan.kind.${file.kind}`)}</p>
                </TD>
                <TD className="whitespace-nowrap text-right tabular-nums">
                  {formatBytes(file.sizeBytes)}
                </TD>
                <TD className="hidden whitespace-nowrap text-ink-secondary sm:table-cell">
                  {formatDate(file.createdAt)}
                </TD>
                <TD className="text-right">
                  {file.inUse ? (
                    <span className="text-note text-ink-tertiary">{t('plan.files.inUse')}</span>
                  ) : can('media.delete') ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      aria-label={t('plan.files.delete.label', { name: nameOf(file) })}
                      onClick={() => setDeleting(file)}
                    >
                      {t('plan.files.delete')}
                    </Button>
                  ) : null}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {query.hasNextPage ? (
        <div className="mt-4 flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            loading={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            {t('plan.files.more')}
          </Button>
        </div>
      ) : null}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('plan.files.delete.title')}
        description={
          deleting
            ? t('plan.files.delete.description', {
                name: nameOf(deleting),
                size: formatBytes(deleting.sizeBytes),
              })
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => deleting && void remove(deleting)}
            >
              {t('plan.files.delete')}
            </Button>
          </>
        }
      />
    </Card>
  )
}
