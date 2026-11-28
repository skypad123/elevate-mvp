# Stage 9: Implementation Readiness Test

**Target:** `docs/designs/scheduled-classes-materials.md` (Detailed Implementation Plan, lines 1330 to 7275, reviewed in three ranges: A 1330 to 2877, B 2878 to 4877, C 4878 to 7275)

## Reviewer Status

| Reviewer                                 | Status    |
| ---------------------------------------- | --------- |
| `egm-implementation-readiness (range A)` | completed |
| `egm-implementation-readiness (range B)` | completed |
| `egm-implementation-readiness (range C)` | completed |
| `egm-codebase-details (range A)`         | completed |
| `egm-codebase-details (range B)`         | completed |
| `egm-codebase-details (range C)`         | completed |
| `egm-style (whole plan)`                 | completed |

## Report of `egm-implementation-readiness (range A)`

REVIEW: Implementation Readiness, lines 1330-2877 (introduction, shared definitions, Phases 0, 1 and 2)
Target: docs/designs/scheduled-classes-materials.md

Result: no Blockers, 3 Major, 6 Nit. The range is close to executable. Most names the entries cite match the code as read; what I did not check is listed at the end. Nothing was run (read-only).

FINDINGS

1. Severity: Major
   Affected scope: entries 0.4 (lines 1791-1792, 1815-1816), 0.5 (1833, 1860), 2.12 (2707-2710, 2723-2725), R38 (1512-1514), against the cross-phase rule at 1382-1386.
   Finding: The entries tell the implementer to write that the Chinese text is not signed off, and the plan's own rule says it is.

- Entries 0.4 and 0.5 set the "Chinese text" line to "drafted in the catalogs. Not signed off by the author." and the last open item to "is to be signed off by the author".
- The files being copied already say "Signed off by the author on 2026-11-27. Not read by a lawyer." (`docs/terms/class-refund-terms.md` lines 18-19 and 123-124; `docs/terms/held-payout-terms.md` lines 16-17 and 204).
- Entry 2.12 fixes the code comment as "drafted by Claude; needs the author's sign-off before production". The neighbouring group in `apiError.zh.ts` (line 52) reads "signed off by the author on 2026-11-27".
- The override rule only says a "first draft" label is overridden. It gives no replacement text.
  Guidance: State the literal text in each entry.
- 0.4 and 0.5: say whether the "Chinese text" line and the last open item stay as they are in the copied file. If so, delete both sub-bullets, because "with these changes only" then covers it.
- 2.12: give the comment, for example "Class materials: drafted by Claude; signed off by the author on 2026-11-27."
- R38 and the "Why" of 2.12: remove "wait for the author's sign-off".

2. Severity: Major
   Affected scope: Phase 0 preamble (1721-1726), entry 0.1 (1742-1744), against the introduction (1360-1361), the Phase 6 preamble (4884) and the Verification Plan (7246-7248).
   Finding: The staging check for entry 0.1 is a gate the implementer cannot pass from the plan alone.

- 0.1 must be deployed to staging and a PDF upload checked "before the plan page of Phase 6 is built". The introduction says the rollout to staging follows Phase 9 and needs the author's go-ahead.
- The Verification Plan lists the same check under "before the setting goes on in production", which is a different point in time.
- The plan does not say what branch or pull request 0.1 lives on, who deploys it, whether that deploy needs the go-ahead, or what happens if the upload stays on "Processing…".
- "A shipped uploader of the `document` kind" is not named. Two exist: `apps/teach/src/routes/apply-corporate.tsx` line 261 and `apps/support/src/routes/profile-recovery.tsx` line 251.
- Entries 0.2 to 0.6 sit in Phase 0 but are "not part of that release". Where they are committed is left to inference.
- 0.1 has no automated test. `MediaUploader.tsx` matches the entry as read, and `MediaService.complete` returns the view for a row already `ready`, so the change looks sound; its only proof is the manual check.
  Guidance:
- Say that 0.1 is its own pull request to main, who deploys it, and whether Phase 6 is hard-blocked on the result.
- Name the screen to test on.
- Give the fallback if the check fails.
- Say that 0.2 to 0.6 are the first commit of the Part 3 branch.
- Make the Verification Plan line agree on timing.

3. Severity: Major
   Affected scope: entry 1.10 (2171-2211).
   Finding: The fixture and the independence claim cannot both hold, so the test file fails as literally written.

- The fixture has one lesson and one `media_assets` row. The primary key is `(class_id, lesson_id)` and the unique index is `(class_id, media_asset_id)`.
- Cases 1, 2 and 4 each need a plan row for the same class and lesson; cases 2, 3 and 4 each need a file with the one asset. If each "inserts its own", the later inserts hit `23505`.
- Case 4 deletes the draft class, the only class with two blocks, which case 1 needs.
- Case 2 deletes a block that later cases may need.
- So the cases depend on order well beyond the one exception stated for case 5.
- Smaller point: case 4 says its statement is the one `ClassesService.remove` runs. The real one also filters on `status = 'draft'` (`apps/api/src/services/classes.service.ts` lines 574-576).
  Guidance: Pick one and write it down.
- Either each case deletes its own plan and file rows and re-creates removed blocks in a `finally` or `afterEach`.
- Or the fixture gets a lesson and an asset per case, plus a dedicated draft class for case 4.
  State which class and block each case uses.

4. Severity: Nit
   Affected scope: entry 2.13 (2729-2731).
   Finding: "With the event builders of `attendance.test.ts`" cannot be an import. Those builders (`event`, `checkIn`, `overturn`, `mark`, `dispute`, `decision`, `refusal`, `voidedMark`) are unexported locals at lines 36-62 of that test file. The implementer must copy them or extract a helper file that no entry lists.
   Guidance: Say "copied into this file". `npm run check:dupes` only checks package versions, so a copy does no harm.

5. Severity: Nit
   Affected scope: "Optional until filled" (1368-1374) and part F (1705-1719).
   Finding: `packages/core/src/contracts/classes.ts` and `contracts/learning.ts` are edited in Phase 2 (2.8, 2.7) and again in Phases 3 and 5 when the `?` is removed (lines 3437-3439 and 4464-4465). They have no second entry and are missing from part F, so a per-phase write allowlist built from entry headings would refuse those edits.
   Guidance: Add both files to part F with the phase that touches them, or say that the allowlist must include them for Phases 3 and 5.

6. Severity: Nit
   Affected scope: entry 1.3 (2026-2028).
   Finding: "If TypeScript reports a circular initialiser … annotate the callback as `(): AnyPgColumn`" leaves the outcome open. As read, no schema file imports `./learning` except `index.ts` and `relations.ts`, so there is no cycle.
   Guidance: Say "a plain callback; no `AnyPgColumn` import", or drop the sentence.

7. Severity: Nit
   Affected scope: entry 2.9 (2540-2573).
   Finding: Three small details are left to the implementer.

- `uuidSchema` is listed under "Type-only imports" but is a value; the `z` import is not mentioned.
- No message text is given for the three custom issues: a duplicate `lessonId`, the "at least one key" rule, and the https refine. Existing schemas in `contracts/classes.ts` carry fixed messages such as "Use YYYY-MM-DD".
- No issue path is given for the "at least one key" rule.
  Guidance: Give the three messages and the path, or say they are free.

8. Severity: Nit
   Affected scope: phase table (1350), Phase 1 preamble (1894-1895), entry 1.7 "Why" (2143-2146), against R48 (1550-1551) and entry 3.36 (3901).
   Finding: The wording on migrations and grants does not match what is built.

- Phase 1 "delivers … the grants", but no grant statement changes. `packages/db/src/roles.ts` covers new tables through default privileges, and entry 1.9 only proves it.
- Phase 1 and the quoted "One migration" read as if the release has one migration. Entry 3.36 adds a second, hand-written one.
  Guidance: Reword to "no grant change; 1.9 proves the defaults" and "one schema migration here; the terms data migration is 3.36".

9. Severity: Nit
   Affected scope: introduction (1339-1342, 1385-1386).
   Finding: Differences found at build time, and any changed Chinese sentence, go in "that phase's 'As built' note". The range does not say which file and section holds the note. It also does not say whether a changed Chinese sentence stops the phase until the author signs it off again.
   Guidance: Name the location (this file, under each phase heading, as in Part 2), and say whether a changed Chinese sentence halts the phase or only gets listed.

WHAT I READ

- The persona and the standard, in full.
- The target, lines 1330-2877, in full.
- Decision tables D1-D18 and S1-S41, and the specification from 568 to 897 (data model, the rule for "open", learning, the certificate) to judge entry 2.1.
- Lines 2878-3007 and 7155-7275 for cross-references only.
- Code and documents checked against the entries:
  - `packages/web-ui/src/components/MediaUploader.tsx`; `apps/api/src/routes/media.ts`; `apps/api/src/services/media.service.ts` (`complete`)
  - `packages/db/src/schema/` (`classes.ts`, `learning.ts`, `media.ts`, `columns.ts`, `index.ts`, `relations.ts`); `learner-relations.ts`; `roles.ts`; `pglite.ts`
  - `packages/db/scripts/generate.ts`; `packages/db/test/api-role.test.ts`; `packages/db/vitest.config.ts`; the migration folder layout
  - `packages/core/src/domain/` (`attendance.ts`, `lesson-state.ts`, `class-sales.ts` to line 140, `index.ts`)
  - `packages/core/src/contracts/` (`errors.ts`, `classes.ts`, `learning.ts`, `index.ts`)
  - `packages/i18n/test/catalog.test.ts`; `apiError.en.ts` and `apiError.zh.ts`; the glossary in `messages/zh.ts`
  - `docs/terms/class-refund-terms.md` (full); `docs/terms/README.md` (full); `docs/terms/held-payout-terms.md` (header, terms 16-19 and 28-32, section headings)
  - `scripts/check-dupes.mjs`

WHAT I DID NOT GET TO

- GoldfishContext files not opened: `scheduled-classes-brief.md`, `scheduled-classes-attendance.md`, `scheduled-classes-selling.md`, and ADRs 010, 012 and 013.
- The API names in shared definitions part C and R17-R31 (`settleEnd`, `forSeat`, `tryIssue`, the guard-test rules) were not checked against `apps/api`; those belong to the Phase 3-5 reviewers.
- The insides of `class-sales.test.ts`, `lesson-state.test.ts` and `preferences.test.ts`, which entries 2.13-2.16 model on, were checked for existence only.
- The expected SQL of entry 1.7 (constraint and index names) could not be confirmed without generating it. The one index name it predicts follows the pattern of the existing migrations.

