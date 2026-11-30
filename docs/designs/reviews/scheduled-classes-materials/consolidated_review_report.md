# Consolidated Review Report: Scheduled Classes, Part 3

- **Target:** [scheduled-classes-materials.md](../../scheduled-classes-materials.md), 7,275 lines
- **Ranges:** feature specification, lines 1 to 1329; Detailed Implementation Plan, lines 1330 to 7275
- **Mode:** consolidated report, all five stages, no stops between them. No finding has been applied to the design.
- **Date:** 2026-11-27

## Verdict

Fourteen reviewer runs raised 174 findings: 2 blockers, 83 major and 89 nits. Merged, they are 29 actions.

- **No reviewer found the design unbuildable.** Both blockers are one point: plan entries tell the implementer to write that the Chinese text is not signed off, after it was (F1).
- **The weight of the review is on scope, not on defects.** Both zoom-out reviews say the design solves the root problem, "a seat has no content", but not in the simplest way: several decisions each pull in storage, refusals and infrastructure for data that does not exist in production.
- **The order matters.** Stages 6 and 7 recommend about fifteen additions. Stage 8 finds that most of them patch machinery Stage 5 proposed to remove, and that several conflict with each other. Its advice: decide the scope first (S1 to S10), then fix what remains (F1 to F10), then the wording (W1 to W9). Wording fixes applied first would land on text that is then cut.
- **The reviewers of the plan found it close to executable.** The three readiness reviewers reported 10 major findings in about 6,000 lines, and the three who opened the code found one stale claim (F1) and the wrong references listed in F6. None found the design at odds with how the existing code works.

Ten of the actions ask you to reopen a decision. They are yours to decide; this report does not rank the options.

## Reviewer Status

| Stage | Reviewer                                 | Range                                          | Status    | Findings                   |
| ----- | ---------------------------------------- | ---------------------------------------------- | --------- | -------------------------- |
| 5     | `egm-zoom-out`                           | full file                                      | completed | 0 blocker, 10 major, 2 nit |
| 5     | `egm-inventive-catalyst`                 | full file                                      | completed | 0 blocker, 4 major, 6 nit  |
| 6     | `egm-comprehension`                      | feature specification and plan, document alone | completed | 0 blocker, 7 major, 5 nit  |
| 7     | `egm-design`                             | lines 1 to 1329                                | completed | 0 blocker, 6 major, 9 nit  |
| 7     | `egm-structural`                         | lines 1 to 1329                                | completed | 0 blocker, 8 major, 7 nit  |
| 7     | `egm-style`                              | lines 1 to 1329                                | completed | 0 blocker, 12 major, 3 nit |
| 8     | `egm-zoom-out`                           | full file, with the reports of stages 5 to 7   | completed | 0 blocker, 9 major, 3 nit  |
| 9     | `egm-implementation-readiness` (range A) | lines 1330 to 2877                             | completed | 0 blocker, 3 major, 6 nit  |
| 9     | `egm-implementation-readiness` (range B) | lines 2878 to 4877                             | completed | 0 blocker, 4 major, 11 nit |
| 9     | `egm-implementation-readiness` (range C) | lines 4878 to 7275                             | completed | 0 blocker, 3 major, 9 nit  |
| 9     | `egm-codebase-details` (range A)         | lines 1330 to 2877                             | completed | 1 blocker, 2 major, 7 nit  |
| 9     | `egm-codebase-details` (range B)         | lines 2878 to 4877                             | completed | 0 blocker, 5 major, 8 nit  |
| 9     | `egm-codebase-details` (range C)         | lines 4878 to 7275                             | completed | 0 blocker, 4 major, 9 nit  |
| 9     | `egm-style`                              | lines 1330 to 7275                             | completed | 1 blocker, 6 major, 4 nit  |

The stage reports, with each reviewer's full text, are beside this file: `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`, `intermediate_zoom_out_report.md` and `implementation_readiness_report.md`.

**How the plan was reviewed.** The plan is nearly 6,000 lines, so Stage 9 split it into three ranges, each read by one readiness reviewer and one reviewer who opened the code. Stage 9 was interrupted once by a usage limit; two reviewers had finished and the other five were run again and completed.

## What the review did not cover

- **Nothing was run.** No reviewer ran a migration, a typecheck, a test or a build. Every statement about code is from reading it.
- **Full-file reviewers sampled the plan.** The two zoom-out reviews, the inventive review and the comprehension test read the specification in full and part of the plan: the comprehension reviewer read about 59 of the entries; the Stage 8 reviewer left about 170 unread.
- **The style reviewer of the plan did not read lines 5876 to 6338**, the later Phase 7 entries.
- **Background files were mostly not opened.** Several reviewers did not read the Part 1 and Part 2 designs, the ADRs or the terms files beyond what a finding needed.
- **Unverified by anyone:** that production has no class seat and no opted-in profile; that a PDF upload reaches "ready" on S3; whether the existing completion function accepts a course with no lessons.
- **The Chinese text was not reviewed** for meaning by any reviewer.

## Decide first: scope

Each of these asks whether part of the design should be built at all, or built now. Most reopen a decision you took. Settle them before anything else is edited.

### S1. Cut a first slice

- **Priority:** 🟡 Major
- **Raised by:** 1 finding, from stage 5 `egm-zoom-out`
- **Findings:** 5-ZO-1

The design answers six problems in one release: 3 tables, 15 routes, 2 programs, a scheduled task, 2 terms versions and 192 file entries. Class sales are off in production and no real seat exists, so nothing forces them to ship together. Part 2's review raised the same point.

**Recommended by the reviewer:** split into the plan, access, lessons through a seat, class page and progress first; then the certificate and files; then joining details and the email; with the venue right as a Part 2 amendment and the task, the listing program and the backfill rules deferred. State the order of what to drop.

**Counter-argument:** a split means three designs and three reviews of text that is already written. It pays only if the later slices are really deferred, not built straight after.

### S2. Move the venue right out of Part 3

- **Priority:** 🟡 Major
- **Reopens:** D15, D18, S12, S17, S21, S31
- **Raised by:** 12 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 7 `egm-design`; stage 7 `egm-style`; stage 8 `egm-zoom-out`; stage 9 `egm-codebase-details (range A)`; stage 9 `egm-implementation-readiness (range B)`; stage 9 `egm-style (whole plan)`
- **Findings:** 5-ZO-2, 8-ZO-1, 5-IC-4, 7-DE-7, 7-DE-2, 5-IC-2, 7-DE-8, 7-SY-3, 7-SY-7, 9-SY-2, 9-IR-B-13, 9-CD-A-6

Four reviewers raised it from four sides. The Problem section asks only that a changed venue be emailed. The right itself changes a Part 2 refund rule, two terms and their versions, adds a version check for old apps, a hand-written data migration and a rollback that needs Support by hand. The reviewers then proposed seven different repairs to it: a rule on the map pin, a normalised text comparison, an undo window, its own switch, fail-closed old clients, a guarded script, and a stored record of the email. Stage 8 reads the count of proposals as the sign that the right needs its own design.

