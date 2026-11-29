# Author Decisions After the Review: Scheduled Classes, Part 3

- **Design:** [scheduled-classes-materials.md](../../scheduled-classes-materials.md)
- **Review:** [consolidated_review_report.md](./consolidated_review_report.md),
  2026-11-27
- **Decided by:** the author, skypad123, one question at a time. Each entry
  gives the question as it was put, the options, and the answer.

The review merged 174 findings into 29 actions. Ten of them, S1 to S10, ask
whether part of the design should be built at all, or built now. This file
records the author's answer to each. The design is changed only after all
ten are answered.

## Scope decision 1: the venue right (action S2)

**Question.** What should happen to the venue right, a full refund after a
changed venue (decision D15)?

| Option                        | What it means                                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| A. Move it to a Part 2 change | Part 3 sends the email only. The right is designed separately, with the lawyer's reading. The terms stay at their current version. |
| B. Keep it in Part 3          | As designed, with the lawyer's reading as a rollout step.                                                                          |
| C. Drop the right             | Email only, and no Part 2 change planned.                                                                                          |

**Answer, 2026-11-27: A.**

**What follows in Part 3.**

- D15 is withdrawn from Part 3. A changed venue, instructor or joining
  details sends the email (D6) and gives no refund right.
- Refund term 5 and held-payout term 17 are not reworded. Both sets of terms
  stay at version `2026-12`. S17 is withdrawn.
- D18's migration has nothing to move: test data is already under `2026-12`,
  the only version. Entry 3.36 is withdrawn.
- The rows that only served the right are withdrawn: S21 and S31, with the
  confirmation in Teach before an address edit and the reworded line on the
  learner's seat card. S33 and S36 stay: they are about the email.
- **Until the Part 2 change ships,** a learner who cannot reach a new venue
  relies on a discretionary refund. The Part 2 change is a design of its own
  and is not written yet.

## Scope decision 2: classes that existed before Part 3 (action S3)

**Question.** How should Part 3 treat classes that existed before it was
switched on (decision D8)?

| Option                          | What it means                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Check once, delete both      | A rollout step confirms production has no class seat and stops if it finds one. The listing program and the rule for earlier cancelled classes go. |
| B. Keep both, add the check     | As designed, plus the step.                                                                                                                        |
| C. Only classes published after | A class records that it has materials when published. Adds a column.                                                                               |

**Answer, 2026-11-27: A.**

**What follows in Part 3.**

- D8 stands: Part 3 applies to every class.
- The rollout gains a first step: confirm that production has no class seat
  and no profile opted in to class sales, and stop if it finds one. A rule is
  added: Part 3 goes on in production before class sales do.
- `list-past-classes.ts` (S39, R46) and the rule for a class cancelled before
  this release (R31) are withdrawn.
- **If the step finds a class,** the release stops, and both pieces are
  built before it goes on.

## Scope decision 3: the hourly certificates task (action S4)

**Question.** How should a certificate be issued when the learner is not in
the app at the moment they become eligible (decision D16)?

| Option                      | What it means                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------- |
| A. No scheduled issuing     | Issued when the learner completes a lesson or opens the class page. Removes the task. |
| B. From the release program | Run after the release run has finished. No new task or alarm.                         |
| C. Keep its own task        | As designed: a separate hourly task with its own schedule and alarm.                  |

**Answer, 2026-11-27: C.**

**What follows in Part 3.**

- D16, S22 and S29 stand.
- The four additions the review proposed for the task are not taken: more
  alarms, a lease column, an outbox of notices, and moving PDF and email
  work into it.
- The smaller points on the task are fixed in the text: "within the hour" is
  stated as what the schedule aims for, not a promise; "shares nothing with
  the release job" names only what is separate (lock, schedule, scheduler
  role, log event); the candidate query's open choices and the alarm's state
  just after the schedule is enabled are written down.

## Scope decision 4: the stored class end, and the session not held (action S5)

**Question.** How should the design handle a class's end, and a session that
was not held (decision D12)?

| Option                     | What it means                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Remove the stored end   | "Ended" is the last session's end time. After it, no session is added or re-dated; one with no check-in and no manual mark can be removed. |
| B. Keep it as designed     | The end and the session list are stored once. A session not held must be removed before the last one ends.                                 |
| C. Keep it, add "not held" | As B, plus a recorded correction a manager can make on a stored session with no attendance.                                                |

**Answer, 2026-11-27: A.** This replaces D12 as decided on 2026-11-26.

**What follows in Part 3.**

- A class has ended when its last block's end time has passed, read from the
  live schedule. Nothing is stored. `ended_at`, `ended_block_ids`,
  `settleEnd`, the `block_stored` refusal, the stored flag on a block and the
  note in Teach are withdrawn, with S20 and S24.
