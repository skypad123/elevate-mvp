# Stage 5: Initial Zoom Out Review

**Target:** `docs/designs/scheduled-classes-materials.md` (full file, lines 1 to 7275)

## Reviewer Status

| Reviewer                 | Status    |
| ------------------------ | --------- |
| `egm-zoom-out`           | completed |
| `egm-inventive-catalyst` | completed |

## Report of `egm-zoom-out`

ZOOM OUT REVIEW (Mode: REVIEW)
Target: docs/designs/scheduled-classes-materials.md
Standard: egm:resources/document_standards/zoom-out-standard.md (read in full)

VERDICT
Context sufficiency passes: the objective and the reason for it are clear (Overview, The Problem, Goals). There are no Blockers. There are 10 Major findings and 2 Nits. The design does solve the root problem ("a seat has no content"), but not in the simplest way. Several author decisions each pull in storage, refusal rules and infrastructure, and the document's own text shows that much of it serves data that does not exist in production. Findings 3, 4, 5 and 6 reopen decisions marked "Author" (D16, D12, D2/D7, and the S3/S40/S41 rules that follow from D4); they are raised so that the cost is weighed on the record.

---

1. Severity: Major
   Affected scope: whole document; plan table at lines 1344-1361; Components at 516-560; "Settings and switches" at 961-985.
   Discrepancy: There is no first slice. One release carries 3 tables, 11 columns, 6 new API services, 15 routes, 2 new programs, a new scheduled task with its own task definition, schedule, role and alarm, 2 new terms versions, 2 migrations, 15 error codes and 192 file entries. The Problem section names six separate problems and the plan answers all six together.
   Rationale: By the document's own account (D18, lines 322-329 and 332-335), class sales are not on in production and no real seat exists. Nothing forces these to ship as one unit. Part 2's zoom-out review raised the same point ("No first slice and no order of what to drop").
   Recommendation: Split it and state the order of what to drop.

- 3a, the root problem: the plan, `classAccess`, lessons and quizzes through a seat, the class page, progress.
- 3b: the class certificate (issued on a write or a visit), and class files.
- 3c: joining details and the details-changed email.
- A separate Part 2 amendment: the venue right and the terms (finding 2).
- Deferred until a real class exists: the scheduled task, the D8 listing program, the backfill rules.

2. Severity: Major
   Affected scope: D15, S12, S17, S21, S31, D18 (lines 76, 79, 145-151, 319-329, 467, 472, 486); "Moves and venue changes" 851-867; entries 0.2-0.6, 3.4-3.9, 3.36; R2, R47-R49; rollback at 979-985.
   Discrepancy: A refund-rule change to Part 2 rides inside Part 3, ungated. The venue right changes refund term 5 and held-payout term 17. It forces two new terms versions, two file renames, a compiled-in version handshake for old apps (S31/R49) and a hand-written data migration (3.36). The migration rewrites recorded acceptances from `2026-12` to `2027-01` and carries a manual "must not ship if class sales are on in production" condition. It cannot be rolled back with the setting; rollback "needs Support to honour it by hand".
   Rationale: This is not the root problem. The Problem section asks only that a changed venue be emailed ("Some changes reach nobody"). The right itself is self-described as exposing "the class's money to full refunds" for a corrected typo. Both terms files are "Draft. Not read by a lawyer. Not in force" (docs/terms/README.md, lines 12-13) and no production profile has accepted them. The versioning ceremony and the migration therefore protect a record of test data only. A migration that edits "which version a person saw" is the pattern the README's version rule exists to prevent.
   Recommendation: Ship the venue and instructor email in Part 3 (D15 option A). Move the right to its own small Part 2 amendment with the legal review. If it stays, amend the draft `2026-12` text in place while nothing is in force, or bump the version without rewriting rows, and drop entry 3.36.

