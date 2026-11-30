# Stage 8: Intermediate Zoom Out Review

**Target:** `docs/designs/scheduled-classes-materials.md` (full file, lines 1 to 7275)

## Reviewer Status

| Reviewer       | Status    |
| -------------- | --------- |
| `egm-zoom-out` | completed |

## Report of `egm-zoom-out`

ZOOM OUT REVIEW (Mode: REVIEW), Step 8, Intermediate Zoom Out
Target: docs/designs/scheduled-classes-materials.md
Standard: egm:resources/document_standards/zoom-out-standard.md (read in full)

VERDICT
Context sufficiency passes. No Blockers. 9 Major, 3 Nit. Steps 6 and 7 recommend about fifteen additions (new actions, columns, switches, alarms, guards, scripts). Most of them patch machinery that Step 5 proposed to delete, and several conflict with each other. Decide scope first, then apply the wording fixes; otherwise the edits land on text that is then cut.

EFFECT ON THE STEP 5 FINDINGS

- More urgent: 2 (venue right), 3 (scheduled task), 4 (stored end), 7 (third flag), 9 (code for data that does not exist), 10 (one fact, several homes).
- Less urgent: 8 (one finish step for both certificate kinds); see finding 9 below.
- Unchanged: 1, 5, 6, 11, 12.

FINDINGS (most serious first)

1. Severity: Major
   Affected scope: D15, S21, S31, D18 (lines 76, 476, 486, 79); "Moves and venue changes" 851-867; entry 3.36 (3901-3928). Step 7 design findings 2, 3, 7, 8; Step 5 catalyst finding 4.
   Discrepancy: Four reviewers proposed seven different extensions of the venue right: a pin-displacement rule, a normalised text comparison, an undo window, a dedicated switch tied to the terms version, fail-closed old clients, a guarded data script, and a per-learner record of the promised email.
   Rationale: Each is new scope on a refund rule that is not Part 3's root problem ("Some changes reach nobody" asks only for an email). The dedicated switch conflicts with Step 5 finding 7 and with the design's own S12 argument that a term must state a rule the product enforces. The count of proposals shows the right needs its own design.
   Recommendation: Take none of the seven in Part 3. This makes Step 5 finding 2 the first simplification to settle: ship the venue and instructor email here and move the right to a Part 2 amendment where these options are weighed once. Keep only the zero-cost item: put the lawyer's reading in the rollout sequence.

2. Severity: Major
   Affected scope: D12, S20, S24, R43 (lines 73, 117-126, 475, 479, 682-705, 1526-1532); `classCertificateEarned` (2395-2404). Step 7 design finding 1; Step 6 findings 8 and 9; Step 5 catalyst findings 1 and 7.
   Discrepancy: To repair "a session that was not held bars the whole class", the reports propose a grace period before the end is stored, an audited "exclude this block" action, or an append-only "not held" correction. All three patch a defect the stored block list creates.
   Rationale: Part 1 already refuses to re-date or remove a block with a check-in or a manual mark (`block_frozen`, apps/api/src/services/classes.service.ts lines 777-795). If the certificate reads the live block list and "ended" is the last block's end against the clock, a block nobody attended can simply be removed after the end, by an audited teacher edit. That is an explicit act, not the inference rejected at 1146-1150. The certificate's dates are already a snapshot on the certificate row.
   The grace period also conflicts with CUJ 5 and with catalyst finding 7: it delays the lessons outside the plan and every certificate by the grace length.
   Recommendation: Reject the grace period and both new actions. Take Step 5 finding 4, with one refusal left: no block is added or re-dated once the last block has ended. That removes `ended_at`, `ended_block_ids`, `settleEnd` and its four call sites, the write on a GET, `block_stored`, `ClassBlockView.stored`, R16, R43's warning and the "two ends" risk. It also removes the Step 6 and 7 findings about when the end is stored.

