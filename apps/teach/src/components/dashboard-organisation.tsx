import { type DashboardView, formatBytes, formatSgd } from '@elevate/core'
import { useT } from '@elevate/web-ui/preferences'
import { CreditCard, HardDrive, type LucideIcon } from 'lucide-react'
import { useCurrentProfile } from '../lib/profile'
import { TextLink } from './dashboard-panel'

/** Whether learners can pay and what the plan gives: the organisation's own, so under both tabs. */
export function PaymentsAndPlan({ payments, plan }: Pick<DashboardView, 'payments' | 'plan'>) {
  const t = useT()
  const { path, can } = useCurrentProfile()
  if (!payments && !plan) return null
  const people = plan?.seats
  const storage = plan?.storage
  const setUp = payments && payments.state !== 'on' && can('stripe.links')
  return (
    <section>
      <h2 className="mb-3 text-h3 text-ink">{t('dashboard.org.title')}</h2>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border lg:grid-cols-2">
        {payments ? (
          <Line
            icon={CreditCard}
            title={t(`dashboard.org.payments.${payments.state}`)}
            body={
              payments.heldCents > 0
                ? t(
                    payments.heldClasses === 1
                      ? 'dashboard.org.held.one'
                      : 'dashboard.org.held.other',
                    { amount: formatSgd(payments.heldCents), count: payments.heldClasses },
                  )
                : t(
                    payments.state === 'on'
                      ? 'dashboard.org.payments.toBank'
                      : 'dashboard.org.payments.off',
                  )
            }
            action={t(setUp ? 'dashboard.org.payments.setUp' : 'dashboard.org.payments.link')}
            to={path(setUp ? '/settings?section=payments' : '/earnings')}
          />
        ) : null}
        {plan && people && storage ? (
          <Line
            icon={HardDrive}
            title={t('dashboard.org.plan', { plan: plan.name })}
            body={t('dashboard.org.plan.line', {
              seats:
                people.limit !== null
                  ? t('dashboard.org.plan.people', { used: people.used, limit: people.limit })
                  : t(
                      people.used === 1
                        ? 'dashboard.org.plan.people.one'
                        : 'dashboard.org.plan.people.other',
                      { used: people.used },
                    ),
              storage:
                storage.limitBytes !== null
                  ? t('dashboard.org.plan.storage', {
                      used: formatBytes(storage.usedBytes),
                      limit: formatBytes(storage.limitBytes),
                    })
                  : t('dashboard.org.plan.storage.noLimit', {
                      used: formatBytes(storage.usedBytes),
                    }),
            })}
            action={t('dashboard.org.plan.link')}
            to={path('/settings?section=plan')}
          />
        ) : null}
      </div>
    </section>
  )
}

function Line({
  icon: Icon,
  title,
  body,
  action,
  to,
}: {
  icon: LucideIcon
  title: string
  body: string
  action: string
  to: string
}) {
  return (
    <div className="flex items-start gap-4 bg-surface p-card-pad">
      <Icon className="mt-0.5 size-5 shrink-0 text-ink-secondary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="break-words text-body-strong text-ink">{title}</p>
        <p className="mt-0.5 break-words text-small text-ink-secondary">{body}</p>
      </div>
      <TextLink to={to}>{action}</TextLink>
    </div>
  )
}