3. Severity: Major
   Affected scope: D16, S22, S29, R18, R19, R24, R25 (lines 77, 477, 484, 788-796); entries 5.6 (`run`), 5.9, 5.11-5.13, 5.17, all of Phase 8 (6339-6588), 9.7, 9.8.
   Discrepancy: About 17 entries build an hourly program with its own ECS task definition, EventBridge schedule, IAM role, alarm, deploy-workflow block, runbook, dev route, 200-seat cap, random ordering "so the cap does not starve the same seats", and an 8-day look-back.
   Rationale: The task serves one case: a learner who finished every lesson before the class ended or a mark settled, and never opens the class page again. Every other learner is issued the certificate by the write path (R23) or by a class page read. The risks table says "A visit to the class page issues it in any case". The cap and anti-starvation logic are premature at "tens of learners" and zero production seats. The same three writes (store the end, record completion, issue) are each also done lazily inside GET handlers. Entry 4.11 `page` can store an end, mark completion, render a PDF and send an email on a read. So two mechanisms cover each transition.
   D16 option A was rejected because "a fault in its isolation would delay money". The release job already isolates each step: "A step that throws is recorded in the run's `error`, and the later steps still run" (apps/api/src/services/release.service.ts, lines 120-122 and 166-178).
   Recommendation: Take option C now (no scheduled issuing) and add a task when a real class shows the gap. Otherwise call `ClassCertificatesService.run` from apps/api/src/release.ts after `ReleaseService.run` has returned, released its lock and written `release_run_finished`. That adds no task definition, schedule, role, alarm or deploy step, and it runs after that run's money steps have finished. In either case pick one driver for the three writes, not both.

4. Severity: Major
   Affected scope: D12, S20, S24, R5, R11, R31 (lines 73, 117-126, 138-140, 475, 479, 682-705); entry 3.17 `settleEnd`; ADR item 10 (6674-6681); risk row "A class has two ends" (1235).
   Discrepancy: The stored end adds `ended_at`, `ended_block_ids`, `settleEnd` with four call sites (one a GET, two ungated), a `class.end_stored` audit action, the `block_stored` refusal, `ClassBlockView.stored`, a Teach note and the R31 backfill. The document admits the result: "A class can therefore have two ends".
   Rationale: The storage exists so that a block can still be added after a class has ended (D12 option B). In this design such a block "counts for nothing", and "a make-up session that counts" is a Non-Goal. Its one real effect is a listed risk: it moves the profile's payout date. The rejected option A ("Refuse every block change once the last block has ended. No storage and no second meaning of 'ended'") gives the same learner outcome. "Ended" is then the last block's end against the clock, and the block list is the live one. The design already adds ungated refusals to Part 1's block edit (S24, S41), so option A adds no new kind of change.
   Recommendation: Reopen D12 with the cost of option B stated in entries and columns. Take option A unless a use for a post-end block is named.

5. Severity: Major
   Affected scope: D2, D7, D8, D11, S25 (lines 63, 68-69, 86-90, 167-171, 480); "Where this design departs from the RFC" rows 3-4 (507-508); rule 4 and rule 5 of "The rule for open".
   Discrepancy: One decision forces a chain of machinery and the main departure from the RFC. D2 counts the whole course and D3 needs every lesson, so unplanned lessons must open at some point. D7 opens them to everyone at the end. That makes the end an input to access (finding 4). It adds `cancelled_lesson_ids` with rule 5 (S25). It makes every already-ended class open its whole course at once (D8), which raises an open legal question. It leaves the RFC's "A class purchase never opens the self-paced course" true "in form" only.
   Rationale: This is a root-problem and project-alignment concern. The plan stops being what the teacher shares and becomes only a release timetable. The simpler model is D2 option A: a class covers its plan. Progress and the certificate count planned lessons, and nothing outside the plan opens through a seat. That removes D7, S25, the end as an access input, the D8 retroactive gain and its legal question, the D11 "lesson goes live later" cases, and two rows of the RFC departures table. The author's objection, that the total depends on the teacher's plan, is arguably what a class is.
   Recommendation: Put this chain to the author as one choice, with what D2 option A deletes listed beside it.

