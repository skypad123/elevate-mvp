# ADR 018 — Organisations on subscription plans

**Status:** proposed · 2027-01-01

## Context

A teaching profile was personal or corporate. The kind decided who could have managers, which form
was sent, how Support recovered an owner and which Stripe account was made. Elevate now sells to
organisations by subscription: what tells one from another is the plan it is on.

The product owner's brief: profiles are called organisations; there is no split into individual and
company; Support creates, changes, drafts, publishes and discontinues plans, the last two at a set
time too; a plan has a monthly price, a yearly price, a number of seats and a total storage; during
the alpha everyone is on the founder plan; later there are plans for everyone and plans locked to
one organisation.

## Decision

### Organisations

- **People read "organisation" everywhere.** In the code, the database, the routes and the audit log
  it is still `profile`. Renaming those would touch every table that points at one and change nothing
  anyone sees.
- **One form, one kind.** A person may own several organisations, and any of them can have managers.
- **"A person or a company?" moved to payments.** Stripe makes one kind of account for a person and
  another for a company and never changes it, so Teach asks once, before the account is made. A
  company gives its UEN, legal name and legal form there, and Support's name check
  ([ADR 017](017-open-teaching.md)) works as before. Organisations that gave them earlier keep them.
- **Support can recover any owner either way:** a new address for the same person, or a new owner on
  a written authorisation.

### Plans

- **A plan's status is not stored.** It follows from `publish_at` and `discontinue_at`
  (`planStatus`): draft, scheduled, published, ending, discontinued. A time set ahead takes effect by
  itself, with no job to run and no infrastructure to add.
- **An unset price is unset, an unset limit is no limit.** A plan needs a price before it is
  published, except the one new organisations start on. A free plan has a price of 0.
- **One plan is the default** (`is_default`), and it cannot be discontinued. A super admin can make
  another published plan the default.
- **A custom plan** has a `profile_id`. Only that organisation sees it and can move to it. Who a plan
  is for is settled once it is published.
- **Editing a plan changes it for every organisation on it, at once,** and Support says how many that
  is before it saves. To leave them as they are, discontinue the plan and publish another.
- **Discontinuing closes a plan to newcomers only.** Whoever is on it stays on it, as it is.
- **Any Support agent reads plans; only a `super_admin` changes them** or moves an organisation. In
  an organisation the owner and superadmins see the plan and change it ([ADR 029](029-roles-and-access.md)).
- **Everything is recorded:** `plan.*` and `subscription.change` in the audit log, with who and when,
  and every plan an organisation has been on in `subscriptions`.

### Limits

- **Seats** are the owner, everyone else in the organisation, and open invitations. Learners and Elevate's staff
  take none. Sending an open invitation again and accepting one are never refused.
- **Storage** is the uploaded size of the organisation's files, used or not. Previews and
  certificates that Elevate makes, and a person's own picture, are not counted. An upload that never
  finished stops counting after a day.
- **A limit stops what is new and takes nothing away.** At the limit a new invitation answers
  409 `seat_limit` and a new upload 409 `storage_limit`. An organisation that is over, because its
  plan changed, keeps its people, files and courses, and is told so under Plan in its settings.
- **Files can be deleted** there by the owner and superadmins, when nothing uses them. Without
  it an organisation at its limit would have no way back.

### No billing

Nobody is charged for a plan, and both portals say so. How an organisation would pay (monthly or
yearly) is recorded with its choice. `PlansService.changeTo` is the one place where an organisation
changes plans, whoever asks; Stripe Billing would start there. The commission is as it was.

## What the migration does

`20270101031430_organisation_plans` makes `plans` and `subscriptions`, adds the founder plan with no
price and no limit, and puts every organisation on it. It drops the rule that a person has one
personal profile and the rule that a corporate one has a company. No row of `profiles` changes.

`profiles.type` stays with a default and is not read: the API that is running while the migration is
applied still reads it. A later migration can drop it. An organisation that the old API makes in that
window has no plan, and `PlansService.current` puts it on the default one.

## Consequences

- Without billing, an owner can move to any published plan for free. Until there is billing, publish
  a plan for everyone only if that is meant.
- Nobody is emailed when a plan's terms change; Plan in the organisation's settings shows them. Before anyone is charged,
  a change of price needs notice.
- A person can open several organisations, so a limit for each organisation is not one for a person.
- Two uploads that start at the same moment can together pass the limit by the size of one of them.
  Invitations cannot: they lock the subscription.
- The held-payout terms still say "profile". Their text is versioned, because people have accepted
  it, and changes with their next version.

## Supersedes

The personal and corporate kinds in [ADR 006](006-teacher-profiles.md),
[ADR 007](007-payout-accounts.md) and [ADR 017](017-open-teaching.md).