3. Severity: Major
   Affected scope: D16, S22, S29 (lines 77, 477, 484, 788-796); entry 5.6; Phase 8. Step 7 design findings 8, 9, 13 and style finding 4; Step 5 catalyst findings 2 and 8.
   Discrepancy: The reports would grow the hourly task: alarms on repeated failures and capped runs, a lease column for the email claim, an outbox of change notices swept by the task, and moving PDF and email work off the request path into it.
   Rationale: These conflict with Step 5 finding 3 (no task) and with each other. Design finding 13 makes the task the only finisher, while design finding 9 and style finding 4 show it is capped, off by default and weakly alarmed. The latency concern is not specific to classes: the self-paced path already renders the PDF, stores it and sends the email inline when a progress write completes the course (apps/api/src/routes/learning.ts lines 15-16; apps/api/src/services/certificates.service.ts lines 62-123), and issues on a GET (line 135). So inline issuing is the existing pattern and needs no budget for "tens of learners".
   Recommendation: Decline all four additions. Step 5 finding 3 is more urgent, because the task is already attracting a second duty (general notifier). If the task stays, keep it to one duty and only fix the "within the hour" wording.

4. Severity: Major
   Affected scope: D18, D8, S31, S39, R31, R46, R48, R49 (lines 79, 69, 486, 494, 1493-1497, 1537-1557); entries 3.36, 5.10-5.12; rollout 1280-1292. Step 7 design findings 2 and 3, structural finding 3, style finding 2.
   Discrepancy: Design finding 3's "step 0" (query production for opted-in profiles, class seats and `CLASS_SALES`, and abort if any exist) is the right check. Its companions are not: a guarded script, a list widened to every class with a sold seat, and fail-closed clients each add code for the case the check rules out.
   Rationale: Widening the S39 list conflicts with Step 5 finding 9, which deletes it. Once the precondition is a checked rollout step, the terms can be amended in place at `2026-12` (both files are drafts and not in force), and entry 3.36, the version handshake, `list-past-classes.ts`, R31 and the two renames have no subject. The "one migration, only adds" contradiction that three Step 7 reviewers raised then disappears by deletion.
   Design finding 3 also shows D7 reaches every class sold before Part 3, not only ended ones. That raises the cost of the D2/D7 chain in Step 5 finding 5.
   Recommendation: Add the step 0 check and the rule "Part 3 goes on in production before class sales do". Delete the pieces above. State the trigger for building them if the check ever fails.

5. Severity: Major (not raised by any of the three reports)
   Affected scope: D5, S7, S14, S25, S37, R29, R30 (lines 66, 462, 469, 480, 492, 600-601, 641-655, 670-680, 906, 933-935); entries 3.18 (3468-3487) and 3.28; Step 7 design finding 11.
   Discrepancy: The keep-materials switch is never weighed as a slice. It costs two columns, a second gate with a refund-row test, a route, a service method, an email in two languages, a Teach control, an error code, an audit action, a change to `GET /me/classes` (it must stop dropping a seat after 30 days) and a paragraph of bank-dispute cases. Design finding 11 would add a Support veto on top.
   S25 adds `cancelled_lesson_ids`, a write in `cancel` and the R31 backfill for one corner: a class cancelled after it ended, followed by a new lesson going live. In a class that was not cancelled the same lesson opens (line 836).
   Rationale: The RFC does ask for the switch (docs/designs/scheduled-classes-brief.md lines 515-516), so it is not out of scope. Nothing requires it in the first release: no real class exists, so no cancelled class with refunded learners exists. `seatGate` is a clean boundary, so adding `kept` later is additive. Rule 5 for active seats stays either way.
   Recommendation: Put the switch in Step 5 finding 1's order of what to drop, after joining details. Decline the Support veto. Drop S25 and accept that a new lesson opens to seats of a class cancelled after its end, or state why that case earns a column.

6. Severity: Major
   Affected scope: D13, S13, S32 (lines 74, 468, 487, 664-668); entry 5.6 `finish` (4602-4613). Step 7 design findings 4, 6 and 10.
   Discrepancy: Three recommendations here differ in cost, and two are already met.