6. Severity: Major
   Affected scope: S3, S40, S41 (lines 458, 495-496, 131-137); entry 3.15 `setLessons` and `updateFile`; entry 3.17 step 4; error codes `plan_set_started`, `plan_class_ended`, `block_set_open`; `started` and `acceptsLessons` on `ClassPlanView`.
   Discrepancy: Three refusal rules, three error codes and two view fields enforce "what is open stays open" against the teacher's own plan edits. The same document lets open content close by four other paths: removing a file "at any time" (S4), deleting a lesson from the course "with no warning" (D10), a move (D14), and content moved to another lesson.
   Rationale: The invariant is not held, so the rules protect it only partly. Their cost is real: a teacher cannot undo a mis-assigned lesson, and must shuffle materials before re-dating a block. D4 as decided is "no end date", not "a teacher cannot change the plan". S41's second reason ("a first block moved later would put the class back on sale") is a Part 2 concern that does not depend on whether the set holds a file.
   Recommendation: Keep S5, which the foreign key needs. Drop the S3 and S40 move refusals and rely on the `class.plan_changed` audit row. Handle the back-on-sale case in Part 2's terms if it matters.

7. Severity: Major
   Affected scope: S12, R4, R16, R26, R28, R37 (lines 467, 961-975); the 13-row gating table at 2890-2907; the "Setting:" paragraph in most Phase 3-5 entries; `class-materials-setting.test.ts` (3.35, 4.20); alternative at 1173-1175.
   Discrepancy: A third flag, `CLASS_MATERIALS`, splits Part 3 into gated and ungated halves. Routes, two emails and two fields are gated. The venue right, terms, `settleEnd`, three refusals, two clears and `cancelled_lesson_ids` are not. Two sentences are chosen by the flag, and every other reworded sentence must be "true whether the setting is on or off". Teach infers the flag from `plan === null`.
   Rationale: The reason given for rejecting the existing setting is "Part 3 would go live at deploy, before the Chinese text is signed off". That reason is stale: the text was signed off on 2026-11-27 (lines 339-341, 1382-1386). In production `CLASS_SALES` is off and no seat exists, so the new flag guards nothing there today. Most of the matrix exists only because ungated Part 2 changes share the release (finding 2).
   Recommendation: After moving the venue right out, gate Part 3 whole behind one switch with no "runs whatever the setting says" list. Or drop the flag and ride `CLASSES`/`CLASS_SALES`. Restate the rejection with a reason that still holds if the flag stays.

8. Severity: Major
   Affected scope: "Progress, completion and the certificate" 773-805; alternative at 1069-1072; entries 5.1 and 5.6; `emailed_at` column (603).
   Discrepancy: The design names two defects in the existing issuer and builds a parallel one, leaving the defects in place. I confirmed both in apps/api/src/services/certificates.service.ts: `issueForEnrollment` stores the PDF before the insert (lines 62-74) and sends the email whether or not its insert won (lines 88-123). `ClassCertificatesService.tryIssue` and `finish` do insert-then-finish with an `emailed_at` claim, for class certificates only. `emailed_at` is added to the shared table but only one path uses it.
   The same pattern appears in entry 5.6: "`classCertificatesRunLock(db)`, a copy of `advisoryRunLock` with this key and its own `WeakSet`", with `release.service.ts` "not edited". That function is about 55 lines with two driver branches (apps/api/src/services/release.service.ts, lines 45-111). It is copied to avoid adding a key parameter.
   Rationale: This is a workaround where a structural fix is cheaper, and it leaves two issue pipelines to keep in step. Sharing a function does not share run-time state, so "sharing nothing with the release job" does not require the copy.
   Recommendation: Use one finish step (PDF if missing, claim then send the email) for both certificate kinds, with only the eligibility test differing. Give `advisoryRunLock` a key parameter. If finding 3 is taken, the lock copy goes away.