Related defects, all inside this item:

- Apps installed before the release show the old term 5 and send the new version, because today's page sends back whatever the API reports. The design's claim that an old app cannot sell a seat holds only from the next terms change.
- The venue email becomes a notice the terms promise, with no retry and no record.
- The legal gate is stated three ways: the terms go live unread, a lawyer reads them before production, and rollout step 2 needs only a sign-off with no signer.
- "The terms group" has three memberships and two shipping units, and the terms files and the constants disagree between Phases 0 and 3.

**Recommended:** ship the venue and instructor email in Part 3 with no right (D15, option A). Put the right in a Part 2 amendment where the seven options are weighed once, with the lawyer's reading. Keep one thing now: the lawyer's reading as a numbered rollout step.

**Counter-argument:** you chose the right knowingly, for the learner who cannot reach a new venue. Deferring it leaves that learner on a discretionary refund until the amendment ships.

### S3. Replace code for data that does not exist with one checked precondition

- **Priority:** 🟡 Major
- **Reopens:** D8, D18, S31, S39
- **Raised by:** 9 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 7 `egm-design`; stage 7 `egm-structural`; stage 7 `egm-style`; stage 8 `egm-zoom-out`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-implementation-readiness (range B)`; stage 9 `egm-style (whole plan)`
- **Findings:** 5-ZO-9, 8-ZO-4, 7-DE-3, 7-ST-3, 7-SY-2, 9-IR-B-4, 9-CD-B-3, 9-SY-5, 5-IC-9

Several safety arguments rest on one unchecked statement: production has no class sale and no profile opted in. On it rest the migration that rewrites accepted terms versions (entry 3.36), the listing program for past classes, the backfill of `cancelled_lesson_ids`, and the version check for old apps. No rollout step verifies it, and the migration has no guard. The same fact is stated at three levels of confidence: as your statement, as a check, and as a bold fact in a terms file.

The specification also contradicts itself: "one migration that only adds" in three places, two migrations in the rollout, one of which updates data. The hand-written migration has four gaps: no statement separator (PGlite may reject it and fail every suite), no entry for its `snapshot.json`, no owner for its production condition, and no test.

**Recommended:** add a rollout step 0 that queries production for opted-in profiles, class seats and the class-sales setting, and stops if any exist. Add the rule "Part 3 goes on in production before class sales do". With that in place, amend the two draft terms files in place at `2026-12`, and delete entry 3.36, the version check, `list-past-classes.ts` and the backfill. State what would trigger building them.

**Conflict:** one reviewer wanted the listing widened to every class with a sold seat; Stage 8 says delete it. A reviewer also showed that D7 reaches every class sold before Part 3, not only ended ones.

**Counter-argument:** you asked on 2026-11-27 for test data on development and staging to be moved to the new terms. If the terms stay at `2026-12`, that request is met with no migration at all.

### S4. Drop the hourly certificates task, or fold it into the release program

- **Priority:** 🟡 Major
- **Reopens:** D16, S22, S29
- **Raised by:** 8 findings, from stage 5 `egm-zoom-out`; stage 7 `egm-design`; stage 7 `egm-style`; stage 8 `egm-zoom-out`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range B)`; stage 9 `egm-style (whole plan)`
- **Findings:** 5-ZO-3, 8-ZO-3, 7-DE-9, 7-SY-4, 9-SY-3, 9-IR-B-5, 9-CD-C-11, 7-DE-13

About 17 entries build an hourly program with its own task definition, schedule, role, alarm, deploy block, runbook, dev route, cap of 200 and 8-day window. It serves one case: a learner who finished every lesson before the class ended or a mark settled, and never opens the class page again. Every other learner gets the certificate from a progress write or a class page read. The same three writes are therefore driven twice, by the task and by GET handlers.

You rejected a step in the release job because a fault in its isolation could delay money. The reviewer reads the code differently: the release service already records a failing step and runs the later ones, and the certificates run could be called after the release run has returned and released its lock.

Stage 7 then proposed four additions to the task (more alarms, a lease column, an outbox of notices, moving PDF and email work into it), which conflict with each other.

Smaller points if the task stays: "within the hour" is unconditional but not guaranteed (the task is capped and off by default); the one alarm misses per-seat failures and capped runs; "shares nothing with the release job" is false as written (it shares the alarm topic, roles, log group, image and database user); the candidate query leaves three choices open; the alarm's state just after the schedule is enabled is not stated.

**Recommended:** take D16 option C now and add a task when a real class shows the gap. Otherwise call the run from the release program after the release run finishes. Decline all four additions. Pick one driver for the three writes.

### S5. The stored end, and the session that was not held

- **Priority:** 🟡 Major
- **Reopens:** D12, S20, S24
- **Raised by:** 8 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 6 `egm-comprehension`; stage 7 `egm-design`; stage 8 `egm-zoom-out`; stage 9 `egm-implementation-readiness (range B)`
- **Findings:** 5-ZO-4, 8-ZO-2, 5-IC-1, 7-DE-1, 6-CO-8, 6-CO-9, 5-IC-7, 9-IR-B-2

This is the design's weakest rule, raised by five reviewers. A session that is not held and is still in the schedule when the last block ends is stored with the rest, and nobody in the class can then earn the certificate. The only repair inside the product is a manual mark for every learner, which records attendance that did not happen in the record Part 2 reads for money. If the session not held is the last one, the teacher must empty and remove it during its own scheduled hours.

The stored end also costs two columns, `settleEnd` with four call sites (one of them a GET), an audit action, a refusal, a view field, a Teach note and a backfill, and leaves a class with two ends. A block added after the end counts for nothing; its one real effect is to move the profile's payout date.

Three repairs were proposed and Stage 8 rejects all three as patches: a grace period before the end is stored (it delays every certificate), an audited "exclude this block" action, and an append-only "not held" correction.

**Recommended by both zoom-out reviews:** reopen D12 and take the option you did not choose, in this form: "ended" is the last block's end against the clock, the block list is the live one, and no block is added or re-dated once the last block has ended. Removing a block that has no check-in and no mark stays possible, as an audited teacher edit. That deletes the stored end and everything listed above.

**Counter-argument:** removing a block after the end changes who "attended every block". In a class of one learner who missed a session that was held, the teacher could remove it and the certificate would issue. It is a deliberate, audited act, but it is the case D12 was decided to prevent.

Also here: the plan does not write down the order of the five block-edit refusals, and a refused edit rolls back a stored end that three rows assume was kept.

### S6. The refusals on plan edits and on re-dating a started block

- **Priority:** 🟡 Major
- **Reopens:** S3, S40, S41
- **Raised by:** 4 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 7 `egm-design`; stage 8 `egm-zoom-out`
- **Findings:** 5-ZO-6, 5-IC-3, 7-DE-12, 8-ZO-7

