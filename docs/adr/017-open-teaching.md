# ADR 017 — Organisations open and publish on their own

**Status:** proposed · 2027-01-01

> **Since [ADR 021](021-course-states.md):** the owner or a manager can take a live course back to draft, or archive it. Support still cannot.

## Context

Support approved every teaching profile before its course site opened, every course before it went
live, and every company's legal name before it could be paid. Each teacher is now the operator of a
site of their own ([ADR 016](016-course-sites.md)), so Elevate is the system they run it on and not a
marketplace that answers for a selection. Support also had no one page for an organisation, and its
own staff were managed in the same list as learners and teachers.

In this record an organisation is a teaching profile, a person's or a company's.

## Decision

- **Sending the form opens the profile.** `ProfilesService.open` and `openCorporate` store it as
  `approved`, with its site address, in one step. The form asks for what learners see and, for a
  company, its UEN and legal name. Credentials, the teaching sample and the registry document are
  no longer asked for; what was given earlier is kept, and Support still sees it.
- **A course is `draft` or `live`.** The owner or a manager publishes it (`course.publish`,
  `POST /teach/profiles/:profileId/courses/:id/publish`) once the readiness checklist passes. The
  checklist is the one there was, including a payout account that can be charged. Nothing takes a
  live course back to draft.
- **Stripe's own checks are untouched.** Nobody is paid before Stripe allows charges.
- **Support's legal-name check no longer comes before a company is paid.** It used to hold a
  company's account at `onboarding`, which kept its courses from being published. Support can still
  compare the names at any time; a recorded mismatch (`payout_accounts.name_mismatch_at`) stops
  sales until a match is recorded.
- **Support reads, and no longer approves.** The Review Queue and its routes are gone. Organisations
  is Support's first page: a list with owner, site, courses, enrolments, members, payments and
  commission, and a page for each organisation. Any course, a draft included, can be read there.
- **Support's staff are in Settings.** Any staff member sees the list; only a `super_admin` adds
  someone, changes their access or removes it, and not their own. The permissions and the API
  route (`PATCH /support/people/:id/roles`) are the ones there were. People lists everyone else.

## What the migration does

`20270101014117_no_vetting`:

- a waiting profile opens, with an address from its name when it asked for none;
- a refused profile stays closed, and its owner opens it by sending the form again;
- a waiting or rejected course goes back to draft. Nothing is published by the migration.

The old enum values (`pending`, `rejected`, `pending_review`) stay in the database. `pending` and
`pending_review` are no longer written, and a profile's `rejected` now only marks one that was
refused before this change.

## Consequences

- Elevate is the merchant of record ([ADR 003](003-payments-destination-charges.md)). A sale by an
  organisation nobody at Elevate has looked at is still Elevate's sale: refunds, chargebacks and
  complaints about what was sold reach Elevate first.
- **Nobody can close an organisation or take a live course down.** Nobody could before either, but
  approval came first. Support can refund a payment, cancel a class, and stop a company's sales with
  a recorded mismatch. A person's sales stop only when Stripe stops them.
- Anyone can claim a UEN or a site address by being first. Support can change an address.
- A free course needs a payout account too, as before.
- `teacher_opened` and `course_published` replace the old onboarding and review events.
  `secondsSinceApproval` on `first_payout` counts from when the profile opened.

## Supersedes

The approval steps in [ADR 002](002-backend-hono-drizzle-postgres.md),
[ADR 006](006-teacher-profiles.md), [ADR 007](007-payout-accounts.md),
[ADR 011](011-course-preview-clips.md) and [ADR 016](016-course-sites.md). Where they say that
Support approves a profile, a course or a company's name, read this record instead.
