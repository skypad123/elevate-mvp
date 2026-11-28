**What this proposes**

Part 3 gives a class seat (one learner's enrollment in a live, dated class) content inside the app. A teacher builds a per-class "plan" that assigns the course's lessons, plus uploaded PDF "class files", to a block (session) or to a "before the class" set. The "before the class" set opens with the seat, each block's set opens for every seated learner at the block's scheduled start whether or not they attend, and lessons no block covers open when the class ends. Nothing closes by date. A seat gets its own progress over every live lesson of the course. A class certificate is issued when the class has ended, the learner is counted as attended in every block and every lesson is complete; an hourly task issues the ones no request triggers. The design also adds joining details for remote classes, an email on a venue, instructor or joining-details change, a full-refund withdrawal right after a venue address change, and a one-way per-class switch that lets learners refunded by a cancellation keep what had already opened. Most of it sits behind a new `CLASS_MATERIALS` setting; the venue right, the reworded terms (version `2027-01`) and the venue and instructor emails ship unconditionally. The Detailed Implementation Plan turns this into 192 one-file entries in phases 0 to 9, plus a Verification Plan.

**How the existing system works, per this document**

Elevate sells self-paced courses, and since Parts 1 and 2 it also sells classes: a learner can buy a seat, check in to blocks and be refunded. A seat opens no lessons, because every learning route loads the enrollment through a self-paced view and a class enrollment answers "not found" there. Lessons lock only on an unfinished prerequisite. Progress and certificates hang off the enrollment row, but nothing reads or writes them for a seat. Part 2 already emails learners on a changed block time, a cancellation or a move, and a changed time gives a learner not counted as attended a full-refund withdrawal right until the class starts. A venue or instructor change sends nothing, and a remote class has nowhere to hold its link. Class money is held and paid out by a scheduled "release job", and refund and held-payout terms are versioned files (`2026-12` today) that checkout and a profile's opt-in record.

**Findings**

No Blocker: I could paraphrase every section I read. Seven Major and five Nit.

1. **Major — the people and roles are never defined.** Lines 211-212, 262, 462, 873-876, 904-910, 1225, 3299-3302, 3862.
   - The document uses teacher, instructor, assigned instructor, owner, manager, staff, writer, profile, Support, Elevate (as an actor that cancels) and Teach (an app) without saying what each is or how they relate.
   - Rules depend on the difference. The joining link is readable by "the instructor and the profile's managers" at line 262, by "an actor with `class.manage`" at 874, and by "an owner, a manager and the assigned instructor" in R39.
   - "Staff" reads as a profile role at line 1225 and as Elevate staff acting inside a profile at 3862.
   - "Writer" appears only in the entries.
   - Recommendation: add a short roles table to "Words used in this document", giving each role's capability (`class.read`, `class.manage`), and say that "teacher" is shorthand for owner or manager.

2. **Major — the headline sentence about attendance reads two ways, and one reading contradicts the document.** Lines 29-31, 238-239, 506.
   - "Attendance decides the certificate and nothing else" can mean "nothing but attendance decides the certificate", which contradicts D3 (lessons are also needed).
   - It can also mean "attendance affects nothing but the certificate", which contradicts D15 (line 267: the venue right goes to "a learner who has not attended") and CUJ 7 (attendance decides a part or full refund).
   - Line 506 goes further: "no material, refund, payout or seat rule depends on it".
   - The intended meaning seems to be that the every-block requirement applies only to the certificate, and that what is open never depends on attendance.
   - Recommendation: say that, and say that Part 2's money rules still read attendance.

3. **Major — the sign-off state of the Chinese text is stated both ways, and entries tell the implementer to write the old state into shipped files.** Lines 339-341, 1236, 1382-1386 and 7269 against 1174, 1285-1286, 1514, 1784-1792, 1815-1816, 2708-2709, 2725, 4518-4519, 5470-5471, 5540.
   - The cross-phase rule covers an entry that "calls a sentence a first draft".
   - It does not cover text an entry instructs the implementer to write: code comments "drafted by Claude; needs the author's sign-off before production", and the terms files' lines "Chinese text: drafted in the catalogs. Not signed off by the author."
   - It is also unclear whether the 2026-11-27 sign-off covers term 5 and term 17's Chinese. Line 339 says "every new learner screen and email"; term 17 is Teach text.
   - Recommendation: state the scope of the sign-off once, and fix the comments and terms-file lines the entries dictate.

4. **Major — two different toggles go by many names; neither is in the words table, and both are used before they are introduced.** Lines 66, 69, 100-103, 151, 462, 467, 469, 601, 614, 963.
   - The per-class toggle is "the cancelled-class switch", "the switch", "the kept switch", "the keep switch", "Let refunded learners keep their materials", "keep-materials control" and `materials_kept_at`.
   - The deployment toggle is "the Part 3 setting", "the new setting", "the setting", "switched on" and `CLASS_MATERIALS`.
   - D5 introduces the first as if known. Line 151 names "the Part 3 setting" about 800 lines before line 963 defines it.
   - Recommendation: give each one name, add both to the words table, and use those names throughout.

5. **Major — Part 1 and Part 2 vocabulary that the rules lean on is missing from the words table.** Lines 36-48, 77, 93, 113-116, 127-130, 322-329, 468, 472, 702, 1182-1186.
   - Used without definition: manual mark, including who makes one and why a learner would dispute a mark that says they were present.
   - Also check-in states: flagged, overturned, voided, upheld.
   - "Counted as attended" is called "Part 2's stricter meaning" without giving the looser one, while D15 says only "has not attended".
   - Money terms: held payout, the release job, the release date, "the 75-day check" (line 702, its only occurrence).
   - Others: a profile that "opts in", the move rule, the withdrawal deadline, and the version labels `2026-12` and `2027-01` (first used at line 324, explained at 472 and 1405).
   - Part 2 is linked, but the document says it lists "the ones this design leans on", and these are leaned on.
   - Recommendation: add them to the table in one line each.

6. **Major — S-numbers are cited before the reader is told they exist, and two identifiers collide.** Lines 126, 134-137, 254, 298 (before the S table at 451-496); 336, 1228, 1745, 3253; 1802-1803, 1845-1846.
   - "Who decided what" explains only D1 to D18. The Tensions, Goals and Non-Goals then cite S3, S4, S24, S25, S40 and S41 with no pointer to "Set while drafting".
   - "S3" is both decision S3 and Amazon S3. Line 336 ("becomes ready on S3") follows "(S3)" at 134 and 298. In entry 3.15, "S3 does not limit adding a file" directly follows `deps.storage` calls.
   - "R3" in entries 0.4 and 0.5 ('Decision: "R3; Part 3 D15, S21"') is not this document's R3 (joining details).
   - Recommendation: add a pointer sentence where S-rows are first cited, write "AWS S3" or "decision S3", and qualify the terms files' R3 with the document it belongs to.

7. **Major — "live" carries three meanings, and "live lesson" is never defined.** Lines 12, 63, 72, 150-151, 428, 474, 573, 656, 972.
   - It means taught in person or in real time ("taught live"), deployed ("goes live with the release"), and a lesson's published state ("live lesson", "goes live", "live course").
   - D2, D11, S19, S25 and rule 7 all hinge on the third. The reader has to infer it from the `live_lessons` view and from a passing mention of a "change set's approval" at line 1136.
   - Recommendation: define "live lesson" in the words table, including how a lesson becomes live and stops being live, and reserve the word for that.

8. **Nit — an unstated case: the session that was not held is the last one.** Lines 121-126, 1221, 1526-1532 (R43), with S20 and S24.
   - The remedy given is to move the materials and remove the block "before the last block ends", and Teach "warns about a past session with no attendance".
   - As I read R43, the warning shows only for a block whose end has passed while the last block has not ended. So the last session is never warned about, and the only window to remove it is its own scheduled duration.
   - The document does not say this.
   - Recommendation: state the case and its outcome in the tension and the risk row.

9. **Nit — "stores its end at that moment" against S20.** Lines 220-222, 382 against 475, 682-695.
   - Goals and CUJ 5 say the class stores its end and block list when the last block ends.
   - S20 says it is stored later, by the first class-page read, block edit, cancellation or task run, "from its blocks as they stand then".
   - Lessons outside the plan open when the end is stored (rule 4), not when the last block ends.
   - Recommendation: say "is stored at the first of ..." in the Goals, or add it to the Tensions as D11's laziness is.

10. **Nit — "open" has a second, class-level meaning in S3 and S40, and the entries rename it "started".** Lines 458, 495, 3213-3216; also 752.
    - The words table defines "open" per learner.
    - S3 defines "an open set" for plan editing ("before the class" once the class has an active seat, or a block whose start has passed) in a sentence that is hard to parse.
    - Entry 3.15 then says "A started set is what S3 and S40 call an open set."
    - Gate `none` is used at line 752, but rule 1 never names it.
    - Recommendation: use "started set" in S3 and S40 too, and name the three gate values in rule 1.

11. **Nit — the build order and the release order are tangled in the plan's introduction.** Lines 1344-1345, 1349, 1375-1379, 1723-1726, 1756-1761, 1280-1292.
    - "One small change ships first, on its own. Then nine phases", but Phase 0 has six entries, and five of them ship with Phase 3's terms group.
    - "This release", "one release" and "the Part 2 release" are used without saying how many deployments there are.
    - Recommendation: state it once, for example "two deployments: entry 0.1 alone, then everything else".

12. **Nit — artefacts cited but not linked or not yet in existence, and one name clash in an entry.**
    - "The RFC's review" (97, 457) and "after the review" (1117) are not linked.
    - "The rollout notes" (1234) is not identified.
    - ADR 014 (1235) is cited as where something is "stated", but entry 9.2 creates it.
    - "The branch that holds both" (1332) is unnamed.
    - ADR 008 (5398) and the AGENTS rules are absent from "Additional Resources".
    - D17's premise, what the learner database client cannot see and why seats must not go through it, is spread over lines 186-188, 742-751, 1190-1193 and 1232, and never stated in one place.
    - In entry 3.17 (3375-3391), `plan.before` and `plan.removed` are the block-edit diff from `planBlocks()`, beside "plan" meaning the materials plan.

**What I read and what I did not get to**

Target: `docs/designs/scheduled-classes-materials.md`. No other project file was read.

- **Read in full:** the FeatureRange (lines 1-1329); the plan's introduction and shared definitions A to F (1330-1719); Phase 0 (all six entries); the Verification Plan (7155-7275).
- **Read in part:** every phase's opening paragraph and about 59 of the 192 entries:
  - Phase 1: 1.1-1.4, 1.7-1.10
  - Phase 2: 2.1, 2.2, 2.11, 2.12
  - Phase 3: 3.1-3.4, 3.15-3.19
  - Phase 4: 4.1-4.11
  - Phase 5: 5.1-5.6
  - Phase 6: 6.1-6.6
  - Phase 7: 7.1, 7.2, 7.26-7.28
  - Phase 8: 8.1-8.3
  - Phase 9: 9.1 and the start of 9.2
- **Scanned only:** the headings of all 192 entries (the count matches), and search hits for sign-off wording, role words and a few terms across the whole file.
- **Not read:** the remaining roughly 133 entries. That includes nearly all test-file entries of Phases 3 to 5, entries 6.7-6.14, most of Phase 7 (the i18n tables and screens other than those listed), 8.4-8.11, and 9.2 (remainder) to 9.12.

On the sampled entries: they keep one form (Change, Why, and "Setting" where it applies), cite D, S and R ids, and can be followed by an implementer with the Part 1 and 2 code open. They name existing functions without explaining them, which the introduction says is intended.
