import {
  type AcceptTerms,
  ORGANISATION_TERMS_HASHES,
  ORGANISATION_TERMS_VERSION,
  type ProfileTerms,
} from '@elevate/core'
import { schema as s } from '@elevate/db'
import type { Deps } from '../deps'
import { teachingNameOnly } from '../lib/account-settings'
import { errors, HttpError } from '../lib/errors'
import type { ProfileActor } from '../middleware/auth'
import { recordAudit } from './audit.service'
import type { Tx } from './seat-refunds.service'

/**
 * An organisation's acceptance of the organisation terms (ADR 024). Until its owner has accepted
 * the current version, `requireProfile` and uploads refuse the organisation's own routes. Nothing a
 * learner does depends on it.
 */
export class TermsService {
  constructor(private readonly deps: Deps) {}

  private find(profileId: string) {
    return this.deps.db.query.termsAcceptances.findFirst({
      where: { profileId, version: ORGANISATION_TERMS_VERSION },
    })
  }

  async status(profileId: string): Promise<ProfileTerms> {
    const row = await this.find(profileId)
    const user = row?.userId
      ? await this.deps.db.query.users.findFirst({ where: { id: row.userId } })
      : null
    return {
      version: ORGANISATION_TERMS_VERSION,
      accepted: row
        ? {
            at: row.acceptedAt.toISOString(),
            by: user ? (teachingNameOnly(user) ?? user.email) : null,
            locale: row.locale === 'zh' ? 'zh' : 'en',
          }
        : null,
    }
  }

  async assertAccepted(profileId: string): Promise<void> {
    if (await this.find(profileId)) return
    throw new HttpError(
      403,
      'terms_required',
      'The owner of this organisation has to accept the terms first',
    )
  }

  /** Refuses a version other than the current one: the words shown must be the words recorded. */
  assertCurrent(termsVersion: string): void {
    if (termsVersion !== ORGANISATION_TERMS_VERSION) {
      throw new HttpError(422, 'terms_version', 'These are not the current terms', {
        current: ORGANISATION_TERMS_VERSION,
      })
    }
  }

  /** Writes the acceptance. False when this version was already accepted. */
  async record(
    tx: Tx,
    profileId: string,
    userId: string,
    { locale }: Pick<AcceptTerms, 'locale'>,
  ): Promise<boolean> {
    const rows = await tx
      .insert(s.termsAcceptances)
      .values({
        profileId,
        userId,
        version: ORGANISATION_TERMS_VERSION,
        locale,
        contentHash: ORGANISATION_TERMS_HASHES[ORGANISATION_TERMS_VERSION][locale],
        acceptedAt: this.deps.now(),
      })
      .onConflictDoNothing()
      .returning()
    return rows.length > 0
  }

  /** The owner accepts for the organisation. Accepting twice changes nothing. */
  async accept(actor: ProfileActor, input: AcceptTerms): Promise<ProfileTerms> {
    if (actor.role !== 'owner') {
      throw errors.forbidden('Only the owner of this organisation can accept the terms')
    }
    this.assertCurrent(input.termsVersion)
    if (await this.record(this.deps.db, actor.profileId, actor.userId, input)) {
      await recordAudit(this.deps, {
        actorId: actor.userId,
        action: 'terms.accept',
        entityType: 'profile',
        entityId: actor.profileId,
        profileId: actor.profileId,
        metadata: { termsVersion: input.termsVersion, locale: input.locale },
      })
    }
    return this.status(actor.profileId)
  }
}