9. Severity: Major
   Affected scope: D8, S39, R46, R31, S31, R49 (lines 69, 480, 486, 494, 976-978); entries 5.10-5.12 (`list-past-classes.ts`); the R31 branch in `settleEnd`; rollout step 5.
   Discrepancy: Several pieces serve data that does not exist where it matters. A new program in the API image lists ended and cancelled classes "so the profiles can be told what their past learners gain". A backfill rule covers "a class cancelled before this release". A version handshake covers an installed app carrying old terms sentences.
   Rationale: The document says twice that production has no such data: "none accepted the old one in production" (D18) and "If no seat is sold to a real learner before Part 3 goes on, the question does not arise" (lines 334-335). On staging and development the rows are test data, which entry 3.36 itself treats as freely rewritable. This is YAGNI: code, a build entry, a Dockerfile comment and a runbook step for a one-time read with no real subject.
   Recommendation: Replace the program and R31 with one rollout precondition: Part 3 goes on in production before class sales do. If that cannot be promised, state it as the trigger for building them.

10. Severity: Major
    Affected scope: lines 1330-7275 as a whole; "How this plan was made" 1335-1342; Verification Plan 7157; the three registers D1-D18, S1-S41, R1-R49.
    Discrepancy: The plan has code-level precision and nothing in it was run. Examples: a PDF line drawn "at `afterTitle - 60`" with the issue date moved "to `afterTitle - 84`" (5.2); a literal lock key (5.6); "after `./categories` and before `./class-code`" (2.5); "Run `terraform fmt` so the `=` signs align" (8.2). The plan states "Nothing was run: no migration was generated, and no typecheck, test, lint or Terraform validation". The one known unknown that gates Phase 6, a PDF upload becoming ready on S3, is still open.
    The same rules are restated in up to five places: the spec prose, the S table, the R list, the entries and ADR 014's 21 items (9.2). Seven R rows repeat S rows (R20/S32, R40/S38, R32/S33, R34/S36, R30/S37, R22/S35, R46/S39). Five withdrawn rows are kept. Drift has already started:

- Entries 0.4 and 5.4 prescribe "Not signed off by the author" and "First draft", against the sign-off at 339-341. The plan patches this with an override rule (1382-1386) and does not correct the entries.
- Entry 9.1 says the file "is untracked until the author asks for a commit", though it is committed (4c50c7a).
  Rationale: Per-file entries are the convention of Parts 1 and 2, so the form is not the finding. The findings are precision ahead of verification, in a plan about twice the length of Part 2's for a lower-risk feature, and one fact with several homes.
  Recommendation: Before approval, run the cheap checks the plan defers: the staging upload after 0.1, `db:generate`, and the `--custom` migration command. Merge the R list into the S table, delete the withdrawn rows, and correct the entries the override rule patches. Trim entries to interface, behaviour and tests where position-level detail is not load-bearing.

11. Severity: Nit
    Affected scope: `class_joining_details` (590-593); "Joining details and change emails" 871-876; route table 904; entry 3.16; alternative at 1170-1172.
    Discrepancy: A meeting link gets its own table, a sole-accessor service, a source-guard rule, a route that passes `class.read` and is then refused in the service, a dedicated marker in `role-routes.test.ts`, and tests that search audit rows and emails.
    Rationale: The concern is real: the link should stay out of the catalog and Support views. But the views are built by explicit mappers, so two nullable columns left out of `ClassDetail` and the catalog view would meet it with one table and one service fewer.
    Recommendation: Weigh the column option against the mapper pattern actually in use. Give the read route a capability that matches who may read it, so the service does not carry a second authorisation step.

