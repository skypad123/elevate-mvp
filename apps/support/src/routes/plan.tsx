import {
  formatBytes,
  overLimit,
  type PlanAction,
  type PlanChange,
  type SupportPlan,
  type SupportPlanDetail,
} from '@elevate/core'
import {
  Badge,
  Button,
  type ButtonProps,
  Card,
  CardHeader,
  DescriptionList,
  EmptyState,
  PageHeader,
  Skeleton,
  statusTone,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  WithAside,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { type MessageKey, useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { ArrowLeft, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useFormatMoment, usePlanFigures, useWhen } from '../lib/plans'
import { usePlan } from '../lib/queries'
import { PlanDialog } from './plan-dialog'

export function Plan() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { id = '' } = useParams()
  const query = usePlan(id)
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.isError)
    return (
      <EmptyState tone="danger" title={t('plans.loadError')} body={errorMessage(query.error)} />
    )
  return <PlanDetail detail={query.data} />
}

/** The words of a button: the same action reads differently by the plan's status. */
function labelOf(action: PlanAction, plan: SupportPlan): MessageKey {
  switch (action) {
    case 'publish':
      return plan.status === 'scheduled' ? 'planDetail.reschedule' : 'planDetail.publish'
    case 'discontinue':
      return plan.status === 'ending' ? 'planDetail.reschedule' : 'planDetail.discontinue'
    case 'resume':
      return plan.status === 'ending' ? 'planDetail.keep' : 'planDetail.republish'
    case 'withdraw':
      return 'planDetail.withdraw'
    case 'makeDefault':
      return 'planDetail.makeDefault'
    case 'delete':
      return 'planDetail.delete'
  }
}

/** One plan: its terms and status, the organisations on it, and who changed what. */
function PlanDetail({ detail }: { detail: SupportPlanDetail }) {
  const { plan, organisations, changes } = detail
  const t = useT()
  const { hasRole } = usePortalAuth()
  const figures = usePlanFigures()
  const when = useWhen()
  const [action, setAction] = useState<PlanAction | null>(null)
  const isSuperAdmin = hasRole('super_admin')
  const at = when(plan)
  /** Publishing a draft is what the page is for; everything else is beside it. */
  const variantOf = (value: PlanAction): ButtonProps['variant'] =>
    value === 'publish' && plan.status === 'draft'
      ? 'primary'
      : value === 'delete'
        ? 'ghost'
        : 'secondary'

  return (
    <>
      <Link
        to="/plans"
        className="mb-4 inline-flex items-center gap-1 text-small text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" /> {t('planDetail.back')}
      </Link>
      <PageHeader
        eyebrow={t('planDetail.eyebrow')}
        title={plan.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[plan.status]}>{t(`status.plan.${plan.status}`)}</Badge>
            {at ? <span>{at}</span> : null}
            {plan.isDefault ? <Badge tone="brand">{t('plans.default')}</Badge> : null}
          </span>
        }
        actions={
          isSuperAdmin ? (
            <>
              {plan.actions.map((value) => (
                <Button key={value} variant={variantOf(value)} onClick={() => setAction(value)}>
                  {t(labelOf(value, plan))}
                </Button>
              ))}
              <Button asChild variant="secondary" icon={Pencil}>
                <Link to={`/plans/${plan.id}/edit`}>{t('planDetail.edit')}</Link>
              </Button>
            </>
          ) : null
        }
      />
      <WithAside aside={<ChangesCard changes={changes} />}>
        <Card as="section">
          <CardHeader title={t('planDetail.terms')} description={plan.description ?? undefined} />
          <DescriptionList
            spread
            items={[
              { label: t('plans.column.monthly'), value: figures.price(plan.monthlyPriceCents) },
              { label: t('plans.column.yearly'), value: figures.price(plan.yearlyPriceCents) },
              { label: t('plan.seats'), value: figures.seats(plan.seats) },
              { label: t('plan.storage'), value: figures.storage(plan.storageBytes) },
              {
                label: t('planDetail.who'),
                value: plan.organisation ? (
                  <Link
                    to={`/organisations/${plan.organisation.id}`}
                    className="text-brand-fg hover:underline"
                  >
                    {plan.organisation.displayName}
                  </Link>
                ) : (
                  t('planDetail.who.all')
                ),
              },
            ]}
          />
          {plan.isDefault ? (
            <p className="mt-5 max-w-reading text-note text-ink-tertiary">
              {t('planDetail.defaultNote')}
            </p>
          ) : null}
        </Card>
        <OrganisationsCard plan={plan} organisations={organisations} />
      </WithAside>
      {/* Mounted only while open, so each one starts from an empty form. */}
      {action ? <PlanDialog action={action} plan={plan} onClose={() => setAction(null)} /> : null}
    </>
  )
}