Three refusals with three error codes enforce "what is open stays open". The zoom-out reviewer points out that open content still closes four other ways: a file removed, a lesson deleted from the course, a move, and content moved between lessons. A teacher also cannot undo a lesson assigned to the wrong started set.

Three proposals pull S41 three ways: store a per-block "opened at" time, widen the refusal to started blocks with empty sets, or drop the refusals. Stage 8's reading: re-dating or removing a started first block with no attendance puts a class back on sale today, without Part 3, so that gap is a Part 2 defect.

**Recommended:** settle "a class that has started stays started" once, in Part 2. Then decide S3, S40 and S41 together on their one remaining reason. Do not add a stored "opened at" time: it stores "open", which the design avoids.

**Counter-argument:** these three rules were added two days ago to fix a blocker found in this session's own review. Dropping them reopens it: a re-dated started session closes its set for the whole class.

### S7. One decision behind a chain of machinery: progress counts the whole course

- **Priority:** 🟡 Major
- **Reopens:** D2, D7
- **Raised by:** 1 finding, from stage 5 `egm-zoom-out`
- **Findings:** 5-ZO-5

Because progress counts every lesson (D2) and the certificate needs every lesson (D3), lessons outside the plan must open at some point, so D7 opens them at the end. That makes the end an input to what is open, adds `cancelled_lesson_ids` and the cancelled-class rule, opens the whole course for every class sold before Part 3, and keeps the RFC's "a class purchase never opens the self-paced course" in form only.

**Recommended:** put the chain to you as one choice, listing what the other answer to D2 (a class covers its plan) would delete.

**Counter-argument:** you confirmed on 2026-11-26 that lessons a class does not cover are unlocked at its end, and that you read that as within the RFC.

### S8. One switch, not a gated half and an ungated half

- **Priority:** 🟡 Major
- **Reopens:** S12
- **Raised by:** 2 findings, from stage 5 `egm-zoom-out`; stage 8 `egm-zoom-out`
- **Findings:** 5-ZO-7, 8-ZO-8

`CLASS_MATERIALS` gates the routes, two emails and two fields. The venue right, the terms, the stored end, three refusals, two clears and the stored lesson list are not gated. Stage 8 traces five other findings to this split: two switches with eleven names between them, the sign-off stated both ways, the legal gate attached to the wrong step, and an undercount of the rules Part 3 changes in Parts 1 and 2 (at least nine, against the Goal's "one stated change").

The stated reason for a new setting was that the Chinese text was not signed off. It was signed off on 2026-11-27, so that reason no longer holds.

**Recommended:** once the venue right is out (S2), gate all of Part 3 behind one switch, or drop the new setting and use the existing ones. Settle this before any renaming.

### S9. The keep-materials switch and the stored lesson list as a slice to drop

- **Priority:** 🟡 Major
- **Reopens:** D5, S7, S25
- **Raised by:** 2 findings, from stage 7 `egm-design`; stage 8 `egm-zoom-out`
- **Findings:** 8-ZO-5, 7-DE-11

No earlier report weighed the switch as a slice. It costs two columns, a second gate with a refund-row test, a route, a service method, an email in two languages, a Teach control, an error code, an audit action, a change to the seat list and a paragraph of bank-dispute cases. The stored lesson list (S25) adds a column, a write at cancellation and a backfill for one corner: a class cancelled after it ended, followed by a new lesson going live.

The RFC asks for the switch, so it is in scope; nothing requires it in the first release, since no cancelled class with refunded learners exists. One reviewer also found the gate inconsistent and allowed after a cancellation for a rules breach, and proposed a Support veto, which Stage 8 declines.

**Recommended:** put the switch in the drop order of S1, after joining details. Drop S25 and accept the new-lesson case, or say why it earns a column.

### S10. Smaller trims

- **Priority:** 🟢 Nit
- **Reopens:** D10, D14, S4, S8, S9
- **Raised by:** 7 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 8 `egm-zoom-out`
- **Findings:** 5-ZO-11, 5-ZO-12, 5-IC-10, 8-ZO-11, 8-ZO-12, 5-IC-5, 5-IC-6

- A meeting link gets its own table, service and guard rule.
- `LearningService` gains six extension points for one subclass; two reviewers prefer composition to inheritance.
- Eight entries change shared storage code so that a download name works on the development driver.
- The PDF byte checks sit in the class service, not where uploads are checked.
- A moved seat loses lessons it had, including ones it completed, until the new class reaches them.
- Deleting a lesson erases plan rows with no audit record.

Each is a nit. Take or leave them once the larger scope is settled.

## Fix whatever the scope

These hold whichever scope you choose, unless the part they are about is cut. F1 is the review's only blocker.

### F1. The plan tells the implementer to write that the Chinese text is not signed off

- **Priority:** 🔴 Blocker
- **Raised by:** 6 findings, from stage 6 `egm-comprehension`; stage 9 `egm-codebase-details (range A)`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-implementation-readiness (range C)`; stage 9 `egm-style (whole plan)`
- **Findings:** 9-CD-A-1, 9-SY-1, 6-CO-3, 9-IR-A-1, 9-IR-C-8, 9-CD-C-1

Both blockers of this review are this one point, and six findings in all. You signed off the Chinese text on 2026-11-27. The plan's cross-phase rule says so. But entries 0.4 and 0.5 still set the terms files' line to "Not signed off by the author", entry 2.12 and others still dictate the comment "needs the author's sign-off before production", and R38 still says to wait. The repository already says "signed off by the author on 2026-11-27" in those places, so an implementer following the entries would write the old state back.

It is also unclear whether the sign-off covers term 5 and term 17's Chinese, which do not exist yet in their reworded form.

**Fix:** give the literal text in each entry; remove "wait for the author's sign-off" from R38 and the entries; state the scope of the sign-off once.

### F2. The class certificate: what it claims, and how it is finished

- **Priority:** 🟡 Major
- **Reopens:** D13, S27, S32
- **Raised by:** 14 findings, from stage 5 `egm-inventive-catalyst`; stage 5 `egm-zoom-out`; stage 7 `egm-design`; stage 8 `egm-zoom-out`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-implementation-readiness (range B)`
- **Findings:** 7-DE-4, 8-ZO-6, 7-DE-6, 9-CD-B-5, 5-IC-8, 7-DE-10, 5-ZO-8, 8-ZO-10, 9-CD-B-2, 9-IR-B-6, 9-IR-B-11, 9-CD-B-13, 9-IR-B-8, 9-CD-B-6

- **The footer claims more than is recorded.** It says Elevate "verifies attendance at every session". A manual mark made before a block starts counts, nothing checks that teaching took place, and the certificate survives an overturned check-in and a cancellation by Elevate for dishonesty. Reword it to what is recorded, for example "recorded as present".
- **Revocation.** D13 weighed only automatic revocation. A Support-only revoke was not considered. Stage 8 notes it needs no build: `certificates.revoked_at` is already honoured. Say so in one sentence, or record it as rejected with a reason.
- **An empty course.** One reviewer says completion is undefined for a course with no live lessons; Stage 8 says the existing code already needs at least one. The two disagree, and neither ran it. State the rule in the design.
- **When finishing fails.** A mail outage makes the certificate route answer 500 for a certificate that is already issued, against S27. Decide whether the route still answers the certificate, and test it.
- **The email claim.** Claim-then-send can lose the email, and it conflicts with "retried at the next call".
- **The PDF.** The entry calls the renderer without fallback fonts, so a Chinese learner name would print as a placeholder; the tests only assert no throw. The class line's font, colour and truncation are not fixed, and two inputs are unnamed.
- **Two issuers.** The design builds a second issuer and leaves the self-paced one's defects. Stage 8 advises against unifying them now.

Do not ignore early manual marks for the certificate only: that would give "counted as attended" two meanings.

### F3. Statements that are false, stale or stronger than the evidence

- **Priority:** 🟡 Major
- **Raised by:** 11 findings, from stage 7 `egm-structural`; stage 7 `egm-style`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range C)`; stage 9 `egm-style (whole plan)`
- **Findings:** 7-SY-1, 7-SY-5, 7-SY-12, 7-ST-12, 9-CD-C-10, 9-IR-C-12, 9-SY-4, 9-SY-6, 9-SY-8, 7-SY-6, 9-SY-9

- "Parts 1 and 2 keep their rules, with one stated change" undercounts: the design adds four block-edit refusals, changes what checkout sends, emails on a changed instructor, changes the seat list and rewords six strings.
- "No new personal data is collected" is not true: class files and joining notes are teacher-typed and may hold personal data, and the risks table says so.
- The legend defines a "Drafting" mark that no row uses; the dates given for your decisions leave out 2026-11-27; the status says "not yet reviewed" while an alternative cites "the review".
- Entry 9.1 and one other place say the design file is untracked. It was committed.
- The plan says tests "still pass" and a change is "safe" although nothing was run. Say "must pass unedited" and give the mechanism.
- The Verification Plan says "proves" where a test or walkthrough only checks.
- Counts and lists that do not match; the performance bullet's unsourced claims; reasons that cannot be checked.

### F4. Twelve new Teach error codes have no message

- **Priority:** 🟡 Major
- **Raised by:** 2 findings, from stage 9 `egm-codebase-details (range B)`; stage 9 `egm-implementation-readiness (range B)`
- **Findings:** 9-IR-B-1, 9-CD-B-1

Teach shows the API's English message for a code it does not map. The plan gives the codes and statuses and no message text, so the implementer would have to write twelve sentences a teacher reads. Give each one.

### F5. Tests and walkthrough steps that cannot be carried out as written

- **Priority:** 🟡 Major
- **Raised by:** 11 findings, from stage 9 `egm-codebase-details (range A)`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-implementation-readiness (range B)`; stage 9 `egm-implementation-readiness (range C)`
- **Findings:** 9-IR-A-3, 9-CD-A-2, 9-IR-B-3, 9-CD-B-7, 9-IR-C-2, 9-IR-C-3, 9-CD-C-4, 9-IR-C-4, 9-IR-B-14, 9-CD-C-5, 9-CD-C-6