12. Severity: Nit
    Affected scope: "Learning through a seat" 726-732; entries 4.8, 4.11, 5.7; "Completion" 767-769.
    Discrepancy: `LearningService` gains six extension points for one subclass: four members made `protected`, `prerequisitesOf`, `closedLessonIds`, `lessonViews`, `gate` and `eventProperties`. The subclass narrows with `as SeatGraph`, overrides `recomputeCompletion` without calling `super`, and has its `onCompleted` assigned from the route file (5.7). The spec says "One function tests whether every live lesson is complete", but the plan runs that test in three places (`recomputeCompletion`, `page` step 5, `recordCompletion`).
    Rationale: Reusing the self-paced service is the right instinct and keeps one content path. The shape is fragile for a base class that must run "the same statements as today".
    Recommendation: Pass the three seat-specific inputs (prerequisites, closed ids, gate) as one small policy object into the existing methods, or record why inheritance was preferred. Make the completion test one method with three callers.

---

COVERAGE
Read in full:

- The persona file and the Zoom-Out Standard.
- The target, lines 1-1329 (the feature specification).
- The plan introduction and shared definitions A-F (1330-1719).
- Phase 0, all entries.
- Phase 1: opening and entry 1.1.
- Phase 2: opening and entries 2.1-2.5.
- Phase 3: opening, the gating table, and entries 3.1-3.4, 3.15, 3.17-3.19, 3.36.
- Phase 4: opening and entries 4.1-4.12.
- Phase 5: opening and entries 5.1-5.15.
- Phase 6: opening and entries 6.1-6.2.
- Phase 7: opening and entry 7.1.
- Phase 8: all entries.
- Phase 9: opening and entries 9.1-9.2.
- The Verification Plan.
- Every entry heading, for scope.

Code and context read for verification:

- `apps/api/src/services/certificates.service.ts` (whole file)
- `apps/api/src/services/release.service.ts` (lines 1-235)
- `apps/api/src/release.ts`
- `docs/terms/README.md`
- `docs/designs/scheduled-classes-brief.md` (Goals and Non-Goals, open decisions, order of delivery)
- the section outline of `docs/designs/scheduled-classes-selling.md`
- the first 60 lines of the Part 2 zoom-out report
- searches for `getProfileAsset`, the `document` media kind, and the `CLASSES` and `CLASS_SALES` settings in `infra`

Not read:

- The remaining entries of Phases 1, 2, 3 (3.5-3.14, 3.16, 3.20-3.35), 4 (4.13-4.21), 5 (5.16-5.19), 6 (6.3-6.14), 7 (7.2-7.47) and 9 (9.3-9.12).
- `scheduled-classes-attendance.md`, ADR 010, ADR 012, ADR 013, and the two terms files themselves.

Not verified:

- That production has no class seats. This rests on the document's own statements (D18, lines 322-335) and the `class_sales` default of `false` in Terraform, not on any deployed state.

## Report of `egm-inventive-catalyst`

INVENTIVE CATALYST - Mode: REVIEW (Step 5, Initial Strategic Review)
Target: docs/designs/scheduled-classes-materials.md

Step 0, contradiction existence: genuine contradictions exist. The core is balanced: "open" as a pure function of plan and clock, the separate seat routes, and D16's separate task are sound, and I raise nothing against D1 to D4, D7, D9, D13 or D16. The ten findings below are places where a cost is accepted as unavoidable although a pattern the design already uses elsewhere would remove it. All are advisory; none is a Blocker. Several touch Author decisions (D6, D10, D12, D14, D15), so they need the author, not a redraft.

---

1. Severity: Major
   Affected Scope: D12 / S24 / R43, the stored block list (lines 117-126, 479, 599, 1146-1150, 1221, 1526-1532, 3379-3384)
   False Compromise: Certificate integrity (a stored block cannot be re-dated or removed) is bought with irreparability. An un-held session still in the schedule when the last block ends bars the whole class from the certificate, and "only a new class repairs" it.