- "Ignore manual marks made before the block's start, for the certificate" forks `countedInBlock`, which this design introduces so that "counted as attended has one definition" for money and the certificate. If a mark needs a time rule, it belongs in Part 1's mark, for both uses.
- "A Support revoke for fraud" needs no build. `certificates.revoked_at` exists, and `verify`, `pdf` and `refreshName` already honour it (certificates.service.ts lines 149, 187, 196); the plan's `finish` and the task's candidate query skip a revoked row (4604, 4642).
- "Completion needs at least one live lesson" is already true: `isComplete = totalLessons > 0 && ...` (packages/core/src/domain/lesson-state.ts line 87).
- "State the release on failure" is already in entry 5.6 (4611-4613).
  Recommendation: Reword the footer to what is recorded. Add one sentence each for the operator revoke, the empty course and the claim release. Do not fork the attendance test and do not add a Support screen.

7. Severity: Major
   Affected scope: S3, S40, S41 (lines 458, 495-496, 707-713); entry 3.17 step 4. Step 7 design findings 1 (third bullet) and 12; Step 5 zoom-out finding 6 and catalyst finding 3.
   Discrepancy: Three proposals pull S41 three ways: add a stored per-block `opened_at` so the refusal can go, widen the refusal to blocks with empty sets, or drop the neighbouring refusals.
   Rationale: The gap design finding 12 found is a Part 2 defect that exists today: "class started" is read from the live blocks (classes.service.ts lines 264 and 663), so re-dating or removing a started first block with no attendance puts a class back on sale whether or not Part 3 ships. S41 guards it only when a set holds something. `opened_at` adds stored state to a design whose stated principle is that "open" is never stored.
   Recommendation: Do not add `opened_at` and do not widen S41. Settle "a started class stays started" once, in Part 2, independent of materials. Then decide S3, S40 and S41 together on their D4 reason alone, as Step 5 finding 6 asks.

8. Severity: Major
   Affected scope: `CLASS_MATERIALS`, S12, R4, R26, R28 (lines 467, 961-975, 2890-2907). Step 6 findings 3 and 4; Step 7 structural finding 7, style findings 1, 3 and 10.
   Discrepancy: Five findings in Steps 6 and 7 trace to the gated and ungated split: two toggles with eleven names, the sign-off state stated both ways, the legal gate attached to rollout step 2 instead of the setting, and an undercount of changed Part 1 and Part 2 rules. Style finding 1 lists at least nine ungated changes to built parts (S5, S24, S33, S41, S31, the instructor email, `GET /me/classes`, six strings, the drop-off query), against the Goal's "one stated change".
   Rationale: Renaming the toggles and adding both to the words table treats the symptom. With findings 1, 2 and 4 above, the ungated list shrinks to almost nothing, and Step 5 finding 7's single switch becomes possible.
   Recommendation: Settle Step 5 finding 7 before any glossary work. Then name the one switch that remains.

9. Severity: Major
   Affected scope: whole document; "Who decided what" 50-79; Tensions 81-171; Risks 1214-1236; words table 34-48. Step 6 findings 1, 5, 7; Step 7 design finding 5, structural findings 1, 2, 5, style finding 11.
   Discrepancy: The comprehension and structural fixes mostly add text: a roles table, about twelve Part 1 and Part 2 terms, a risk row per tension, an author-decisions record, a list of changed rules. Applied as additions they worsen Step 5 finding 10 in a 62,000-word file.
   Structural finding 5 (move the D table under Technical Plan) conflicts with Step 6 finding 6: the Tensions would then cite D-numbers before they are defined, the same defect raised for S-numbers.
   Rationale: Several of the missing definitions belong to machinery proposed for removal (the stored end, the kept switch, the setting, `2027-01`, the 75-day check).
   Recommendation: Apply these as moves, after scope is settled. The author-decisions record takes the dated history out of the spec (lines 52-58, "as it now stands", the withdrawn rows S6, S30, R6, R7, R12). Tensions merge into the risks table. Roles link to Part 2's glossary instead of being copied. Keep the D table where it is and add the one pointer sentence for S-numbers.