- Once the last block has ended, no block can be added or re-dated. A block
  with no check-in and no manual mark can still be removed, and the edit is
  recorded.
- The certificate needs attendance in every block of the live schedule. The
  lessons outside the plan open when the last block's end has passed.
- A class has one end again: the one Part 2 reads.
- **Accepted:** removing a block changes who attended every block. In a class
  of one learner who missed a session that was held, the teacher can remove
  it and the certificate issues. It is a deliberate, recorded act.
- **Accepted:** a make-up session after the last date needs a new class.

## Scope decision 5: the refusals on plan edits and re-dating (action S6)

**Question.** Which refusals should protect lessons and files that are
already open to learners (rows S3, S40 and S41)?

| Option                    | What it means                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| A. Keep all three         | An open lesson or file cannot be moved to a set that is not open, and a started session with materials cannot be re-dated. |
| B. Only the re-dating one | Lessons and files move freely, each move recorded. A started session with materials still cannot be re-dated.              |
| C. Drop all three         | Every plan and schedule edit is allowed and recorded.                                                                      |

**Answer, 2026-11-27: A.**

**What follows in Part 3.**

- S3, S40 and S41 stand.
- The review's three proposals for S41 are not taken: a stored per-block
  "opened at" time, a wider refusal for started blocks with empty sets, and
  dropping the neighbouring refusals.
- **Accepted:** a lesson or file assigned to the wrong open set cannot be
  taken back out of the plan or moved to a set that is not open.
- **For Part 2:** re-dating or removing a started first block that has no
  attendance and no materials puts a class back on sale today, without Part
  3. That is noted for the Part 2 change that carries the venue right.

## Scope decision 6: what a seat's progress and certificate count (action S7)

**Question.** What should a class seat's progress and certificate count
(decisions D2 and D7)?

| Option              | What it means                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------- |
| A. The whole course | As decided: every live lesson counts, and lessons outside the plan open when the class ends. |
| B. The class's plan | Only planned lessons count and open. The certificate certifies the plan, not the course.     |

**Answer, 2026-11-27: B.** This replaces D2 and withdraws D7.

**What follows in Part 3.**

- A seat's progress counts the live lessons in the class's plan. A lesson
  outside the plan never opens through a seat and is not counted.
- D7 is withdrawn, with the rule that opened outside lessons at the end, the
  stored list of them for a cancelled class (S25, `cancelled_lesson_ids`) and
  the tension that a learner who attends nothing holds the whole course.
- The RFC's rule "a class purchase never opens the self-paced course" now
  holds in substance.
- The class certificate needs the class to have ended, attendance in every
  block, and every planned lesson complete. It certifies the class, not the
  course, and its wording changes to say so.
- A lesson that goes live during a class counts for nobody until the teacher
  adds it to the plan.
- Under D8, a class that existed before Part 3 has an empty plan, so nothing
  opens for it until its teacher plans it.
- **Still to decide:** what a buyer is told about how much of the course a
  class covers, and whether a plan needs a minimum (scope decision 6b).

## Scope decision 6b: how much a class must cover, and what a buyer is told

**Question.** With a class covering only its plan, what is required of a
plan, and what is a buyer told? This follows from scope decision 6.

| Option                  | What it means                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| A. Tell the buyer       | The course and checkout pages show how many of the course's lessons the class covers. No minimum. |
| B. A minimum to publish | A class needs at least one planned lesson to be published. Nothing is shown to the buyer.         |
| C. Neither              | Any plan can be published and nothing is shown.                                                   |

**Answer, 2026-11-27: A.**

**What follows in Part 3.**

- A class shown for sale carries two counts: the live lessons in its plan,
  and the live lessons of the course. The course page and the class checkout
  page show them, for example "This class covers 10 of 16 lessons".
- A class with any plan, an empty one included, can be published.
- The sentences are new learner text in English and Chinese and need the
  author's sign-off.
- **Accepted:** before a session starts, a teacher can still take a lesson
  out of its set, so the number a learner saw at purchase can go down.

## Scope decision 7: how Part 3 is switched on and off (action S8)

**Question.** How should Part 3 be switched on and off (row S12)?

| Option                      | What it means                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A. One switch for all of it | With the setting off, the system behaves exactly as Parts 1 and 2 do today.                                 |
| B. No new setting           | Part 3 goes live with the existing classes setting, at the release.                                         |
| C. Keep the split           | The setting gates what a person sees or does; the change email and the schedule rules run whatever it says. |

**Answer, 2026-11-27: B.**

**What follows in Part 3.**