- The window closes at the last block's end, when the first learner page read or the hourly task stores the end. The only defence is a passive warning on a Teach page.
- The one lever left is a manual mark for every learner in the un-held block. That records attendance that did not happen, in the same record Part 2 reads for money.
- The only alternative weighed was inferring "not held" from no attendance, rejected for the class-of-one case. An explicit act was not weighed.
  Proposed Resolution: Segmentation plus Blessing in Disguise. Split "the block existed at the end" from "the block counts for the certificate". Keep `ended_block_ids` immutable, and add an append-only, audited "this session was not held" correction by a manager on a stored block that has no check-in and no mark. `classCertificateEarned` skips a voided block for everyone. S24's two reasons still hold: nothing is re-dated or removed.
  Secondary Liabilities:
- A new write path, audit action and input to the pure function.
- A teacher can void a held session that nobody checked in to; the class-of-one case becomes an audited human claim, not an inference.
- The footer "attendance at every session" (S32) becomes "every session held", so the certificate snapshot should carry the count.
- A voided block still opened its set and still counts in Part 2's live schedule for money, adding a third meaning beside the "two ends".
- It narrows the non-goal "a make-up session that counts" without delivering it.

2. Severity: Major
   Affected Scope: D6, `ClassNoticesService.detailsChanged` (lines 96-99, 881-886, 1102-1107, 1227, 3174-3182) against the certificate email (780-784, 4602-4613) and term 5 (1672-1675)
   False Compromise: "A record that a learner was told, with retries" is deferred because it "adds a table, a job step". That cost was weighed before D16 existed.

- This design builds exactly that machinery for the lower-stakes certificate email: a claim column, finish-on-next-call, and an hourly reconciling task.
- The venue email now carries a contractual promise ("we email you", term 5) and a refund right.
- The audit row with `seats: n` is written before any send, so it records intended recipients, not delivered ones.
- S12 argues that "a term must state a rule the product enforces"; the email half of term 5 is not enforced.
  Proposed Resolution: Intermediary (a transactional outbox) plus Self-Service. Write one notice row per seat in the edit's transaction (enrollment, fields changed, claimed/sent instants). Send after the commit as now, and let the existing hourly task sweep unsent rows. The later in-app notice then reads this table instead of adding one.
  Secondary Liabilities:
- A table tying a learner to a change, which must snapshot the old and new address.
- A retry may arrive up to an hour late, and a claim-then-send crash gives a duplicate or a loss.
- The certificates task becomes a general notifier, so a mail outage eats its cap and blurs its one alarm.
- The schema is fixed before the in-app notice part is designed.

3. Severity: Major
   Affected Scope: S41 / `block_set_open`, "A block that has started keeps its time" (lines 131-134, 496, 707-713, 3387-3392) against "Storing the end" (682-695)
   False Compromise: Because "open" is read from a block's current start, re-dating a started block would close its set. The design refuses the edit and makes the teacher move the materials permanently into another open set (S3 forbids moving them back). Stored state is rejected wholesale at 1166-1169, yet the design latches the class end (`ended_at`, lazily, single writer) for the same reason. The principle is applied to the end and not to the start.
   Proposed Resolution: Preliminary Action, the pattern `settleEnd` already follows. Add a per-block "opened" instant, written once under the class lock by `update()` before it applies a re-date. `classAccess` reads `opened_at set OR now >= startsAt`, and rule 5 for a cancelled class reads the same. S41, its error code and the "move the materials first" instruction go; D4 holds through a re-date; an un-held session can be re-run with its materials in place.
   Secondary Liabilities:

- One more stored fact with a set-once invariant to guard; it is per block, not per learner and lesson.
- The class page must word a set that is open under a session dated in the future.
- It does not answer S41's other rationale, "a first block moved later would put the class back on sale". S41 guards that only when the set holds something, so it needs its own rule either way.