10. Severity: Nit
    Affected scope: "Progress, completion and the certificate" 773-805; entry 5.1. Step 5 zoom-out finding 8; Step 7 design finding 10 and style finding 1; catalyst finding 8.
    Discrepancy: Step 5 recommended one finish step for both certificate kinds. Steps 6 and 7 show the claim semantics are still open (crash window, no claim on the PDF) and that the "self-paced learner sees no change" goal is already overstated.
    Rationale: Unifying now would carry unsettled semantics into the self-paced issuer in the same release.
    Recommendation: Defer the unification. Keep only the key parameter on `advisoryRunLock`, which is moot if the task goes. Accept the crash window in one sentence and decline the lease column.

11. Severity: Nit (not raised by any of the three reports)
    Affected scope: S9 (line 464); entries 4.1-4.6, 4.14, 4.15 (3940-3999, 4277-4296).
    Discrepancy: Eight entries change the shared `StorageProvider.getUrl` signature, the local-disk signature subject, the files route and the fake, so that a PDF saves under the teacher's title and not the stored key's name.
    Rationale: On S3 this is one presign parameter. The rest serves the development driver only, and it changes how local signatures are verified.
    Recommendation: Pass the name on S3 and let the local and fake drivers ignore it, or record why the local driver must match.

12. Severity: Nit (first item not raised by any of the three reports)
    Affected scope: entry 3.15 `addFile` (3240-3247); S4, S8; Performance 1269-1276. Step 7 design findings 13 and 14, style finding 6.
    Discrepancy:

- The stored-size and `%PDF-` checks sit in `ClassPlanService.addFile`, with two class error codes. `MediaService.complete` is where a stored object is first verified, and it records the real size without comparing it to `MAX_UPLOAD_BYTES` (apps/api/src/services/media.service.ts lines 125-139). Entry 0.1 already makes every PUT upload call it. A check there would cover every `document` use.
- A retention commitment with a date, a per-profile storage cap, a rate limit on the file-link route, a latency budget and a measurement step are all scope with no stated bottleneck. Deleting stored media is already listed under Future Improvements.
  Recommendation: Move the byte checks to media completion, or record why they are class-only. Decline the other five and delete the "none is expected" sentence instead of measuring.

COVERAGE
Read in full:

- The persona file and the Zoom-Out Standard.
- The three earlier reports (Step 5 with both reviewers, Step 6, Step 7 with all three reviewers).
- The target, lines 1-1329 (the feature specification).
- The plan introduction and shared definitions A to F (1330-1719).
- The Verification Plan (7155-7275).

Read in the plan:

- The opening paragraph of every phase, 0 to 9, and the Phase 3 gating table.
- Entries 0.1, 2.1, 3.15, 3.16, 3.17, 3.18, 3.36, 4.1-4.7, 4.11, 4.12, 5.6, 9.1, 9.2.
- The heading of every entry.

Code and context read for verification:

- `apps/api/src/services/certificates.service.ts` (whole file).
- `apps/api/src/services/learning.service.ts` lines 440-474.
- Search hits in `classes.service.ts`, `media.service.ts`, `routes/learning.ts`, `packages/core/src/domain/lesson-state.ts` and `packages/core/src/contracts/media.ts`.
- `docs/designs/scheduled-classes-brief.md` lines 500-529 and 706-775.

Not read:

- The other roughly 170 entries, including all test-file entries and all of Phases 6 to 8 beyond their openings.
- `scheduled-classes-attendance.md`, `scheduled-classes-selling.md`, ADR 010, ADR 012, ADR 013 and the two terms files.

Not verified:

- That production has no class seats or opted-in profiles; this rests on the document.
- Whether the S3 presigned upload target enforces the declared size (finding 12).
- Part 2's glossary of roles, which finding 9 cites from the Step 7 style report.
- What breaks for a staging test row left on `2026-12` if entry 3.36 is dropped and the version is still bumped.
