# ADR 030 — Teach's dashboard is one answer, cut to what the person may see

**Status:** proposed · 2027-01-02

## Context

The dashboard was four cards with totals of all time and a table of every course and class. It looked
the same for a new organisation and a busy one, said nothing of what was waiting, and put the same page
before the owner and someone who writes one course. Since [ADR 029](029-roles-and-access.md) a
person can have a part of an organisation only.

## Decision

- **One route, one answer.** `GET /teach/profiles/:profileId/dashboard` needs `profile.read`, which
  every role has, and `DashboardService` leaves out what the person does not see: `sales` is null without
  `earnings.read`, `payments` without `payouts.read`, `plan` without `plan.read`. Its courses, classes and
  payments are filtered through `lib/access.ts`. The page shows what is there, and asks about the role only for how
  a part looks.
- **What waits comes first.** "Needs you" lists only what the person can settle: payments not set up
  (the owner), a payout that failed, storage at 90% or more, an open attendance dispute, a class
  with a date within 45 days that is not published, a finished draft that nobody has published.
- **Two tabs, Classes and Courses.** Each has its own figures and lists, and the tab opened last is
  kept in the browser. Without classes there are no tabs.
- **The figures are of 30 days** in Singapore's calendar, today included, beside the 30 before
  (`dashboardPeriod`). Something sold counts on the day it was paid for and no longer once it is
  refunded in full; the net is `paymentShare`, as in Earnings. An admin's are of what they run, and say so.
- **A new learner** is one whose first enrollment in this organisation's classes, or in its courses, falls
  in those days. Someone new to both counts on both tabs, so the two are never added up.
- **A standard member gets their work.** The class they teach today, the draft they edited last with each thing
  that is left in it, and their other courses. No figure of money, and no button for a new course, which
  the role cannot make.
- **A draft knows who edited it last.** `courses.draft_edited_at` and `draft_edited_by` are set by the
  same functions that check the draft's lock (`editing`, `editingLesson`, `editingArtefact`), and by what opens a draft. `updated_at` also
  changes when something is sold or published, so it could not say it.
- **Until the first learner** the owner and superadmins have a list of five steps. Before anything is made it
  stands alone, since every list would be empty and every figure zero.

## Consequences

- A new thing that waits for someone is one more `kind` of `DashboardNeed`, with its words in
  `dashboard-needs.tsx`, and it goes only to who can settle it.
- The publish checklist runs for each open draft of the person, in one read of their lessons
  (`CoursesService.leftOff`). It is the same checklist that publishing asks.
- Drafts from before the migration take their last change as the day, and have no editor.
- A standard member cannot tell the others that a draft is finished. It shows as ready to
  whoever can publish it.
