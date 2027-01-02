# ADR 029 — Four roles in an organisation, and admins and members see only what they were given

**Status:** proposed · 2027-01-02

Replaces the roles of [ADR 006](006-teacher-profiles.md) and, in
[ADR 018](018-organisations-and-plans.md), who sees the plan and deletes files.

## Context

An organisation had an owner, managers and writers, and nothing tied a person to a course. A
manager saw all the money, a writer every course, and anyone in the organisation could open any file
of its courses by its link. Someone who runs two courses out of twenty had to be trusted with all
twenty.

## Decision

- **Four roles.** The owner; **superadmins**, who see and run everything with the owner;
  **admins**, who run the courses and classes they were given; and **standard members**, who edit the
  drafts of the courses they were given. What each may do is one table,
  `packages/core/src/domain/permissions.ts`.
- **Only the owner** connects Stripe, starts and stops selling classes, accepts the terms, and
  chooses superadmins. The owner and superadmins invite everyone else and choose what they open.
- **Two checks, both needed.** `can` says what a role may do. `Access` (`apps/api/src/lib/access.ts`)
  says to which courses and classes. Something that was not given answers 404, like something of another
  organisation, and not 403, which would tell that it is there.
- **A course is given with all its versions** (`member_courses`, by `version_group_id`), and a class by
  itself (`member_classes`). Someone can also be given every course or every class, those still to
  come included (`all_courses`, `all_classes` on the membership). A superadmin has no rows: the
  role is enough.
- **Whoever creates a course or class runs it.** It is given to an admin in the transaction that
  creates it.
- **A standard member opens a class only by teaching it.** So does an admin one that they were not
  given, and there they run the sessions and no more (`viewerRuns` is false).
- **Money follows access.** An admin's Earnings add up the payments for what they run
  (`scope: 'given'`). Payouts, held money, debts and the commission rate belong to the organisation and
  need `payouts.read`.
- **A file opens with what it is on.** A file on a course, a class or a template opens for who can
  open one of those, and a file that is on nothing yet for whoever uploaded it
  (`media-use.ts`).
- **An invitation carries its access** (`profile_invitations.access`), so what was chosen is there when the
  link is used. Whatever has been deleted by then is left out.
- **Losing a course ends the lock** that the person holds on its draft, in the same transaction. What was
  saved stays in the draft.

## Consequences

- Managers became admins and writers standard members. Both kept every course, and admins every
  class, until someone narrows it. Former managers lose payouts, the plan, members and the organisation's
  settings. `attendance_events.actor_role` keeps the old names, since an event is never changed.
- After a recovery the previous owner stays as a superadmin, unless Support removes them.
- Templates are shared by everyone who sets classes up. A template shows an admin only the courses and
  classes that are theirs.
- The organisation terms said "the owner or a manager" in terms 24 and 28. Version `2027-01.2` names the
  new roles, and every organisation is closed in Teach until its owner accepts it
  ([ADR 024](024-organisation-terms.md)).
- Anything new that belongs to one course or class has to take its filter from `lib/access.ts`.
  `apps/api/test/access.test.ts` and `role-routes.test.ts` ask every route for a course and a class that were not given.
