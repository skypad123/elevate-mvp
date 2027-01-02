import { Badge, Button, Card, CardHeader, formatBps } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import { CreditCard, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useClassSales } from '../lib/classes'
import { useCurrentProfile } from '../lib/profile'
import { useStripeLinks, useStripeStatus } from '../lib/queries'
import { PayeeDialog } from './payee-dialog'

/** The profile's payout account. The owner and superadmins see its state; only the owner manages it. */
export function StripeCard() {
  const { profile, can } = useCurrentProfile()
  const stripe = useStripeStatus()
  const links = useStripeLinks()
  const t = useT()
  const [askPayee, setAskPayee] = useState(false)
  const status = stripe.data
  const canManage = can('stripe.links')
  // Once the profile has started selling classes, Elevate times its payouts, not Stripe.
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
        {enabled && typeof profile?.commissionBps === 'number' ? (
          <span className="text-small text-ink-tertiary">
            {t('payments.commission', { rate: formatBps(profile.commissionBps) })}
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