4. Severity: Major
   Affected Scope: D15 / S21, the venue right (lines 145-151, 476, 1111-1114, 1226, 3368-3371)
   False Compromise: "The system cannot tell a corrected typo from a move across the island", so any text edit exposes the class's money. The choice was framed as system-cannot versus teacher-may-lie.

- The design keys the right on the weaker signal and ignores the stronger one. Part 1 stores `venue_lat`, `venue_lng` and `venue_radius_m`, the geometry check-in already trusts.
- Under S21 a moved pin gives no right and sends no email (`venueChanges` reads only the text).
- So a comma fix triggers refunds, and a pin moved 10 km with unchanged text tells nobody.
  Proposed Resolution: Dynamics. When the class has a pin before and after, the right follows the pin's displacement beyond the stored radius, and a text-only edit sends the email with no right. With no pin, fall back to today's any-text-change rule. A pin move beyond the radius also sends the details-changed email.
  Secondary Liabilities:
- Two rules to state in term 5 and term 17, and a threshold for a lawyer to read.
- The pin is optional and set from an instructor's device with its own accuracy error.
- A teacher can change the text to a different place and leave the pin, so the email must still show both addresses.
- More test cases, and it reopens the Non-Goal at line 312.

5. Severity: Nit
   Affected Scope: D14, a moved seat (lines 75, 141-144, 844-850, 1156-1159, 4154-4155)
   False Compromise: Keeping what the learner had is rejected because it "needs a record of every move, and the class page would show parts of two plans". So D4 ("what has opened stays open") is broken by the teacher's act, and entry 4.11 refuses even a completed lesson that is closed in the new class.
   Proposed Resolution: Self-Service from existing rows. The seat's own progress already moves with it (S26) and already records what the learner consumed. Treat a lesson the seat has completed as open through the seat. No move table is needed and the class page still shows one plan.
   Secondary Liabilities:

- Progress becomes an input to "open", today plan and clock only, or the exception sits in `assertOpen` and two places decide.
- One learner can re-read a lesson before the new class's block starts, against S1 for that learner.
- A set shows mixed states. The old class's files still close.
- It amends an Author decision.

6. Severity: Nit
   Affected Scope: D10, the lesson-delete cascade (lines 163-166, 579, 656, 809-812, 1134-1139, 1225, 2123)
   False Compromise: "No database link from a plan to a lesson" was rejected because "every reader must skip dead rows". Rule 7 already makes every reader skip a plan row whose lesson is not live, so that cost is paid. The cascade is also a second writer of `class_plan_lessons` that bypasses `ClassPlanService` and its audit row. After a deletion nothing records what a running or cancelled class's plan held, which matters for D5's "what had been shared".
   Proposed Resolution: Beforehand Cushioning. Keep the plan row as a tombstone (no cascade, plus a title snapshot taken at plan save), so Teach shows "this lesson was deleted from the course" in the set. Or keep the cascade and have the three deletion paths write one `class.plan_changed` audit row per affected class.
   Secondary Liabilities:

- Tombstone: orphan rows, a title that goes stale on rename, and a schema-guard rule to restate.
- Audit: a read and a write inside the course editor's transaction, which D10 set out to avoid.

7. Severity: Nit
   Affected Scope: S20 / rule 4, D7 gated on a stored end (lines 475, 647-648, 682-695, 1244-1245, 4189)
   False Compromise: The lessons outside the plan open only once `ended_at` is stored, and it is stored by a learner's GET of the class page or by the hourly task. Access therefore depends on which request arrived first; the plan concedes "the app reads the class page first". A lesson link or the certificate route used first answers `class_not_ended` for up to an hour, and a write sits on a read path. Only the certificate needs the stored end, to freeze the block list.
   Proposed Resolution: Segmentation. For rule 4, treat "ended" as stored OR due by the clock; block `endsAt` is already an input to `classAccess`. Keep `settleEnd` for the certificate and call it from `tryIssue`.
   Secondary Liabilities: "Due" is then defined in the pure function, in `settleEnd` and in the task's SQL, and all three must agree, including the cancelled-at-or-after-the-last-end case. One more test matrix.

