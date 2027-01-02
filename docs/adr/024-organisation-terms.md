# ADR 024 — An organisation accepts one set of terms before anyone uses it

**Status:** proposed · 2027-01-02

Amends [ADR 013](013-class-sales-and-held-payouts.md): starting to sell classes no longer accepts
anything.

## Context

An owner met terms in two places: a sentence beside the organisation form, which recorded nothing,
and 32 held-payout terms in a scroll box inside a Settings card, accepted by the button that also
moved the organisation's payouts. Issue 46 asks for a cleaner way.

## Decision

- **One set of terms**, the [organisation terms](../terms/organisation-terms.md), covers the
  teacher agreement, Elevate's fee and class sales.
- **The owner accepts it when opening the organisation**, and again for each new version. It can be
  read again in Teach Settings.
- **Until the current version is accepted, nobody can use the organisation in Teach**, staff
  included. `requireProfile` answers 403 `terms_required`, and so does an upload for the
  organisation. What stays open: reading the profile, accepting, sending the form of a closed
  organisation, and reading class sales and giving notice to stop them.
  Learners, course sites, sales, the release job and the Support portal are not affected.
- **An acceptance is a row of `terms_acceptances`**: organisation, version, person, language, hash
  of the text and time, one for each organisation and version. The API's database user can neither
  change nor delete it. Whether an organisation still has to accept is never stored.
- **The version and hashes are constants** in `packages/core/src/domain/terms.ts`; the text of each
  version is in `packages/i18n/src/terms/` and is not edited once published.
- **Starting to sell classes is a step of its own**, with a notice that it moves every payout.

## Consequences

- When a new version ships, every organisation is closed until its owner accepts. An instructor
  cannot show a check-in code or mark attendance meanwhile.
- A new owner, after Support changes the owner, is not asked again.
- Publishing a new version means keeping the old text, adding the new files and hashes, and giving
  Settings a version to show if the old one must stay readable.
- Acceptances of the held-payout terms were copied in as `held-payout-2026-12`, without a language
  or hash, which were never recorded. `profiles.class_sales_terms_version` is no longer used.
