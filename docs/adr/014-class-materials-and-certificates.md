# ADR 014 — A class seat opens what its class plans, by the class's schedule, worked out on each read, and attendance decides only its certificate

**Status:** accepted · 2026-11-29

> **Since [ADR 021](021-course-states.md):** change sets are gone. A planned lesson that the teacher deletes leaves the class when the course is next published.

The design, its alternatives and the step-by-step plan are in
[`docs/designs/scheduled-classes-materials.md`](../designs/scheduled-classes-materials.md) (Part 3
of scheduled classes). The author's decisions are D1 to D21 there (D7, D15 and D18 were withdrawn),
and the questions behind them are in
[`author_decisions.md`](../designs/reviews/scheduled-classes-materials/author_decisions.md). The
smaller choices are rows S1 to S50 of the design. This record keeps the decisions later work must
not undo. It extends [ADR 012](012-class-records-and-attendance.md) and
[ADR 013](013-class-sales-and-held-payouts.md).

## Context

After Parts 1 and 2 a learner could buy a seat, check in and be refunded, and could open none of
the course through the seat: every learning route loads the enrollment through the self-paced view
(ADR 012). A teacher had no way to give a class a lesson or a file, a remote class had no place for
its link, and a changed venue or instructor reached no learner. Part 3 settles the RFC's open
decisions 3, 6 and 9. Its specification was revised on 2026-11-27 after a review; this record
states the decisions as they stood after that revision.

## Decision

- **A class covers its plan and nothing more.** `class_plan_lessons` puts a live lesson of the
  class's course in one set at most: a block's, or "before the class" (a null `block_id`). A lesson
  with no row is not part of the class: the class page does not list it, a request for it through a
  seat answers 404, and it is not counted. A row whose lesson is not live is ignored. A class that
  existed before this release has an empty plan; nothing is recorded per class (D1, D2, D8).
- **"Open" is never stored.** `classAccess()` in `packages/core/src/domain/class-access.ts` works
  it out on each request from what `ClassAccessService.forSeat` loads: the seat's status, the
  class's status and `cancelled_at`, the blocks, the plan and the live lesson ids. Nothing is open
  unless the seat is `active`. "Before the class" is open to an active seat. A block's set opens
  when the block starts, for every active seat. In a cancelled class a block's set is open only if
  the block had started by `cancelled_at`. Nobody opens a set by hand, and no rule ends access by a
  date. A closed thing has one of three reasons: `seat_inactive`, `not_started`, `class_cancelled`
  (D1, D4, D9, S1, S48).
- **A seat that has been refunded opens nothing**, whoever cancelled. An active seat is the only
  way in (D5).
- **Attendance decides only the certificate.** It is not an input to `classAccess()`.
  `countedInBlock` in `packages/core/src/domain/attendance.ts` is the one test of whether a learner
  is counted in a block, for money and for the certificate, and `moneyAttendance` calls it. An
  overturned check-in or a voided mark closes nothing; it changes which blocks the certificate
  counts. A manual mark the learner disputed and lost never counts (D3, S13).
- **Prerequisites lock nothing on a seat.** The plan and the schedule are the only locks (S2).
- **How a seat is read.** `class-access.service.ts`, `class-learning.service.ts` and
  `class-certificates.service.ts` read the seat, with its progress, attempts and certificate,
  through the full client, filtered by a class id that is not null and, for a learner's request, by
  the user. They read lessons, artefacts, quizzes and prerequisites through the learner client.
  `apps/api/test/class-materials-guards.test.ts` holds every other file out. `ClassLearningService`
  extends nothing: it and `LearningService` both call the functions in
  `apps/api/src/services/learning-core.ts`, and a change there must leave
  `apps/api/test/learning.test.ts` passing unedited (D17).
- **A seat is served only under `/me/classes/:enrollmentId`.** The self-paced routes answer 404 for
  a seat, and the class routes answer 404 for a self-paced enrollment. The lesson-open check runs on
  the server in four places: a lesson read, a progress write, a quiz attempt started and one
  submitted. A seat that is not active answers 403 `enrollment_inactive` on the lesson, progress,
  quiz and file routes; its class page still answers, with every set closed. For an active seat a
  closed lesson answers 403 `lesson_not_open` and a closed class file 403 `file_not_open`, each with
  its reason, `not_started` or `class_cancelled`. The app's locked state is a display.
