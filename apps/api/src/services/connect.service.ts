import type { Payee, StripeStatusView } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { eq } from 'drizzle-orm'
import type { Deps } from '../deps'
import { simpleEmail } from '../emails/templates'
import { errors } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit } from './audit.service'

type PayoutAccountRow = typeof s.payoutAccounts.$inferSelect

type AccountFlags = { detailsSubmitted: boolean; chargesEnabled: boolean; payoutsEnabled: boolean }

const NOT_CONNECTED: StripeStatusView = {
  connected: false,
  status: null,
  businessType: null,
  detailsSubmitted: false,
  chargesEnabled: false,
  payoutsEnabled: false,
  nameMismatch: false,
}

function statusView(account: PayoutAccountRow): StripeStatusView {
  return {
    connected: !!account.stripeAccountId,
    status: account.status,
    businessType: account.businessType,
    detailsSubmitted: account.detailsSubmitted,
    chargesEnabled: account.chargesEnabled,
    payoutsEnabled: account.payoutsEnabled,
    nameMismatch: !!account.nameMismatchAt,
  }
}

/**
 * Whether a payout account can be paid: it is `active` while Stripe allows charges, and nobody at
 * Elevate has to approve it first (ADR 017). A company account stops being active while Support has
 * it on record that the legal name Stripe holds is another company's.
 *
 * Anything else is `onboarding`. It is a pure function of the two inputs, so the order in which
 * they arrive does not matter.
 */
export function payoutStatus(account: {
  chargesEnabled: boolean
  nameMismatchAt: Date | null
}): PayoutAccountRow['status'] {
  return account.chargesEnabled && account.nameMismatchAt === null ? 'active' : 'onboarding'
}

/** Stripe Connect for a profile's payout account: creation, onboarding links, status sync. */
export class ConnectService {
  constructor(private readonly deps: Deps) {}

  private async loadProfile(profileId: string) {
    const profile = await this.deps.db.query.profiles.findFirst({
      where: { id: profileId },
      with: { owner: true, payoutAccount: true },
    })
    if (!profile) throw errors.notFound('Organisation')
    return profile
  }

  /**
   * Who the account is for, asked once, before Stripe makes it: Stripe cannot turn a person's
   * account into a company's. A company's details go on the organisation (`legal_entities`) in the
   * same transaction. An organisation that gave them before ADR 018 need not give them again.
   */
  private async savePayee(
    tx: Parameters<Parameters<Deps['db']['transaction']>[0]>[0],
    profile: { id: string; legalEntityId: string | null },
    payee: Payee | undefined,
  ): Promise<PayoutAccountRow['businessType']> {
    if (!payee) {
      if (profile.legalEntityId) return 'company'
      throw errors.conflict(
        'payee_needed',
        'Say first whether a person or a company is paid. Stripe asks for different details.',
      )
    }
    if (payee.kind === 'individual') return 'individual'
    const { uen, legalName, entityType } = payee
    const inUse = errors.conflict(
      'uen_in_use',
      'Another organisation on Elevate already uses this UEN. Contact Elevate Support if that is your company.',
    )
    const holder = await tx.query.legalEntities.findFirst({
      where: { uen },
      columns: { id: true },
    })
    if (holder && holder.id !== profile.legalEntityId) throw inUse
    if (profile.legalEntityId) {
      await tx
        .update(s.legalEntities)
        .set({ uen, legalName, entityType })
        .where(eq(s.legalEntities.id, profile.legalEntityId))
      return 'company'
    }
    // Two forms with one UEN at the same moment: the unique index lets one through.
    const [entity] = await tx
      .insert(s.legalEntities)
      .values({ uen, legalName, entityType })
      .onConflictDoNothing()
      .returning()
    if (!entity) throw inUse
    await tx
      .update(s.profiles)
      .set({ legalEntityId: entity.id })
      .where(eq(s.profiles.id, profile.id))
    return 'company'
  }

  /**
   * The profile's payout account, created on first use. A profile has one account and keeps it:
   * asking again reuses it whatever its status, and `payee` is then not looked at.
   *
   * Creation runs in one transaction: insert our row, create the Stripe account with our row's ID
   * in its metadata, then store Stripe's ID. If Stripe refuses, the row is rolled back.
   */
  private async ensureAccount(
    profileId: string,
    payee?: Payee,
  ): Promise<PayoutAccountRow & { stripeAccountId: string }> {
    const { db, payments } = this.deps
    const profile = await this.loadProfile(profileId)
    const existing = profile.payoutAccount
    if (existing?.stripeAccountId) return { ...existing, stripeAccountId: existing.stripeAccountId }

    return db.transaction(async (tx) => {
      const [row] = existing
        ? [existing]
        : await tx
            .insert(s.payoutAccounts)
            .values({ profileId, businessType: await this.savePayee(tx, profile, payee) })
            .returning()
      if (!row) throw new Error('failed to create payout account')
      const { accountId } = await payments.createConnectedAccount({
        businessType: row.businessType,
        profileId,
        payoutAccountId: row.id,
        email: profile.owner.email,
        displayName: profile.displayName,
      })
      const [saved] = await tx
        .update(s.payoutAccounts)
        .set({ stripeAccountId: accountId })
        .where(eq(s.payoutAccounts.id, row.id))
        .returning()
      if (!saved) throw new Error('failed to store the Stripe account')
      return { ...saved, stripeAccountId: accountId }
    })
  }

