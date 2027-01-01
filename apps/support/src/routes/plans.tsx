import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Skeleton,
  statusTone,
  Table,
  Tabs,
  TabsList,
  TabsTrigger,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { Layers, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { usePlanFigures, useWhen } from '../lib/plans'
import { usePlans } from '../lib/queries'

const TABS = ['all', 'global', 'custom'] as const

/**
 * The subscription plans (ADR 018): those every organisation can choose, and those made for one.
 * Every agent can read them; only a super admin changes them.
 */
export function Plans() {
  const t = useT()
  const errorMessage = useErrorMessage()
  const { hasRole } = usePortalAuth()
  const figures = usePlanFigures()
  const when = useWhen()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'all'
  const query = usePlans()
  const plans = (query.data ?? []).filter(
    (plan) => tab === 'all' || plan.custom === (tab === 'custom'),
  )
  const isSuperAdmin = hasRole('super_admin')

  return (
    <>
      <PageHeader
        eyebrow={t('nav.plans')}
        title={t('plans.title')}
        description={t('plans.description')}
        actions={
          isSuperAdmin ? (
            <Button asChild icon={Plus}>
              <Link to="/plans/new">{t('plans.new')}</Link>
            </Button>
          ) : null
        }
      />
      <Toolbar>
        <Tabs
          value={tab}
          onValueChange={(value) => setParams(value === 'all' ? {} : { tab: value })}
        >
          <TabsList>
            {TABS.map((value) => (
              <TabsTrigger key={value} value={value}>
                {t(`plans.tab.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {isSuperAdmin ? null : (
          <p className="text-small text-ink-tertiary">{t('plans.superAdminOnly')}</p>
        )}
      </Toolbar>
      {query.isPending ? (
        <div className="space-y-2">
          {['a', 'b', 'c'].map((k) => (
            <Skeleton key={k} className="h-12 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <EmptyState tone="danger" title={t('plans.loadError')} body={errorMessage(query.error)} />
      ) : plans.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={t('plans.empty.title')}
          body={tab === 'custom' ? t('plans.empty.custom') : undefined}
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>{t('plans.column.plan')}</TH>
              <TH>{t('common.status')}</TH>
              <TH className="text-right">{t('plans.column.monthly')}</TH>
              <TH className="text-right">{t('plans.column.yearly')}</TH>
              <TH className="text-right">{t('plan.seats')}</TH>
              <TH className="text-right">{t('plan.storage')}</TH>
              <TH className="text-right">{t('plans.column.organisations')}</TH>
            </TR>
          </THead>
          <TBody>
            {plans.map((plan) => {
              const at = when(plan)
              return (
                <TR key={plan.id} className="relative">
                  <TD>
                    <span className="flex flex-wrap items-center gap-2">
                      {/* A real link, stretched over the row. */}
                      <Link
                        to={`/plans/${plan.id}`}
                        className="font-semibold text-ink after:absolute after:inset-0 hover:text-brand-fg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-focus"
                      >
                        {plan.name}
                      </Link>
                      {plan.isDefault ? <Badge tone="brand">{t('plans.default')}</Badge> : null}
                    </span>
                    {plan.organisation ? (
                      <p className="text-note text-ink-tertiary">
                        {t('plans.onlyFor', { name: plan.organisation.displayName })}
                      </p>
                    ) : plan.description ? (
                      <p className="max-w-md text-note text-ink-tertiary">{plan.description}</p>
                    ) : null}
                  </TD>
                  <TD>
                    <Badge tone={statusTone[plan.status]}>{t(`status.plan.${plan.status}`)}</Badge>
                    {at ? (
                      <p className="mt-1 whitespace-nowrap text-note text-ink-tertiary">{at}</p>
                    ) : null}
                  </TD>
                  <TD className="whitespace-nowrap text-right tabular-nums">
                    {figures.price(plan.monthlyPriceCents)}
                  </TD>
                  <TD className="whitespace-nowrap text-right tabular-nums">
                    {figures.price(plan.yearlyPriceCents)}
                  </TD>
                  <TD className="whitespace-nowrap text-right tabular-nums">
                    {figures.seats(plan.seats)}
                  </TD>
                  <TD className="whitespace-nowrap text-right tabular-nums">
                    {figures.storage(plan.storageBytes)}
                  </TD>
                  <TD className="text-right tabular-nums">{plan.organisationCount}</TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      )}
    </>
  )
}