- **Progress and completion.** A seat's progress is its own rows and counts the live lessons in its
  class's plan. `enrollments.completed_at` is set once, by the first caller that finds that the
  class plans at least one live lesson and that every planned lesson is complete: a progress write,
  a read of the class page, or the certificates task. It is never cleared, so a lesson planned
  afterwards does not take it away (D2, D11, S19, S23, S44).
- **A class's end is read, not stored.** A class has ended when it is published or cancelled, has a
  block, and its last block's end time has passed. `classEnded(blocks, now)` reads the live blocks,
  and the caller tests the status. Part 2's release reads the end the same way. A class has one
  end, for the certificate and for money (D12).
- **Schedule edits.** After Part 1's own refusals, `ClassesService.update` refuses three edits
  inside its transaction: re-dating a block whose start has passed while its set holds a lesson or
  a file and the class has an active seat (409 `block_set_open`); adding or re-dating a block of a
  published class after it has ended (409 `schedule_locked`); removing a block from a published
  class with no reason (422 `removal_reason_required`). A removed block's plan rows and files move
  to "before the class" in the same transaction, the audit entry `class.block_removed` holds the
  reason and the counts moved, and Part 2's changed-times email carries the reason. Removing a
  block is allowed after the end, and it changes who attended every block; the reason, the audit
  entry and the email are the checks on it (D12, S41, S42, S46).
- **The minimum.** A class can be published, and is on sale, only while at least one block's set
  holds a live lesson (`planMeetsMinimum`). "Before the class" alone does not count, and nor does a
  file. Publishing below it is refused, a plan save that would leave a published class below it
  answers 409 `plan_below_minimum`, and a published class that falls below it stays published and
  goes off sale: `classOnSale` gives the reason `plan_below_minimum`. Removing a block and deleting
  a lesson from the course are never refused for it. Seats already sold are not affected. The demo
  seed plans one lesson in each block of its class, so the demo class stays on sale (D19, S44, S49,
  S50).
- **A buyer is shown what a class covers.** A class shown for sale carries `plannedLessons` and
  `courseLessons`, both counted when the page is read, and the course page and the class checkout
  page show them (D19, S47).
- **The class certificate.** It needs an active seat, a class that is not cancelled and has ended,
  the learner counted in every block of the class as it stands, and `completed_at`
  (`classCertificateEarned`). `ClassCertificatesService.tryIssue` is its only issuer. It locks the
  class, then the enrollment (ADR 013's order), reads the blocks and events again, and inserts the
  row with the class's name, its time zone and the start and end of each block, so a later change
  to the schedule does not alter the certificate. The PDF and the one email come after the commit.
  The email is claimed by setting `emailed_at` and the claim is released if the send fails; a
  failure in either is logged, tried again at the next read, completion or task run, and does not
  stop the certificate being answered. Nothing in the product revokes a class certificate, and it
  is read whatever the seat's state. `issueForEnrollment` stays for self-paced enrollments only (D3,
  D13, S15, S27, S28, S32, S43, S45).
- **Plan edits.** In the API, `ClassPlanService` is the only writer of `class_plan_lessons` and
  `class_files`; `ClassesService.update` moves a removed block's rows to "before the class" with
  `ClassPlanService.moveBlockRows` before it deletes the block, and the foreign key sets `block_id`
  to null for any row left. The demo seed, in `packages/db`, writes the plan of its own class. The
  service's lookups start with `ClassesService.load` and its writes lock the class row first. For
  these rules a set is open when it is a block's and the block's start has passed, or when it is
  "before the class" and the class has an active seat. A lesson or a file in an open set can be
  moved only to another open set; such a lesson cannot leave the plan. A lesson or a file can be
  added to any set while the class is not cancelled. A file can be removed at any time, also after
  a cancellation, and that is the one way an open file closes (S3, S4, S40).