  /** Every Stripe link request is on record and the owner is told, whoever asked for it. */
  private async noteLinkRequest(actor: ProfileActor, kind: 'onboarding' | 'dashboard') {
    const { env, mailer } = this.deps
    const profile = await this.loadProfile(actor.profileId)
    await recordAudit(this.deps, {
      actorId: actor.userId,
      action: `stripe.${kind}_link`,
      entityType: 'profile',
      entityId: actor.profileId,
      profileId: actor.profileId,
    })
    await mailer.send(
      simpleEmail({
        to: profile.owner.email,
        title:
          kind === 'onboarding'
            ? 'Stripe onboarding was opened for your organisation'
            : 'The Stripe dashboard was opened for your organisation',
        paragraphs: [
          `A link to ${
            kind === 'onboarding' ? 'Stripe onboarding' : 'the Stripe dashboard'
          } for ${profile.displayName} was just requested from your Elevate Teach account.`,
          'If that was you, there is nothing to do. If it was not you, reply to this email and we will help you secure your account.',
        ],
        cta: {
          href: `${env.TEACH_URL}/p/${actor.profileId}/settings?tab=teaching&section=payments`,
          label: 'Review payouts',
        },
      }),
    )
  }

  async onboardingLink(actor: ProfileActor, payee?: Payee): Promise<{ url: string }> {
    const had = (await this.loadProfile(actor.profileId)).payoutAccount?.stripeAccountId
    const account = await this.ensureAccount(actor.profileId, payee)
    if (!had) {
      const company =
        account.businessType === 'company' && payee?.kind === 'company'
          ? { uen: payee.uen, legalName: payee.legalName, entityType: payee.entityType }
          : {}
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'payout_account.create',
        entityType: 'payout_account',
        entityId: account.id,
        profileId: actor.profileId,
        metadata: { businessType: account.businessType, ...company },
      })
    }
    const base = `${this.deps.env.TEACH_URL}/p/${actor.profileId}/stripe`
    const link = await this.deps.payments.createOnboardingLink({
      accountId: account.stripeAccountId,
      refreshUrl: `${base}/refresh`,
      returnUrl: `${base}/return`,
    })
    await this.noteLinkRequest(actor, 'onboarding')
    return link
  }

  async loginLink(actor: ProfileActor): Promise<{ url: string }> {
    const profile = await this.loadProfile(actor.profileId)
    const account = profile.payoutAccount
    if (!account?.stripeAccountId || !account.detailsSubmitted) {
      throw errors.conflict(
        'stripe_not_onboarded',
        'Finish Stripe onboarding before opening the dashboard',
      )
    }
    const link = await this.deps.payments.createLoginLink(account.stripeAccountId)
    await this.noteLinkRequest(actor, 'dashboard')
    return link
  }

  /**
   * The one place an account's Stripe flags are stored and its status decided (`payoutStatus`).
   * The webhook, the status poll and Support's name check all end here, so none of them can
   * activate an account the others would not, and a recorded mismatch holds against all of them. `activatedAt` keeps the first time the account became active.
   */
  async applyAccountState(
    account: PayoutAccountRow,
    flags: AccountFlags,
    nameCheck?: { match: boolean; by: string; at: Date },
  ): Promise<PayoutAccountRow> {
    const nameMismatchAt = nameCheck
      ? nameCheck.match
        ? null
        : nameCheck.at
      : account.nameMismatchAt
    const status = payoutStatus({ chargesEnabled: flags.chargesEnabled, nameMismatchAt })
    const [updated] = await this.deps.db
      .update(s.payoutAccounts)
      .set({
        detailsSubmitted: flags.detailsSubmitted,
        chargesEnabled: flags.chargesEnabled,
        payoutsEnabled: flags.payoutsEnabled,
        status,
        ...(nameCheck
          ? {
              nameMismatchAt,
              nameVerifiedBy: nameCheck.match ? nameCheck.by : null,
              nameVerifiedAt: nameCheck.match ? nameCheck.at : null,
            }
          : {}),
        ...(status === 'active' && !account.activatedAt ? { activatedAt: this.deps.now() } : {}),
      })
      .where(eq(s.payoutAccounts.id, account.id))
      .returning()
    if (!updated) throw new Error(`payout account ${account.id} disappeared`)
    return updated
  }

  /**
   * Reads the live account from Stripe and applies it. Used on return from onboarding, when the
   * webhook may lag; the result is the state the webhook would set.
   */
  async syncStatus(profileId: string): Promise<StripeStatusView> {
    const profile = await this.loadProfile(profileId)
    const account = profile.payoutAccount
    if (!account?.stripeAccountId) return NOT_CONNECTED
    const live = await this.deps.payments.retrieveAccount(account.stripeAccountId)
    return statusView(await this.applyAccountState(account, live))
  }

  /**
   * Webhook: account.updated (Connect scope). An account we have no row for is an error, not
   * something to skip: the webhook route stores the message with the event for Support.
   */
  async applyAccountUpdated(account: Record<string, unknown>): Promise<'applied'> {
    const stripeAccountId = typeof account.id === 'string' ? account.id : null
    const row = stripeAccountId
      ? await this.deps.db.query.payoutAccounts.findFirst({ where: { stripeAccountId } })
      : null
    if (!row) throw new Error(`unknown_account: no payout account for ${stripeAccountId ?? '?'}`)
    await this.applyAccountState(row, {
      detailsSubmitted: !!account.details_submitted,
      chargesEnabled: !!account.charges_enabled,
      payoutsEnabled: !!account.payouts_enabled,
    })
    return 'applied'
  }
}