function OrganisationsCard({
  plan,
  organisations,
}: {
  plan: SupportPlan
  organisations: SupportPlanDetail['organisations']
}) {
  const t = useT()
  const formatDate = useFormatDate()
  return (
    <Card as="section">
      <CardHeader title={t('planDetail.organisations.title')} />
      {organisations.length === 0 ? (
        <p className="text-small text-ink-tertiary">{t('planDetail.organisations.empty')}</p>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{t('profiles.column.profile')}</TH>
              <TH className="text-right">{t('plan.seats')}</TH>
              <TH className="text-right">{t('plan.storage')}</TH>
              <TH>{t('planDetail.organisations.since')}</TH>
            </TR>
          </THead>
          <TBody>
            {organisations.map((o) => (
              <TR key={o.id} className="relative">
                <TD>
                  <Link
                    to={`/organisations/${o.id}`}
                    className="font-semibold text-ink after:absolute after:inset-0 hover:text-brand-fg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus"
                  >
                    {o.displayName}
                  </Link>
                  <p className="text-note text-ink-tertiary">{o.ownerEmail}</p>
                </TD>
                <UsedCell
                  text={
                    plan.seats === null
                      ? String(o.seatsUsed)
                      : t('plan.used.of', { used: o.seatsUsed, limit: plan.seats })
                  }
                  over={overLimit(plan.seats, o.seatsUsed)}
                />
                <UsedCell
                  text={
                    plan.storageBytes === null
                      ? formatBytes(o.storageUsedBytes)
                      : t('plan.used.of', {
                          used: formatBytes(o.storageUsedBytes),
                          limit: formatBytes(plan.storageBytes),
                        })
                  }
                  over={overLimit(plan.storageBytes, o.storageUsedBytes)}
                />
                <TD className="whitespace-nowrap text-ink-secondary">{formatDate(o.since)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  )
}

function UsedCell({ text, over }: { text: string; over: boolean }) {
  const t = useT()
  return (
    <TD className="whitespace-nowrap text-right tabular-nums">
      {text}
      {over ? (
        <Badge tone="warning" className="ml-2">
          {t('planDetail.over')}
        </Badge>
      ) : null}
    </TD>
  )
}

const CHANGE: Record<string, MessageKey> = {
  'plan.create': 'planChange.create',
  'plan.update': 'planChange.update',
  'plan.publish': 'planChange.publish',
  'plan.schedule': 'planChange.schedule',
  'plan.withdraw': 'planChange.withdraw',
  'plan.discontinue': 'planChange.discontinue',
  'plan.schedule_discontinue': 'planChange.schedule_discontinue',
  'plan.resume': 'planChange.resume',
  'plan.default': 'planChange.default',
}

/** Who changed the plan, when, and what: read from the audit log. */
function ChangesCard({ changes }: { changes: PlanChange[] }) {
  const t = useT()
  const moment = useFormatMoment()
  const figures = usePlanFigures()

  /** One changed value as "Seats: 5 to 10". A change of text or of who it is for is only named. */
  function line(key: string, change: { from: unknown; to: unknown }): string | null {
    const money = (v: unknown) => figures.price(v as number | null)
    const words: Record<string, [MessageKey, (v: unknown) => string]> = {
      name: ['planForm.name', (v) => String(v)],
      monthlyPriceCents: ['planForm.monthly', money],
      yearlyPriceCents: ['planForm.yearly', money],
      seats: ['planForm.seats', (v) => figures.seats(v as number | null)],
      storageBytes: ['plan.storage', (v) => figures.storage(v as number | null)],
    }
    const word = words[key]
    if (!word) return null
    const [label, show] = word
    return t('planChange.fromTo', {
      label: t(label),
      from: show(change.from),
      to: show(change.to),
    })
  }

  return (
    <Card as="section">
      <CardHeader title={t('planDetail.history.title')} />
      {changes.length === 0 ? (
        <p className="text-small text-ink-tertiary">—</p>
      ) : (
        <ol className="space-y-4">
          {changes.map((change) => {
            const label = CHANGE[change.action]
            const changed = (change.metadata?.changes ?? {}) as Record<
              string,
              { from: unknown; to: unknown }
            >
            const at = change.metadata?.at
            const scheduled =
              change.action === 'plan.schedule' || change.action === 'plan.schedule_discontinue'
            return (
              <li key={change.id} className="text-small">
                <p className="font-semibold text-ink">
                  {change.action === 'subscription.change'
                    ? t('planChange.moved', { name: change.organisationName ?? '—' })
                    : label
                      ? t(label)
                      : change.action}
                </p>
                {scheduled && typeof at === 'string' ? (
                  <p className="text-ink-secondary">{moment(at)}</p>
                ) : null}
                {Object.entries(changed).map(([key, value]) => {
                  const text = line(key, value)
                  return text ? (
                    <p key={key} className="break-words text-ink-secondary">
                      {text}
                    </p>
                  ) : null
                })}
                <p className="break-words text-note text-ink-tertiary">
                  {t('planDetail.history.by', {
                    name: change.actorEmail ?? t('planDetail.history.someone'),
                    date: moment(change.createdAt),
                  })}
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