- `CLASS_MATERIALS` is withdrawn: the environment variable, its middleware,
  its Terraform variable, the tests of the setting being off, and S12.
- Everything in Part 3 is on wherever `CLASSES` is on, from the release. The
  class certificate email and the certificates task need nothing more than
  the task's own schedule, which stays off by default.
- Teach and the learner app no longer need a signal that materials are off:
  `ClassDetail.plan` and `LearnerClassPage.materials` are always present.
- No sentence is chosen by a setting.
- **Accepted:** Part 3 cannot be turned off without turning classes off. A
  fault found after the release is fixed by a redeploy.

## Scope decision 8: materials after a refund (action S9)

**Question.** After a cancelled class, what happens to the materials of
learners who were refunded (decision D5)?

| Option                    | What it means                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| A. Keep the switch        | As designed: the profile can let refunded learners keep what had been shared.              |
| B. A later part           | A refunded learner has no access for now; the RFC's item is recorded as not yet delivered. |
| C. Always keep, no switch | Every learner refunded by a cancellation keeps what had been shared.                       |

**Answer, 2026-11-27, in the author's words:** "If refunded, material are not
shared."

**How it is read.** A seat that has been refunded opens nothing, whoever
cancelled and whatever had been shared. There is no switch. This is a rule,
not a postponement: no later part is planned for it.

**What follows in Part 3.**

- D5 is replaced. The keep-materials switch is withdrawn, with its two
  columns, the second way in for a seat that is no longer active (the `kept`
  gate), its route, its email, its control in Teach, its audit entry and the
  change to the learner's class list. S7, S14's "kept" email, S25 and S37 go
  with it.
- The only seat that opens anything is an active one.
- This departs from the RFC, which says "After a cancelled class, the teacher
  can switch on access to that class's materials for its learners." The
  design's table of departures records it.
- **Read as unchanged, to be confirmed:** a learner whose seat stays active
  after a profile cancels, because they attended and are refunded only for
  the sessions not taught, keeps what had opened. Their seat is active, not
  refunded. Nothing new opens for them after the cancellation.

## Scope decision 4, refined: removing a session

**The author's words, 2026-11-27,** given while the trims were being put:
"no stored end, lock the schedule at the end, removal with a reason and an
email, materials move to "before the class", and the certificate records its
sessions."

**How it is read.**

1. No stored end, as scope decision 4 has it.
2. Once the last block has ended, no block is added or re-dated.
3. A block is removed with a reason, and learners with a seat are emailed.
   Its lessons and files move to "before the class". This replaces S5, under
   which a block with materials could not be removed until the teacher had
   emptied it.
4. A certificate stores the list of blocks it was earned on when it is
   issued. A block removed later does not change that certificate.

**Follow-up question.** When a session is removed from a published class,
when is a reason required and emailed?

| Option                | What it means                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------- |
| A. Every removal      | Any session removed from a published class needs a reason, and the email gives it.            |
| B. Only past sessions | A reason only when the removed session has already ended; a future one works as Part 2 built. |

**Answer, 2026-11-27: A.**

**What follows in Part 3.**

- Removing a block from a published class needs a reason. The reason is in
  the audit entry and in the email to every learner with a seat. This
  changes Part 2's schedule edit, which emails a removal as a changed time
  with no reason.
- Part 1's rule stays: a block with a check-in or a manual mark cannot be
  removed.
- The 409 `block_has_materials` is withdrawn. The plan rows and files of a
  removed block are moved to "before the class" in the same transaction.
- **A consequence to accept:** "before the class" is open to every learner
  with a seat. So removing a session that has not started opens its lessons
  and files at once.
- The certificate row stores its blocks: each one's start and end. S28's
  dates are read from that list.
- This meets the weakness recorded under scope decision 4: a removal that
  changes who attended every block now carries a reason, reaches every
  learner, and leaves issued certificates as they were.

## Scope decision 9: the six smaller trims (action S10)

**Question.** What should happen to the reviewers' six smaller trims? The
author chose to go through them one by one. All answers are dated
2026-11-27.

| Trim                                            | Options put                                                                                       | Answer                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Where the joining link is stored             | A: its own table. B: two columns on the class row.                                                | **A.** As designed.                                                                                                                                                                       |
| 2. How lessons through a seat are built         | A: a subclass of the self-paced service. B: a separate class service that calls shared functions. | **B.** A separate service.                                                                                                                                                                |
| 3. The name a class file downloads under        | A: the teacher's title on every storage driver. B: on S3 only. C: the internal name.              | **B, with an addition in the author's words:** the test driver records the name it was given, so the API's tests can assert the route passed the title, with no local-storage test setup. |
| 4. Where the PDF check lives                    | A: in the class service, when a file is attached. B: on every document upload. C: no check.       | **A.** As designed.                                                                                                                                                                       |
| 5. What a moved seat keeps                      | A: access follows the new class. B: a completed lesson stays readable.                            | **A.** As decided (D14).                                                                                                                                                                  |
| 6. A record when a deleted lesson leaves a plan | A: none. B: an audit entry per class. C: B, and an email to the teacher.                          | **B.** An audit entry for each class that planned the lesson.                                                                                                                             |