## Report of `egm-implementation-readiness (range B)`

REVIEW: Implementation Readiness, lines 2878 to 4877 (Phases 3, 4 and 5) of docs/designs/scheduled-classes-materials.md

Result: no Blockers, 4 Major, 11 Nit. The entries match the code as it stands; every symbol I checked exists with the stated shape. Nothing was run.

1. Severity: Major
   Affected scope: 3.15 (lines 3220-3272), 3.16 (3305-3307), 3.17 (3379-3392), 3.18 (3470-3471).
   Finding and guidance: Twelve new Teach error codes are given a status and details but no message string: `plan_set_started`, `plan_class_ended`, `lesson_not_in_course`, `block_has_materials`, `block_stored`, `block_set_open`, `too_many_class_files`, `file_already_on_class`, `not_a_pdf`, `file_too_large`, `class_not_remote`, `class_not_cancelled`. Only `venue_address_missing`, `lesson_not_open` and `file_not_open` have one. Teach shows the server message verbatim for several of them: Phase 6 uses `errorMessage(error)` at lines 5067-5070, 5138-5140 and 5203-5204, and `packages/web-ui/src/portal/api.ts` returns `error.message`. So the implementer would be writing teacher-facing copy, while the plan says every new Teach sentence is fixed. Add the message for each code to the error table at line 1611 or to the entries. Also say that 409s with details use `new HttpError(409, code, message, details)`, because `errors.conflict` takes no details.

2. Severity: Major
   Affected scope: 3.17, `update()` in the transaction (3376-3395) and `settleEnd` (3340-3367); 3.24 (3640-3642).
   Finding and guidance: Two consequences of the stated order are not written down, and both change what the tests can assert.

- Precedence. `planBlocks()` is unchanged and runs before the transaction. It throws `block_frozen` for a re-dated or removed block with a check-in or manual mark, and `block_has_attempts` for a removed block with refused attempts. So `block_stored` is reachable only for a stored block with no such events. The 3.24 case "Re-dating a stored block is 409 `block_stored` ... also with no attendance and no materials" reads as if an attended stored block also answers `block_stored`. State the order of the five refusals and name the fixture each case needs.
- Rollback. `settleEnd(row.id, now, tx)` writes inside the update's transaction. Any later throw (`block_stored`, `block_has_materials`, `block_set_open`, `capacity_below_taken`, `class_too_late_for_seat`) rolls back the stored end and its `class.end_stored` audit row. A refusal before the transaction (`block_frozen`, `blocks_invalid`, `venue_address_missing`) never reaches `settleEnd`. S20 and S12 say a block edit "stores a due end before it changes anything", and R43 relies on it. The same holds in `cancel()` when it throws `refund_in_progress`.
- Either say that a refused edit leaves no stored end and that tests must not assert `endedAt` after a refusal, or call `settleEnd` in its own transaction before `planBlocks`.

3. Severity: Major
   Affected scope: 4.15 `apps/api/test/storage-local.test.ts` (4286-4295); 4.5 `routes/files.ts`.
   Finding and guidance: The cases need `/api/files/*` backed by `LocalDiskStorage`, but nothing in the repository provides that. `createTestApp` takes only env string overrides and always builds `FakeStorage` (`apps/api/test/helpers/test-app.ts` line 36). `routes/files.ts` answers 404 for a private key unless `storage instanceof LocalDiskStorage`, and it derives the key by stripping `/api/files/` from `c.req.path`. No existing test uses the local driver, so there is no model. Specify the harness: for example a temporary directory, `new LocalDiskStorage(dir, apiUrl, secret)`, and `filesRoutes({ ...t.deps, storage })` mounted at `/api/files` on a bare Hono app. Or add a storage override to `createTestApp` in 3.21.

4. Severity: Major
   Affected scope: 3.36 `packages/db/drizzle/<timestamp>_class_terms_2027_01/migration.sql` (3901-3928).
   Finding and guidance: Four gaps in the one hand-written migration.

- It says "write two statements" without the `--> statement-breakpoint` separator every existing migration uses (see `20261117060810_user_locale/migration.sql`). Without it both UPDATEs go to the driver as one command. I did not check whether the PGlite migrator accepts that; if it does not, every API and db suite fails. Give the file's exact text.
- The `snapshot.json` that `--custom` writes is mentioned but has no entry, unlike 1.8. The rule "each entry is one file" and a write allowlist need it listed.
- "Not shipped if class sales have been switched on in production" is a go or no-go left to the implementer with no alternative path; R48 says no re-acceptance is built. Say who checks, when, and what happens if the check fails.
- No test or verification step is named for it.

5. Severity: Nit
   Affected scope: 5.6 `run`, step 4 (4640-4650).
   Finding and guidance: Candidate selection leaves three choices open: the order within group (a); what happens when group (a) alone exceeds the cap; and how `capped` is computed (a count query, or a limit of cap plus one). State the queries or the rule.

6. Severity: Nit
   Affected scope: 5.6 `finish` (4602-4613).
   Finding and guidance: `finish(row)` must render and email from a certificate row alone, but its other inputs are not named. It needs the user's `email` and `locale` (a read through the enrollment), `certificates.verifyUrl(row.token)`, and the `{ fallbackFonts: await listFallbackFonts(env.CERTIFICATE_FALLBACK_FONTS) }` option that `issueForEnrollment` and `refreshName` pass. Say that `learnerName`, `course` and `teacher` come from the row's snapshot.

7. Severity: Nit
   Affected scope: 4.11 `markComplete` and `recordCompletion` (4165-4178).
   Finding and guidance: `markComplete(seat)` writes `trackEvent` and `recordAudit` "as the base's `recomputeCompletion` does", and the base uses `user.id` for both. On the `recordCompletion` path (issuer and hourly task) there is no user. State whether `actorId` is `seat.userId` or null, and that the event's `userId` is `seat.userId`. Also state what `recordCompletion` returns after a successful mark (`{ completedAt: now, recorded: true }`).

8. Severity: Nit
   Affected scope: 4.11 `page`, steps 4, 5 and 8 (4189-4213).
   Finding and guidance: `facts.input` is built in step 4, before step 5 may set `completed_at`. Step 8 says to call `classCertificateEarned(facts.input)` "with `seat.completedAt` as it stands after step 5" but not how. Say to pass `{ ...facts.input, seat: { ...facts.input.seat, completedAt } }`, or to reload.

9. Severity: Nit
   Affected scope: 3.15 `addFile` and `updateFile` (3240-3267).
   Finding and guidance: Four small points.

- `StorageProvider.get` returns a whole-object stream with no range read. Say to read the first chunk and cancel the stream.
- As worded, a missing object (`head` null) answers 422 `file_too_large`. Confirm that, and say what a null `get` answers.
- `updateFile` with a `blockId` that is not a block of the class has no stated answer. `addFile` says 404.
- "One more than the highest" does not say that the first file in a set has position 0.

10. Severity: Nit
    Affected scope: 4.7 (4009-4012), 5.6 (4566-4568).
    Finding and guidance: `EnrollmentRow`, `ClassFileRow` and `CertificateRow` are used in signatures but are not exported anywhere. `CertificateRow` is a private alias in `certificates.service.ts`, and the other two do not exist. Say where each `$inferSelect` alias is declared and exported.

11. Severity: Nit
    Affected scope: 5.2 `certificate-pdf.ts` (4485-4491).
    Finding and guidance: The class line gives a position and sizes but not the base font passed to `chain.pick` (`text`, `textBold` or `display`), the colour, or how the name is cut (which measure, and whether the ellipsis counts in the width).

12. Severity: Nit
    Affected scope: 4.12 (4243-4244).
    Finding and guidance: "Other path ids are checked as `routes/learning.ts` checks them" points at a file that checks none; it has no `uuidParam`. Say plainly that `lessonId`, `artefactId`, `quizId` and `attemptId` get no guard, because they are matched in memory and answer 404. Only `enrollmentId` and `fileId` are guarded.

13. Severity: Nit
    Affected scope: 3.4 (2942-2945), the rule at 1375-1379, 3.36 (3913-3915).
    Finding and guidance: Three lists of what lands in the one terms commit disagree. Entry 3.4 says entries 3.4 to 3.14 plus the venue step of 3.17. The cross-phase rule lists the constants, the two sentences, the venue step and `release.test.ts`. Entry 3.36 adds itself. The venue tests of 3.29 are in none. Give one list.

14. Severity: Nit
    Affected scope: 3.18 `move()` (3489-3492), 3.31, 3.35.
    Finding and guidance: No case shows that `SeatsService.move` sends the materials sentence with the setting on. 3.31 tests the builder and 3.35 tests the setting off. `apps/api/test/seats.test.ts` has the move-email case (line 248) and is not in the file list. Add a case there or in 3.28.

15. Severity: Nit
    Affected scope: 4.8 item 1 (4048-4052); 3.17 seats step (3396-3405).
    Finding and guidance: Two small points.

- `COURSE_GRAPH`, once moved out of the query, needs `as const` (as `SUMMARY_RELATIONS` has) or drizzle's result type widens and `EnrollmentGraph` changes.
- `changedSeats` takes `what.venue: boolean`, but no step reads it. Drop it or say what it changes.

What I read

- The persona and the standard, in full.
- The target: lines 30-139 (D1 to D18 and the tensions), 440-566 (S1 to S41 and the components), 715-834, 1330-1720 (introduction and shared definitions), and my range 2878-4877 in full.
- For cross-checks outside my range: entries 1.1 to 1.3 and 2.1 to 2.3, 2.6 to 2.9, and four short Phase 6 passages on how Teach words errors.
- Code under .:
  - `apps/api/src/services`: `classes.service.ts` (nearly all), `learning.service.ts`, `certificates.service.ts`, `audit.service.ts`, `seats.service.ts` (`move`, `cancel`), `attendance.service.ts` (`listForLearner`); `media.service.ts` and `release.service.ts` by search.
  - `apps/api/src/routes`: `classes.ts`, `learning.ts`, `teach-classes.ts`, `dev.ts`, `files.ts`.
  - `apps/api/src`: `middleware/classes-enabled.ts`, `providers/storage/{types,local-disk,fake}.ts`, `release.ts`, `seed.ts`; `env.ts`, `lib/errors.ts`, `lib/certificate-pdf.ts`, `emails/class-sales.ts` and `analytics.service.ts` by search.
  - `apps/api/tsup.config.ts`, `packages/db/scripts/generate.ts`, one existing migration, `packages/web-ui/src/portal/api.ts`.
  - Searches of the API tests: `test-app.ts`, `role-routes.test.ts`, `classes.test.ts`, `class-checkout.test.ts`.

