import type { schema as s } from '@elevate/db'
import type { Deps } from '../deps'

type PayoutAccountRow = typeof s.payoutAccounts.$inferSelect

/**
 * A profile can be paid when it has an active payout account that Stripe allows to take charges.
 * `status` is our own decision (see `ConnectService.applyAccountState`); `chargesEnabled` is
 * Stripe's, and Stripe can withdraw it later.
 */
export function isPayable(
  account:
    | Pick<PayoutAccountRow, 'status' | 'chargesEnabled' | 'stripeAccountId'>
    | null
    | undefined,
): account is PayoutAccountRow & { stripeAccountId: string } {
  return (
    !!account && account.status === 'active' && account.chargesEnabled && !!account.stripeAccountId
  )
}

/**
 * Whether checkout enrols without a payment: only on a development machine
 * (`env.skipUnconnectedPayments`), and only while there is nobody to pay, because the server has no
 * Stripe key or the profile's payout account cannot take charges. A purchase that skipped payment
 * leaves an active enrollment with no `payments` row, as a free one does, so no money view, refund
 * or payout ever counts it.
 */
export function skipsPayment(
  { env, payments }: Pick<Deps, 'env' | 'payments'>,
  account: Parameters<typeof isPayable>[0],
): boolean {
  if (!env.skipUnconnectedPayments) return false
  return payments.driver === 'unconfigured' || !isPayable(account)
}
