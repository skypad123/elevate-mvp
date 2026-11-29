# Stage 7: Critic Review

**Target:** `docs/designs/scheduled-classes-materials.md` (feature specification, lines 1 to 1329)

## Reviewer Status

| Reviewer         | Status    |
| ---------------- | --------- |
| `egm-design`     | completed |
| `egm-structural` | completed |
| `egm-style`      | completed |

## Report of `egm-design`

REVIEW of docs/designs/scheduled-classes-materials.md, lines 1-1329, against feature-spec-standard.md.

Summary: 0 Blockers, 6 Major, 9 Nits. All five required sections of the standard are present. The Alternatives Rule is not fully met (finding 5). Most risks are stated openly; the findings below are where a stated mitigation does not hold, or a consequence is not analysed.

1. Severity: Major
   Scope: Tensions lines 117-126; S1, S5, S20, S24, S41 (lines 456-496); Risks row line 1221.
   Finding: A session that is not held permanently bars the whole class from the certificate, and the stated repair is weaker than the spec says.

- The window closes lazily and early. S20 stores the end at the first class-page read after the last block's end. If the un-held session is the last one, the teacher must move its materials and remove it during that block's own scheduled hours.
- "Only a new class repairs the certificate" means buying again. Part 2's move rule (scheduled-classes-selling.md lines 1134-1138) lets only a learner not counted as attended move, so learners who attended the other sessions cannot be moved.
- The prescribed remedy has Part 2 side effects the spec does not analyse. Removing a block in a class with seats sends the changed-times email. If the removed block is block 1 and block 2 has not started, the class may read as "not started" again. That would put it back on sale and give `class_changed_at` full-refund rights after block 1's set was read, which contradicts S1's claim.
- The only repair left inside the product is a manual mark for a session that never happened. That pushes teachers to falsify the record Part 2 uses for money.
  Recommendation: Either store the end after a grace period (for example aligned with Part 2's 7-day release hold), or add an audited manager or Support action that excludes a zero-attendance block from `ended_block_ids`. State what removing a started first block does to "class started", sale state and withdrawal rights.

2. Severity: Major
   Scope: S31 (line 486); Risks row line 1233; Rollout steps 2-3 (lines 1282-1288).
   Finding: The mitigation "an old app cannot sell a seat" does not hold for this release. S31 itself says today's checkout page sends back whatever version the API reports. Apps installed before this release are those apps, so after step 2 they will send `2027-01` while showing the `2026-12` term 5. The API will accept it and record a version the learner did not see. The compiled-in version only protects from the next terms change. Step 2 before step 3, with the native app last and store-lagged, guarantees the window.
   Recommendation: Make pre-release clients fail closed, for example by no longer returning the version in the checkout view or by requiring a new request field. Otherwise state the window and its effect on the record as an accepted risk, and say it is harmless only while `CLASS_SALES` is off in production.

3. Severity: Major
   Scope: D18 (line 79); Open Questions lines 322-335; Data model lines 570-571; Settings lines 976-985; Rollout lines 1280-1296; S39.
   Finding: Several safety arguments rest on one unenforced precondition, that no real class sale or opt-in exists in production before this release.

- D18's migration rewrites accepted terms versions on profiles and seats. Its only guard is an Open Question saying it "must not ship" if production has opt-ins. No rollout step verifies that and the migration has no guard.
- The spec contradicts itself on the migration. Lines 570-571, 981 and 1296 say one migration that only adds. Line 1280 lists two, one of which updates data. The claim that the Part 2 image still runs against the schema is not argued for the rewritten rows.
- D8's retroactive opening is a tension and an Open Question for a lawyer, but has no row in the Risks table.
- S39's list covers only ended or cancelled classes. In-flight and sold-but-not-started classes were also sold under "does not include the self-paced lessons", and D7 will open the full course to them at the end with no opt-out for the profile.
- The lawyer's reading of terms 5 and 17 is named as "the gate from Part 2" but is not a rollout step. Step 2 makes the venue right and new terms live.
  Recommendation: Add a step 0 that queries production for opted-in profiles, class seats and `CLASS_SALES`, and aborts if any exist. Make the data move a guarded script for development and staging, not an unconditional migration. Fix the "one migration, only adds" wording. Add a D8 risk row and widen the S39 list to every class with a sold seat. Put the legal gate in the rollout sequence.

4. Severity: Major
   Scope: S32 (line 487); D13; Tensions lines 127-130 and 152-155; Non-Goals line 306; S27.
   Finding: The certificate says more than the system verifies, and nothing can withdraw it. The footer reads "Elevate verifies attendance at every session". The spec admits that a manual mark can be made before a block starts and counts once settled, that nothing checks teaching took place, and that the certificate survives an overturned check-in and a cancellation. Part 2 lets Elevate cancel for dishonesty or a rules breach, and the certificate still verifies as valid. The D13 alternatives weigh only automatic revocation. A Support-only revoke for fraud is not considered, although the plan's own text refers to a `revoked_at` column on `certificates`.
   Recommendation: Reword the footer to what is recorded, for example "recorded as present". For certificate purposes, ignore manual marks made before the block's start. Say whether Support keeps a manual revoke for fraud or an Elevate cancellation, or record that omission as a rejected alternative with its reason.

5. Severity: Major
   Scope: "Who decided what" lines 52-58; Alternatives Considered lines 987-1212.
   Finding: The standard forbids attributing a rejection to a maintainer without linking the issue, discussion or PR. About 30 entries end "Rejected by author" or "Replaced by the author", citing an unlinked "drafting session of 2026-11-25 and 2026-11-26" and option letters from a question list that is not in the document. Part 2 has `docs/designs/reviews/scheduled-classes-selling/author_decisions.md`. The Part 3 reviews directory holds only `zoom_out_report.md` and `comprehension_report.md`. Most entries do give a concrete trade-off, so the gap is the missing record.
   Recommendation: Add an author-decisions record for Part 3 with the questions, options and dates, and link each D-number to it.

6. Severity: Major (not verified against code)
   Scope: D11, S19, S23 (lines 72, 474, 478); Completion lines 767-769; "When the course changes" lines 832-837.
   Finding: The spec does not say what "every live lesson is complete" returns when the course has no live lessons, or what a seat can open if the course stops being live while a class has seats. Part 2 makes a live course a condition of sale only. `completed_at` is never cleared and the certificate is never revoked, so a vacuous "complete" plus attendance would issue a permanent certificate of "completion of its course". D10 already lets deletions complete a seat. I did not check what the existing completion function returns for an empty lesson list.
   Recommendation: State that completion needs at least one live lesson. State the access and progress rule when the course is not live.

7. Severity: Nit
   Scope: D15, S21 (line 476); `detailsChanged` lines 881-884; Rollback lines 982-985.
   Finding: Any trimmed-text difference in the address gives every non-attending learner a full-refund right until the class starts. The right is not cleared if the teacher reverts the edit, and its only rollback is redeploying Part 2 plus Support by hand. The alternatives weigh "no right" and "teacher declares materiality" but not a normalised comparison (case, punctuation, whitespace), a short undo window, or a dedicated switch tied to the terms version.
   Recommendation: Weigh those three and record the reasons.

8. Severity: Nit
   Scope: D6; Tension lines 96-99; Risks row line 1227; audit row line 885.
   Finding: D15 raises the stakes of D6. The venue email is now the notice that terms 5 and 17 promise ("we email you") for a refund right with a deadline. It is sent inline after the commit with no retry, and the audit row keeps only a count. The alternatives jump from "nothing" to "a table and a job".
   Recommendation: Record the enrollment ids sent and failed in the audit row's metadata, or send through the existing job.

9. Severity: Nit
   Scope: S22, S29 (lines 477, 484); Limits lines 1243-1245; Rollout step 6.
   Finding: The one alarm fires only when no run finishes in 2 hours. Per-seat failures are caught and counted, so a task that fails for every seat, or is capped every hour, never alarms. S22 does not state the selection order under the 200 cap. The plan after line 1330 says random; the spec should say it too.
   Recommendation: Alarm on repeated failures or repeated capped runs. State the order in S22.

10. Severity: Nit
    Scope: Issuing steps 4-5, lines 780-784.
    Finding: "Claimed by setting it, then sent" conflicts with "an email that failed once is finished at the next call" unless the claim is released on failure, which the spec does not say. A crash between claim and send loses the email, and the sweep cannot see it. The PDF step has no claim, so concurrent callers can render twice.
    Recommendation: State the release on failure and accept or close the crash window.

11. Severity: Nit
    Scope: "Who the kept gate reaches" lines 670-680; S7; S37.
    Finding: A learner who took the whole price back through a bank dispute after a part refund keeps materials, while one with no refund row does not. The inconsistency is stated without a reason. S7 also lets the profile turn the switch on after Elevate cancelled for `rules_breach` or `required_by_law`, where the materials may be the problem.
    Recommendation: Give the reason for the first, and add a Support veto or an exclusion for those grounds.

12. Severity: Nit
    Scope: S41 (line 496); lines 707-713.
    Finding: The rationale says the refusal stops a first block moved later from putting the class back on sale. The refusal applies only when the set holds something. A started first block with an empty set and no attendance can still be re-dated. That covers every class that existed before Part 3 and any class with an empty plan, which D7 allows.
    Recommendation: Narrow the claim or widen the refusal.

13. Severity: Nit
    Scope: Performance lines 1269-1276; Callers lines 785-787; S9 alternative line 1181.
    Finding: "None of these is measured." A GET of the class page can take the class-row lock, write completion, insert a certificate, render and upload a PDF, and send an email inline on what the spec calls "the single API task". There is no latency budget. Plan saves, block edits, cancellation and every `tryIssue` all serialise on the class row.
    Recommendation: Set a budget and move the PDF and email off the request path, leaving them to the task or a deferred step.

14. Severity: Nit
    Scope: S4, S8, S9; Risks rows lines 1229-1230; joining details line 872.
    Finding: Three small storage and security gaps.

- Removed files are never deleted and stay readable by profile members and Support. A dialog sentence is the only mitigation for files holding personal data. There is no per-profile storage cap and no rate limit on the file-link route.
- The PDF check covers size and header only.
- The joining link is any `https` URL typed by a teacher and shown in the app, and it stays visible to active seats indefinitely after the class.
  Recommendation: State a retention and deletion commitment with a date, and decide whether the link hides after the class ends.

15. Severity: Nit
    Scope: lines 325, 340, 1117-1118, 1235.
    Finding: Four references dangle for a fresh reader of the spec section: "R48" is defined only after line 1330; "ADR 014" is not listed in Additional Resources; "the review" in "Rejected while drafting, after the review" is unnamed; "the plan's entries" is unexplained.
    Recommendation: Define each or link it.

What I read:

- The persona file, the standard, and target lines 1-1329 in full.
- `docs/terms/class-refund-terms.md`, `docs/terms/held-payout-terms.md`, `docs/adr/012-class-records-and-attendance.md` and `docs/adr/013-class-sales-and-held-payouts.md` in full.
- Target lines 1396-1565 and 4596-4670, plus search hits after line 1330, only to check findings 2, 9 and 10. I did not review that part.

What I did not get to:

- `scheduled-classes-brief.md`, `scheduled-classes-attendance.md` and `scheduled-classes-selling.md` were searched, with only selling lines 1112-1161 read. ADR 010 was searched only.
- No source code was read.
- The two reports in `docs/designs/reviews/scheduled-classes-materials/` were not read.
- Finding 6, and the "class not started" side effect in finding 1, are inferred from the documents and not confirmed in code.

## Report of `egm-structural`

STRUCTURAL REVIEW (Mode: REVIEW)
Target: docs/designs/scheduled-classes-materials.md, lines 1-1329
Standard: egm:resources/document_standards/feature-spec-standard.md

Result: review complete. 0 Blockers, 8 Major, 7 Nit.

What conforms:

- All five areas the standard names are present as H2 sections: The Problem (173), Goals (204) and Non-Goals (282), Technical Plan (Architecture) (445), Alternatives Considered (987), Risks & Mitigations (1214) with Limits (1238).
- Heading levels run H1 > H2 > H3 with no skipped level.
- Tables, the mermaid block and the two text blocks are well formed.
- Every relative link in Additional Resources resolves to an existing file.
- The route and field counts stated in prose match their tables (8 Teach routes, 7 learner routes, 5 `ClassDetail` fields, 6 reworded strings).

FINDINGS (most serious first)

1. Severity: Major
   Scope: "Alternatives Considered", lines 989-993 and "### From the RFC", lines 1199-1212.
   Discrepancy: The standard's Alternatives Rule forbids attributing a rejection to a person without linking the issue, discussion or PR. The four entries at 1201-1209 give only "Rejected by the RFC's author", with no trade-off and no link to the RFC's "Alternatives Weighed" section (the RFC is linked only at lines 14 and 1300). About 30 other entries end "Rejected by author", and the section intro defines that phrase by reference to a drafting session that has no linked record.
   Rationale and recommendation: Most entries do state a concrete cost, so the repair is small. Add a one-clause trade-off and a link to `./scheduled-classes-brief.md#alternatives-weighed` on each RFC entry. Either link the record of the 2026-11-25/26 decisions or make the stated trade-off the reason, with the attribution secondary.

2. Severity: Major
   Scope: "### Tensions these decisions leave" (81-171) and "## Risks & Mitigations" (1214-1245).
   Discrepancy: The document's risks sit in two places with no cross-reference: 19 bullets under the Overview and 20 table rows under Risks. They overlap in part. Several tensions with real impact have no risks row:

- Past classes gain materials they were not sold with (D8, 167-171), which is also an open legal question at 332-335.
- A certificate can rest on manual marks made before any session (127-130).
- The D11 completion cases (156-162).
- An open class file can be removed (135-137).
  Rationale and recommendation: The standard asks for failure modes and their mitigations to be called out explicitly, and a reader of Risks & Mitigations alone gets an incomplete list. Either move Tensions next to Risks, or give each tension a risks row or an explicit "accepted, see Tensions" pointer.

3. Severity: Major
   Scope: Components (529-530), Data model (570-571), Settings (981), Rollout (1280-1281, 1296); D18 (79) and Open Questions (326-329).
   Discrepancy: Components and Data model say "one migration" that "only adds tables and nullable columns", and Rollback says "The migration is not reversed; it only adds". Rollout step 1 says "The migrations" and includes a second one that rewrites test data to the `2027-01` terms. That data migration appears in neither Components nor Data model, and the rollback sentence does not cover it.
   Rationale and recommendation: The architecture section is incomplete against the rollout section. List the second migration in Components and Data model, and make the "only adds" and rollback sentences count and describe both.

4. Severity: Major
   Scope: Overview and Goals, lines 126, 132-137, 254, 298, 325.
   Discrepancy: S-numbers (S3, S4, S24, S25, S40, S41) are cited from line 126 onward, but the S series is not introduced until line 451 and not defined until the table at 454. "R48" at line 325 is defined only at line 1544, outside the specification.
   Rationale and recommendation: A fresh reader cannot resolve these on a linear read, which is the standard's Core Principle test. Add one sentence in "Who decided what" saying that S-numbers are the drafting decisions in Technical Plan > Decisions. Replace the R48 citation with the rule itself or a link.

5. Severity: Major
   Scope: "### Who decided what" (50-79) and "### Decisions" (447-496).
   Discrepancy: The decision record is split. D1-D18 sit under Overview, and Technical Plan > Decisions is a one-line pointer plus the S table. The legend at 52-58 defines two marks, **Author** and **Drafting**, but all 18 rows of the "By" column read "Author". The Drafting entries are in the S table, which has no "By" column. Parts 1 and 2 keep all decisions under Technical Plan > Decisions and keep the Overview to a summary plus the words table.
   Rationale and recommendation: The legend describes a mark its table never uses, and the layout differs from the two sibling designs. Move the D table under "### Decisions", or drop the "By" column and reword the legend to "the D table is the author's; the S table was set while drafting".

6. Severity: Major
   Scope: Lines 1298 and 1314, "### Additional Resources" and "### Future Improvements".
   Discrepancy: Both are H3 children of "## Non-Functional Requirements". Neither is a non-functional requirement. In Part 1 (lines 1019, 1037) and Part 2 (lines 1612, 1631) they are H2 sections.
   Rationale and recommendation: This is mis-nesting and an asymmetry across the series. Promote both to H2.

7. Severity: Major
   Scope: "### Words used in this document" (34-48) and uses throughout.
   Discrepancy: Two different toggles share overlapping names, and neither is in the glossary.

- The per-class keep-materials control is called "the cancelled-class switch" (66, 462, 513), "the switch" (100, 642), "the kept switch" (469, 614), "the keep switch" (553, 939) and "Let refunded learners keep their materials" (403-404).
- The environment flag is called "the setting", "the new setting", "the Part 3 setting" and `CLASS_MATERIALS`. It is also described with "switched on" (69, 467).
- The gate value `none` is used at 752, but rule 1 (641-644) and the flowchart (625) name only `active`, `kept` and "anything else".
- "Gate" and "stored end" are also not in the words table.
  Rationale and recommendation: The switch/setting distinction is load-bearing (see S12 and S20). Add both to the words table with one name each, name the `none` gate in rule 1, and use those names throughout.

8. Severity: Major
   Scope: "## Open Questions", lines 315-341.
   Discrepancy: The preface says each entry "names who can answer it and what waits for the answer". Three entries do not meet that:

- 322-329 is a decision already made (D18) with a condition attached, and no owner for checking the condition.
- 339-341 is a completed sign-off, not a question.
- 330-331 names a lawyer but not what waits.
  Line 340 also points at "the plan's entries", which is outside the specification.
  Rationale and recommendation: The section breaks its own stated contract, and a reader cannot tell what actually blocks. Move the two settled items to Decisions or Risks, and give every remaining entry an owner and the blocked item.

9. Severity: Nit
   Scope: Performance (1271-1273) and Data model (568-607).
   Discrepancy: Performance refers to "the ones [indexes] named in the data model", but the Data model names none. It gives one primary key and the unqualified sentence "One asset appears once per class". The three new tables are also formatted unevenly: `class_plan_lessons` as a column table, `class_files` and `class_joining_details` as inline prose with elided columns ("timestamps", "as above").
   Recommendation: Name the unique index in the Data model, and present all three tables in the same form.

10. Severity: Nit
    Scope: Lines 1235, 472, 207.
    Discrepancy: Three references have no link or resolvable target.

- "Stated in ADR 014" reads as an existing document. No `docs/adr/014-*` exists; it is created in Phase 9.2 at line 6615. It is absent from Additional Resources and from the Components tree.
- `docs/terms/README.md` is cited unlinked.
- "the Verification Plan" is cited with no anchor. It sits at line 7155, outside the specification.
  Recommendation: Say "to be written, ADR 014" and list it under Components and Additional Resources. Link the other two.

11. Severity: Nit
    Scope: "Alternatives Considered", lines 995-1197.
    Discrepancy: Verdict wording is not uniform: "Rejected by author", "Rejected while drafting", "Not taken while drafting", "Not taken", "Rejected on technical grounds", "Left for later", "Replaced by the author". The entries at 1143-1145 and 1166-1169 have no verdict. The intro (989-993) defines only the first phrase.
    Recommendation: Use a fixed set of verdicts, define them in the intro, and close every entry with one.

12. Severity: Nit
    Scope: Line 4 against lines 1117-1118.
    Discrepancy: The status is "Proposed, not yet reviewed", yet an alternative is "Rejected while drafting, after the review". Which review is not identified.
    Recommendation: Name the review, or correct the status line.

13. Severity: Nit
    Scope: Lines 31, 701, 1265, 1271; 255-256, 675-676, 967-968, 972-973, 1037, 1283-1284.
    Discrepancy: The first four lines run well past the file's 78-column wrap. The rest are short lines broken mid-paragraph, from edits that were not reflowed.
    Recommendation: Reflow these paragraphs.

14. Severity: Nit
    Scope: Overview parts table, line 20.
    Discrepancy: The "Status" cell for Part 3 reads "This document." It is not a status, and it repeats the "3 (this document)" cell.
    Recommendation: Use "Proposed", matching line 4.

15. Severity: Nit
    Scope: CUJ preface, lines 345-346.
    Discrepancy: "Names in code font are defined in the Technical Plan", but none of CUJ 1-11 contains a name in code font.
    Recommendation: Delete the sentence.

COVERAGE
Read in full:

- egm:agents/structural.md
- egm:resources/document_standards/feature-spec-standard.md
- The target, lines 1-1329.

Read in part, to establish the baseline:

- Heading maps (H1-H3) of docs/designs/scheduled-classes-attendance.md, scheduled-classes-selling.md and scheduled-classes-brief.md in the same directory.
- Targeted searches in the brief for the five quoted RFC alternatives.
- The file listing of `docs/adr` and `docs/terms`, to check link targets.
- Search hits only in the target beyond line 1329, to resolve "Verification Plan", "R48", "ADR 014" and index names.

Not read:

- The bodies of ADR 010, 012 and 013.
- The bodies of `docs/terms/class-refund-terms.md` and `docs/terms/held-payout-terms.md`.
- The bodies of Parts 1 and 2 beyond their headings.
- The target from line 1330 onward, which is out of scope.

Anchor fragments were not checked, and no link was rendered.

## Report of `egm-style`

STYLE REVIEW (Mode: REVIEW)
Target: docs/designs/scheduled-classes-materials.md, lines 1-1329
Standard: none assigned; persona applied.
Result: 0 Blocker, 11 Major, 4 Nit. The prose is mostly dry and direct. The findings are mainly claims that outrun their evidence, internal contradictions, and drifting terms.

1. Severity: Major
   Affected Scope: Goals, "What must not change", lines 273-280; also 562-566 and 732.
   Style Rationale: "Parts 1 and 2 keep their rules, with one stated change" undercounts. The document itself changes more Part 1 and Part 2 behaviour:

- New refusals on block edits: S5, S24, S33 and S41 (lines 460, 479, 488, 496).
- Checkout now sends the compiled terms version (S31, line 486).
- A changed instructor now sends an email, which S12 itself calls "a change to Part 2" (line 467).
- `GET /me/classes` stops dropping a seat after 30 days (lines 933-935).
- Six shipped strings are reworded (lines 953-958).

"A self-paced learner sees no change. Every existing learner route answers what it answered before" is contradicted by the reworded course-page sentence and the `/me/classes` change. "Runs the same statements as today" appears twice and does not say what a statement is (SQL?), while the drop-off query changes (lines 758-760).
Action: CALIBRATE. List the changed Part 1 and Part 2 rules, or narrow the claim to "refund, move and held-money arithmetic are unchanged". Narrow the self-paced claim to "the self-paced routes in `routes/learning.ts` return the same responses".

2. Severity: Major
   Affected Scope: lines 530, 570-571, 981-982, 1280-1281, 1296; D18 (line 79); Open Questions 322-329.
   Style Rationale: The migration count and the "only adds" claim contradict each other.

- "One migration ... It only adds tables and nullable columns" (530, 570-571).
- "The migration only adds, so the Part 2 API image still runs against it" (981).
- "The migration is not reversed; it only adds" (1296).
- Rollout step 1 says "The migrations: ... and the one that moves test data to the `2027-01` terms" (1280-1281).

The D18 migration rewrites rows. The rollback claim therefore does not cover it: a Part 2 image whose current version is `2026-12` would meet test profiles on `2027-01`.
Action: CALIBRATE. State two migrations, one additive and one data migration for development and staging. Limit "only adds" and the rollback claim to the first.

3. Severity: Major
   Affected Scope: lines 149-151, 969-974, 1236, 1282-1286; Open Questions 319-321 and 330-331.
   Style Rationale: The legal gate is stated three incompatible ways.

- Tension, 149-151: terms 5 and 17 change, "none of which a lawyer has read, and it goes live with the release".
- Risks, 1236: "a lawyer reads the terms before production".
- Rollout step 2, 1282-1286: the terms need only be "signed off", with no named signer. The six rollout steps contain no lawyer step.

docs/terms/class-refund-terms.md still reads "Not read by a lawyer. Not signed off by the author. Not in force." A reader cannot tell whether the production release waits for the lawyer.
Action: RELOCATE the gate to the rollout step it blocks, name who signs off at step 2, and make lines 149-151 agree.

4. Severity: Major
   Affected Scope: CUJ 6, line 395; S29, line 484.
   Style Rationale: "Issues his certificate within the hour" and "arrives within the hour" are unconditional. The document's own limits contradict them:

- A cap of 200 seats per run (S22).
- A schedule that is off by default.
- An alarm that fires only after 2 hours without a run.
- PDF and email steps that are finished "at the next call" after a failure (lines 783-784).

Action: CALIBRATE to "at the next hourly run that reaches the seat".

5. Severity: Major
   Affected Scope: Security and privacy, line 1265.
   Style Rationale: "No new personal data is collected" conflicts with the risk row at line 1230, "A file with personal data stays reachable by the profile's members and Support". It also ignores the free-text joining note and file titles that teachers type, and the new `created_by`, `updated_by` and `materials_kept_by` columns.
   Action: CALIBRATE to what is true, for example: no new learner data fields are stored; class files and joining notes are teacher-supplied and may contain personal data.

6. Severity: Major
   Affected Scope: Performance, lines 1269-1273.
   Style Rationale: Three faults in one bullet.

- "Classes are tens of learners and blocks" is an unsourced size assumption. No seat or block cap is cited.
- "None is expected to need an index beyond the ones named in the data model": the data model in this range names no index. It gives one primary key and the sentence "One asset appears once per class".
- "None of these is measured ... none is expected" is a hedge with no reader decision attached.

Action: CALIBRATE. Cite the caps, name the indexes or say there are none beyond primary keys, and either add a measurement step (rollout step 4) or drop the expectation.

7. Severity: Major
   Affected Scope: Risks table, line 1233.
   Style Rationale: "The rest is cosmetic until the app updates" is a subjective minimisation. The same row says an old app shows "a class page with no materials" and "the old term 5". The first is a paying learner who cannot open content. The second is an outdated legal term on screen.
   Action: CALIBRATE. Replace "cosmetic" with the concrete effects and how long they last.

8. Severity: Major
   Affected Scope: Open Questions, lines 315-341; D18, line 79.
   Style Rationale: The section promises "Each names who can answer it and what waits for the answer". Most entries do not.

- 319-321 uses a verbless fragment ("A lawyer, with the other terms; ...") and names nothing that waits.
- 322-329 is a decision with a reopening condition, not a question. Its heading uses "opts in" with no object.
- 339-341 (the Chinese text) is a closed item.

D18 states "None accepted the old one in production" as fact, while line 323 says the author "decided ... that none has accepted `2026-12`". A fact is verified, not decided, and no evidence is cited. `2027-01` is used at line 326 before any row introduces it; S17 never names it.
Action: CALIBRATE D18 to its evidence (a production query, or `CLASS_SALES` off in production). Move closed items out, and write each remaining entry as question, owner, and what it blocks.

9. Severity: Major
   Affected Scope: "Words used in this document", lines 36-48; uses at 26, 116, 124, 181, 211-213, 251, 261-263, 296, S7 (462) and the CUJs.
   Style Rationale: The person who acts is named five ways with no definition: "teacher", "the owner or a manager", "a manager", "the profile", and "the instructor". "Teacher" is not in the Words table. Part 2's glossary (docs/designs/scheduled-classes-selling.md, lines 51-53) defines Profile, Owner, manager and Instructor, and says it avoids "teacher" for the party paid. A fresh reader cannot tell whether the instructor may plan, or whether "the profile's managers" (line 262) excludes the owner, where line 874 says "an actor with `class.manage`".
   Action: define "teacher" once or replace it with the role that holds the capability; use one phrase per actor.

10. Severity: Major
    Affected Scope: lines 66, 69, 100-103, 403-404, 462, 467, 469, 553, 939, 961-975; block and session at 94-95, 117-126, 131-134, 1146-1150, 1221.
    Style Rationale: Two controls share drifting names.

- The per-class control is "the cancelled-class switch", "the switch", "the kept switch", "the keep switch", and "Let refunded learners keep their materials".
- The deployment flag is "the setting", "the new setting", "the Part 3 setting", and "Part 3 is switched on". "Switched on" is therefore used for the control that is not "the switch".
- "Block" and "session" alternate inside single rule statements (117-120: "A block added ... A make-up session ... missed a block"). The Words table assigns "session" to the learner app only.

Action: fix one name per control. Use "block" in rule text and "session" only in quoted learner copy and the CUJs.

11. Severity: Major
    Affected Scope: "Tensions these decisions leave", lines 81-171, against the Risks table (1214-1236), Goals, Non-Goals and the S table.
    Style Rationale: The same fact is restated in three to six places with different wording, which is bloat and a drift risk. The section intro, "stated so that it is accepted knowingly and not found later" (83-84), is defensive framing with no reader action.

- Two ends: 138-140, 700-705, 1235.
- The unheld session: 94-95, 121-126, 942-944, 1221.
- Read-then-withdraw: 70, 104-110, 354-355, 938, 1025-1029, 1218.
- The moved learner: 111-116, 141-144, S1, 1219, 1224.

Action: give each tension one home, either a risk row or a tension bullet, and cross-reference it. DROP the intro sentence's second clause.

12. Severity: Major
    Affected Scope: header line 4; "Who decided what", lines 52-58; lines 323 and 1117-1118.
    Style Rationale: The provenance claims do not match the document.

- The legend defines "Entries marked **Drafting**", but all 18 rows of the table are marked Author. The drafting entries are the S table 400 lines later, which has no "By" column.
- Author entries are dated to "the drafting session of 2026-11-25 and 2026-11-26", but D18 was decided on 2026-11-27 (line 323).
- The status reads "Proposed, not yet reviewed", while line 1117 reads "Rejected while drafting, after the review".

Action: CALIBRATE. Point the legend at the S table, correct the dates, and name the review at line 1117 or correct the status.

13. Severity: Nit
    Affected Scope: lines 345-346, 526, 752, 998-1159, 1230, 1234-1235; S14 (469); 976-978 against S39.
    Style Rationale: These references do not resolve inside the specification.

- Gate value `none` is used at line 752 but rule 1 (641-644) defines only `active` and `kept`.
- "Two error codes" (526): only `lesson_not_open` is named in this range.
- "Names in code font are defined in the Technical Plan" (345-346): the CUJs contain no code-font names.
- "Stated in ADR 014" (1235): no ADR 014 exists under docs/adr and the Components list does not create one. The present tense overstates.
- "Stated on the remove dialog" (1230) and "the rollout notes" (1234): neither is in the Screens list or the rollout steps.
- Option letters ("D1, option A", "chose B" at 1145, "option C at the comparison" at 1156) refer to option lists that are not in the document.
- S14 answers "Which events email the learner" and omits the details-changed email.
- "One query" (977) is "a read-only program" in S39.

Action: define each or drop it; write "to be written" for ADR 014.

14. Severity: Nit
    Affected Scope: "Where this design departs from the RFC", line 508; also 88-90 and 507.
    Style Rationale: A table of departures holds a row that argues it is not a departure: "The author reads this as within the RFC". That is an interpretation, not a fact. "Holds in form" and "True in form" hedge the same point, which lines 86-90 concede in substance.
    Action: CALIBRATE. State the departure plainly ("lessons the teacher did not share open at the class's end") and drop the author's reading, or move the row out of the table.

15. Severity: Nit
    Affected Scope: scattered wording and layout.
    Style Rationale: Subjective, colloquial or ambiguous phrases, and uneven wrapping.

- "Attendance decides the certificate and nothing else" (31, 238) parses as "attendance alone decides the certificate", against D3. Use "attendance affects only the certificate".
- Subjective or unsupported: "Honest at the point of sale" (1019); "is embarrassed by a mistaken overturn" (1062); "a percentage means little" (1046); "often does not have the link" (1125); "the usual one" (1154).
- Colloquial: "a move across the island" (146); "is had for Stripe's fee" (1218); "hang off" (192); "leans on" (36).
- Filler: "In one paragraph:" (26).
- Vague: "a thing" (661); "Was it already so at the cancellation?" (634).
- Grammar: "none of which" at 150 follows a list that reads as two or three items; use "neither".
- Count: "three places" (189) against "four places" (733) without naming them.
- Leftover drafting history: "as it now stands" (55, 461, 485, 1088) and the withdrawn rows S6 and S30.
- Undefined acronym: SSG (304).
- Layout: unwrapped or oddly broken lines at 31, 255-256, 675, 701, 967-972, 1037, 1265 and 1271; the bold-period placement varies across the tension bullets.

Action: replace each with the measurable statement or delete it.

KEEP (calibrated; not findings): "The uploader was read, not run" (336-338, 1228), which names the staging check it triggers; the quoted RFC and Part 2 sentences at 177-179 and 503-511, which match their sources; the route and field counts (eight Teach routes, seven learner routes, five `ClassDetail` fields, six strings), which add up.

Coverage

- Read in full: the persona file egm:agents/style.md; the target, lines 1-1329; docs/terms/class-refund-terms.md; docs/terms/held-payout-terms.md.
- Read only by targeted search and short excerpts: scheduled-classes-brief.md (quote checks, open decisions, lines 240-256 and 694-733); scheduled-classes-selling.md (glossary lines 51-54, the lawyer gate, the 15-minute job, the quoted risk row); scheduled-classes-attendance.md (the "Block" definition only).
- Not opened: ADR 010, ADR 012 and ADR 013. I confirmed only that they exist and that no ADR 014 exists.
- Not checked against code or the earlier parts: the claims about existing behaviour, namely the 2-hour media link, the 30-day drop in `GET /me/classes`, "checked in three places", and Part 2's move dialog.
- Target lines 1330 onward were not reviewed. Search hits there were used only to confirm that `file_not_open` and the index names are absent from lines 1-1329.