What I did not get to

- The eight GoldfishContext files (the brief, the Part 1 and Part 2 designs, ADRs 010, 012 and 013, the two terms files). I judged against the code instead.
- `providers/storage/s3.ts`, the body of `createVideoMedia`, the i18n catalog files beyond a search, and the full bodies of `role-routes.test.ts` and `certificate-pdf.ts`.
- The rest of the plan (Phases 0, 6 to 9, the Verification Plan) beyond the passages named above.

## Report of `egm-implementation-readiness (range C)`

REVIEW: implementation readiness, lines 4878 to 7275 (Phases 6 to 9 and the Verification Plan)
Target: docs/designs/scheduled-classes-materials.md

Verdict: no Blocker; 3 Major and 9 Nit findings. The range is otherwise actionable: every file path, function, prop, Terraform resource and workflow step I checked against the repository exists as the entries describe it. Nothing was run.

Findings, most serious first.

1. Severity: Major
   Scope: entry 6.6 (lines 5124 to 5141), with entry 6.2 (lines 4934 to 4937) and entry 6.5.
   Finding: Following 6.6 as written discards a teacher's unsaved lesson assignments whenever they touch a file.
   - 6.6 holds assignments in local state, "refilled whenever the plan query's data changes".
   - 6.2 makes every file add, rename, move, reorder and remove write the answered plan into `classKeys.plan` with `setQueryData`.
   - `ClassFiles` is mounted on the same page, inside each set card.
   - The failed-save path has the same conflict. It says only the refused lessons "go back to their stored set", then calls `plan.refetch()`. A refusal happens because the server's view changed, so the refetch refills every lesson.
   - How long the per-lesson refusal sentences stay on screen is not stated.
     Guidance: state the refill rule. Options: refill only when `plan.lessons` changes and keep the entries the user has changed; or disable the file actions while `isDirty`. Say when the inline refusal sentences clear.

2. Severity: Major
   Scope: Verification Plan step 12 (lines 7241 to 7244), against entry 6.11 (lines 5282 to 5288) and entry 6.12.
   Finding: Step 12 cannot be carried out as written.
   - "Remove a stored block (refused)": 6.11 hides the remove button for `row.stored` and locks its inputs, so Teach never sends the request. The 409 `block_stored` cannot be seen through the form.
   - "Re-date a started block that holds lessons (refused)": 6.11 keeps `locked = disabled || row.frozen || row.stored`. Every started block in the classes of steps 1 to 5 has a check-in, so it is frozen, and after step 5 it is also stored. The step needs a separate class with an active seat, a started block that has lessons and no check-in or mark, and no stored end. The plan does not say so.
     Guidance: name the class setup for step 12. Reword the third edit as "see the row locked with the S24 sentence", or as an API call that shows 409 `block_stored`.

3. Severity: Major
   Scope: Verification Plan, walkthrough and "Not verified" (lines 7199 to 7244, 7259 to 7260); entry 6.4 Why (lines 5028 to 5029); R45.
   Finding: Under R45 the walkthrough is the only proof of the Teach screens, and these Phase 6 behaviours have neither a helper test nor a step:
   - 6.5: rename, move (including the S40 limit on the select), reorder, the remove dialog, and the 50-file message. Step 1 only adds one PDF.
   - 6.6: the `plan_set_started` and `plan_class_ended` inline sentences, the cancelled and ended boxes, and the read-only state for non-managers.
   - 6.10: the D12 warning as rendered, the "Added after the class ended" caption, and "Times fixed" for a stored block.
   - 6.12: putting a removed row back on `block_has_materials` (the most intricate UI logic in the phase), `venue_address_missing`, and the R44 course hint.
   - 6.13: the version heading on the terms card.
   - "Not verified" lists steps 1, 7, 8, 9 and 11 as the Teach proof and leaves out steps 10 and 12.
     Guidance: add walkthrough steps for these, or list them under "Not verified" so the gap is accepted knowingly.