8. Severity: Nit
   Affected Scope: `ClassCertificatesService.finish`, the email claim (lines 783-784, 4609-4613, 4641-4643)
   False Compromise: Claim-then-send prevents duplicates by accepting silent loss. A crash between the claim and the send, or a failed reset after a throw, leaves `emailed_at` set with no email sent. Candidate group (a) selects only `emailed_at is null`, so the reconciliation loop cannot see it.
   Proposed Resolution: Beforehand Cushioning. Split the claim from the confirmation (`email_claimed_at`, `emailed_at`) and let the task reclaim a claim older than a lease.
   Secondary Liabilities: A possible duplicate email after a slow send, a second column, and a lease length to choose.

9. Severity: Nit
   Affected Scope: D8, existing classes (lines 167-171, 976-978, 1129-1133)
   False Compromise: Options B and C were rejected because "both need a column per class". So past learners sold "does not include the self-paced lessons" get every lesson, and profiles are told, not asked. The design already adds six columns to `classes`, and option C needs none.
   Proposed Resolution: Dynamics. Compare the stored `ended_at` with a switch-on instant carried by the setting (a date, not a boolean), and do not apply D7 to a class that ended before it.
   Secondary Liabilities:

- Per-environment configuration that can drift.
- One more input to `classAccess`, and a class population with different rules to explain to Support.
- Moot if no real seat is sold before Part 3, as line 334 notes.

10. Severity: Nit
    Affected Scope: "Learning through a seat", entries 4.8 and 4.11 (lines 726-732, 4046-4087, 4127-4162, 7265-7266)
    False Compromise: Reuse is obtained by inheritance. Four members become protected, seven override points are added (`loadGraph`, `prerequisitesOf`, `closedLessonIds`, `gate`, `eventProperties`, `lessonViews`, `onCompleted`), `recomputeCompletion` is overridden without `super`, and `as SeatGraph` casts are used. The goal "a self-paced learner sees no change" then rests on a base class that both paths edit, and is "shown by its tests passing unedited".
    Proposed Resolution: Extraction and Inversion. The seven points are already a strategy interface. Pass an access policy and an enrollment loader into one learning core by composition, with the self-paced policy as the default.
    Secondary Liabilities:

- A larger diff to `learning.service.ts` in this release, which is the opposite of the minimal-touch aim.
- More indirection when debugging.
- The file-name-keyed guard rules (R17) would need rewording.

---

Coverage
Read in full: the persona file; the feature specification, target lines 1-1329; the plan introduction and shared definitions A to F (1330-1720); the Verification Plan (7155-7275).
Read in the plan:

- Phase openings for 0, 2, 3, 4 and 5.
- Entries 2.1, 3.14 to 3.18, 4.7 to 4.12 and 5.6 to 5.9.
- Entry 0.1 in part.
- The headings of all 192 entries.
  Read in part, by search only:
- the RFC (lines 185-224 and 722-750);
- ADR 013;
- the Part 1 design (venue pin columns);
- the Part 2 design (`class_changed_at`);
- the class refund terms (term 7).
  Not read:
- Phase 1 entries and the opening paragraphs of Phases 1, 6, 7, 8 and 9.
- Entries 2.2 to 2.16, 3.1 to 3.13, 3.19 to 3.36, 4.1 to 4.6, 4.13 to 4.21, 5.1 to 5.5 and 5.10 to 5.19.
- All entries of Phases 6 to 9.
- ADR 010, ADR 012 and the held-payout terms.
  No source code was read, so every statement about existing behaviour (Part 1's pin, the release job, the mailer) rests on the documents. No bundled standards file was supplied beyond the persona, so none was resolved.