- The database test's fixture has one lesson and one media file, but four cases each need their own row under a unique key, and one case deletes the class another needs.
- No test harness exists for the file route on the local storage driver: the test app always builds the fake driver.
- Walkthrough step 12 cannot be done: the form hides the control whose refusal the step expects, and every started block in the earlier steps is already frozen.
- Several Teach behaviours have neither a test nor a walkthrough step: file rename, move, reorder and remove, the 50-file message, the inline refusals, the warning and captions.
- The local walkthrough does not say how time passes.
- No test shows the move email carries its new sentence; two gaps in the Teach helper tests; one cited model test does not show the technique.

### F6. Statements about existing code that are wrong

- **Priority:** 🟡 Major
- **Raised by:** 11 findings, from stage 9 `egm-codebase-details (range A)`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-implementation-readiness (range B)`
- **Findings:** 9-IR-A-4, 9-CD-A-8, 9-IR-B-12, 9-CD-B-8, 9-IR-B-10, 9-CD-C-2, 9-CD-C-7, 9-CD-A-4, 9-CD-A-7, 9-IR-A-6, 9-CD-A-9

Found by the reviewers who opened the code. None changes the design; each would stop an implementer.

- The attendance test's event builders are not exported, so they cannot be imported.
- An anchor in the English error catalog does not exist.
- A check the plan cites in `routes/learning.ts` does not exist.
- Three row types used in signatures are exported nowhere.
- The reorder callback gives the whole new order, not the moved file, while the route takes one file's position.
- The check-in form has no router, but the entry calls it there.
- The uploader's polling branch is unreachable after the fix, and the entry has no test.
- `venue_address_missing` is presented as new but already exists in another role.
- The circular-import fallback is unnecessary.

### F7. Defects in what the entries build

- **Priority:** 🟡 Major
- **Raised by:** 4 findings, from stage 7 `egm-design`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-implementation-readiness (range C)`
- **Findings:** 9-IR-C-1, 9-IR-C-6, 9-CD-B-4, 7-DE-14

- **Unsaved work is lost on the plan page.** Any file action rewrites the plan data, and the page refills its lesson assignments from it, so touching a file discards the teacher's unsaved lesson changes. A failed save does the same.
- A hook is described as called conditionally, which React forbids.
- The PDF check does not say how it reads five bytes from a store that returns the whole object, what it answers when the object is missing, or that it cancels the rest of a 25 MiB read.
- Three small storage and security gaps in the file rules.

### F8. Entries that leave a decision to the implementer