**What follows in Part 3.**

- **Trim 2.** `ClassLearningService` does not extend `LearningService`. The
  pieces both need, recording progress and scoring a quiz attempt among
  them, move into functions both services call. The self-paced service's
  behaviour must not change; its tests pass unedited.
- **Trim 3.** The S3 driver sets the download name. The local-disk driver
  ignores it. The test driver records it. The entry for a local-storage test
  setup is withdrawn.
- **Trim 6.** D10 is changed in one respect: both deletion paths, the direct
  delete and the approval of a change set, first list the classes that plan
  the lesson and write one audit entry for each. The plan rows are still
  removed by the database.

## Scope decision 10: one release or slices (action S1)

**Question.** Should what remains of Part 3 ship as one release, or in
slices?

| Option         | What it means                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A. One release | The plan, lessons through a seat, the class page, the certificate, files, joining details and the change email ship together. |
| B. In slices   | The plan and lessons first; the certificate and files next; joining details and the email last.                               |

**Answer, 2026-11-27: A, one release.**

**What follows in Part 3.** The design stays one document with one plan. The
order of its phases is the build order, not a release order.

## Scope decision 6b, changed: a minimum for a plan

**The author's words, 2026-11-27,** on reading the revised specification:
"empty plan must have at least one session for it to be publish and sold but
can be saved as draft."

This changes the answer to scope decision 6b, which had no minimum. The
count shown to the buyer stays.

**Follow-up question.** What must a class's plan hold before the class can
be published and sold?

| Option                   | What it means                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------- |
| A. One lesson anywhere   | At least one lesson in the plan, in "before the class" or in any session.               |
| B. A lesson in a session | At least one session's set must hold a lesson; "before the class" alone does not count. |

**Answer, 2026-11-27: B.**

**What follows in Part 3.**

- Publishing a class is refused while no block's set holds a live lesson. A
  draft can be saved with any plan.
- A plan save that would leave a published class below that minimum is
  refused.
- **Set while revising, for the author to confirm (S49):** a published class
  that falls below the minimum some other way stays published and goes off
  sale until a block's set holds a lesson again. That covers a lesson
  deleted from the course, a block removed with its lessons moved to "before
  the class", and a class published before this release, whose plan is
  empty. Seats already sold are not affected.

## The rewritten plan (2026-11-28)

The Detailed Implementation Plan was rewritten for the revised
specification and put to the author.

- **Question:** approve the plan, or request revisions.
- **Answer:** approved, on 2026-11-28.
- **What the approval covers.** Three points were set while planning and
  named to the author with the plan:
  - Row S50: the demo seed and the API tests' shared fixture each plan a
    lesson in a block, so the classes they publish stay on sale under D19.
  - The foreign keys on `block_id` of the two plan tables set the column to
    null when a block is deleted, as a backstop to the service's own move,
    so the previous release still runs against the new schema.
  - A refused publish reports `plan_below_minimum` as a publish problem in
    Part 1's 422 `class_not_publishable`; 409 `plan_below_minimum` is the
    answer of a plan save only.
- **Not covered.** Nothing in the plan has been run.

## The Chinese text of this revision (2026-11-28)

- **Question:** does the author sign off the thirteen Chinese sentences
  that are new or changed in this revision, as part G of the plan's shared
  definitions lists them?
- **Answer:** signed off, on 2026-11-28.
- **What follows.** The entries for those sentences give the code comment
  "drafted by Claude; signed off by the author on 2026-11-28". The open
  question on the Chinese text is closed. A sentence that the build adds or
  changes still needs the author's sign-off before the release; it carries
  the comment "drafted by Claude; needs the author's sign-off before the
  release", which the deploy checklist searches for.

## The Chinese sentence the build added (2026-11-30)

- **Question:** does the author sign off the one Chinese sentence the
  build added, `learnerCertificate.verify.classBody`, which the public
  verify page shows for a class certificate?
- **Answer:** signed off, on 2026-11-30.
- **What follows.** Its comment in `learnerCertificate.zh.ts` reads
  "drafted by Claude; signed off by the author on 2026-11-30", and no
  comment that reads "needs the author's sign-off before the release" is
  left under `packages/i18n/src/messages`.
