import {
  type BillingInterval,
  formatBytes,
  type OrganisationPlanView,
  overLimit,
  planIntervals,
} from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DescriptionList,
  Dialog,
  NativeSelect,
  SegmentedControl,
  UsageMeter,
  useToast,
} from '@elevate/web-ui'
import { unwrap, usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useFormatDate, useT } from '@elevate/web-ui/preferences'
import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { usePlanFigures } from '../lib/plans'
import { usePlansChanged } from '../lib/queries'

/** The plan an organisation is on, what it uses of it, and for a super admin the way to change it. */
export function OrganisationPlanCard({
  organisation,
  view,
}: {
  organisation: { id: string; displayName: string }
  view: OrganisationPlanView
}) {
  const t = useT()
  const formatDate = useFormatDate()
  const { hasRole } = usePortalAuth()
  const [changing, setChanging] = useState(false)
  const { plan, usage } = view
  const { seats, storage } = usage
  const storageUsed = formatBytes(storage.usedBytes)
  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title={t('organisationPlan.title')}
        description={t('organisationPlan.description')}
      />
      <p className="flex flex-wrap items-center gap-2">
        <Link to={`/plans/${plan.id}`} className="text-h3 text-ink hover:text-brand-fg">
          {plan.name}
        </Link>
        {plan.status === 'published' ? null : (
          <Badge tone="neutral">{t(`status.plan.${plan.status}`)}</Badge>
        )}
      </p>
      <UsageMeter
        label={t('plan.seats')}
        used={seats.used}
        limit={seats.limit}
        text={
          seats.limit === null
            ? t('plan.used', { used: seats.used })
            : t('plan.used.of', { used: seats.used, limit: seats.limit })
        }
      />
      <UsageMeter
        label={t('plan.storage')}
        used={storage.usedBytes}
        limit={storage.limitBytes}
        text={
          storage.limitBytes === null
            ? t('plan.used', { used: storageUsed })
            : t('plan.used.of', { used: storageUsed, limit: formatBytes(storage.limitBytes) })
        }
      />
      <DescriptionList
        items={[
          { label: t('organisationPlan.since'), value: formatDate(view.since) },
          ...(view.billingInterval
            ? [
                {
                  label: t('organisationPlan.pays'),
                  value: t(`plan.interval.${view.billingInterval}`),
                },
              ]
            : []),
        ]}
      />
      {hasRole('super_admin') ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setChanging(true)}>
            {t('organisationPlan.change')}
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to={`/plans/new?organisation=${organisation.id}`}>
              {t('organisationPlan.custom')}
            </Link>
          </Button>
        </div>
      ) : (
        <p className="text-note text-ink-tertiary">{t('plans.superAdminOnly')}</p>
      )}
      {/* Mounted only while open, so each change starts afresh. */}
      {changing ? (
        <ChangeDialog organisation={organisation} view={view} onClose={() => setChanging(false)} />
      ) : null}
    </Card>
  )
}

function ChangeDialog({
  organisation,
  view,
  onClose,
}: {
  organisation: { id: string; displayName: string }
  view: OrganisationPlanView
  onClose: () => void
}) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const changed = usePlansChanged()
  const figures = usePlanFigures()
  const { toast } = useToast()
  const [planId, setPlanId] = useState(view.options[0]?.id ?? '')
  const plan = view.options.find((option) => option.id === planId)
  const intervals = plan ? planIntervals(plan) : []
  const [wanted, setWanted] = useState<BillingInterval>(view.billingInterval ?? 'monthly')
  const interval = intervals.includes(wanted) ? wanted : (intervals[0] ?? null)
  const [busy, setBusy] = useState(false)
  const over =
    !!plan &&
    (overLimit(plan.seats, view.usage.seats.used) ||
      overLimit(plan.storageBytes, view.usage.storage.usedBytes))

  async function save() {
    setBusy(true)
    try {
      await unwrap(
        await api.support.profiles[':id'].plan.$put({
          param: { id: organisation.id },
          json: { planId, billingInterval: interval },
        }),
      )
      await changed()
      toast({ tone: 'success', title: t('organisationPlan.done') })
      onClose()
    } catch (error) {
      toast({ tone: 'danger', title: t('common.actionFailed'), description: errorMessage(error) })
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('organisationPlan.dialog.title', { name: organisation.displayName })}
      description={plan ? t('organisationPlan.dialog.description') : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} disabled={!plan} onClick={() => void save()}>
            {t('organisationPlan.change')}
          </Button>
        </>
      }
    >
      {plan ? (
        <div className="space-y-4">
          <NativeSelect
            label={t('organisationPlan.dialog.plan')}
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
          >
            {view.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </NativeSelect>
          {interval && intervals.length > 1 ? (
            <SegmentedControl
              aria-label={t('organisationPlan.pays')}
              value={interval}
              onValueChange={setWanted}
              options={intervals.map((value) => ({ value, label: t(`plan.interval.${value}`) }))}
            />
          ) : null}
          <DescriptionList
            items={[
              { label: t('plans.column.monthly'), value: figures.price(plan.monthlyPriceCents) },
              { label: t('plans.column.yearly'), value: figures.price(plan.yearlyPriceCents) },
              { label: t('plan.seats'), value: figures.seats(plan.seats) },
              { label: t('plan.storage'), value: figures.storage(plan.storageBytes) },
            ]}
          />
          {over ? (
            <p className="flex gap-2 text-small text-ink">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              {t('organisationPlan.over')}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-small text-ink-secondary">{t('organisationPlan.dialog.none')}</p>
      )}
    </Dialog>
  )
}