- **Priority:** 🟡 Major
- **Raised by:** 19 findings, from stage 9 `egm-codebase-details (range A)`; stage 9 `egm-codebase-details (range B)`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-implementation-readiness (range B)`; stage 9 `egm-implementation-readiness (range C)`
- **Findings:** 9-IR-A-5, 9-CD-A-3, 9-IR-A-7, 9-IR-B-7, 9-CD-B-12, 9-IR-B-9, 9-CD-B-11, 9-IR-B-15, 9-IR-C-5, 9-IR-C-7, 9-IR-C-9, 9-CD-C-3, 9-IR-C-10, 9-CD-C-8, 9-CD-B-9, 9-CD-B-10, 9-CD-C-13, 9-IR-A-9, 9-CD-C-9

The plan's own bar is that an implementer makes no impactful decision. These fall short: two contract files are edited again in later phases with no second entry; three schema details; the audit actor when no user is present; four points in adding and changing a file; the files screen; the joining dialog's starting values and states; the Trail item for a class lesson, field by field; three gaps in learner entries; a null manual mark; the details-changed email step; the media insert's columns; small choices in three more entries; where the "As built" note goes; and what "the catalog has a key" means as a test.

### F9. The order of work is not something an implementer can follow

- **Priority:** 🟡 Major
- **Raised by:** 4 findings, from stage 6 `egm-comprehension`; stage 9 `egm-codebase-details (range C)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-implementation-readiness (range C)`
- **Findings:** 9-IR-A-2, 9-IR-C-11, 9-CD-C-12, 6-CO-11

- Entry 0.1 must be deployed to staging and checked before Phase 6, but the introduction says staging follows Phase 9 and needs your go-ahead. The plan does not say what branch it lives on, who deploys it, which screen to test, or what happens if the check fails. Two uploaders of that kind exist today, in Teach's company application and in Support's profile recovery.
- Entries 0.2 to 0.6 sit in Phase 0 but are "not part of that release".
- Three places disagree on what ends Phase 7.
- Build order and release order are tangled in the introduction.

### F10. Run the cheap checks before approving the plan

- **Priority:** 🟡 Major
- **Raised by:** 1 finding, from stage 5 `egm-zoom-out`
- **Findings:** 5-ZO-10

The plan has code-level precision and nothing behind it was run. The reviewer asks for three things before approval: the uploader fix deployed and a PDF upload checked on staging; the migration generated and compared with entry 1.7; and the rules that are restated in up to five places reduced to one statement each.

## Wording and structure, after the scope is settled

None of these changes what is built. Stage 8 advises applying them as moves and cuts, not additions.

### W1. Define the people

- **Priority:** 🟡 Major
- **Raised by:** 2 findings, from stage 6 `egm-comprehension`; stage 7 `egm-style`
- **Findings:** 6-CO-1, 7-SY-9

Teacher, instructor, assigned instructor, owner, manager, staff, writer, profile, Support and Elevate are used without definition, and rules depend on the difference: the joining link's readers are described three ways. Add a short roles table with each role's capability, or link Part 2's.

### W2. Give each of the two switches one name; settle "block" and "session"

- **Priority:** 🟡 Major
- **Raised by:** 3 findings, from stage 6 `egm-comprehension`; stage 7 `egm-structural`; stage 7 `egm-style`
- **Findings:** 6-CO-4, 7-ST-7, 7-SY-10

The per-class switch has seven names and the deployment setting five. Neither is in the word list, and both are used before they are introduced. "Block" and "session" alternate. Do this after S8, which may leave one switch.

### W3. Define the words the rules lean on

- **Priority:** 🟡 Major
- **Raised by:** 3 findings, from stage 6 `egm-comprehension`
- **Findings:** 6-CO-5, 6-CO-7, 6-CO-10

Manual mark and its states, "counted as attended" against the looser meaning, held payout, the release job, the 75-day check, opting in, the withdrawal deadline and the version labels are used without definition. "Live" has three meanings and "live lesson" has none. "Open" has a second, class-level meaning that the entries call "started".

### W4. Identifiers and where the decisions sit

- **Priority:** 🟡 Major
- **Raised by:** 3 findings, from stage 6 `egm-comprehension`; stage 7 `egm-structural`
- **Findings:** 6-CO-6, 7-ST-4, 7-ST-5

S-numbers are cited in the Tensions, Goals and Non-Goals before the S table exists. "S3" is both a decision and Amazon S3; "R3" in two terms entries is another document's R3. The decision record is split between the Overview and the Technical Plan.

**Conflict:** one reviewer wants the D table moved under the Technical Plan; Stage 8 says keep it where it is and add one pointer sentence, since moving it would make the Tensions cite D-numbers before they are defined.

### W5. The headline sentence about attendance reads two ways

- **Priority:** 🟡 Major
- **Raised by:** 1 finding, from stage 6 `egm-comprehension`
- **Findings:** 6-CO-2

"Attendance decides the certificate and nothing else" can mean that nothing but attendance decides the certificate, which contradicts D3, or that attendance affects nothing but the certificate, which contradicts the venue right and Part 2's refunds. Say that what is open never depends on attendance, that only the certificate needs every block, and that Part 2's money rules still read attendance.

### W6. A record of your decisions, and trade-offs for the alternatives

- **Priority:** 🟡 Major
- **Raised by:** 3 findings, from stage 7 `egm-design`; stage 7 `egm-structural`
- **Findings:** 7-DE-5, 7-ST-1, 7-ST-11

About 30 alternatives end "Rejected by author", citing a drafting session and option letters that are not in the document. The standard asks for a linked record. Part 2 has one (`author_decisions.md`); Part 3 has none. The entries taken from the RFC give no trade-off, and the verdict wording is not uniform.

**Fix:** add an author-decisions record for Part 3 with the questions, options and dates, and link each D-number to it.

### W7. Tensions, risks, repetition and length

- **Priority:** 🟡 Major
- **Raised by:** 4 findings, from stage 7 `egm-structural`; stage 7 `egm-style`; stage 8 `egm-zoom-out`; stage 9 `egm-style (whole plan)`
- **Findings:** 7-ST-2, 7-SY-11, 9-SY-7, 8-ZO-9

19 tensions and 20 risk rows overlap with no cross-reference, and four tensions have no risk row. The same tensions are restated in three to six places. In the plan, negative rules are repeated up to six times and have already drifted.

Stage 8's warning applies: the comprehension and structure fixes would add a roles table, about twelve terms, a risk row per tension, a decisions record and a list of changed rules to a file of 62,000 words. Apply them as moves, not additions, after the scope is settled, and move dated history and the withdrawn rows out.

### W8. Open Questions do not name an owner and what waits

- **Priority:** 🟡 Major
- **Raised by:** 2 findings, from stage 7 `egm-structural`; stage 7 `egm-style`
- **Findings:** 7-ST-8, 7-SY-8

The section says each question names who can answer it and what waits. Several do neither, and D18 states as fact something nobody verified.

### W9. Layout and references

- **Priority:** 🟡 Major
- **Raised by:** 16 findings, from stage 6 `egm-comprehension`; stage 7 `egm-design`; stage 7 `egm-structural`; stage 7 `egm-style`; stage 9 `egm-codebase-details (range A)`; stage 9 `egm-implementation-readiness (range A)`; stage 9 `egm-style (whole plan)`
- **Findings:** 7-ST-6, 7-ST-9, 7-ST-10, 7-ST-13, 7-ST-14, 7-ST-15, 7-SY-13, 7-SY-14, 7-SY-15, 7-DE-15, 6-CO-12, 9-SY-10, 9-SY-11, 9-CD-A-5, 9-CD-A-10, 9-IR-A-8

Additional Resources and Future Improvements are nested under Non-Functional Requirements. Performance cites indexes the data model never names. Several references have no link or target, in the specification and in the plan. A row of the departures table argues it is not a departure. A link sits inside a code span. The phase table says "the grants" where no grant changes. Lines run past the wrap, the status cell reads "This document.", and the CUJ preface mentions names the CUJs do not contain.

## Where the reviewers disagree

| Point                                     | One view                                                                                                   | The other view                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| The session that was not held (S5)        | Add a repair: a grace period, an "exclude this block" action, or a "not held" correction (stages 5 and 7). | Remove the stored end, which creates the problem (stages 5 and 8).             |
| The certificates task (S4)                | Give it more duties and alarms (stage 7).                                                                  | Remove it, or fold it into the release program (stages 5 and 8).               |
| The venue right (S2)                      | Refine it in seven different ways (stages 5 and 7).                                                        | Move it out of Part 3 (stages 5 and 8).                                        |
| Re-dating a started block (S6)            | Store a per-block "opened at" time; or widen the refusal (stages 5 and 7).                                 | Add neither; fix "a started class stays started" in Part 2 (stage 8).          |
| The listing of past classes (S3)          | Widen it to every class with a sold seat (stage 7).                                                        | Delete it and check production once (stages 5 and 8).                          |
| An empty course (F2)                      | Completion is undefined (stage 7).                                                                         | The existing code already needs at least one lesson (stage 8). Neither ran it. |
| Where the D table sits (W4)               | Under the Technical Plan, as in Parts 1 and 2 (stage 7).                                                   | Where it is, with one pointer sentence (stage 8).                              |
| Unifying the two certificate issuers (F2) | One finish step for both kinds (stage 5).                                                                  | Not now; the claim semantics are unsettled (stage 8).                          |

## A possible order of work

1. Decide S1 to S10. S2, S3, S4 and S5 remove the most, and S2 and S3 together remove the second migration, both new terms versions and the version check.
2. Apply F1, the blocker, whatever is decided.
3. Rewrite the sections the scope decisions touch, then apply F2 to F9 to what remains.
4. Do F10: deploy the uploader fix and check a PDF upload on staging, and generate the migration.
5. Apply W1 to W9 as moves and cuts.
6. Run the review again on the changed design. This design is large enough that a second full run costs about two and a half million tokens of reviewer work; a run on the specification alone costs about a third of that.

## Traceability Matrix

Every raw finding, in report order, with the action it was merged into. Finding ids are stage, reviewer, range where there is one, and the reviewer's own number: ZO zoom-out, IC inventive catalyst, CO comprehension, DE design, ST structural, SY style, IR implementation readiness, CD codebase details.

| Finding   | Severity | Action | What the reviewer found                                                                   |
| --------- | -------- | ------ | ----------------------------------------------------------------------------------------- |
| 5-ZO-1    | Major    | S1     | No first slice: one release carries all six problems together                             |
| 5-ZO-2    | Major    | S2     | A Part 2 refund-rule change (the venue right) rides ungated inside Part 3                 |
| 5-ZO-3    | Major    | S4     | Hourly certificate task is heavy machinery for one rare case                              |
| 5-ZO-4    | Major    | S5     | Stored class end adds much state for post-end blocks that count for nothing               |
| 5-ZO-5    | Major    | S7     | Counting the whole course (D2) forces a chain of machinery and the RFC departure          |
| 5-ZO-6    | Major    | S6     | Plan-edit refusals protect an invariant the design breaks four other ways                 |
| 5-ZO-7    | Major    | S8     | Third flag CLASS_MATERIALS splits Part 3 into gated and ungated halves                    |
| 5-ZO-8    | Major    | F2     | Design builds a parallel certificate issuer and leaves the existing defects               |
| 5-ZO-9    | Major    | S3     | Listing program, backfill and version handshake serve data that does not exist            |
| 5-ZO-10   | Major    | F10    | Code-level precision with nothing run, and rules restated in up to five places            |
| 5-ZO-11   | Nit      | S10    | A meeting link gets its own table, service and guard rule                                 |
| 5-ZO-12   | Nit      | S10    | LearningService gains six extension points for one fragile subclass                       |
| 5-IC-1    | Major    | S5     | An un-held session in the stored block list bars the whole class from certificates        |
| 5-IC-2    | Major    | S2     | Venue-change email has no delivery record or retry, though term 5 promises it             |
| 5-IC-3    | Major    | S6     | Re-dating a started block is refused instead of latching that it opened                   |
| 5-IC-4    | Major    | S2     | Venue right keys on address text and ignores the stored venue pin                         |
| 5-IC-5    | Nit      | S10    | A moved seat loses lessons it had, even ones it completed                                 |
| 5-IC-6    | Nit      | S10    | Lesson-delete cascade erases plan rows with no audit record                               |
| 5-IC-7    | Nit      | S5     | Unplanned lessons open only after a page read or the task stores the end                  |
| 5-IC-8    | Nit      | F2     | Claim-then-send can silently lose the certificate email                                   |
| 5-IC-9    | Nit      | S3     | Past learners get every lesson because a per-class column was refused                     |
| 5-IC-10   | Nit      | S10    | Seat learning reuses the self-paced service by inheritance, not composition               |
| 6-CO-1    | Major    | W1     | The people and roles are never defined                                                    |
| 6-CO-2    | Major    | W5     | Headline sentence about attendance reads two ways; one contradicts the document           |
| 6-CO-3    | Major    | F1     | Chinese text sign-off stated both ways; entries dictate the old state                     |
| 6-CO-4    | Major    | W2     | Two toggles have many names, are undefined and used before introduction                   |
| 6-CO-5    | Major    | W3     | Part 1 and Part 2 terms the rules lean on are undefined                                   |
| 6-CO-6    | Major    | W4     | S-numbers cited before they are introduced; two identifiers collide                       |
| 6-CO-7    | Major    | W3     | "Live" has three meanings and "live lesson" is never defined                              |
| 6-CO-8    | Nit      | S5     | Unstated case: the session not held is the last one                                       |
| 6-CO-9    | Nit      | S5     | "Stores its end at that moment" disagrees with S20                                        |
| 6-CO-10   | Nit      | W3     | "Open" has a second class-level meaning that entries rename "started"                     |
| 6-CO-11   | Nit      | F9     | Build order and release order are tangled in the plan's introduction                      |
| 6-CO-12   | Nit      | W9     | Artefacts cited but unlinked or not yet existing; one name clash                          |
| 7-DE-1    | Major    | S5     | An un-held session bars the whole class from the certificate; the repair is weak          |
| 7-DE-2    | Major    | S2     | Old apps can still sell a seat under terms the learner did not see                        |
| 7-DE-3    | Major    | S3     | Safety rests on an unchecked claim that production has no class sales                     |
| 7-DE-4    | Major    | F2     | The certificate claims more than is verified and cannot be withdrawn                      |
| 7-DE-5    | Major    | W6     | About 30 rejections are attributed to the author with no linked record                    |
| 7-DE-6    | Major    | F2     | Completion is undefined for a course with no live lessons or not live                     |
| 7-DE-7    | Nit      | S2     | Any trimmed-text address change gives a full-refund right that cannot be undone           |
| 7-DE-8    | Nit      | S2     | The venue email is now a legal notice but has no retry or record                          |
| 7-DE-9    | Nit      | S4     | The one alarm misses per-seat failures and capped runs                                    |
| 7-DE-10   | Nit      | F2     | Email claim-then-send conflicts with retry at the next call                               |
| 7-DE-11   | Nit      | S9     | Kept-materials gate is inconsistent and allowed after a rules-breach cancellation         |
| 7-DE-12   | Nit      | S6     | S41's refusal does not cover a started first block with an empty set                      |
| 7-DE-13   | Nit      | S4     | A class-page GET does heavy work inline with no latency budget                            |
| 7-DE-14   | Nit      | F7     | Three small storage and security gaps                                                     |
| 7-DE-15   | Nit      | W9     | Four references dangle for a fresh reader                                                 |
| 7-ST-1    | Major    | W6     | RFC alternatives give no trade-off or link; author rejections lack a record               |
| 7-ST-2    | Major    | W7     | Risks are split between Tensions and the Risks table with gaps                            |
| 7-ST-3    | Major    | S3     | The second, data-rewriting migration is missing from the architecture sections            |
| 7-ST-4    | Major    | W4     | S-numbers and R48 are cited before they are defined                                       |
| 7-ST-5    | Major    | W4     | The decision record is split and its legend names an unused mark                          |
| 7-ST-6    | Major    | W9     | Additional Resources and Future Improvements are nested under Non-Functional Requirements |
| 7-ST-7    | Major    | W2     | Two toggles share drifting names and are missing from the glossary                        |
| 7-ST-8    | Major    | W8     | Open Questions breaks its own contract of owner and what waits                            |
| 7-ST-9    | Nit      | W9     | Performance cites indexes the Data model never names; tables formatted unevenly           |
| 7-ST-10   | Nit      | W9     | Three references have no link or resolvable target                                        |
| 7-ST-11   | Nit      | W6     | Verdict wording in Alternatives is not uniform                                            |
| 7-ST-12   | Nit      | F3     | Status says not yet reviewed, but an alternative cites "the review"                       |
| 7-ST-13   | Nit      | W9     | Lines over the 78-column wrap or broken mid-paragraph                                     |
| 7-ST-14   | Nit      | W9     | Part 3's Status cell reads "This document."                                               |
| 7-ST-15   | Nit      | W9     | CUJ preface mentions code-font names that the CUJs do not contain                         |
| 7-SY-1    | Major    | F3     | "One stated change" to Parts 1 and 2 undercounts the changes                              |
| 7-SY-2    | Major    | S3     | Migration count and the "only adds" claim contradict each other                           |
| 7-SY-3    | Major    | S2     | The legal gate is stated three incompatible ways                                          |
| 7-SY-4    | Major    | S4     | "Within the hour" for the certificate is unconditional but not guaranteed                 |
| 7-SY-5    | Major    | F3     | "No new personal data is collected" is not true                                           |
| 7-SY-6    | Major    | F3     | The performance bullet makes unsourced and unresolvable claims                            |
| 7-SY-7    | Major    | S2     | "Cosmetic" minimises real effects on old apps                                             |
| 7-SY-8    | Major    | W8     | Open Questions entries lack owner and blocked item; D18 states an unverified fact         |
| 7-SY-9    | Major    | W1     | The acting person is named five ways with no definition                                   |
| 7-SY-10   | Major    | W2     | Two controls have drifting names; "block" and "session" alternate                         |
| 7-SY-11   | Major    | W7     | The same tensions are restated in three to six places                                     |
| 7-SY-12   | Major    | F3     | Provenance claims do not match the document                                               |
| 7-SY-13   | Nit      | W9     | Eight references do not resolve inside the specification                                  |
| 7-SY-14   | Nit      | W9     | A departures-table row argues it is not a departure                                       |
| 7-SY-15   | Nit      | W9     | Subjective, colloquial or ambiguous phrases and uneven wrapping                           |
| 8-ZO-1    | Major    | S2     | Seven proposed extensions to the venue right are new scope for Part 3                     |
| 8-ZO-2    | Major    | S5     | Proposed repairs patch a defect that the stored block list itself creates                 |
| 8-ZO-3    | Major    | S4     | Reports would grow the hourly task with four conflicting additions                        |
| 8-ZO-4    | Major    | S3     | Step 0 production check is right; its companion code handles a ruled-out case             |
| 8-ZO-5    | Major    | S9     | The keep-materials switch and S25 are never weighed as a droppable slice                  |
| 8-ZO-6    | Major    | F2     | Three certificate recommendations differ in cost; some are already met                    |
| 8-ZO-7    | Major    | S6     | Three proposals pull S41 three ways; the gap is a Part 2 defect                           |
| 8-ZO-8    | Major    | S8     | Five earlier findings all come from the gated and ungated split                           |
| 8-ZO-9    | Major    | W7     | Comprehension and structural fixes add text to a 62,000-word file                         |
| 8-ZO-10   | Nit      | F2     | Unifying the finish step now would carry unsettled claim semantics                        |
| 8-ZO-11   | Nit      | S10    | Eight entries change shared storage code to serve the development driver                  |
| 8-ZO-12   | Nit      | S10    | Byte checks sit in the class service; five other additions lack a bottleneck              |
| 9-IR-A-1  | Major    | F1     | Entries say the Chinese text is not signed off, but the rule says it is                   |
| 9-IR-A-2  | Major    | F9     | The staging check for entry 0.1 is a gate the implementer cannot pass                     |
| 9-IR-A-3  | Major    | F5     | Test fixture and the claim of independent cases cannot both hold                          |
| 9-IR-A-4  | Nit      | F6     | The event builders of attendance.test.ts cannot be imported                               |
| 9-IR-A-5  | Nit      | F8     | Two contract files are edited again later but have no second entry                        |
| 9-IR-A-6  | Nit      | F6     | The circular-initialiser fallback leaves the outcome open                                 |
| 9-IR-A-7  | Nit      | F8     | Three small schema details are left to the implementer                                    |
| 9-IR-A-8  | Nit      | W9     | Wording on migrations and grants does not match what is built                             |
| 9-IR-A-9  | Nit      | F8     | Location of the "As built" note is not named                                              |
| 9-IR-B-1  | Major    | F4     | Twelve new Teach error codes have no message string                                       |
| 9-IR-B-2  | Major    | S5     | Refusal order and rollback of the stored end are not written down                         |
| 9-IR-B-3  | Major    | F5     | No test harness exists for /api/files backed by LocalDiskStorage                          |
| 9-IR-B-4  | Major    | S3     | Four gaps in the one hand-written migration                                               |
| 9-IR-B-5  | Nit      | S4     | Candidate selection leaves three choices open                                             |
| 9-IR-B-6  | Nit      | F2     | Inputs of finish(row) beyond the certificate row are not named                            |
| 9-IR-B-7  | Nit      | F8     | Actor for audit and event is undefined when no user is present                            |
| 9-IR-B-8  | Nit      | F2     | How step 8 gets the updated completedAt is not said                                       |
| 9-IR-B-9  | Nit      | F8     | Four small points in addFile and updateFile are unstated                                  |
| 9-IR-B-10 | Nit      | F6     | Three row types used in signatures are not exported anywhere                              |
| 9-IR-B-11 | Nit      | F2     | The class line on the certificate lacks font, colour and truncation rule                  |
| 9-IR-B-12 | Nit      | F6     | Reference to path-id checks in routes/learning.ts points at nothing                       |
| 9-IR-B-13 | Nit      | S2     | Three lists of what lands in the one terms commit disagree                                |
| 9-IR-B-14 | Nit      | F5     | No test shows the move email carries the materials sentence                               |
| 9-IR-B-15 | Nit      | F8     | COURSE_GRAPH needs as const; changedSeats has an unused venue flag                        |
| 9-IR-C-1  | Major    | F7     | Touching a file discards a teacher's unsaved lesson assignments                           |
| 9-IR-C-2  | Major    | F5     | Verification step 12 cannot be carried out as written                                     |
| 9-IR-C-3  | Major    | F5     | Several Phase 6 Teach behaviours have neither a test nor a walkthrough step               |
| 9-IR-C-4  | Nit      | F5     | The local walkthrough does not say how time passes                                        |
| 9-IR-C-5  | Nit      | F8     | Four small choices in the files UI are left open                                          |
| 9-IR-C-6  | Nit      | F7     | usePlan is described as a conditional hook call                                           |
| 9-IR-C-7  | Nit      | F8     | The joining dialog's starting values, buttons and loading states are unstated             |
| 9-IR-C-8  | Nit      | F1     | Entries prescribe a "needs sign-off" comment that the rule contradicts                    |
| 9-IR-C-9  | Nit      | F8     | Trail item fields for a class lesson are not listed                                       |
| 9-IR-C-10 | Nit      | F8     | Three small gaps in learner entries 7.16, 7.27 and 7.28                                   |
| 9-IR-C-11 | Nit      | F9     | Three places disagree on what ends Phase 7                                                |
| 9-IR-C-12 | Nit      | F3     | One stale statement and one conflicting lawyer gate                                       |
| 9-CD-A-1  | Blocker  | F1     | Plan says the Chinese text is not signed off; the repository says it is                   |
| 9-CD-A-2  | Major    | F5     | The class-materials test cases cannot be built from the described fixture                 |
| 9-CD-A-3  | Major    | F8     | Two contract files are edited in later phases without their own entries                   |
| 9-CD-A-4  | Nit      | F6     | The pollUntilReady fallback branch is unreachable and the entry has no automated test     |
| 9-CD-A-5  | Nit      | W9     | The Version line's Markdown link sits inside a code span                                  |
| 9-CD-A-6  | Nit      | S2     | Terms documents and code disagree on the version through Phases 1 and 2                   |
| 9-CD-A-7  | Nit      | F6     | venue_address_missing is presented as new but already exists in another role              |
| 9-CD-A-8  | Nit      | F6     | Anchor "after the 'Selling a class' keys" does not exist in apiError.en.ts                |
| 9-CD-A-9  | Nit      | F6     | The circular-initialiser fallback is unnecessary and incomplete                           |
| 9-CD-A-10 | Nit      | W9     | Phase table says "the migration and the grants" but no grants change                      |
| 9-CD-B-1  | Major    | F4     | New Teach error codes have no message text, though Teach displays it                      |
| 9-CD-B-2  | Major    | F2     | Class certificate PDF is rendered without fallback fonts; inputs not named                |
| 9-CD-B-3  | Major    | S3     | Hand-written migration lacks the statement separator, a listed file and a test            |
| 9-CD-B-4  | Major    | F7     | The PDF byte check is under-specified against the storage interface                       |
| 9-CD-B-5  | Major    | F2     | Certificate route behaviour when finish throws is undecided                               |
| 9-CD-B-6  | Nit      | F2     | Certificate check needs a completion time the entry does not say how to get               |
| 9-CD-B-7  | Nit      | F5     | No test harness for the local storage driver is described                                 |
| 9-CD-B-8  | Nit      | F6     | Entry cites a path-id check in routes/learning.ts that does not exist                     |
| 9-CD-B-9  | Nit      | F8     | Two small gaps in the details-changed email step                                          |
| 9-CD-B-10 | Nit      | F8     | The media insert's column list is incomplete                                              |
| 9-CD-B-11 | Nit      | F8     | Three updateFile behaviours are unstated                                                  |
| 9-CD-B-12 | Nit      | F8     | Audit actor is undefined when the certificates task records completion                    |
| 9-CD-B-13 | Nit      | F2     | The certificate's class line drawing is not fully fixed                                   |
| 9-CD-C-1  | Major    | F1     | Sign-off state of the Chinese text contradicts the code and the plan's rule               |
| 9-CD-C-2  | Major    | F6     | SortableList.onReorder gives the whole order, not the moved file                          |
| 9-CD-C-3  | Major    | F8     | The Trail item for a class lesson is not specified                                        |
| 9-CD-C-4  | Major    | F5     | Several Phase 6 behaviours have neither a test nor a walkthrough step                     |
| 9-CD-C-5  | Nit      | F5     | Two test gaps in the Teach helper tests                                                   |
| 9-CD-C-6  | Nit      | F5     | The cited model test does not show the technique needed                                   |
| 9-CD-C-7  | Nit      | F6     | CheckInForm has no router, but the entry calls router.replace there                       |
| 9-CD-C-8  | Nit      | F8     | Null manualMark is not handled and the component name collides with a core type           |
| 9-CD-C-9  | Nit      | F8     | "The catalog has apiError.<code>.<reason>" is not a defined test                          |
| 9-CD-C-10 | Nit      | F3     | Claim that the design file is untracked is false                                          |
| 9-CD-C-11 | Nit      | S4     | Alarm state right after the schedule is enabled is not stated                             |
| 9-CD-C-12 | Nit      | F9     | Phase 7 introduction and phase table disagree on the closing checks                       |
| 9-CD-C-13 | Nit      | F8     | Small unstated choices in entries 8.11, 6.9 and 6.3                                       |
| 9-SY-1    | Blocker  | F1     | Plan says Chinese text is both signed off and not signed off                              |
| 9-SY-2    | Major    | S2     | "The terms group" has three memberships and two shipping units                            |
| 9-SY-3    | Major    | S4     | "Shares nothing with the release job" is contradicted by the plan's own entries           |
| 9-SY-4    | Major    | F3     | Outcomes are stated as observed fact although nothing was run                             |
| 9-SY-5    | Major    | S3     | One production fact about `2026-12` acceptance carries three confidence levels            |
| 9-SY-6    | Major    | F3     | Verification Plan says "proves" where tests and walkthroughs only check                   |
| 9-SY-7    | Major    | W7     | Statements are repeated across the plan and have already drifted                          |
| 9-SY-8    | Nit      | F3     | Counts and lists do not match                                                             |
| 9-SY-9    | Nit      | F3     | Vague or unverifiable reasons                                                             |
| 9-SY-10   | Nit      | W9     | References a new reader cannot resolve                                                    |
| 9-SY-11   | Nit      | W9     | Wording and layout patterns are inconsistent                                              |
