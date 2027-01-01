import { formatSgd } from '@elevate/core'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  formatBps,
  PageHeader,
  Skeleton,
  StatCard,
  StatGrid,
  statusTone,
  WithAside,
} from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { useErrorMessage, useT } from '@elevate/web-ui/preferences'
import { ArrowRight, BookOpen, CreditCard, ExternalLink, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PayeeDialog } from '../components/payee-dialog'
import { useClassSales } from '../lib/classes'
import { useCourses } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useEarnings, useStripeLinks, useStripeStatus } from '../lib/queries'

/** The profile's payout account. Anyone on the profile sees its state; only the owner manages it. */
export function StripeCard() {
  const { profile, can } = useCurrentProfile()
  const stripe = useStripeStatus()
  const links = useStripeLinks()
  const t = useT()
  const [askPayee, setAskPayee] = useState(false)
  const status = stripe.data
  const canManage = can('stripe.links')
  // Once the profile has accepted the held-payout terms, Elevate times its payouts, not Stripe.
  const classSales = useClassSales(profile?.classesEnabled ?? false)
  const held =
    classSales.data?.payoutMode === 'manual' || classSales.data?.payoutMode === 'switching'

  // Payable: the account is active on our side and Stripe allows charges.
  const enabled = status?.status === 'active' && status.chargesEnabled
  // Support recorded that the legal name on a company's account is another company's.
  const nameMismatch = !!status?.chargesEnabled && status.nameMismatch
  return (
    <Card as="section">
      <CardHeader
        title={t('payments.title')}
        description={
          enabled
            ? t(held ? 'payments.description.held' : 'payments.description.enabled')
            : nameMismatch
              ? t('payments.description.nameCheck')
              : t('payments.description.connect')
        }
        action={
          <Badge tone={enabled ? 'success' : status?.connected ? 'warning' : 'neutral'}>
            {enabled
              ? t('payments.badge.enabled')
              : nameMismatch
                ? t('payments.badge.nameCheck')
                : status?.connected
                  ? t('payments.badge.onboarding')
                  : t('payments.badge.notConnected')}
          </Badge>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        {nameMismatch ? (
          <>
            <span className="text-small text-ink-secondary">{t('payments.nameCheck.note')}</span>
            {canManage ? (
              <Button
                variant="secondary"
                icon={ExternalLink}
                loading={links.busy}
                onClick={links.openDashboard}
              >
                {t('stripe.openDashboard')}
              </Button>
            ) : null}
          </>
        ) : !canManage ? (
          <span className="text-small text-ink-secondary">{t('payments.ownerOnly')}</span>
        ) : enabled ? (
          <Button
            variant="secondary"
            icon={ExternalLink}
            loading={links.busy}
            onClick={links.openDashboard}
          >
            {t('stripe.openDashboard')}
          </Button>
        ) : (
          <Button
            variant="accent"
            icon={CreditCard}
            loading={links.busy || stripe.isPending}
            // The first time, Stripe has to be told whether a person or a company is paid.
            onClick={() => (status?.connected ? links.connect() : setAskPayee(true))}
          >
            {status?.connected ? t('payments.finishOnboarding') : t('stripe.connect')}
          </Button>
        )}
        {enabled ? (
          <span className="text-small text-ink-tertiary">
            {t('payments.commission', {
              rate: profile ? formatBps(profile.commissionBps) : '—',
            })}
          </span>
        ) : null}
        {status && !enabled && !nameMismatch && status.detailsSubmitted ? (
          <span className="text-small text-ink-secondary">{t('payments.verifying')}</span>
        ) : null}
      </div>
      {/* Mounted only while open, so it starts from what is known about the organisation. */}
      {askPayee ? (
        <PayeeDialog
          open
          onClose={() => setAskPayee(false)}
          busy={links.busy}
          onContinue={(payee) => void links.connect(payee)}
        />
      ) : null}
    </Card>
  )
}

/** How many courses the dashboard lists: an even number, for the two columns of a wide window. */
const SHOWN = 8

export function Dashboard() {
  const { user } = usePortalAuth()
  const { displayName, path, can } = useCurrentProfile()
  const t = useT()
  const errorMessage = useErrorMessage()
  const courses = useCourses()
  const seesMoney = can('earnings.read')
  const reviews = can('changeSet.review')
  const creates = can('course.create')
  const earnings = useEarnings(seesMoney)
  const list = courses.data ?? []
  const live = list.filter((c) => c.status === 'live').length
  const waiting = list.filter((c) => c.pendingChanges)
  return (
    <>
      <PageHeader
        eyebrow={t('nav.dashboard')}
        title={t('dashboard.welcome', { name: displayName })}
        description={user?.email}
      />
      {/* The people who approve a writer's edits learn about them here, not by opening each course. */}
      {reviews && waiting.length > 0 ? (
        <Card as="section" className="mb-6 border-warning">
          <CardHeader
            title={t('dashboard.review.title')}
            description={t('dashboard.review.description')}
          />
          <ul className="divide-y divide-border">
            {waiting.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 truncate font-semibold text-ink">{c.title}</span>
                <Button asChild variant="secondary" size="sm" iconRight={ArrowRight}>
                  <Link to={path(`/courses/${c.id}/changes`)}>{t('dashboard.review.action')}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <StatGrid>
        <StatCard
          label={t('dashboard.stat.live')}
          value={courses.isPending ? '—' : String(live)}
          hint={t('dashboard.stat.live.hint')}
        />
        {seesMoney ? (
          <>
            <StatCard
              label={t('dashboard.stat.sales')}
              value={earnings.data ? String(earnings.data.totals.paymentCount) : '—'}
              hint={t('dashboard.stat.sales.hint')}
            />
            <Link to={path('/earnings')} className="block">
              <StatCard
                label={t('dashboard.stat.net')}
                value={earnings.data ? formatSgd(earnings.data.totals.netCents) : '—'}
                hint={t('dashboard.stat.net.hint')}
                className="h-full transition-colors hover:border-brand"
              />
            </Link>
          </>
        ) : (
          <StatCard
            label={t('dashboard.stat.waiting')}
            value={courses.isPending ? '—' : String(waiting.length)}
            hint={t('dashboard.stat.waiting.hint')}
          />
        )}
      </StatGrid>
      <WithAside className="mt-6" aside={<StripeCard />}>
        <Card as="section">
          <CardHeader
            title={t('nav.courses')}
            description={
              creates
                ? t('dashboard.courses.description')
                : t('dashboard.courses.description.writer')
            }
            action={<ShieldCheck className="size-5 text-brand-fg" />}
          />
          {courses.isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : courses.isError ? (
            <EmptyState
              tone="danger"
              title={t('dashboard.courses.loadFailed')}
              body={errorMessage(courses.error)}
              className="py-8"
            />
          ) : list.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={t('dashboard.courses.empty.title')}
              body={
                creates
                  ? t('dashboard.courses.empty.body')
                  : t('dashboard.courses.empty.body.writer')
              }
              action={
                creates ? (
                  <Button asChild variant="secondary">
                    <Link to={path('/courses')}>{t('dashboard.courses.open')}</Link>
                  </Button>
                ) : undefined
              }
              className="py-8"
            />
          ) : (
            <ul className="grid grid-cols-1 gap-x-10 2xl:grid-cols-2">
              {list.slice(0, SHOWN).map((c) => (
                <li key={c.id} className="min-w-0 border-t border-border">
                  <Link
                    to={path(`/courses/${c.id}`)}
                    className="flex items-center justify-between gap-3 py-3 hover:text-brand-fg"
                  >
                    <span className="min-w-0 truncate font-semibold">{c.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {c.pendingChanges ? (
                        <Badge tone="warning">{t('dashboard.courses.changesWaiting')}</Badge>
                      ) : null}
                      <Badge tone={statusTone[c.status]}>{t(`status.course.${c.status}`)}</Badge>
                      <ArrowRight className="size-4 text-ink-tertiary" />
                    </span>
                  </Link>
                </li>
              ))}
              {list.length > SHOWN ? (
                <li className="border-t border-border pt-3 2xl:col-span-full">
                  <Link to={path('/courses')} className="text-small font-semibold text-brand-fg">
                    {t('dashboard.courses.all', { count: list.length })}
                  </Link>
                </li>
              ) : null}
            </ul>
          )}
        </Card>
      </WithAside>
    </>
  )
}