- **Class files** are profile-owned `document` media found with `MediaService.getProfileAsset`: PDF
  only, up to 25 MiB, at most 50 a class, checked for the PDF marker and the size when attached. A
  learner gets a signed link that lasts 5 minutes; on AWS S3 it downloads under the title the
  teacher gave. The download route finds the file by its id and the seat's class in one query.
  Removing a file leaves the stored PDF in the profile's media (S4, S8, S9).
- **Joining details** live in `class_joining_details`, a table of their own that only
  `class-joining.service.ts` names, so no reader of a class row holds the link. The link is `https`
  only, for remote classes only, and is replaced, never cleared. It is read by a learner with an
  active seat in a class that is not cancelled, by the assigned instructor and by the owner and
  managers; never by staff, Support, the catalog, an email or an audit entry. A remote class can be
  published without it (S10, S11, S34).
- **Change emails** are sent at once, after the commit, to every active seat of a published class
  that is not cancelled, when a venue, an instructor or the joining details change. An audit entry
  records which fields changed and how many seats were told; nothing is stored per learner. The
  notice in the app is a later part. A time and a venue changed in one save send two emails (D6,
  S14, S36).
- **Moves.** Part 2's move rule is as built and `canMove` gains nothing. Access is worked out from
  the seat's current class, so a moved seat has the new class's sets and not the old class's. Its
  progress and `completed_at` move with it (D14, S26).
- **A deleted lesson** takes its plan row and all progress on it. The two paths that delete a live
  lesson, `CoursesService.removeLesson` and the approval of a change set, each write one
  `class.plan_lesson_deleted` audit entry for every class that planned it, in the deleting
  transaction (D10).
- **The certificates task** is its own program, `dist/class-certificates.js`, started every hour
  from the API's image. Its lock, its schedule, its scheduler role and its log events are its own.
  It shares the image, the database user, the log group and the alarm address with the release
  job, and a stopped certificates task does not stop a release run. A run looks at the seats of
  classes whose last block ended in the last 8 days, at the seats that themselves got a manual mark
  in the last 8 days, and at any class certificate left without a PDF or an email, at most 200
  seats a run. One alarm fires when no run has finished in 2 hours while the schedule is on (D16,
  S22, S29).
- **No setting of its own, and one release.** Part 3 is on wherever `CLASSES` is on. Going back is
  a redeploy of the previous release; the migration only adds tables and nullable columns. On the
  previous release a removed block's lessons and files still move to "before the class", through
  the foreign key, but no reason is asked for (D20, D21).

## Consequences

- A learner who attends nothing can read every planned lesson once its block has started. Only the
  certificate needs every block.
- A class may cover part of its course for the course's price, and one lesson in one block is
  enough to sell it. The buyer sees the count before paying, and the count can go down afterwards.
- A session that was not held still opens its set at the scheduled time. While it stays in the
  schedule nobody in the class can earn the certificate; Teach warns, and the teacher removes it
  with a reason.
- A teacher can remove a session that was held and that nobody checked in to, and a learner who
  missed it then earns the certificate. The reason, the audit entry and the email to every learner
  are the only checks.
- Removing a block that has not started opens its set at once.
- A wrong assignment to an open set is permanent: the lesson cannot be taken out of the plan or
  moved to a block that has not started.
- A refunded learner loses everything at once, also when the profile or Elevate cancelled the
  class.
- A moved learner loses the old class's materials. A learner moved out of a class that has started
  has read its sets and, under Part 2, can still withdraw in full until the new class starts.
- An issued certificate can outlive what it rests on: a check-in overturned later, or a class
  cancelled with every seat refunded. An operator can set `revoked_at`; no screen does.
- A lesson added to the plan after a learner finished leaves progress under 100% beside an issued
  certificate.
- A class published before this release has an empty plan, so it goes off sale at the release
  until its teacher plans a lesson in a block.
- Nothing records that a learner was told of a change. An email that fails part-way leaves some
  learners untold.
- A changed venue sends an email and changes no refund rule. A learner who cannot reach the new
  venue relies on Part 2's discretionary refund.
- Part 3 cannot be turned off on its own. A fault found after the release stays until a redeploy.
- The certificates task looks back 8 days. An older case is issued at the learner's next visit to
  the class page.
- An app installed before this release shows a class page with no materials, and the old
  sentences, until it updates.