4. Severity: Nit
   Scope: Verification Plan, local walkthrough (lines 7199 to 7244).
   Finding: Steps 2 to 5, 7, 11 and 12 need blocks to start and end, and the class page reads the real clock. Only step 6 has a clock mechanism (the dev route's `now`). The plan does not say how time passes locally, or how many classes and learners to set up. Steps 7, 11 and 12 each need their own class. The staging notes say "short blocks"; the local walkthrough says nothing.
   Guidance: state the method, for example blocks a few minutes long starting shortly after publish, and list the classes and learners the 12 steps need.

5. Severity: Nit
   Scope: entry 6.5 (lines 5037 to 5063).
   Finding: Four small choices are left open.
   - `SortableList.onReorder` is `(ids: string[]) => void` (`apps/teach/src/components/sortable-list.tsx`). The entry says to send "the moved file's new 0-based place" and gives no rule for finding the moved file from two orderings. The list renders server data, so the row snaps back until the answer arrives; no optimistic order is specified.
   - "Move to" is "a NativeSelect": whether it saves on change, and its placeholder option, are not stated.
   - The Rename dialog's buttons are not named, though every other dialog's are.
   - `MediaUploader.onChange` is typed `MediaAssetView | null`; the null case is not mentioned.
     Guidance: fix each in the entry.

6. Severity: Nit
   Scope: entry 6.6 (lines 5080 to 5084).
   Finding: "When `detail.plan === null` it … reads nothing else. Otherwise `usePlan(id, !!detail)`." A hook cannot be called conditionally. The literal `enabled` value fires GET `/plan` while the setting is off, and the route answers 404.
   Guidance: write `usePlan(id, !!detail && detail.plan !== null)`.

7. Severity: Nit
   Scope: entry 6.8 (lines 5171 to 5184).
   Finding: The joining dialog's starting values on "Change joining details" are not stated. S34 requires the link on every save, so empty fields would make a manager retype it. The Save and Cancel labels are not given, and neither is the card's state while `useJoiningDetails` loads or fails.
   Guidance: say the fields start from the current `url` and `note`; name the buttons and the loading and error states.

8. Severity: Nit
   Scope: entries 7.3, 7.5, 7.7, 7.9 and 7.11 (lines 5469 to 5471, 5513 to 5517, 5539 to 5540, 5572 to 5574, 5599 to 5601, 5629 to 5630), against the rule at lines 1382 to 1386.
   Finding: These entries tell the implementer to write the code comment "drafted by Claude; needs the author's sign-off before production". The cross-phase rule says the text was signed off on 2026-11-27. The zh files already carry "signed off by the author on 2026-11-27" (for example `packages/i18n/src/messages/areas/learnerClass.zh.ts` line 3). The rule overrides "first draft" but does not give the comment to write. 7.11 says a comment "stays" that the repository has since reworded (`learnerCheckout.zh.ts` lines 49 to 50).
   Guidance: give the literal comment for each file, in the form the repository now uses.

9. Severity: Nit
   Scope: entry 7.26 (lines 5906 to 5931).
   Finding: A Trail item is given "its status and percent as the self-paced overview shows them". The overview (`apps/learner/src/app/learn/[enrollmentId]/index.tsx`) also passes `summary`, a meta of artefact count and minutes, and `requires`. Whether these carry over is not stated. In `ClassOutside`, "each closed lesson shows its own reason as its meta" does not say whether the reason replaces that meta or is added to it.
   Guidance: list the `TrailItem` fields a class lesson gets, and say "replace" or "append".

10. Severity: Nit
    Scope: entry 7.16 (lines 5725 to 5737); entry 7.27 (lines 5958 to 5962); entry 7.28 item 3 (lines 5987 to 5990).
    Finding: Three small gaps.
    - 7.16 says "the catalog has `apiError.<code>.<reason>`" without saying how that is tested. A typed key needs a fixed table: three reasons for a lesson, two for a file.
    - 7.27 has no fallback for a `mark_open` line whose block has `manualMark` null.
    - 7.28 names the check-in banner's text and testID but not its component or tone.
      Guidance: name the per-code reason table, the fallback, and the banner's form.

11. Severity: Nit
    Scope: Phase 7 preface (lines 5387 to 5390), against the phase table (line 1356) and the Verification Plan (lines 7164, 7249 to 7250).
    Finding: The preface ends the phase with typecheck and test plus an iOS and Android dev-build check. The table ends it with typecheck, test and `npx expo-doctor`. The Verification Plan puts the device check under staging, before production. It is unclear whether the device check gates Phase 7 or the rollout, and whether expo-doctor is a phase exit.
    Guidance: make the three places agree.

12. Severity: Nit
    Scope: entry 9.1 (line 6604); entry 9.9 (lines 7097 to 7101), against entry 9.7 (lines 7003 to 7004) and line 7269.
    Finding: Two stale or conflicting statements.
    - 9.1 says "The file is untracked until the author asks for a commit". The design is committed (4c50c7a); only the reviews folder is untracked.
    - 9.9 makes "a lawyer has read the reworded term 5 and term 17" a condition before the release is deployed. 9.7 and rollout step 2 ask only for the author's sign-off, and the Verification Plan records that no lawyer has read them. Which gate holds, and for staging or production, is left to whoever writes the runbook.
      Guidance: drop the stale line; settle the lawyer gate in one place.

What I read

- The persona and the standard, in full.
- The target: lines 30 to 119 (D1 to D18 and the tensions), 440 to 549 (S1 to S41), 930 to 985, 1278 to 1329, 1330 to 1720 (introduction and shared definitions), and my range 4878 to 7275 in full.
- For cross-checks in the target: entries 2.1 (head), 2.8, 2.9, 2.11, 2.12, 3.20, 3.25 and 5.1, and the list of test-file entries.
- Repository files checked against the entries:
  - Teach: `package.json`, `vite.config.ts`, `src/lib/classes.ts`, `src/lib/keys.ts`, `src/components/sortable-list.tsx`, `src/components/class-schedule-editor.tsx`, `src/routes/classes/form.tsx`; and by grep or in part `detail.tsx`, `seat-dialogs.tsx`, `settings.tsx`, `router.tsx`.
  - web-ui: `MediaUploader.tsx`, `portal/api.ts`.
  - Support: `src/lib/class-sales.ts` (grep).
  - Learner: `jest.setup.ts`, `src/lib/classes.ts`, `learning.ts`, `api-error.ts`, `sign-in-redirect.ts`, `src/components/Trail.tsx`, `CertificateCard.tsx`, `src/app/_layout.tsx`, `class/[enrollmentId].tsx`, `learn/[enrollmentId]/lesson/[lessonId].tsx`; in part `checkout/class/[classId].tsx`; by grep `QuizRunner.tsx`, `ClassSeat.tsx`, the check-in screen and the overview.
  - Core: `contracts/classes.ts`, `contracts/learning.ts`.
  - Infra: `scheduler.tf`, `alarms.tf`, `api.tf`; by grep `iam.tf`, `outputs.tf`, `variables.tf`, both `envs/*/main.tf` and tfvars examples; `.github/workflows/deploy.yml` lines 94 to 209.
  - Root `package.json` and `biome.json`.
  - Anchors only, by grep: `AGENTS.md`, `infra/README.md`, `docs/spec.md`, `docs/runbooks/deploy.md`, `docs/runbooks/analytics.md`, ADR 003, ADR 012, `docs/designs/teacher-profiles.md`.

What I did not get to

- The GoldfishContext files were not read in full: the brief, Part 1, ADR 010, ADR 013 and the two terms files were not opened; Part 2 only at its Verification Plan; ADR 012 by grep only.
- Phases 0 to 5, beyond the entries named above. Where my range depends on them (the lesson `status` the API gives a closed lesson, `CertificateVerification.class`, the server's meaning of `position`), I took them as written.
- The specification, lines 120 to 440 and 550 to 930.
- The full bodies of `detail.tsx`, `seat-dialogs.tsx`, `settings.tsx`, `QuizRunner.tsx`, `ClassSeat.tsx`, the check-in screen, the existing learner tests, `infra/README.md`, `deploy.md`, `AGENTS.md` and the i18n English catalogs. The exact insertion points that 9.5, 9.7 and 9.9 name (item numbers inside lists) were not confirmed line by line.
- Whether `npm run lint` (Biome 2.6.6) checks Markdown, as Phase 9 states, was not confirmed.

## Report of `egm-codebase-details (range A)`

REVIEW of docs/designs/scheduled-classes-materials.md, lines 1330-2877 (introduction, shared definitions, Phases 0-2), against the implementation-readiness standard and the code.

Verdict: one Blocker, two Major, seven Nits. Most statements about existing code in this range are correct. Nothing was run; every finding comes from reading.

## Findings

**1. Blocker — sign-off status of the Chinese text. R38 (lines 1512-1514), entry 0.4 (1791-1792, 1815-1816), entry 0.5 (1833, 1860), entry 2.12 (2707-2710, 2723-2725).**

- R38 says "Older email strings are left for the author's sign-off pass". The repository already records that sign-off (commit 9052947):
  - `packages/i18n/src/messages/areas/email.zh.ts:41` reads "Classes: drafted by Claude; signed off by the author on 2026-11-27."
  - `apiError.zh.ts:52`, `learnerCheckout.zh.ts:49`, `learnerClass.zh.ts:3` and `teachSettings.zh.ts:33` say the same.
- Entries 0.4 and 0.5 tell the implementer to write the Chinese-text line as "drafted in the catalogs. Not signed off by the author." and the last open item as "is to be signed off by the author".
  - `docs/terms/class-refund-terms.md:18-19` and `:123-124` now say "Signed off by the author on 2026-11-27".
  - `docs/terms/held-payout-terms.md:16-17` and `:204-205` say the same.
- Entry 2.12 dictates the code comment "drafted by Claude; needs the author's sign-off before production", against the file's own convention at line 52.
- The plan's cross-phase rule (1382-1386) says the Chinese is signed off and overrides entries that call a sentence a first draft. It gives no replacement wording for these literal lines.
- Rationale: the implementer must choose what a terms file's review-status line says, and the literal instruction reverses a recorded fact. The build is unaffected. It is a Blocker under the persona's "contradicts the code" rule.
- Recommendation: rewrite those lines to the signed-off wording and correct R38.

**2. Major — entry 1.10 (lines 2171-2215), `packages/db/test/class-materials.test.ts`: the cases cannot be built as described.**

- The fixture has one lesson, one `media_assets` row, a draft class with two blocks and a published class with one block.
- The entry says each case "inserts its own" plan row or file and that cases "do not depend on their order" except case 5.
- With primary key `(class_id, lesson_id)` and unique `(class_id, media_asset_id)`:
  - Cases 1, 2 and 4 each need a plan row for the same (draft class, lesson).
  - Cases 2, 3 and 4 each need a file for the same (draft class, asset).
  - Case 2 leaves both rows behind at `block_id` null and deletes one of the draft's two blocks.
  - Case 3's "second row is refused" would then refuse its first insert.
  - Case 4 deletes the draft class, so case 5 has no plan row for the lesson unless it adds one on the published class.
- Rationale: the implementer must design clean-up or extra fixture rows, which the standard forbids.
- Recommendation: give each case its own class, lesson and asset ids, or state the clean-up and the required order.

**3. Major — file boundary: the `?` removals. Cross-phase rule (1368-1374), Part F (1705-1719), entries 2.7 (2505-2506) and 2.8 (2514-2515).**

- The plan's rule is "Each entry is one file" (1365), and Part F is the index of files changed in more than one phase.
- `packages/core/src/contracts/classes.ts` is edited again in Phase 3, inside the `classes.service.ts` entry (line 3437-3439).
- `packages/core/src/contracts/learning.ts` is edited again in Phase 5 (line 4464).
- Neither file has a Phase 3 or Phase 5 entry heading, and neither is in Part F. The only `packages/core` headings after Phase 2 are 3.4 and none in Phase 5.
- Rationale: a per-phase write allowlist built from entry headings or Part F would reject these edits. The standard asks for an explicit file list fit for that allowlist.
- Recommendation: add one-line entries for the two contract files in Phases 3 and 5, and list them in Part F.

**4. Nit — entry 0.1 (lines 1734-1738), `packages/web-ui/src/components/MediaUploader.tsx`.**

- The "Otherwise: `pollUntilReady`" branch cannot be reached. `MediaService.complete` (`apps/api/src/services/media.service.ts:125-140`) either returns a `ready` view or throws 409 `not_storage_backed`, 409 `upload_incomplete` or 404.
- The entry has no automated test. `packages/web-ui` has no test files, so the only check is manual on staging after deploy.
- Recommendation: say the branch is defensive, and add a local-disk manual check as a step before the staging one.
- The rest of the entry matches the code: the route answers `{ asset }` (`apps/api/src/routes/media.ts:31-34`), and `apps/teach/src/lib/courses.ts:235-237` already uses the same call.

**5. Nit — entries 0.4 and 0.5, Version line (1785-1787, 1827-1829).**

- The literal text puts the Markdown link inside a code span: `` `[2026-12](./class-refund-terms-2026-12.md)` ``. Copied as written, it renders as text, not a link.
- Recommendation: write it as ``[`2026-12`](./class-refund-terms-2026-12.md)``.

**6. Nit — Phase 0 leaves `docs/terms` and the code disagreeing through Phases 1-2 (1375-1379, 1754-1761).**

- After 0.4 to 0.6 the terms files and README say `2027-01`, "carried in the code as `REFUND_TERMS_VERSION`".
- `packages/core/src/domain/class-sales.ts:47,49` and the catalog comment at `learnerCheckout.en.ts:88` still say `2026-12` until Phase 3.
- `docs/terms/README.md:17-19` makes the terms file the source, so by its own rule the catalogs are wrong in that window. The plan acknowledges this.
- Recommendation: move 0.2 to 0.6 into Phase 3's terms group; nothing in Phases 1-2 needs them.

**7. Nit — Part B error table (line 1627) and R32 (1498-1499): `venue_address_missing`.**

- The plan presents it as a new top-level 422 code.
- The same string already exists as a value in `details.problems` of 422 `class_not_publishable` (`apps/api/src/services/classes.service.ts:530-536`).
- The "existing codes are reused" list (1629-1632) does not mention the overlap.
- Recommendation: state that the string now has two roles, so the Teach wording is not assumed shared.

**8. Nit — entry 2.11 (line 2678): the anchor "after the 'Selling a class' keys".**

- `packages/i18n/src/messages/areas/apiError.en.ts` has no group comments. The group is the unlabelled last block, lines 59-74, ending at `apiError.seat_has_no_payment`.
- Only `apiError.zh.ts:52` and `errors.ts:61` carry the label.
- Recommendation: name the key.

**9. Nit — entry 1.3 (lines 2026-2028): the conditional "If TypeScript reports a circular initialiser…".**

- No cycle exists. `packages/db/src/schema/learning.ts` imports only `./commerce`, and `./classes` does not import `./learning`.
- If the fallback is kept, the entry omits that `AnyPgColumn` must be imported in `learning.ts`.
- Recommendation: state that a plain callback is used and drop the conditional.

**10. Nit — phase table, line 1350: "…the migration and the grants".**

- No entry changes `packages/db/src/roles.ts`.
- The new tables are covered by the existing `grant … on all tables in schema public` and the default privileges (`roles.ts:34,38`). Entry 1.9 only tests them.
- Recommendation: reword to "a test of the grants".

## Checked and found correct

- **Entry 0.1:** the `handleFile` put branch, `putWithProgress`, `stopPolling`, `pollUntilReady` and `unwrap` exist as named; the S3 row is inserted `pending`, and the local PUT route sets `ready`.
- **Entries 0.2 to 0.6:** 13 refund terms and 32 held-payout terms; term 17 and 18 wording; the "17, 18" row; the README rule "Every file states its version"; keys `learnerCheckout.terms.changes.5`, `classSales.term.17.lead` and `classSales.term.17` exist.
- **Entries 1.1 to 1.6:**
  - `reviewNote` is the last column of `classes`; `releasedRunId` uses `AnyPgColumn`.
  - `revokedAt` is the last column of `certificates`; `enrollmentId` is unique.
  - The `id()`, `createdAt()` and `updatedAt()` helpers exist.
  - The sorted export position, the `tables` position after `attendanceEventLocations`, and the single `defineRelations` call are as described.
  - The schema guard's key regex does not match the new relation keys.
  - `learner-relations.ts` is as described.
- **Entries 1.7 to 1.10:**
  - `npm run db:generate -- --name …` resolves to `scripts/generate.ts`, which re-checks the `init` extensions.
  - Migrations are folders holding `migration.sql` and `snapshot.json`.
  - The index name pattern matches `class_blocks_class_id_position_index`.
  - The counts are right: 12 foreign keys, and 6, 9 and 5 columns.
  - `createPgliteDb({ apiRole })` exists; `vitest.config.ts` has no include list.
  - `ClassesService.remove` runs `delete from classes` for a draft.
  - No row type is built by hand, so new nullable columns break no typecheck.
  - `migration-guard.test.ts` reads only the `init` migration.
- **Entry 2.1:** `seat_refunds` has `class_id` and `cancellation_id`; `attendanceState` returns every state the reason mapping names.
- **Entries 2.2 to 2.10:**
  - `moneyAttendance` has the two inline tests; the 7-day edge matches `attendanceState`.
  - `computeLessonStates` already limits `resume` to available and in-progress lessons.
  - `withdrawal` takes `classChangedAt`.
  - Both index files' sort positions are right.
  - `enrollment_inactive`, `class_cancelled`, `terms_changed`, `block_frozen` and `terms_version` exist.
  - `CertificateView.teacherName`, `ClassBlockView.removable`, `ClassDetail.seatsWithChangeRight`, `LearnerClass` and `SyllabusLesson.prerequisiteIds` exist.
  - No test or map breaks when two codes join `USER_ERROR_CODES`.
- **Entries 2.11 to 2.16:** the catalog test rules, the `satisfies` typing of the zh file, `errorMessage`'s last line, and the test files and `describe` names cited all exist.
- **Shared definitions:**
  - `POST /dev/release-run` exists; `RunLock` and `TakeRunLock` are exported from `release.service.ts`.
  - `simpleEmail`, `manualMarkEmail` and `seatMovedEmail` are in `emails/class-sales.ts`.
  - The support label "Withdrew after a time change" exists; `expo-web-browser` is installed.
  - Teach already sends its compiled-in terms constant, and the learner checkout sends `view.refundTermsVersion`.
  - R17's three rules pass on today's source.

## Not reached or not verifiable

- The 23001 versus 23503 claim in entry 1.10: no document in the repository states which Postgres version PGlite 0.5.16 embeds. The regex accepts both codes.
- Entry 1.8's `"dimensions": 1` for array columns: the field exists in snapshots, but no array column exists yet to compare.
- Whether `delete from classes` passes with `block_id` set to restrict while `class_id` cascades. I expect it to pass on Postgres 17, but it was not run; case 4 of entry 1.10 is the first proof.
- The contents of `class-guards.test.ts`, `classes-setting.test.ts` and `seed-classes.test.ts` (existence only), and the builders inside the core test files.
- The infra claims in R19, R29 and R46.
- The background files: the brief, the selling design, ADRs 010, 012 and 013 were not opened. Of the attendance design I read lines 1318-1326. `held-payout-terms.md` was read by search only.
- Plan lines 2878-7275, apart from spot reads at 2960-3020, 3425-3446 and 4422-4445 to check cross-references.

Files read in full or in the relevant part: the persona and the standard; target lines 1-130, 440-559, 568-715, 760-889 and 1330-2877; and about 35 source files under `packages/web-ui`, `packages/db`, `packages/core`, `packages/i18n`, `apps/api`, `apps/teach` and `docs/terms`.

## Report of `egm-codebase-details (range B)`

REVIEW of docs/designs/scheduled-classes-materials.md, lines 2878 to 4877 (Phases 3, 4 and 5), against the implementation-readiness standard.

Verdict: no Blocker. I found no statement about existing code that the source contradicts; the names, signatures, call sites, test names and counts I checked all match. The range does not yet meet the Zero-Decision Rule: 5 Major and 8 Nit findings follow, most serious first. Every entry is marked Create or Modify.

**1. Major. Entries 3.15, 3.16, 3.17 (lines 3220-3272, 3306-3307, 3379-3392). The new Teach error codes have no message text, and Teach shows that text to the teacher.**

- Phase 6 displays `errorMessage(error)` for these codes (lines 5067-5070, 5138-5140, 5203).
- `packages/web-ui/src/portal/api.ts` lines 50-58 returns `error.message`, which is the API's message string.
- The range fixes a message only for `venue_address_missing`, `lesson_not_open` and `file_not_open`.
- Left to the implementer: `too_many_class_files`, `file_already_on_class`, `not_a_pdf`, `file_too_large`, `plan_set_started` (file move), `lesson_not_in_course`, `class_not_remote`. Also unworded, though Teach words some itself: `plan_class_ended`, `block_stored`, `block_has_materials`, `block_set_open`, `class_not_cancelled`.
- The plan's own rule (line 1387) says the new Teach sentences are fixed in the entries; these are not.
- Related: `errors.conflict` in `apps/api/src/lib/errors.ts` line 34 takes no `details`. The 409s that carry `{ lessonIds }`, `{ fileId }` or `{ blockId }` need `new HttpError(409, ...)`, as `blockError` and the `conflict` helper in `seats.service.ts` do. The entries do not say so.
- Recommendation: add a code-to-message table to part B, and name the constructor for the 409s with details.

**2. Major. Entry 5.6, `finish` (lines 4602-4608). The class certificate PDF is rendered without the fallback fonts, and the required inputs are not named.**

- The entry says only "`renderCertificatePdf` with the row's snapshot and its `class`".
- Both existing callers pass `{ fallbackFonts: await listFallbackFonts(env.CERTIFICATE_FALLBACK_FONTS) }` (`apps/api/src/services/certificates.service.ts` lines 62-72 and 151-161).
- The second argument defaults to `{}` (`apps/api/src/lib/certificate-pdf.ts` lines 134-148), so omitting it compiles.
- Without it, glyphs the bundled fonts lack are dropped: a Chinese learner name prints as `Learner <token>` and a Chinese class name loses characters.
- Tests 5.14 and 5.16 only assert "does not throw", so nothing catches it.
- `fallbackFonts`, `listFallbackFonts` and `CERTIFICATE_FALLBACK_FONTS` appear nowhere in the plan.
- `CertificateInput` also requires `verifyUrl`, `token` and `issuedAt`; the entry does not say they come from `certificates.verifyUrl(row.token)` and the row.
- Recommendation: spell out the full `renderCertificatePdf` call, and add a case that a Chinese learner name survives with a fallback font.

**3. Major. Entry 3.36 (lines 3901-3928). The hand-written migration omits the statement separator, lists one of two files, and has no test.**

- The entry says "write two statements in it" and never mentions `--> statement-breakpoint` (the string appears nowhere in the plan).
- Every generated migration here uses that marker, and `packages/db/scripts/generate.ts` lines 41-43 writes it between statements itself.
- Drizzle's migrators split a file on the marker and run each piece as one statement. Every API test migrates PGlite through `packages/db/src/pglite.ts` line 34.
- Two `UPDATE`s in one piece are therefore expected to fail on PGlite ("cannot insert multiple commands into a prepared statement") and take the whole suite down. I inferred this from reading and did not run it.
- The entry heading names only `migration.sql`, but the command also writes `snapshot.json` in the same folder. That is a second created file outside the stated boundary.
- No test covers the migration, for example a row at `2026-12` reading `2027-01` afterwards.
- Recommendation: give the file's exact text with the marker, list `snapshot.json`, and add one db test.

**4. Major. Entry 3.15, `addFile` (lines 3240-3247). The byte check is under-specified against the storage interface.**

- `StorageProvider.get` has no range (`apps/api/src/providers/storage/types.ts` line 28).
- On S3 it sends a whole-object `GetObjectCommand` and returns a web stream (`apps/api/src/providers/storage/s3.ts` lines 89-103).
- "The first five bytes from `deps.storage.get`" does not say how the bytes are read or that the rest of the stream (up to 25 MiB) is cancelled. The fake storage in tests will not show an unreleased S3 body.
- `get` returning null after `head` succeeded is not covered.
- "`head` must exist with a size up to `MAX_UPLOAD_BYTES.document`, else 422 `file_too_large`" reports a missing object as too large.
- Recommendation: state the read (reader, first chunk, `cancel()`), the answer for a null `get`, and a separate answer for a missing object.

**5. Major. Entry 5.6, `forSeat` and `finish` (lines 4609-4622); tests at 4792-4797. Route 7's behaviour when `finish` throws is undecided.**

- `finish` rethrows when the mailer fails (after resetting `emailed_at`), and a storage `put` can throw.
- `tryIssue` callers are protected: `onCompleted` logs (5.7), and `run` counts the failure.
- `forSeat` calls `finish` directly on an existing row, so a mailer outage makes `GET /me/classes/:enrollmentId/certificate` answer 500 for an issued certificate. S27 says an issued certificate can be read whatever the seat's state.
- The spec text (lines 780-784) does not settle it, and 5.16 has no case for it.
- Recommendation: decide whether `forSeat` catches and logs a `finish` failure and still answers the view; add the test.

**6. Nit. Entry 4.11, `page` step 8 (lines 4204-4213) with entry 4.7 step 4 (lines 4030-4035). The certificate test needs a value the entry does not say how to get.**

- `facts.input` is built by `forSeat` in step 4, before step 5's `markComplete`.
- Step 8 asks for `classCertificateEarned(facts.input)` "with `seat.completedAt` as it stands after step 5".
- `markComplete` returns a boolean, not the time. The implementer must choose between patching the input and reloading the facts.
- No listed test covers "the read that records completion also issues".

**7. Nit. Entry 4.15 (lines 4286-4295). No harness for the local driver is described.**

- `createTestApp` hard-codes `FakeStorage` and accepts only env overrides (`apps/api/test/helpers/test-app.ts` lines 19-36).
- `/api/files/*` serves a private key only when `storage instanceof LocalDiskStorage` (`apps/api/src/routes/files.ts` line 21).
- No existing test builds a `LocalDiskStorage`. The entry should say how the app is built (root directory, secret, API URL).

**8. Nit. Entry 4.12 (lines 4242-4244). "Other path ids are checked as `routes/learning.ts` checks them" describes a check that does not exist.**

- `apps/api/src/routes/learning.ts` guards no path id.
- The behaviour is still correct: `lessonId`, `artefactId`, `quizId` and `attemptId` are only compared in memory in `learning.service.ts` and answer 404.
- Recommendation: say these four get no route guard and why that is safe.

**9. Nit. Entry 3.17 (lines 3410-3423). Two small gaps in the email step.**

- `ClassesService` has only `deps` (`apps/api/src/services/classes.service.ts` line 202). The entry does not say how it gets a `ClassNoticesService` (a field or built inline). Either is safe, since that service holds no `ClassesService`.
- Neither `update()` nor `setInstructor()` reads the two users' names today. The entry does not say where that read goes, or where the `detailsChanged` call sits relative to the existing `class.updated` and `class.instructor_changed` audit writes.

**10. Nit. Entry 3.21, `createDocumentMedia` (lines 3559-3565). The insert's column list is incomplete.**

- It omits `storageKey`, which `addFile` reads.
- It gives no default for `filename`, which is NOT NULL (`packages/db/src/schema/media.ts` line 34).

**11. Nit. Entry 3.15, `updateFile` (lines 3255-3267). Three behaviours are unstated.**

- A request that changes nothing: `setLessons` and `joining.set` define their no-op, this does not.
- A `position` beyond the set's length.
- What `fields` holds in the audit row.

**12. Nit. Entry 4.11, `markComplete` and `recordCompletion` (lines 4165-4178). The audit actor is undefined for the task.**

- "As the base's `recomputeCompletion` does" means `actorId: user.id` (`apps/api/src/services/learning.service.ts` lines 456-466).
- `recordCompletion` has no user. The entry should say whether the `enrollment.completed` audit row and the event carry the seat's `userId` or null when the certificates task records completion.

**13. Nit. Entry 5.2 (lines 4485-4491). The class line's drawing is not fully fixed.**

- No base font is named for `chain.pick`, and no colour.
- The entry does not say how the width is measured when a fallback font is picked, or which ellipsis character is used.
- The neighbouring lines in `apps/api/src/lib/certificate-pdf.ts` lines 198-211 fix all of these.

**Checked and found accurate**

- 3.17 and 3.19: `blockView` has exactly three callers; `timesChangedSeats` and `TimesChangedSeat` exist as described; `update()`, `setInstructor()` and `detail()` have the structure the entry edits.
- 3.18: `cancel()` has the stated order and is the single path for both cancellations; `move()` is where `seatMovedEmail` is sent.
- 3.9: line 209 of `release.test.ts` is the only API test pinning `'2026-12'`.
- 3.13: `classScreen` is private; the paragraph positions match.
- 3.20 and 3.22: the route order, `requireProfile` taking one capability, the role table (writer and staff hold `class.read`, not `class.manage`), and the `ROUTES`, `allowed()` and `CLASS_MANAGE_ROUTES` structure. The six `class.manage` additions count correctly.
- 3.36: `npm run db:generate -- --custom --name ...` does pass its arguments through; both columns exist.
- 4.1 to 4.6: the storage signatures, the `file` signing purpose, the fake's URL, the `files.ts` flow, and `asset_not_ready` as a 409. The storage index re-exports `types`, so no extra file is touched.
- 4.8: four `trackEvent` calls; the four gate positions; `LessonProgressView` exists; `learnerDb` has `query.courses` with `liveLessons`.
- 4.9 and 4.10: `RECENT_REFUND_MS`, the list loop, `seat_refunds.classId` and `cancellationId`, and the private `view`.
- 4.21 and 5.19: no existing file breaks the new guard rules. Only `learning.service.ts` names `s.artefactProgress` or `s.quizAttempts`, only `certificates.service.ts` inserts certificates, and no full-client enrollment read names `progress`, `attempts` or `certificate`.
- `schema-guard.test.ts` is satisfied by the range as written.
- 5.1, 5.8, 5.9, 5.10, 5.11, 5.13: all match the code (seven entries becoming nine, `and` and `sql` already imported, the `release.ts` and `seed.ts` shapes, `releaseRunSchema`, `RunLock`, `TakeRunLock` and `advisoryRunLock`).
- No typed `ClassDetail` or `CertificateView` fixture in Teach, Support or the learner app breaks when the `?` is removed.
- No test pins the reworded sentences.

**What I read**

- The persona and the standard.
- The target: lines 40-129 (D1 to D18), 440-559 (S1 to S41, components), 700-824, 1330-1720 (introduction and shared definitions), and 2878-4877 in full.
- Outside the range, only what was needed to judge it: lines 2255-2454, 2472-2510, 5050-5140, and the request schemas of entry 2.9 through a search.
- Code under `apps/api/src`:
  - `services/`: `classes`, `learning`, `seats`, `attendance`, `certificates`, `media`, `analytics`, `audit`, and `release` (first 200 lines).
  - `routes/`: `classes.ts`, `teach-classes.ts`, `learning.ts`, `dev.ts`, `files.ts`.
  - `middleware/classes-enabled.ts`, `emails/class-sales.ts`, `providers/storage/` (all five files), `lib/certificate-pdf.ts`, `release.ts`, `seed.ts`.
  - `apps/api/tsup.config.ts`.
- Tests under `apps/api/test`: `helpers/test-app.ts`, `role-routes.test.ts` (lines 1-947), `class-guards.test.ts`, `schema-guard.test.ts`, `migration-guard.test.ts`, `pending-migrations.test.ts`.
- `packages/db`: `src/client.ts`, `src/pglite.ts`, `src/learner-relations.ts`, `scripts/generate.ts`, and parts of the schema.
- `packages/core/src/domain/permissions.ts`.
- Targeted searches of `env.ts`, `errors.ts`, the i18n catalogs, core contracts, `.env.example` and the Dockerfile.

**What I did not get to**

- None of the eight GoldfishContext documents (the brief, the attendance and selling designs, ADRs 010, 012 and 013, the two terms files). I judged the range against the code and the spec tables instead.
- `class-checkout.service.ts`, `deps.ts`, `app.ts`, `middleware/auth.ts`, `lib/validate.ts`, `helpers/selling.ts`, and `release.service.ts` after line 200.
- The bodies of the existing tests the range modifies. I confirmed only that the named cases and groups exist.
- The Chinese sentences were not reviewed for wording.
- Nothing was run.

## Report of `egm-codebase-details (range C)`

REVIEW: docs/designs/scheduled-classes-materials.md, lines 4878 to 7275 (Phases 6 to 9 and the Verification Plan), against the implementation-readiness standard.

Result: no Blocker found. 4 Major, 9 Nit. The entries in this range match the code closely: every existing symbol I checked exists as the entry describes it, apart from the findings below. Nothing was run.

## Findings (most serious first)

**1. Major. Entries 7.3, 7.5, 7.7, 7.9, 7.11 (lines 5467-5517, 5537-5549, 5570-5584, 5597-5607, 5627-5638); also 8.10 (6554-6561), 9.7 (7003-7004), 9.9 (7097-7115). The sign-off state of the Chinese text contradicts the code and the plan's own rule.**

- Entry 7.11 says "The file's comment that the terms text is drafted and needs sign-off and a lawyer's reading stays." That comment no longer exists. `packages/i18n/src/messages/areas/learnerCheckout.zh.ts` lines 49-50 now read "drafted by Claude; signed off by the author on 2026-11-27. The refund terms still need a lawyer's reading".
- Entries 7.3 and 7.5 tell the implementer to write the code comment "Class materials (Part 3): drafted by Claude; needs the author's sign-off before production." Entry 7.7 asks for the same kind of comment. The target files' headers already say signed off (`learnerClass.zh.ts` line 3: "signed off by the author on 2026-11-27").
- The plan's cross-phase rule (lines 1382-1386) says the Part 3 sentences were signed off on 2026-11-27 "as they are written in the entries". It overrides the "first draft" labels but does not say what the code comments should read.
- 8.10's tfvars comment, 9.7's "before it" step and 9.9's unchecked checklist item still treat the sign-off as pending.
- By the persona's rule the stale statement in 7.11 is a "Contradicts the Code" item. I rate it Major because the cost is limited to comments and checklists.
- Rationale: the implementer must choose between writing a false comment and inventing one.
- Recommendation: give the exact comment for each zh file (for example "signed off by the author on 2026-11-27"). Correct 7.11's description of the existing comment. Reword 8.10, 9.7 and 9.9 so they ask only for re-sign-off of sentences the build changed.

**2. Major. Entry 6.5 (lines 5037-5040). `SortableList.onReorder` does not report a moved file.**

- The entry says "`onReorder` calls `actions.updateClassFile(classId, fileId, { position })` with the moved file's new 0-based place."
- `apps/teach/src/components/sortable-list.tsx` line 33 declares `onReorder: (ids: string[]) => void`. It passes the whole new id order.
- The PATCH route (entry 3.x, lines 3255-3267) takes one file's `position`.
- Rationale: the implementer must design how to pick the moved file from two orderings. An adjacent swap has two valid answers.
- Recommendation: state the rule. For example: take the first index `i` where `ids[i]` differs from `set.files[i].id`; if `ids[i] === set.files[i+1]?.id`, the moved file is `set.files[i]` and its place is `ids.indexOf(it)`; otherwise the moved file is `ids[i]` at place `i`. Put it in `class-plan.ts` with a case in 6.4.

**3. Major. Entry 7.26 (lines 5912-5916, 5925-5931). The Trail item for a class lesson is not specified.**

- The entry says "its status and percent as the self-paced overview shows them".
- The overview (`apps/learner/src/app/learn/[enrollmentId]/index.tsx` lines 171-194) builds each item with four things:
  - `summary`;
  - a `meta` joined from the item count (`learnerLearn.overview.items.*`), `formatMinutes` of the artefacts, and the percent when in progress;
  - `requires: l.blockedBy` when locked;
  - `status`.
- The entry does not say whether a class lesson shows the summary, the item count or the minutes.
- It does not say what `requires` is. S2 implies it is always empty.
- `ClassOutside` says "each closed lesson shows its own reason as its meta". It does not say whether the reason replaces the meta or joins it.
- Rationale: these are visible choices on the main learner screen.
- Recommendation: write the item mapping field by field for `ClassSet` and `ClassOutside`.

**4. Major. Verification Plan (lines 7199-7244, 7259-7260) and entries 6.10, 6.12, 6.13, 6.14. Several Phase 6 behaviours have neither a test nor a walkthrough step.**

- R45 allows only pure-helper tests in Teach. Line 7259 says "steps 1, 7, 8, 9 and 11 are their only proof". That omits step 12, which is also a Teach step.
- Not exercised by any test or step:
  - a. The `block_has_materials` refusal in `showRefusal` (6.12 item 3). It restores a removed row from `startRows` with `setRows`. This is the most intricate new logic in `form.tsx` and it is not in a pure helper. Step 12 covers only `block_set_open` and removal of a stored block.
  - b. The rendered D12 warning and the "Added after the class ended" caption (6.10 items 2 and 3).
  - c. `venue_address_missing` on the form.
  - d. The Settings card showing the current terms under the current version (6.13).
  - e. Support's reworded label (6.14).
  - f. `plan_class_ended` on the plan page.
  - g. The 50-file limit message.
- Recommendation: add walkthrough steps for a to d and f. In 6.12, put the row-restore place in `class-plan.ts` with a 6.4 case; the entry says "at its stored place", which is ambiguous when other rows were added or removed. Otherwise list each of these under "Not verified by this plan".

**5. Nit. Entry 6.4 (lines 5019-5027). Two test gaps.**

- `blocksWithoutAttendance` has no case for a published class whose last block has ended with `endedAt` still null. Entry 6.3 line 4981 returns nothing there (`Date.parse(detail.lastBlockEndsAt) > now`), and R43 turns on that branch.
- For `changeNeedsConfirmation`, "false when only white space changed" does not say leading or trailing only. Entry 6.3 trims, so an inner-space change is a change.
- Recommendation: add the first case; word the second as "leading or trailing".

**6. Nit. Entry 7.36 (lines 6125-6134). The cited model does not show the technique.**

- `apps/learner/src/lib/__tests__/location-web.test.ts` does not mock `expo-web-browser` and does not replace `Platform.OS`. It imports the `.web` module by name and stubs `navigator.geolocation`.
- Jest runs the iOS resolution (`jest.setup.ts` line 1). `window.open` and `window.location.assign` therefore need stubs, and the entry does not say how to make or restore them.
- Recommendation: name the mechanism (for example `jest.replaceProperty(Platform, 'OS', 'web')` and `Object.defineProperty` on `window`), or drop the model reference.

**7. Nit. Entry 7.32 (lines 6071-6077). `CheckInForm` has no `router`.**

- In `apps/learner/src/app/class/check-in/[blockId].tsx`, only `CheckInScreen`, `SignedOut` and `SignedIn` call `useRouter`. `CheckInForm` receives a `leave` prop.
- The entry calls `router.replace` inside `CheckInForm.submit` without adding `useRouter()` there.
- Entry 7.45 expects params `{ checkedIn: BLOCK_ID }`; the route params will also hold `enrollmentId`.
- Recommendation: say "add `const router = useRouter()` to `CheckInForm`", and assert the search param only.

**8. Nit. Entry 7.27 (lines 5958-5962). A null `manualMark` is not handled, and the component's name collides with a core type.**

- `LearnerClass['blocks'][n].manualMark` is `ManualMarkView | null` (`packages/core/src/contracts/classes.ts` line 300). The entry reads `block.manualMark.disputeUntil` for `mark_open` and gives no fallback when it is null.
- The component `ClassCertificateStatus` has the same name as the core type `ClassCertificateStatus` (line 2328 of the plan).
- Recommendation: state the fallback, for example the sentence without a date or `seat.openMarks`. Rename the component, for example to `ClassCertificateCard`.

**9. Nit. Entry 7.16 (lines 5727-5735). "The catalog has `apiError.<code>.<reason>`" is not a defined test.**

- The entry does not say how the app knows which of the four closed reasons has a key for each code. A static table and a key probe are both possible.
- It says "three reasons for a lesson, two for a file" without naming them.
- Recommendation: list the five keys in the entry and prescribe a typed `Record` lookup.

**10. Nit. Entry 9.1 (line 6604). "The file is untracked until the author asks for a commit" is false.**

- The design file is committed (4c50c7a, "docs: design for scheduled classes Part 3"). The git status lists only `docs/designs/reviews/scheduled-classes-materials/` as untracked.
- Recommendation: delete the bullet.

**11. Nit. Entries 8.4 and 9.7 (lines 6461-6473, 7020-7021). The alarm's state right after the schedule is enabled is not stated.**

- The alarm is created by the same apply that enables the schedule, with `treat_missing_data = "breaching"` and a 2-hour sum.
- The first hourly run can be up to an hour away. Unless a hand run finished in the last 2 hours, the alarm is likely to email at once. This is my reading of CloudWatch behaviour, not something I tested.
- The release alarm in `infra/terraform/modules/environment/alarms.tf` has the same shape.
- Recommendation: add to 9.7 and to the runbook in 9.8 either "expect one alarm email on enabling; it clears after the first run" or "start one run by hand first".

**12. Nit. Phase 7 introduction (lines 5386-5390) against the phase table (line 1356).**

- The table ends Phase 7 with `npx turbo run typecheck test` and `npx expo-doctor`. The introduction names only the first.
- Recommendation: make them agree.

**13. Nit. Small unstated choices in entries 8.11, 6.9 and 6.3.**

- 8.11 (lines 6578-6583): the new schedule step uses "its own file names", which are not given. The release step uses `schedule-current.json` and `schedule-next.json`.
- 6.9 (lines 5205-5208): the new line goes "under its description". `MoveSeatDialog`'s description is a `Dialog` prop string, so the entry should say the line is the first child of the form.
- 6.3 `planSets` (lines 4954-4958): no label is given for a set whose `blockId` is not in `detail.blocks`. A stale detail cache would show "Block 0".
- Recommendation: fix each in a few words.

## Verified as accurate (no finding)

- **Teach, 6.1, 6.2, 6.7, 6.9 to 6.14:** `classKeys` shape; `retryUnlessRefused`, `on(id)`, `storeClass`, `publish`; router order; `CancelClassDialog` structure; `ClassView` layout, the "Times fixed" caption, the cancelled box, `ReassignDialog`, `SeatsSection`; `ScheduleRow`, `emptyRow`, `rowsFromBlocks`, `locked`, the two existing sentences; `timesKey`, `confirming`, `showRefusal`, `changeRows`, the page description and hints; `HeldPayoutTerms version={status.termsVersion ?? version}` in `settings.tsx`; Support's `'Withdrew after a time change'` and Teach's `'Withdrew after a change'`.
- **Teach test setup, 6.4:** `apps/teach` has vitest and a `test` script, and has no test file today.
- **Core types used by Phase 6:** `ClassDetail.lastBlockEndsAt`, `seatsWithChangeRight`, `viewerIsInstructor`; `MediaUploaderProps`; `MediaAssetView.filename`.
- **Learner, 7.12 to 7.34:** the `jest.setup.ts` mock shape; `classKeys.mine` as a prefix; `useCheckInContext`; `errorMessage`'s `lesson_locked` branch; the `SIGNED_IN_ONLY` pattern and the new regex; the Trail press guard; `QuizRunner`'s imports and handlers; every replacement listed for the lesson screen; `CertificateCardData` and `openPdf`; `ClassSeat`'s line, testID and cache write; the Protected group; the check-in `done` and `outcome` code; the checkout page's `view.refundTermsVersion`, `termsReloaded` and reload path.
- **i18n keys:** every existing key the entries name exists with the quoted text. `intlLocale('en')` is `en-SG`, so "19 Dec 2026" holds.
- **Infra, 8.1 to 8.11:** variable order and the `alarm_email` text; `local.api_environment` used by the API and release tasks only; the release task as a model; `scheduler_assume`; the release scheduler statements; `local.release_metric_namespace`; `release_not_finished`; the three deploy-role sids; the outputs pair; `deploy.yml` step names, the `for name in` check and the three existing register blocks.
- **Documents, 9.3 to 9.12:** the AGENTS.md rules being reworded and their position; `spec.md` anchors; `infra/README.md` headings and the "Three task definitions" text; `deploy.md` items; `analytics.md` SQL and `analytics.service.ts`'s existing `isNull(classId)`; `teacher-profiles.md` line 1647; `scheduled-classes-selling.md` row 3 "Not drafted."; ADR 003's "Update" sections; `erase-coordinates.md` exists.
- **Verification table:** every test file it names has an entry in the plan or exists in the repository.

## What I read and what I did not get to

Read:

- The persona and the standard.
- The plan's D1-D18 and S1-S41 tables, lines 1330-1720, and lines 4878-7275 in full.
- Cross-check excerpts of other phases: 2240-2348, 2570-2668, 2886-2910, 3236-3272, 3576-3607, 4682-4738.
- About 35 code and doc files, some in full and some by targeted search:
  - Teach: `keys.ts`, `classes.ts`, `package.json`, `form.tsx`, `class-schedule-editor.tsx`, `detail.tsx`, `seat-dialogs.tsx`, `settings.tsx`, `router.tsx`, `sortable-list.tsx`.
  - Support: `class-sales.ts`.
  - web-ui: `MediaUploader.tsx`.
  - Learner: `classes.ts`, `api-error.ts`, `sign-in-redirect.ts`, `_layout.tsx`, the class, check-in, checkout and lesson routes, `Trail.tsx`, `CertificateCard.tsx`, `jest.setup.ts`, `location-web.test.ts`, `learning.ts`, and `learn/[enrollmentId]/index.tsx` and `certificate.tsx`.
  - Core: `contracts/classes.ts` and `contracts/learning.ts`.
  - i18n: the en and zh area files, by key.
  - Infra: `scheduler.tf`, `alarms.tf`, `iam.tf`, `api.tf`, `variables.tf`, `outputs.tf`, staging `main.tf` and tfvars example, `deploy.yml`, `infra/README.md`.
  - Docs: `AGENTS.md`, `spec.md`, `deploy.md`, `analytics.md`, `analytics.service.ts`, `app.ts`.

Not reached:

- The GoldfishContext documents, apart from targeted searches of `scheduled-classes-selling.md` and `teacher-profiles.md`: the brief, the attendance design, ADR 010, 012 and 013, and the two terms files.
- `apps/teach/src/routes/classes/roster.tsx` and `lib/queries.ts` (`useSignInAgain`).
- Full reads of `ClassSeat.tsx`, `QuizRunner.tsx`, `c/[token].tsx`, `catalog.ts`.
- `envs/production/*`.
- The existing learner tests' bodies.
- The quality of the Chinese wording.
- A comparison of the spec's Goals list with the Verification table's rows.
- Whether staging's env keeps the dev routes off.
- The API-side entries of Phases 0 to 5, except where cited above.

## Report of `egm-style (whole plan)`

STYLE REVIEW (Mode: REVIEW) — Detailed Implementation Plan, lines 1330-7275
Target: docs/designs/scheduled-classes-materials.md

Overall: the prose is dry and nearly free of marketing words, filler and subjective praise. The problems are claim calibration, internal consistency and repetition. 11 findings, most serious first.

1. Severity: Blocker
   Affected scope: Chinese sign-off status. Signed off: 1382-1386, 7269-7271. Not signed off: 1791-1792, 1815-1816, 2707-2710, 2724-2725, 2977-2979, 3097-3100, 4518-4519, 5469-5471, 5515-5517, 5539-5540, 5572-5574, 5599-5601, 5629-5630, 5637-5638. Release gates: 6558-6560, 7003-7004, 7100-7101, 7114-7115. Table headings "Chinese, first draft": 2973, 3005, 3072, 3093, 4521, 5473, 5542, 5576, 5603, 5632.
   Style rationale: The plan makes two opposite claims about one release gate. The introduction and the Verification Plan say the author signed off the Chinese text on 2026-11-27. About twenty entries still say it is unsigned, and several prescribe that claim word for word in shipped files.

- Code comments: "drafted by Claude; needs the author's sign-off before production" (2708-2709, 5470-5471, 5540).
- Terms file: entry 0.4 sets the Chinese text line to "drafted in the catalogs. Not signed off by the author." (1791-1792, 1815-1816).
- Rollout checklists and a tfvars comment: 6558-6560, 7003-7004, 7100-7101, 7114-7115.
  The override at 1384-1385 covers only an entry that "calls a sentence a first draft", so it does not reach these.
  The repository already records the sign-off, so entry 0.4 would regress it:
- docs/terms/class-refund-terms.md lines 18-19 and 123-124
- packages/i18n/src/messages/areas/learnerCheckout.zh.ts lines 49-50
- packages/i18n/src/messages/areas/teachSettings.zh.ts lines 33-34
  Three entries also describe an existing comment as still asking for sign-off (2977-2978, 3011-3012, 5629-5630). Those comments now say "signed off by the author on 2026-11-27" and ask only for a lawyer's reading.
  Action: CALIBRATE. Correct each entry to the signed-off state and delete the override clause. Reword the gates to "a sentence the build changed or added is signed off again". R38's "left for the author's sign-off pass" (1513-1514) needs the same correction.

2. Severity: Major
   Affected scope: which changes ship together, and in what unit. Lines 1344-1345, 1349, 1375-1379, 1721-1726, 1759-1760, 2467-2469, 2942-2945, 3912-3915, 3927.
   Style rationale: "The terms group" has three memberships and two units.

- 1375-1379: the two constants, two catalog sentences, the venue step and `release.test.ts`, in "one release".
- 2942-2945: "Entries 3.4 to 3.14 and the venue step of 3.17", in "one commit". That range adds the notice emails and service (3.10-3.14).
- 3913-3915: "the two constants, term 5, term 17 and `release.test.ts`", with no venue step.
- 3927 adds a fourth term, "release train".
  The introduction says "One small change ships first, on its own. Then nine phases" (1344-1345). The table and headings show ten phases, 0 to 9. Phase 0 holds one entry that ships first and five that ship with Phase 3, yet has one "Ends with" cell (1349).
  Recommendation: define the terms group once, by entry number, in the cross-phase rules. Use one unit word. Split Phase 0 or relabel it, and drop the double colon in the 1721 heading.

3. Severity: Major
   Affected scope: 6955-6956 (README text), 6449-6450, against 6399-6404, 6420, 6459, 6467, 6474-6475.
   Style rationale: "It shares nothing with the release job, so money is not affected when it stops" is an absolute the plan's own entries contradict. The certificates task uses the release job's SNS topic and alarm address, its metric namespace, the scheduler assume-role document, the API's roles, log group, image and database user. "Sharing nothing ... at run time" (6449) fails for the same reason. The narrower wording at 4705-4706 and 6843-6844 ("shares no lock, log event or alarm") is close, though the alarm sends to the shared topic.
   Action: CALIBRATE to what is separate (lock, schedule, scheduler role, log event), and state the conclusion directly: a stopped certificates task does not stop a release run.

4. Severity: Major
   Affected scope: 3021-3023, 3846, 3855-3857, 4047, 2143-2145, 2179-2180, 2210-2211.
   Style rationale: Lines 1335-1338 and 7157 say nothing was run. These lines state outcomes as observed fact:

- "still passes" (3022-3023)
- "passes unchanged, which shows that no Support write route was added" (3855-3857)
- "`learning.test.ts` passes with no edit" (4047)
- "so it is safe under the running Part 2 image" (2144)
- "This is the only API test that pins the version" (3021)
  A reader cannot tell a requirement from an observation. Line 7265-7266 later concedes the 4047 claim is inferred.
  Action: CALIBRATE each to "must pass unedited" or "is expected to". Replace "safe" with the mechanism: it only adds tables and nullable columns. The local caveats at 1751-1752, 3915-3917 and 7261-7262 are the model to follow; the two blanket disclaimers alone do not do this work.

5. Severity: Major
   Affected scope: 1545-1546, 1852-1856, 3919-3921, 3925-3928, 5363-5365.
   Style rationale: one fact about production carries three confidence levels.

- R48 attributes it: "The author states that no profile has accepted `2026-12`".
- Entry 3.36's Change makes it a condition to check (3919-3921).
- The Why of 3.36 asserts it: "In production it changes nothing ... no row there can hold `2026-12`".
- Entry 0.5 writes it into the terms file as a bold fact under "Open before these terms can be in force", then hedges with "if a profile had accepted `2026-12`, it would have to be asked" (1852-1856).
- Entry 6.13 justifies a code change by "a profile that accepted `2026-12`" (5363-5365), a state the migration removes.
  Action: CALIBRATE. State it once as an unverified precondition with its check (the query at 3919-3921). Word the terms-file item as an open check. Give 6.13 a rationale that survives the migration, such as any later version change.

6. Severity: Major
   Affected scope: Verification Plan 7157-7158, 7175-7197, 7259-7266; also 2815-2816, 2833-2834, 2874-2876.
   Style rationale: "The commands and steps below are what proves the build" and the column "Proved by" outrun the evidence. The same section lists goals whose only check is a manual walkthrough (7259-7260) or an inference (7265-7266, for row 7195). Tests and walkthroughs check; they do not prove. "are what proves" is also a number disagreement.
   Action: CALIBRATE to "Checked by" and "tested here". Keep the "Not verified by this plan" list as it stands.

7. Severity: Major
   Affected scope: repetition across the plan. Examples only.
   Style rationale: findings 1 and 2 show that repeated statements have already drifted.

- The staging instruction for CUJ 6 appears verbatim three times: 7016-7019, 7107-7110, 7222-7224.
- "The demo seed is not touched" four times: 1436-1438, 1718-1719, 1900-1902, 3928.
- "`class-guards.test.ts` is not edited" four times: 1452, 1718, 3612, 4442.
- The absence of a dead-letter queue six times at plan level: 1459, 6367, 6417, 6427, 6439-6440, 6451.
- Part B restates entries 2.1, 2.8 and 2.9, as line 1561 admits. The `ClassDetail` additions appear at 1590-1596, 2517-2529 and 3429-3434.
- Each Phase 3 entry repeats the setting table of 2893-2907 (2890-2891 says so).
  Recommendation: state each negative rule once as an R item and cite its number. Keep repetition only where an entry must hold text to paste word for word, such as terms 5 and 17.

8. Severity: Nit
   Affected scope: 1418-1419, 2521 against 2535-2536 and 3429; 6534-6535; 7163 against 1349-1358.
   Style rationale: counts and lists do not match.

- "`ClassDetail` gains five additive fields" counts a field on `ClassBlockView`. It is four plus one, as 2521 says.
- "The same four changes" (6534) lists five items.
- `npm run check:dupes` appears in the Verification Plan and in no phase's "Ends with" cell.
  Recommendation: correct each number, and add the command to a phase or remove it.

9. Severity: Nit
   Affected scope: 1478-1479 and 6865; 1529 and 4982-4983; 7039-7041; 6868; 1468 and 4678-4679.
   Style rationale: vague or unverifiable reasons.

- "They keep the record right" names neither the record nor what right means. It is also written into AGENTS.md. CALIBRATE to the mechanism.
- "removing the block no longer helps" does not say what it helps. CALIBRATE: it no longer restores certificate eligibility.
- "Nothing is lost." is followed at once by an exception (7040-7041). CALIBRATE: issue is delayed until the learner's next visit.
- "The repo's rules hold because they are written here" is circular; the guard tests enforce them. DROP.
- "The certificate is tried" should read "issue is attempted".

10. Severity: Nit
    Affected scope: 3815-3816, 1332, 1398, 2362, 2915-2917.
    Style rationale: references a new reader cannot resolve.

- "the database area's finding" points to a drafting artefact outside the document.
- "the branch that holds both" names no branch.
- "a point the Technical Plan left to the plan" uses "plan" for two documents.
- "(rule 7)" sits inside a list of numbered steps that also has a step 7.
- "the first five rows of the table above" breaks if a row moves.
  Recommendation: name the section, branch, rule set or rows.

11. Severity: Nit
    Affected scope: wording and layout patterns.
    Style rationale:

- "also" is used for "even" or "including" throughout: 1459, 2372, 2426, 3254, 6694.
- "word" is used as a verb, ambiguously at 4538-4539: "when both dates word the same".
- R-item lead-ins vary. R23, R30, R35 and R37 put half a sentence in bold; R2 and R3 use a noun label.
- Lines left unwrapped or ragged after edits: 1476, 1575, 1629-1631, 2410-2411, 3540-3542, 3597-3600, 3622-3623, 5019-5022, 5349-5351.

Coverage
Read in the target: 1330-5876 and 6339-7275. That is the introduction, shared definitions A to F, Phases 0 to 6 in full, Phase 7 entries 7.1 to 7.24, Phases 8 and 9 in full, and the Verification Plan.
Not read: 5876-6338, the rest of Phase 7 (entries 7.25 onward). Lines 1-1329 were excluded as instructed; a few surfaced only as search hits.
Persona file read: egm:agents/style.md. No document standard was assigned.
Repository files spot-checked for finding 1: the three listed there. A search for `2026-12` under `apps` and `packages` supports the claim at 3021.
None of the eight GoldfishContext files were opened, apart from those lines of class-refund-terms.md and a search of `docs/terms` that hit the matching lines of held-payout-terms.md. S and D identifiers defined before line 1330 were not verified.
