# Scheduled Classes, Part 3: The Class Page and Class Materials

- **Author:** skypad123
- **Status:** Built on 2026-11-29. The decisions are in
  [ADR 014](../adr/014-class-materials-and-certificates.md).
- **Date:** 2026-11-28 (first draft 2026-11-25)

---

## Overview

Elevate sells self-paced courses, and since Parts 1 and 2 it can also run and
sell **classes**: a course taught live on fixed dates by one instructor to a
limited group. This design is the third of three that come from the
[scheduled classes RFC](./scheduled-classes-brief.md).

| Part              | Covers                                                                                                                                            | Status                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1                 | Class and attendance records, class setup, check-in, the roster and code screens.                                                                 | Built. [Design](./scheduled-classes-attendance.md), ADR 012. |
| 2                 | Selling a class: checkout with reserved seats, held payouts, withdrawal, cancellation, refunds.                                                   | Built. [Design](./scheduled-classes-selling.md), ADR 013.    |
| 3 (this document) | What a class learner can open: a plan of lessons and files per block, the class page, class progress, the class certificate, and joining details. | Built. ADR 014.                                              |

After Parts 1 and 2 a learner can buy a seat, check in and get a refund. They
can open none of the course through the seat. Part 3 gives the seat its
content.

In one paragraph: a teacher plans which lessons and files each block of a
class covers. A block's set opens for every learner in the class when the
block starts. What has opened stays open while the seat is active. A class
covers its plan and nothing more: progress counts the planned lessons, and a
buyer is shown how many of the course's lessons that is. A learner who was at
every block and finished every planned lesson earns a class certificate.

### Words used in this document

Words from Parts 1 and 2 keep their meaning. The ones this design leans on:

| Word                | Meaning                                                                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Block               | One dated period of a class in which attendance is taken once (Part 1). The learner app calls it a session; Teach calls it a block.                                                            |
| Seat                | One learner's class enrollment (Part 1). It is a separate enrollment from a self-paced one for the same course. An **active** seat is one that is paid for and not refunded or cancelled.      |
| Check-in            | A learner recording their own attendance in a block (Part 1). A check-in whose location reading is missing or out of range is **flagged**; the instructor can **overturn** a flagged check-in. |
| Manual mark         | The instructor marking a learner present by hand, with a reason (Part 1). The learner has 7 days to dispute it. A mark nobody disputes **settles** after those 7 days.                         |
| Counted as attended | Part 2's meaning, for one learner in one block: the learner's own check-in that stands, or a manual mark that has settled. A mark the learner disputed never counts.                           |
| Live lesson         | A lesson of the course that learners can see, as opposed to a writer's draft of one.                                                                                                           |
| Plan                | New. A class's list of which live lessons and files belong to which block.                                                                                                                     |
| Set                 | New. The lessons and files the plan gives one block. One more set, "before the class", belongs to no block.                                                                                    |
| Class file          | New. A PDF the teacher adds for one class. It is not part of the course.                                                                                                                       |
| Open                | New. A lesson or file is open to a learner when they can read it through their seat.                                                                                                           |
| Class page          | New. The learner app's screen for one seat: its blocks, what is open, progress, and the certificate.                                                                                           |
| Joining details     | New. What a learner needs to join a remote class: a link and a note.                                                                                                                           |
| Ended               | New. A class has ended when the end time of its last block has passed.                                                                                                                         |
| Release job         | Part 2's program that runs every 15 minutes, sends refunds and pays profiles.                                                                                                                  |

**The people.** A teaching profile has an **owner**, **managers** and
**writers** (Part 2's design has the full table). "The teacher" in this
document means the owner or a manager: they hold the capability
`class.manage`. The **instructor** is the one member assigned to a class;
only the assigned instructor takes attendance. **Staff** are Elevate staff
acting inside a profile; they can read a class and cannot manage it.
**Support** is Elevate's internal portal.

### Who decided what

Every row below was decided by the author at a question. Rows marked
"changed" were changed on the date given: on 2026-11-26, when the draft was
compared with the RFC, or on 2026-11-27, after the review. The questions,
the options and the answers are recorded in
[author_decisions.md](./reviews/scheduled-classes-materials/author_decisions.md),
and "Alternatives Considered" says what each replaced.

Numbers are not reused. D7, D15 and D18 were withdrawn after the review:
lessons outside the plan no longer open, the right to a refund after a
changed venue moved to a Part 2 change of its own, and no terms change means
no data to move.

| #   | Question                                          | Decision                                                                                                                                                                                                                      | Changed    |
| --- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| D1  | How a lesson or file becomes open                 | A plan per block. A block's set opens for every learner with an active seat when the block starts, whether or not the learner attends. Nobody opens a set by hand.                                                            | 2026-11-26 |
| D2  | What a seat's progress counts                     | The live lessons in the class's plan. A lesson outside the plan is not part of the class: it never opens through a seat and is not counted.                                                                                   | 2026-11-27 |
| D3  | What earns the class certificate                  | All three: the class has ended, the learner is counted as attended in every block, and every planned lesson is complete.                                                                                                      |            |
| D4  | How long a learner keeps what was opened          | No end date. It stays open while the seat is active.                                                                                                                                                                          |            |
| D5  | What a refunded learner keeps                     | Nothing. A seat that has been refunded opens nothing, whoever cancelled. There is no switch to let refunded learners keep materials.                                                                                          | 2026-11-27 |
| D6  | How a learner is told of a change                 | By app and email. This part builds the email, sent at once, as Part 2's change emails are. The notice in the app is a later part.                                                                                             | 2026-11-26 |
| D8  | Which classes Part 3 applies to                   | Every class. A class that existed before has an empty plan until its teacher plans it.                                                                                                                                        |            |
| D9  | Reading "before the class", then withdrawing      | Accepted. The set opens with the seat. The plan page tells the teacher that this set can be read before the withdrawal deadline.                                                                                              |            |
| D10 | A planned lesson is deleted from the course       | The plan row goes with the lesson, and one audit entry is written for each class that planned it. Progress on the lesson is deleted, as it is for a self-paced learner.                                                       | 2026-11-27 |
| D11 | When a seat counts as finished                    | Finishing is recorded once, the first time every planned lesson is complete, and kept. A lesson added to the plan afterwards does not take it away.                                                                           |            |
| D12 | A class's end, and changes to its blocks          | Nothing is stored: a class has ended when its last block's end time has passed. After that no block is added or re-dated. A block is removed with a reason, learners are emailed, and its set moves to "before the class".    | 2026-11-27 |
| D13 | A class certificate after it is issued            | It stands. It records the blocks it was earned on, so a later change to the schedule does not alter it.                                                                                                                       | 2026-11-27 |
| D14 | A moved seat and what it had open                 | Part 2's move rule stays as built. Access follows the new class. Progress is kept.                                                                                                                                            | 2026-11-26 |
| D16 | What issues a certificate when no request does    | Its own scheduled task, apart from the release job.                                                                                                                                                                           |            |
| D17 | How lessons through a seat are built              | A class learning service of its own. It reads the seat through the full database client and the lessons through the learner client, and calls functions it shares with the self-paced service.                                | 2026-11-27 |
| D19 | What a class must cover, and what a buyer is told | A class can be published and sold only while at least one block's set holds a lesson; a draft can be saved with any plan. The course page and the class checkout page show how many of the course's lessons the class covers. | 2026-11-27 |
| D20 | How Part 3 is switched on                         | No new setting. Part 3 is on wherever classes are on, from the release.                                                                                                                                                       | 2026-11-27 |
| D21 | One release or several                            | One release.                                                                                                                                                                                                                  | 2026-11-27 |

The smaller choices that were set while drafting are rows S1 to S50, under
"Decisions" in the Technical Plan. A row cited as "S" followed by a number
is one of those, never Amazon's storage service, which this document writes
as "AWS S3".

### What this design accepts

Each of these follows from a decision above. "Risks & Mitigations" has the
full table.

- **Attendance never decides what a learner can open.** A learner who
  attends nothing can read every planned lesson once its block has started.
  Only the certificate needs every block (D1, D3). Part 2's refund and
  payout rules still read attendance, as built.
- **A class may cover only part of its course, for the course's price.** One
  lesson in one block is enough to sell it. The buyer is shown the count
  before paying, and the count can go down afterwards (D2, D19).
- **A session that is not held still opens its set** at the scheduled time
  (D1). Removing it puts its lessons and files in "before the class".
- **Removing a block changes who attended every block** (D12). In a class of
  one learner who missed a session that was held, the teacher can remove it
  and the certificate issues. The removal carries a reason and reaches every
  learner.
- **A refunded learner loses everything at once** (D5), also when Elevate or
  the profile cancelled the class.
- **Part 3 cannot be turned off on its own** (D20). A fault found after the
  release is fixed by a redeploy.

## The Problem

**A seat has no content.** A learner who buys a seat gets the live teaching
and nothing in the app but their attendance. The course page tells them so:
"A seat is bought on its own and does not include the self-paced lessons."
Part 2's risk table lists it: "A class learner can open no materials until
Part 3."

**A teacher cannot give a class anything.** There is no way to hand a class
the course's lessons, a worksheet or a set of slides.

**The code has one way into a lesson, and a class seat is locked out of it.**
Every learning route loads the enrollment through the self-paced view, so a
class enrollment answers "not found" for every lesson, quiz and certificate.
That was Part 1's goal.

**A class learner has no progress and can earn no certificate.** Both hang
off the enrollment row, so a seat can carry its own. Nothing writes or reads
them for a seat today.

**A remote class has no place for its link.** Part 2 sells remote classes and
left joining details to the instructor, who sees learners' emails on the
roster and writes to them. A learner who buys late may get no link.

**Some changes reach nobody.** Part 2 emails learners when a block's time
changes, when a class is cancelled and when they are moved. A changed venue
or a changed instructor sends nothing.

## Goals

Each goal is something a test or a walkthrough step can check; the
Verification Plan maps them.

**Planning and opening**

- **A teacher can plan what each block covers.** For a class, the owner or a
  manager assigns live lessons of the class's course, and class files, to a
  block or to "before the class".
- **A block's set opens for every learner with an active seat when the block
  starts** (D1). The "before the class" set is open to every learner with an
  active seat.
- **What is open stays open while the seat is active** (D4). There is no end
  date, and nothing that happens to a learner's attendance closes a set.
- **A lesson outside the plan is not part of the class** (D2). It is not
  shown on the class page, never opens through a seat, and is not counted.
- **A teacher can add files for a class.** A learner with the file's set open
  can download it. Nobody else can.
- **A class is published and sold only when at least one block's set holds
  a lesson** (D19). A draft can be saved with any plan.
- **A buyer is shown how much of the course a class covers** (D19), on the
  course page and on the class checkout page.

**Progress and the certificate**

- **A class seat has its own progress**, counted over the planned lessons
  (D2). It is separate from the same learner's self-paced progress, if they
  have both.
- **A class learner earns a class certificate when the class has ended, they
  are counted as attended in every block, and every planned lesson is
  complete** (D3). It names the class and its sessions, and is separate from
  the self-paced certificate.
- **An issued certificate does not change** (D13). It records the blocks it
  was earned on.

**The class page**

- **A learner's class page shows their seat in one place:** the blocks, what
  is open and what opens when, their progress, and their certificate once
  earned, or what it still needs. After a check-in the learner lands on it.
- **A class learner reads a lesson and takes a quiz as a self-paced learner
  does**, through the seat, with the same content.

**Changes to a class**

- **A remote class has joining details.** The teacher enters them. Only a
  learner with an active seat, the instructor and the profile's owner and
  managers can see them.
- **Every learner with a seat is emailed, at once, when the venue, the
  instructor or the joining details change** (D6), as they already are for a
  changed time. The class page always shows the current details.
- **A block is removed from a published class only with a reason**, which
  every learner with a seat is told (D12). Its lessons and files stay open.
- **Once a class has ended, its schedule cannot grow or move** (D12).

**What must not change**

- **A self-paced learner gets the same answers.** Every route in
  `routes/learning.ts` returns what it returned before.
- **A class seat opens nothing through the self-paced routes**, and a
  refunded seat opens nothing at all (D5).
- **Part 2's money rules are untouched:** refunds, withdrawal, moves, held
  money and payouts work as built. "Changes to Parts 1 and 2" in the
  Technical Plan lists what does change.

## Non-Goals

- **A right to a refund after a changed venue.** It was in this design and
  moved, after the review, to a Part 2 change of its own, with the terms it
  rewords and the lawyer's reading. Until that ships, a learner who cannot
  reach a new venue relies on a discretionary refund.
- **Letting refunded learners keep materials** (D5). The RFC had a switch
  for it; the author decided against it.
- **Opening the lessons a class's plan leaves out** (D2).
- **Reminders and push notifications.** The RFC lists them as later.
- **The notice in the app when a class changes, and a stored record of who
  was told** (D6). The author wants the notice; it is a later part.
- **An end date on a learner's access, or a tool to extend it** (D4).
- **A certificate for a class that was cancelled, a partial certificate, or
  one the teacher awards by hand.** D3 is the only way to earn one.
- **An attendance rule for anything but the certificate.**
- **Opening by attendance, or by hand.** There is no control that opens a
  set early, holds one back, or opens one for a single learner. A manager
  can still open a lesson for the whole class at once, by putting it in
  "before the class" or in a block that has started, and cannot take it back
  (S3).
- **A make-up session after the class has ended.** It needs a new class
  (D12).
- **Class-only lessons or quizzes.** A class adds files; lessons and quizzes
  are the course's.
- **Editing the course from a class.**
- **Hosting or embedding the video call** of a remote class.
- **Chat, comments, assignments or grading.**
- **Any connection to SSG or Singpass.**
- **Copying a plan from one class to another.**
- **Revoking a class certificate from a screen** (D13, S43).
- **Class seats in My Learning's "Continue".** A seat stays a link to its
  class page.
- **New Support screens.** The audit log carries the new actions.
- **A setting that turns Part 3 off by itself** (D20).

## Open Questions

Each names who can answer it and what waits for the answer.

| Question                                                                                                                                                                                      | Who answers                    | What waits                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Does a PDF upload reach "ready" on AWS S3? With the uploader fix (Phase 0) it does on an S3-compatible store (S3Mock, checked locally on 2026-11-29). AWS S3, on staging, is not checked yet. | A check on staging             | The Part 3 migration on production (step 4 of "Rollout and rollback"), which follows this check (step 2) |
| Whether the refund terms need a sentence saying a refunded seat opens nothing, and one saying a class may cover part of its course.                                                           | A lawyer, with the other terms | Production, as for the Part 2 terms                                                                      |
| The Part 2 change that carries the right to a refund after a changed venue.                                                                                                                   | The author, as a design        | Nothing in Part 3                                                                                        |
| Whether production holds any published class when Part 3 is released. The rollout checks it.                                                                                                  | The rollout's first step       | Telling a profile that its class goes off sale (S49)                                                     |

## Critical User Journeys (CUJs)

Each journey is one walkthrough step.

### CUJ 1: A teacher plans a class

Mei owns a profile and has a five-session, in-person class on her live
course of 16 lessons. On the class's plan page she assigns three lessons to
"before the class" and two lessons to each session, and uploads a worksheet
PDF to session 2. The page shows "This class covers 13 of the course's 16
lessons". On the "before the class" set it shows a note that this set can be
read before the withdrawal deadline (D9). She publishes the class.

### CUJ 2: A learner buys a seat, and a session starts

Arun opens the course page. The class is listed with "Covers 13 of 16
lessons", and the checkout page says the same. He buys a seat. His class
page shows the "before the class" lessons as open and each session's set as
"Opens when this session starts". He finishes the three "before the class"
lessons. When session 1 starts, its two lessons open on his class page. He
checks in, lands on the class page, and completes one lesson and its quiz.
His progress reads 4 of 13 lessons.

### CUJ 3: A learner misses a session

Arun misses session 2. Its set opened when the session started, as it did
for everyone, so he can read its lessons and download the worksheet. Under
the certificate his class page shows "You were not marked present at
session 2, so you cannot earn the certificate" (D3). A later manual mark
would change that line.

### CUJ 4: A check-in is overturned

Bea's check-in to session 3 was flagged, because her location was out of
range. The instructor overturns it with a reason. Nothing closes: session
3's set stays open on Bea's class page. The line under the certificate now
names session 3.

### CUJ 5: The class ends

Session 5's end time passes. Chen attended every session by her own
check-in and has finished all 13 lessons; the seat already records that it
is complete (D11). When she next opens the class page her class certificate
is issued and emailed. It names the class and lists its five sessions, and
the public verify page shows the same. Arun finishes his lessons too: his
progress reads 13 of 13 and he has no certificate.

### CUJ 6: A manual mark settles after the class

Dev was marked present by hand in session 5 and finished every planned
lesson in the days after the class. The mark settles 7 days after it was
made. From that moment he is counted as attended in every block, and the
certificates task issues his certificate at its next hourly run (D16).

### CUJ 7: A class is cancelled part-way

Mei cancels a class after session 2. Chen checked in to both sessions: Part
2 refunds her for the three sessions not taught and her seat stays active,
so she still sees the "before the class" set and both sessions' sets.
Sessions 3 to 5 never open. Farid attended neither session: Part 2 refunds
him in full, his seat ends, and his class page shows nothing open (D5). No
certificate can be earned.

### CUJ 8: The venue changes

Mei changes the venue address of a published class a week before it starts.
Every learner with a seat gets one email with the old and new address, and
the class page shows the new one. No right to a refund comes with it; that
is a Part 2 change yet to be designed.

### CUJ 9: A remote class

Mei publishes a remote class without a link; Teach warns her. A learner's
class page shows "Joining details have not been provided yet". Mei adds the
link and a note two days later. Every learner with a seat gets an email that
says the joining details changed and points at the class page. The link is
never in the email.

### CUJ 10: The course changes during a class

A manager adds a lesson to the live course in week 2. It is not part of the
class: seats' progress does not change, and Mei's plan page shows "This
class covers 13 of the course's 17 lessons". She can add it to a set. Later
the manager deletes a planned lesson: it leaves the plan, progress on it is
deleted, the class now covers 12 lessons, and the audit log has an entry for
the class (D10).

### CUJ 11: A learner is moved

Gita missed session 1 of a class that has started, and had completed one of
its "before the class" lessons. Mei moves her to next month's class. The
move dialog says the learner will see the new class's materials and lose
access to this class's. Gita's class page now shows the new class: its
"before the class" set is open, its sessions open as they start, and the
lesson she completed is still completed if the new class plans it. Her
email says the same (D14). As Part 2 allows after a move, she can also
withdraw for a full refund until the new class starts.

### CUJ 12: A session that was not held is removed

Session 4 of Mei's class did not take place. After the class has ended she
opens the class form and removes session 4. Teach asks for a reason; she
writes "The venue was closed that day". Every learner with a seat gets the
email about the changed schedule, with her reason. Session 4's two lessons
now sit in "before the class" and stay open. Chen, who checked in to the
other four sessions and finished every lesson, is now counted in every
session, and her certificate is issued. It lists four sessions.

## Technical Plan (Architecture)

### Decisions

D1 to D21 are in "Who decided what".

**Set while drafting.** Each row has one answer that follows from the
decisions or from the code. Numbers are not reused; the rows withdrawn after
the review are listed in the decisions record.

| #   | Question                                            | Answer                                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | The moment a block's set opens                      | The block's start time, and never earlier. Part 2 allows no withdrawal from a class once its first block has started, so a learner who stays in a class cannot read a block's set and then be refunded by a withdrawal. A moved learner can (D14).                                                                                |
| S2  | Course prerequisites on a seat                      | They lock nothing. For a class learner the plan and the class's schedule are the only locks, as the RFC's review proposed.                                                                                                                                                                                                        |
| S3  | Changing a set's lessons                            | An open set is "before the class" once the class has an active seat, or a block whose start has passed. A lesson in an open set can be moved only to another open set: not to a block that has not started, and not out of the plan. A lesson can be added to any set while the class is not cancelled.                           |
| S4  | Removing a class file                               | Allowed at any time, also after a cancellation, with an audit entry. It takes the file off the class. The stored PDF stays in the profile's media, where the profile's members and Support can still open it: nothing in the API deletes a media file today.                                                                      |
| S8  | Kinds of class file                                 | PDF only, up to 25 MiB, at most 50 files per class: the existing `document` media kind. When a file is attached, the class service checks that it starts with the PDF marker and is within the size.                                                                                                                              |
| S9  | How a file reaches the learner                      | A signed link that lasts 5 minutes. On AWS S3 it downloads under the title the teacher gave the file, with `.pdf` added when missing. The local-disk driver ignores the name. The test driver records the name it was given, so tests can check it.                                                                               |
| S10 | A remote class with no joining details              | It can be published. Teach warns; the learner sees "not provided yet".                                                                                                                                                                                                                                                            |
| S11 | The joining link in emails                          | Never. The email points at the class page.                                                                                                                                                                                                                                                                                        |
| S13 | A manual mark the learner disputed and lost         | It never counts for the certificate, as it never counts for money. The dispute form and the manual-mark email say so.                                                                                                                                                                                                             |
| S14 | Which events email the learner                      | A certificate issued. A changed venue, instructor or joining details. A block removed, which adds the teacher's reason to Part 2's changed-times email. A move, which gains one sentence about materials.                                                                                                                         |
| S15 | The "taught by" name on a class certificate         | The profile's display name, as on a self-paced certificate.                                                                                                                                                                                                                                                                       |
| S16 | My Learning                                         | Unchanged. A seat stays a link to its class page; "Continue" still picks from self-paced courses.                                                                                                                                                                                                                                 |
| S18 | Support's screens                                   | Unchanged. The audit log carries the new actions.                                                                                                                                                                                                                                                                                 |
| S19 | A planned lesson with no content                    | It counts in a seat's total, as it does for a self-paced learner, and blocks 100% until it has content.                                                                                                                                                                                                                           |
| S22 | Which seats the certificates task looks at          | Seats of classes whose last block ended, or that got a manual mark, in the last 8 days, and any class certificate left without a PDF or an email. At most 200 seats a run. An older case is picked up at the learner's next visit.                                                                                                |
| S23 | When a seat is recorded as complete (D11)           | By any caller that finds every planned lesson complete: a progress write, a read of the class page, or the certificates task. Completion reached through a deleted lesson is recorded at the next of those, not at the deletion.                                                                                                  |
| S26 | A moved seat's progress                             | It moves with the seat, with `completed_at`. A lesson completed in the old class shows as completed in the new one if the new class plans it.                                                                                                                                                                                     |
| S27 | An issued certificate and the seat's state          | The class page and the certificate read return an issued certificate whatever the seat's state (D13). Only issuing needs an active seat.                                                                                                                                                                                          |
| S28 | The dates on a class certificate                    | The start of its first recorded session and the end of its last, in the class's time zone.                                                                                                                                                                                                                                        |
| S29 | How often the certificates task runs (D16)          | Once an hour, off by default, with one alarm that emails the address the release job's alarms use. It fires when no run has finished in 2 hours while the schedule is on. "Within the hour" is what the schedule aims for, not a promise.                                                                                         |
| S32 | The footer of a class certificate                   | "Recorded as present at every session of this class, and completed the lessons it covers. Single tier, no scheme claim attached." It states what is recorded: nothing checks that teaching took place.                                                                                                                            |
| S33 | Clearing the address of a published in-person class | Refused. Publishing already requires an address, and the change email needs one to show.                                                                                                                                                                                                                                          |
| S34 | Joining details once set                            | Replaced, never cleared. The link is required on every save; the note is optional.                                                                                                                                                                                                                                                |
| S35 | The instructor's name shown to a learner            | The instructor's name, or "your instructor" when none is set. Never the email address.                                                                                                                                                                                                                                            |
| S36 | A time and a venue changed in one save              | Two emails: Part 2's changed-times email and the new one.                                                                                                                                                                                                                                                                         |
| S38 | Assigning a lesson in Teach                         | A select beside each lesson: "Before the class", each block, or "Not in this class". No drag and drop. Teach keeps its word "block"; the learner app keeps "session".                                                                                                                                                             |
| S40 | Moving a class file                                 | A file can be added to any set while the class is not cancelled. A file in an open set can be moved only to another open set, as a lesson can (S3). Removing it (S4) is the one way an open file closes.                                                                                                                          |
| S41 | Re-dating a block whose start has passed            | Refused while the block's set holds a lesson or a file and the class has an active seat. Otherwise a set that had opened would close again for the whole class, and a first block moved later would put the class back on sale.                                                                                                   |
| S42 | Removing a block (D12)                              | Part 1's rule stays: a block with a check-in or a manual mark cannot be removed. In a published class a removal needs a reason of 1 to 500 characters. Its plan rows and files move to "before the class" in the same transaction, so a block that has not started opens its set at once.                                         |
| S43 | Withdrawing a certificate for fraud                 | No screen. The certificate table already has a "revoked" time that the verify page honours; an operator can set it. Nothing in the product does.                                                                                                                                                                                  |
| S44 | A plan below the minimum (D19)                      | Publishing is refused while no block's set holds a live lesson; "before the class" alone does not count, and nor does a file. A plan save that would leave a published class below the minimum is refused. A seat is complete only when every planned lesson is complete, and its class plans at least one.                       |
| S45 | A certificate whose PDF or email fails              | The certificate is still returned to the learner. Making the PDF and sending the email are tried again at the next read, completion or task run. The email is claimed before it is sent, and the claim is released if the send fails.                                                                                             |
| S46 | The schedule after the class has ended              | Adding a block or changing a block's times is refused. Removing a block under S42 is still allowed.                                                                                                                                                                                                                               |
| S47 | What the coverage line counts                       | The live lessons in the class's plan over the live lessons of the course, both counted when the page is read.                                                                                                                                                                                                                     |
| S48 | A cancelled class                                   | A block's set is open only if the block had started by the cancellation. Nothing opens after it, also for a seat that stays active.                                                                                                                                                                                               |
| S49 | A published class that falls below the minimum      | It stays published and goes off sale until a block's set holds a lesson again. This happens when the course's editor deletes the last such lesson, when a block is removed (S42 moves its lessons to "before the class"), and to a class published before this release, whose plan is empty. Seats already sold are not affected. |
| S50 | The demo seed and the API tests' shared fixture     | Each plans a lesson in a block, so that the classes they publish stay on sale under D19. The demo seed gives each block of its demo class one live lesson of the course, in course order. The tests' fixture plans the course's first live lesson in the class's first block. Set while planning.                                 |

### Where this design departs from the RFC

| The RFC says                                                                                            | This design                                                                                                                               | Why    |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| The day view "controls which materials the class can open".                                             | A plan made in advance. Each block's set opens for the whole class at the block's start. Nobody opens or holds back materials on the day. | D1     |
| "There is no minimum-attendance rule."                                                                  | The certificate needs attendance in every block. Nothing else in this design does.                                                        | D3     |
| "After a cancelled class, the teacher can switch on access to that class's materials for its learners." | No switch. A refunded seat opens nothing.                                                                                                 | D5     |
| "Progress and certificates work the same for class and self-paced learners."                            | Progress counts the class's plan, not the course. Prerequisites lock nothing for a seat (S2), and the certificate adds attendance.        | D2, D3 |
| "Learners are told of class changes by app and email."                                                  | By email in this part. The notice in the app is a later part.                                                                             | D6     |

The RFC's rule "a class purchase never opens the self-paced course" holds:
a seat opens only the lessons its class plans, through its own routes, with
its own progress and certificate.

### Changes to Parts 1 and 2

Part 3 changes these things that Parts 1 and 2 built. Nothing else in them
changes.

| What                                       | The change                                                                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing a published class's blocks         | Three new refusals: re-dating a started block that has materials (S41); adding or re-dating a block after the class has ended (S46); removing a block without a reason (S42). A removed block's materials move to "before the class". |
| The changed-times email                    | When a block is removed, it carries the teacher's reason.                                                                                                                                                                             |
| Editing a published class's address        | Clearing it is refused (S33). A change sends the new change email.                                                                                                                                                                    |
| Changing a class's instructor              | Sends the new change email.                                                                                                                                                                                                           |
| The moved-seat email                       | Gains one sentence about materials.                                                                                                                                                                                                   |
| The manual-mark email and dispute form     | Gain one sentence: a mark you dispute never counts for the certificate.                                                                                                                                                               |
| A class shown for sale                     | Carries two counts, for the coverage line (D19).                                                                                                                                                                                      |
| Publishing a class, and when it is on sale | Publishing is refused, and a published class is off sale, while no block's set holds a lesson (D19, S44, S49). Part 2's rule for when a class is on sale gains that one reason.                                                       |
| Deleting a lesson from a course            | Both deletion paths first write an audit entry for each class that planned it (D10).                                                                                                                                                  |
| `moneyAttendance`                          | Calls the new helper `countedInBlock` in place of its own two inline tests. Its answers do not change.                                                                                                                                |
| The self-paced learning service            | The pieces a seat also needs move into shared functions (D17). Its behaviour does not change, and its tests must pass unedited.                                                                                                       |
| Three shipped learner sentences            | Reworded; see "Words".                                                                                                                                                                                                                |

### Components

```text
packages/core
  domain/class-access.ts        new   classAccess(), classCertificateEarned()
  domain/attendance.ts          +     countedInBlock()
  domain/lesson-state.ts        +     computeLessonStates(..., { closedLessonIds })
  contracts                     +     plan, files, joining, LearnerClassPage,
                                      two learner error codes,
                                      CertificateView.class, coverage counts

packages/db
  schema                        +     3 tables, columns on certificates,
                                      one migration

apps/api
  learning-core (shared)        new   the functions both learning services call
  ClassAccessService            new   loads a seat's facts, calls classAccess()
  ClassLearningService          new   lessons, quizzes and the class page
                                      through a seat
  ClassCertificatesService      new   the only issuer of a class certificate
  ClassPlanService              new   the only writer of the plan and files
  ClassJoiningService           new   the only reader and writer of joining
                                      details
  ClassNoticesService           new   the change email
  LearningService               +     calls the shared functions
  ClassesService                +     the three refusals; removal with a
                                      reason; the change email
  SeatsService                  +     the move email's sentence
  CoursesService, ChangeSetsService +  the audit entry on a deleted lesson
  providers/storage             +     a download name on AWS S3; the test
                                      driver records it
  class-certificates.ts         new   the certificates task's program (D16)
  routes/dev.ts                 +     runs the certificates task at a given time
  routes/teach-classes.ts       +     7 routes
  routes/classes.ts             +     7 routes under /me/classes

apps/teach      plan page, joining card, the reason on a removal, a line in
                the move dialog, a warning on the class page
apps/learner    class page, lesson and quiz through a seat, certificate,
                the coverage line on the course and checkout pages
infra           the certificates task, its hourly schedule and one alarm
```

There is no new setting (D20). No attendance row is written by this design:
Part 1's record is read only.

### Data model

One migration, made with `npm run db:generate -- --name class_materials`. It
adds three tables and five nullable columns, and changes no data.

**`class_plan_lessons`**: a live lesson's place in a class's plan. No row
means the lesson is not part of the class.

| Column                                   | Rule                                                                                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `class_id`                               | Not null. Deleted with the class.                                                                                                                                                                            |
| `lesson_id`                              | Not null. Deleted with the lesson (D10).                                                                                                                                                                     |
| `block_id`                               | Nullable; null means "before the class". Set to null by the service when the block is removed (S42). The foreign key sets it to null too, as a backstop, so no row is ever left pointing at a removed block. |
| `created_by`, `created_at`, `updated_at` |                                                                                                                                                                                                              |

The primary key is `(class_id, lesson_id)`, so a lesson is in one set at
most. An index on `block_id` serves the removal, and one on `lesson_id`
serves the audit entry of D10.

**`class_files`**: `id`, `class_id`, `block_id` (as above), `media_asset_id`
(a profile-owned PDF), `title`, `position`, `created_by`, timestamps. One
asset appears once per class. An index on `(class_id, block_id, position)`.

**`class_joining_details`**: `class_id` (primary key), `url`, `note`,
`updated_at`, `updated_by`. It is a table of its own, not columns on
`classes`, because many services load the class row whole. With a side
table none of them holds the link.

**New columns on `certificates`**

| Columns                                     | For                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `class_id`, `class_name`, `class_time_zone` | The class a certificate was earned in. Set together or not at all.                       |
| `class_sessions`                            | The blocks it was earned on: a list of start and end times, written once at issue (D13). |
| `emailed_at`                                | Claims the one email (S45).                                                              |

`classes` and `enrollments` gain nothing. A seat already has `completed_at`,
its own progress rows, its own quiz attempts and room for one certificate.
No table records what is open for a learner, or that a class has ended: both
follow from the plan, the schedule and the clock.

### The rule for "open"

"Open" is never stored. One pure function, `classAccess`, in
`packages/core/src/domain/class-access.ts`, works it out from facts the
server loads: the seat's status; the class's status and `cancelled_at`;
every block with its start time; the plan; and the live lesson ids. It
returns, for every set, lesson and file, whether it is open and the reason
when it is not. The class page shows those reasons. A learner's attendance
is not an input.

```mermaid
flowchart TD
  A[A lesson or file is asked for through a seat] --> B{Is the seat active?}
  B -- "no" --> X[Nothing is open]
  B -- "yes" --> D{Which set holds it?}
  D -- "none: not in the plan" --> N[Not part of the class]
  D -- "before the class" --> O[Open]
  D -- "a block" --> E{Has the block started?}
  E -- "no" --> C[Closed: opens when the session starts]
  E -- "yes" --> G{Class cancelled?}
  G -- "no" --> O
  G -- "yes" --> H{Had the block started by the cancellation?}
  H -- "yes" --> O
  H -- "no" --> K[Closed: the class was cancelled]
```

The rules, in order:

1. **The seat.** Nothing is open unless the seat's status is `active` (D5).
2. **"Before the class"** is open for an active seat (D9).
3. **A block's set** is open once the block has started (D1, S1).
4. **A cancelled class.** A block's set is open only if the block had
   started by the cancellation (S48).
5. **A lesson with no plan row is not part of the class.** The class page
   does not list it, a request for it answers "not found", and it is not
   counted (D2).
6. A plan row whose lesson is no longer live is ignored.
7. No rule ends access by a date (D4). The only times read are a block's
   start, against the current time or against `cancelled_at`.

The reasons a thing is closed are three: the seat is not active; the block
has not started; the class was cancelled first.

### A class's end, and changes to its blocks

A class has **ended** when it is published or cancelled, has at least one
block, and the end time of its last block has passed. Nothing stores this
(D12): it is read from the live blocks each time, as Part 2's release
already reads it. So a class has one end, for the certificate and for money.

`ClassesService.update` gains three refusals, each made inside its
transaction after the class row is locked:

| Edit                                                                                                                  | Answer                        |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Re-dating a block whose start has passed, while its set holds a lesson or file and the class has an active seat (S41) | 409 `block_set_open`          |
| Adding a block, or changing a block's times, after the class has ended (S46)                                          | 409 `schedule_locked`         |
| Removing a block from a published class with no reason (S42)                                                          | 422 `removal_reason_required` |

Part 1's refusals come first and are unchanged: a block with a check-in or a
manual mark cannot be re-dated or removed, and a block with any check-in
attempt cannot be removed.

**Removing a block (D12, S42).** In one transaction: the block's plan rows
and files have their `block_id` set to null, which puts them in "before the
class"; the block is deleted; an audit entry records the reason and what
moved. After the commit, Part 2's changed-times email goes to every learner
with a seat, as it does today for a removed block, now with the reason. A
draft class needs no reason and sends nothing.

**What a removal changes.** The certificate needs attendance in every block
of the class as it stands. Removing a block that nobody attended lets the
learners who attended the others earn it. That is the repair for a session
that was not held, and it is also possible for a session that was held and
that every learner missed. The reason, the audit entry and the email are
the checks on it. A certificate already issued keeps the blocks it recorded.

### Learning through a seat

```text
GET /me/classes/:enrollmentId/lessons/:lessonId
  -> ClassLearningService.lessonContent
       load             the seat (full client), then the course's live
                        lessons (learner client)
       gate             ClassAccessService.forSeat -> classAccess()
       assertOpen       403 lesson_not_open, with the reason, when closed;
                        404 when the lesson is not in the plan
       shared functions the same content, media links and writes as
                        self-paced
```

- **A service of its own (D17).** `ClassLearningService` does not extend the
  self-paced `LearningService`. The pieces both need move out of
  `LearningService` into functions both call: building a lesson's content
  view, writing progress, starting and scoring a quiz attempt, and working
  out lesson states. `LearningService` calls them and behaves as before; its
  tests pass unedited, and that is the check that nothing moved.
- **Loading.** The seat, with its class, progress, attempts and certificate,
  comes through `deps.db`, filtered by the user and by a class id that is
  not null. The course, with its live lessons, artefacts, quizzes and
  prerequisites, comes through `deps.learnerDb`, with the shape the
  self-paced path uses. The AGENTS rule "a learner-facing read of an
  enrollment goes through `deps.learnerDb`" is reworded to name this
  exception, and a rule in a new guard test,
  `apps/api/test/class-materials-guards.test.ts`, lists the three services
  that may read a seat through `deps.db`: `class-access`, `class-learning`
  and `class-certificates`.
- **The check.** `assertOpen` runs in the four places a lesson is reached:
  reading a lesson, writing progress, starting a quiz attempt and submitting
  one.
- **Lesson states.** `computeLessonStates` takes an optional
  `{ closedLessonIds }` and is given only the planned lessons. A closed
  lesson that is not completed shows as locked. Totals count every planned
  lesson (D2). With no third argument its output is unchanged.
- For a seat the prerequisite list is empty (S2).
- A seat that is not active answers 403 `enrollment_inactive`, as the
  self-paced path does. A seat that is not the user's, or an id that is not
  a class enrollment, answers 404. The self-paced routes still answer 404
  for a seat.
- Every new service reads lesson ids from the `live_lessons` view, never
  from `lessons`, so `schema-guard.test.ts` passes unchanged.
- Every analytics event a seat writes carries `classId`, and the one
  self-paced summary a seat event could move, the drop-off query, leaves
  those events out.

### Progress, completion and the certificate

- A seat's progress is its own `artefact_progress` and `quiz_attempts`
  rows. They are apart from the same learner's self-paced rows because the
  enrollment differs.
- **Completion (D11, S23, S44).** One function tests whether the class plans
  at least one live lesson and every planned lesson is complete. The first
  caller that finds it true sets `enrollments.completed_at`. It is not
  cleared.
- **Eligibility.** `classCertificateEarned`: the seat is active, the class
  is not cancelled, the class has ended, the learner is counted as attended
  in every block, and `completed_at` is set (D3).
- **Issuing.** `ClassCertificatesService.tryIssue(enrollmentId, now)` is the
  only code that inserts a certificate with a class.
  1. One transaction locks the class row, then the enrollment row: ADR 013's
     order, and the row an attendance correction locks.
  2. Inside it, the blocks and events are read again and eligibility is
     tested.
  3. The row is inserted with the class's name, time zone and its blocks'
     start and end times (D13), doing nothing on a conflict.
  4. After the commit, if the row has no PDF, the PDF is made and stored.
  5. If `emailed_at` is null, the email is claimed by setting it, then sent;
     if the send fails the claim is released.

  Steps 4 and 5 run for any caller that finds a row unfinished. A failure in
  them is logged and does not stop the certificate being returned (S45).
- **Callers.** The class learning service after any write that leaves the
  seat complete; a read of the class page or of the certificate, when the
  seat is found eligible with no certificate; and the certificates task.
- **The certificates task (D16, S22, S29).** A program of its own,
  `apps/api/src/class-certificates.ts`, run on a schedule from the API's
  image. What is its own: its lock, its schedule, its scheduler role and its
  log events. It shares the image, the database user, the log group and the
  alarm address with the release job, and a stopped certificates task does
  not stop a release run. A run records completion and calls `tryIssue` for
  the seats S22 names, and finishes any class certificate left without a PDF
  or an email. It catches errors per seat, counts them, stops after 200
  seats, and exits with a failure only when the run as a whole could not
  proceed.
- **After issue (D13, S27, S43).** Nothing in the product revokes a class
  certificate, and it can be read whatever the seat's state.
- **The PDF and the verify page** gain a class line: the class's name, its
  dates (S28) and the number of its sessions. The footer is S32's. A
  self-paced certificate is unchanged.

The existing `issueForEnrollment` is not used for a seat: it reads the
enrollment through the learner client, stores the PDF before the insert, and
emails whether or not its insert won.

### The plan and class files

- `ClassPlanService` is the only writer of `class_plan_lessons` and
  `class_files`, apart from the removal of a block, where `ClassesService`
  calls it to move a block's rows. Every lookup starts with
  `ClassesService.load`, and every write locks the class row first. The
  guard test holds it to that.
- **Saving lessons** compares the request with the stored rows and writes
  only the differences. Files have their own add, change and remove calls,
  so a file keeps its id and a learner's open download does not break.
- **Checks before any write:** the class is not cancelled; each lesson is a
  live lesson of the class's course; each block belongs to the class; S3 for
  a lesson and S40 for a file. Removing a file is the one write a cancelled
  class allows (S4): it opens nothing.
- **The minimum (D19, S44, S49).** Publishing a class is refused while no
  block's set holds a live lesson: `plan_below_minimum` joins Part 1's
  publish problems, reported with the others in 422
  `class_not_publishable`. Saving the plan of a published class is refused
  when it would leave no block's set with a live lesson: 409
  `plan_below_minimum`. Removing a block and deleting a lesson from the
  course are not refused; a class left below the minimum goes off
  sale until its teacher plans a lesson in a block.
- **A class file** is a profile-owned media asset of the `document` kind,
  found with `MediaService.getProfileAsset`, so one profile's file cannot go
  on another's class. A learner downloads it through a route that finds the
  file by its id and the seat's class in one query and checks that its set
  is open.
- **Other edits.** Changing a draft class's course deletes its plan
  lessons.

### When the course changes

| Change                           | Effect on a class                                                                                                                                              |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A lesson is edited or re-ordered | None. A live lesson keeps its id. Within a set, lessons show in course order.                                                                                  |
| Content moves to another lesson  | It follows that lesson's set. The plan is by lesson.                                                                                                           |
| A new lesson goes live           | It is not part of any class until a teacher plans it. The coverage line's second number goes up (S47).                                                         |
| A lesson is deleted              | Its plan row and all progress on it go with it, and an audit entry is written for each class that planned it (D10). A seat can become complete this way (S23). |

`CoursesService.removeLesson` and the approval of a change set are the two
places a live lesson is deleted. Each first reads the classes that plan the
lesson and writes one `class.plan_lesson_deleted` audit entry per class,
naming the lesson, in the transaction that deletes it. The database removes
the plan rows.

### Moves

Part 2's move rule does not change, and `canMove` gains nothing (D14). What
is open is worked out from the seat's current class, so after a move the
learner has the new class's "before the class" set and each of its blocks'
sets as they start, and no longer has the old class's. The seat's progress
and `completed_at` move with it (S26). The moved-seat email gains one
sentence saying so, and Teach's move dialog says it before the move.

### Joining details and change emails

- `ClassJoiningService` is the only file that names
  `class_joining_details`. The link must be `https`. Remote classes only.
- **Who can read the link:** a learner with an active seat in a class that
  is not cancelled; the assigned instructor; the owner and managers. Staff,
  Support's views, the catalog, emails and audit entries never carry it.
- **One email**, `classDetailsChangedEmail`, with a paragraph for each of:
  venue (old and new address), instructor (old and new name), joining
  details ("changed; open your class page").
- `ClassNoticesService.detailsChanged` sends it after the commit, for a
  published class that is not cancelled, when a trimmed value differs, to
  every active seat. The first save of joining details on a published class
  counts as a change.
- An audit entry records which fields changed and how many seats were told.
  Nothing is stored per learner (D6).
- The new learner emails (details changed, class certificate) are built
  with `simpleEmail`, in `users.locale ?? 'en'`, from keys in the `email`
  area.

### Routes

Every handler returns `c.json(body, 200)`.

**Teach**, under `/teach/profiles/:profileId/classes/:id`, each with
`requireProfile` and a row in `role-routes.test.ts`. Every service behind
them loads the class through `ClassesService.load`.

| Method and path                                  | Capability                                                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| GET `/plan`                                      | `class.read`                                                                                                          |
| PUT `/plan/lessons`                              | `class.manage`                                                                                                        |
| POST `/files`, PATCH and DELETE `/files/:fileId` | `class.manage`                                                                                                        |
| GET `/joining-details`                           | `class.read` at the route; the service then needs `class.manage` or the assigned instructor, and answers 403 to staff |
| PUT `/joining-details`                           | `class.manage`                                                                                                        |

That is seven routes. No new capability is added. The existing class update
route gains one field, the reason for a removal. `ClassDetail` gains two
additive fields: plan counts and whether joining details are set. The
roster and the seat list do not change.

**Learner**, under `/me/classes/:enrollmentId`:

| Method and path                                    | Answers                                         |
| -------------------------------------------------- | ----------------------------------------------- |
| GET `/`                                            | `LearnerClassPage`                              |
| GET `/lessons/:lessonId`                           | The lesson's content                            |
| POST `/artefacts/:artefactId/progress`             | The progress result                             |
| POST `/quizzes/:quizId/attempts`, and `.../submit` | As the self-paced quiz routes                   |
| GET `/files/:fileId`                               | A download link, its file name and its expiry   |
| GET `/certificate`                                 | The class certificate, issuing it if now earned |

That is seven routes. `LearnerClassPage` is today's `LearnerClass` plus the
course, the class status, the instructor's name, joining details, and
`materials`: every set with its lessons and files and why each closed one is
closed, progress, and the certificate with what it still needs, which
includes the blocks the learner is not counted in. `GET /me/classes` does
not change.

A class shown for sale, on the course page and at checkout, gains two
counts: the live lessons in its plan and the live lessons of its course
(D19, S47).

**Screens.** Teach: a plan page, which shows the coverage line and, on the
"before the class" set, that it can be read before the withdrawal deadline
(D9); a joining card on a remote class; a reason field when a block is
removed from a published class; a line in the move dialog (D14); and, on
the class page, a warning for each past block that has no attendance,
saying that nobody in the class can earn the certificate while it stays in
the schedule. Learner app: the coverage line on the course page and the
class checkout page; the class page moves to
`class/[enrollmentId]/index.tsx` at the same address, with new lesson and
certificate screens beside it. The lesson screen's body moves out of
`src/app`; it and `QuizRunner`, which is already a component, take their
data functions as inputs, so the self-paced and class paths show the same
components. A successful check-in goes to the class page.

**Words.** Every new learner string is in English and Chinese. Three shipped
strings become wrong and are reworded: the course page's "does not include
the self-paced lessons", which becomes a sentence that a seat includes the
lessons the class covers, on the class page, and not the self-paced course;
and the two that say "your instructor will email you how to join". An app
installed before this release keeps the old sentences until it updates.

The author signed off the Chinese text of this design on 2026-11-27, as it
was then written, and on 2026-11-28 the thirteen sentences that are new or
changed in this revision, as part G of the plan's shared definitions lists
them. A sentence that the build adds or changes needs the author's sign-off
again before the release.

### Switching it on

- **No new setting (D20).** Everything here is on wherever `CLASSES` is on,
  from the release. With `CLASSES` off, nothing here is served.
- **The certificates task's schedule** is off by default and is turned on
  per environment, as the release job's is.
- **Rollback** is a redeploy of the previous release. The migration only
  adds tables and nullable columns, so the previous API image runs against
  it. Plans, files, joining details, seat progress and issued certificates
  stay in the database, and certificates still verify.

## Alternatives Considered

Each entry is an option that was put to the author, or weighed while
drafting, and not taken. "Rejected by author" means the author chose another
option at that question; the question, its options and the answer are in
[author_decisions.md](./reviews/scheduled-classes-materials/author_decisions.md)
for the questions asked after the review. The cost given is the one stated
when the choice was put. The questions asked while drafting, on 2026-11-25
and 2026-11-26, have no separate record; this section is their record.

### What opens, and when

- **The instructor turns each lesson or file on or off for the whole class,
  by hand** (D1). Full control on the day. A session's materials then depend
  on someone remembering to open them. Rejected by author.
- **A block's set opens for each learner by that learner's own check-in, and
  the instructor opens it for an absent learner** (D1 as first decided,
  2026-11-25). Materials are tied to showing up. It needs a record of
  openings, a rule that closes a set after an overturn, and a rule for
  moving a learner who has a set open. Replaced by the author on 2026-11-26:
  absent and present learners both get a session's materials.
- **A block's set opens for everyone once the block has attendance.** A
  session that was not held would open nothing; so would one that was taught
  with nobody checking in. Rejected by author.
- **Open the "before the class" set only once the learner can no longer
  withdraw**, or **let reading end the right to withdraw** (D9). The first
  delays pre-reading to a week before the class; the second changes Part 2's
  withdrawal rule and two refund terms. Rejected by author: D9 accepts the
  gap and warns the teacher.
- **Apply the course's prerequisites to a seat** (S2). A prerequisite in a
  later set would lock an open lesson until that set opens. The RFC's author
  had already rejected it.
- **Let a lesson or file leave an open set, or a started block be re-dated
  freely** (S3, S40, S41). A teacher could undo a wrong assignment. A
  re-dated started session would close its set for the whole class, and a
  first block moved later would put the class back on sale. Rejected by
  author after the review: all three refusals stay.
- **Store a per-block "opened at" time** in place of S41's refusal. It
  stores "open", which this design works out and never stores. Not taken.

### What a class covers

- **Progress counts the whole course, and the lessons a plan leaves out open
  when the class ends** (D2 and D7 as first decided). A class learner could
  finish the whole course. Every learner would then hold every lesson for
  the course's price, the class's end would decide what is open, a class
  cancelled after its end would need a stored list of lessons, and every
  class already sold would open its whole course. Replaced by the author on
  2026-11-27: a class covers its plan.
- **Progress counts only what is open to the learner.** The total would grow
  as each session starts, so a percentage means little. Rejected by author.
- **A class is on sale only when every live lesson is in its plan.** A
  lesson added to the course would take every class of it off sale.
  Rejected by author.
- **No minimum for a plan** (D19 as first decided on 2026-11-27, with the
  count shown to the buyer). A class with an empty plan could be sold; its
  seats could never complete or earn a certificate. Replaced by the author
  the same day: a class needs a lesson in at least one block to be published
  and sold.
- **A lesson anywhere in the plan is enough** (D19). A class whose only
  lesson sits in "before the class" would pass, with no session holding any
  material. Rejected by author.
- **Show the buyer nothing about coverage** (D19). Same price, unknown
  content. Rejected by author.

### The certificate

- **The certificate needs the lessons only, or attendance only** (D3). Each
  proves half. Rejected by author: it needs both.
- **Count the lessons again when the certificate is issued**, or **fix the
  list when the class ends** (D11). A learner who had finished could lose it
  through someone else's edit, or the progress bar and the certificate could
  disagree. Rejected by author.
- **Revoke a certificate when what it rests on changes** (D13). A learner
  who has shared the link is embarrassed by a mistaken overturn that takes 7
  days to repair. Rejected by author. A revoke that only Support can make
  was not built either: an operator can set the existing "revoked" time
  (S43).
- **Ignore, for the certificate, a manual mark made before its block
  starts.** It would give "counted as attended" two meanings, one for money
  and one for the certificate. Not taken; the risk is stated.
- **Issue certificates from a step in the release job**, or **with no
  scheduled issuing at all** (D16). The first puts PDF work beside refunds
  and payouts; the second leaves a learner who finished early and does not
  return without a certificate. Rejected by author, at drafting and again
  after the review: the task stays its own.
- **Use the self-paced issuer for a seat.** It reads the enrollment through
  the learner client, which cannot see a seat, stores the PDF before the
  insert, and emails whether or not its insert won. Rejected on technical
  grounds.

### A class's end and its blocks

- **Store the class's end and its block list when the last block ends, and
  count the certificate over that list** (D12 as decided on 2026-11-26). The
  certificate would rest on a record nothing can change. A session that was
  not held and was still in the schedule at that moment would bar the whole
  class from the certificate for good, and a class would have one end for
  the certificate and another for money. Replaced by the author on
  2026-11-27.
- **Keep a numbered copy of every schedule a published class has had.** A
  history nothing reads. The author chose it once, withdrew that answer and
  chose the stored end, which was itself later replaced.
- **Keep the stored end and add a recorded "not held" correction.** It
  repairs the case without touching the stored list. It adds a record, a
  route and a control on top of everything the stored end needs. Rejected by
  author.
- **A reason only when the removed block has already ended.** Part 2's
  ordinary edit would be untouched. Two behaviours for one button. Rejected
  by author: every removal from a published class needs a reason.
- **Refuse to remove a block that has lessons or files until the teacher
  moves them** (S5 as first set). Replaced by the author: its set moves to
  "before the class".

### Refunds, cancellations and changes

- **Let the profile switch on access for learners refunded by a
  cancellation**, as the RFC has it (D5 as decided on 2026-11-26), or **let
  them always keep it**. The first costs two columns, a second way in for a
  seat that is no longer active, a route, an email and a control, for a case
  that cannot arise until a sold class is cancelled. Replaced by the author
  on 2026-11-27: a refunded seat opens nothing.
- **A changed venue gives a right to a full refund** (D15 as first decided).
  It changes a Part 2 refund rule, two terms and their versions, and needs a
  release that cannot be undone with a setting. Reviewers proposed seven
  different refinements to it. Moved by the author to a Part 2 change of its
  own.
- **One stored notice per learner, sent by a job with retries** (D6). It
  leaves a record that a learner was told. Not built in this part; the
  author has put the notice in the app in a later part.
- **Put the joining link in the email** (S11). A forwarded email would carry
  the link to people with no seat. Not taken.
- **Refuse a move for a learner who has a block's set open**, or **keep the
  old class's sets after a move** (D14). The first would stop every move
  once a class has started; the second needs a record of every move and
  shows parts of two plans. Rejected by author: access follows the new
  class.
- **Refuse to delete a lesson while a class plans it**, or **keep no link
  between a plan and a lesson** (D10). Rejected by author. After the review
  the author added the audit entry for each class.

### How it is built

- **A setting of its own for Part 3** (D20 as first set, `CLASS_MATERIALS`).
  Part 3 could be turned off without a redeploy. It split the design into a
  gated half and an ungated half that reviewers found hard to follow, and
  its first reason, unsigned Chinese text, no longer held. Rejected by
  author after the review.
- **Ship in slices** (D21). The plan and lessons first, then the
  certificate and files, then joining details. Rejected by author: one
  release.
- **A subclass of the self-paced service** (D17 as first set). Fewer lines
  change. It ties the two paths together, so a later change to one can
  change the other. Rejected by author after the review.
- **A second database view for class seats.** Every learner-facing read
  would stay on the learner client, which could then return a class
  enrollment, against Part 1's intent. Rejected by author.
- **A stored "open" flag per learner and lesson.** Every plan edit, block
  edit, move and cancellation would have to keep it right. Rejected on
  technical grounds.
- **Joining details as columns on the class row.** Every reader of a class
  row would hold the link. Rejected by author after the review.
- **The download name on every storage driver**, or **no download name**
  (S9). The first changes shared code mostly for development; the second
  gives every learner a file named by a string of letters and digits.
  Rejected by author: the name is set on AWS S3 only.
- **Check every document upload for a real PDF.** It would change two
  features outside classes. Rejected by author: the check is made when a
  file is attached to a class.
- **A listing program for classes that predate Part 3.** With a class
  covering only its plan, an earlier class gains nothing until its teacher
  plans it, so there is nothing to list. Rejected by author; the rollout
  checks once whether any such class exists.

### From the RFC

- **"Prerequisites decide what a class learner can open."** Rejected by the
  RFC's author. S2 follows it.
- **"A minimum-attendance threshold."** Rejected by the RFC's author "for
  now". D3 brings in an attendance rule for the certificate and for nothing
  else.
- **"Offering self-paced access when a class is cancelled."** Rejected by
  the RFC's author: the packages are not mixed. D2 and D5 keep to it.
- **"Push notifications in the first cut."** Rejected by the RFC's author.
  D6 is email only.
- **"A separate seat table that owns progress and certificates."** Rejected
  on technical grounds in the RFC. This design uses the seat's enrollment
  row for both.

## Risks & Mitigations

Each row is a risk the design leaves or a consequence the author accepted.

| Risk or consequence                                                                     | Impact                                                                                                                  | Mitigation, or why it is accepted                                                                                                                        |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A learner who attends nothing can read every planned lesson (D1).                       | A seat's content does not depend on turning up.                                                                         | Accepted. The certificate needs attendance in every block.                                                                                               |
| A class covers part of its course for the course's price (D2).                          | A buyer pays the same for less. One lesson in one block is enough to sell a class.                                      | The course and checkout pages show the count before paying (D19).                                                                                        |
| A class published before this release has an empty plan (D8, S49).                      | It goes off sale at the release until its teacher plans a lesson in a block.                                            | The rollout's first step finds such classes, so their profiles can be told beforehand.                                                                   |
| The count a buyer saw goes down after they paid.                                        | A teacher takes a lesson out of a block that has not started, or a lesson is deleted from the course.                   | Accepted (D19). The class page shows the plan as it stands. The audit log records each change.                                                           |
| A session that was not held stays in the schedule.                                      | Nobody in the class can earn the certificate while it stays. Its set opened at the scheduled time.                      | Teach warns about each past block with no attendance. The teacher removes it, at any time, with a reason (D12).                                          |
| A teacher removes a block to change who attended every block.                           | A learner who missed a session that was held earns the certificate.                                                     | The removal needs a reason, is in the audit log, and is emailed to every learner. Part 1 refuses it for a block anyone checked in to.                    |
| Removing a block that has not started opens its set at once.                            | Learners get a future session's lessons early.                                                                          | Accepted (S42). The teacher can move the lessons to a later block first, while they are not yet open.                                                    |
| A manual mark is made for a block before it starts.                                     | Once settled it counts, so a certificate can rest on marks made before any session.                                     | Accepted; it is Part 1's behaviour and Part 2's meaning of "counted". Each mark has an instructor's name and a reason. The footer says "recorded" (S32). |
| A learner reads the "before the class" set and withdraws (D9).                          | The teacher's pre-class content is had for Stripe's fee, or for nothing after a changed time or a move.                 | The plan page says so on that set. Within one class no block's set can be reached this way (S1).                                                         |
| A learner is moved out of a class that has started, then withdraws (D14).               | They have read every set the old class opened, and are refunded in full. The profile bears Stripe's fee.                | A move is the teacher's act. Accepted.                                                                                                                   |
| A moved learner loses the old class's materials (D14).                                  | A file they were using is gone, and lessons reopen only as the new class's blocks start.                                | The move dialog and the move email say so. Completed lessons stay completed.                                                                             |
| A refunded learner loses everything at once (D5).                                       | Also when the class was cancelled by the profile or by Elevate, through no act of the learner.                          | Accepted. Learners whose seat stays active keep what had opened.                                                                                         |
| A venue changes and a learner cannot reach it.                                          | No right to a refund comes with the change in Part 3.                                                                   | A discretionary refund, which Part 2 has, until the Part 2 change ships.                                                                                 |
| A change email fails part-way.                                                          | Some learners are not told and nothing records which (D6).                                                              | Accepted for this part. The class page always shows the current details. The audit entry holds the count of seats.                                       |
| An issued certificate outlives what it rests on (D13).                                  | A check-in is overturned, or the class is cancelled and every seat refunded; the certificate still verifies.            | Accepted. An operator can set the "revoked" time (S43).                                                                                                  |
| A lesson is added to the plan after a learner finished (D11).                           | Progress reads under 100% beside an issued certificate.                                                                 | Accepted.                                                                                                                                                |
| A deleted lesson completes a seat, and a lesson is planned before anything looks (S23). | The seat was never recorded as complete and now needs the new lesson.                                                   | Accepted. The window closes at the learner's next visit or the task's next run.                                                                          |
| A wrong assignment to an open set is permanent (S3).                                    | A lesson cannot be taken back out of the plan or moved to a block that has not started.                                 | Accepted by the author after the review. The plan page says a lesson in an open set cannot be taken back.                                                |
| A class file that was open is removed (S4).                                             | Learners lose a file they were using.                                                                                   | Accepted. It is the one way an open file closes, and it is audited.                                                                                      |
| A removed class file is still stored.                                                   | A file with personal data stays reachable by the profile's members and Support.                                         | Stated on the remove dialog. Deleting stored media is a later change.                                                                                    |
| Uploaded bytes are not what the file says.                                              | A file that is not a PDF is served to learners as one.                                                                  | The attach step checks the size and the PDF marker. Links download; they do not render in the page.                                                      |
| A PDF upload never becomes ready on AWS S3.                                             | A teacher cannot attach a file. Read from the uploader's code, not run.                                                 | The uploader is fixed first and checked on staging before the plan page is built.                                                                        |
| A signed link outlives a closed set.                                                    | A lesson's media link lasts up to 2 hours and a file link 5 minutes; either can be passed on.                           | Accepted.                                                                                                                                                |
| Owners, managers and staff edit a live course with no notice to running classes.        | A deleted lesson takes progress with it and lowers what a class covers.                                                 | The audit entry per class (D10). Teach shows the coverage line each time the plan is read.                                                               |
| The certificates task stops.                                                            | No certificate for a learner who finished early, until their next visit.                                                | One alarm emails a person. A visit to the class page issues it in any case. Money is not affected.                                                       |
| Part 3 cannot be turned off on its own (D20).                                           | A fault found after the release stays until a redeploy.                                                                 | Accepted. The previous image runs against the new schema.                                                                                                |
| A seat is read through the full database client (D17).                                  | A later reader copies the pattern and shows a learner a draft lesson.                                                   | Lesson content still comes through the live views; the source guard is unchanged, and a new guard names the files that may read a seat.                  |
| The shared learning functions change self-paced behaviour by mistake (D17).             | A self-paced learner gets a different answer.                                                                           | The self-paced tests must pass unedited.                                                                                                                 |
| An older installed app meets Part 3.                                                    | It shows a class page with no materials and the old sentences, and a certificate email's button opens a route it lacks. | Accepted until the app updates.                                                                                                                          |
| The build adds or changes a Chinese sentence after the sign-off of 2026-11-28.          | A Chinese sentence may say something else.                                                                              | Such a sentence carries a comment that says it needs sign-off, and the deploy checklist searches for that comment before the release.                    |

### Limits

- Class files are PDFs of at most 25 MiB, 50 per class.
- One plan per class. It is not copied between classes.
- A lesson is in one set at most.
- The certificates task runs once an hour and looks back 8 days.
- A reason for removing a block is 1 to 500 characters.

## Non-Functional Requirements

### Security and privacy

- **A seat opens nothing through the self-paced routes**, and a self-paced
  enrollment opens nothing through the class routes. A test asks every
  route of each kind with the other kind's id and expects 404.
- **The lesson-open check runs on the server in four places**; the app's
  locked state is a display. A test asks for a lesson, and submits a quiz,
  of a block that has not started and expects a refusal.
- **A refunded seat is refused on every lesson, quiz and file route**, and a
  test says so.
- **A class file is found by its id and the seat's class in one query**, so
  an id from another class answers 404. Another profile's media cannot be
  attached.
- **The joining link has three kinds of reader** and one service that names
  its table. Tests ask as staff, as Support and through the catalog and
  expect no link; the audit entries and emails are searched for it.
- **Text a person typed** (addresses, names, a class name, a file title, a
  joining note, a removal reason) reaches an email only through
  `simpleEmail`.
- **No new field about a learner is stored.** Class files, file titles,
  joining notes and removal reasons are typed or uploaded by a teacher and
  may hold personal data; they are shown only to the people named in this
  design.

### Performance

- A lesson request through a seat adds reads of the class's blocks and the
  plan rows. The class page and the certificate also read the learner's
  attendance events. A class has tens of learners and blocks. None of this
  was measured.
- The course page adds one count per class for sale.
- The certificates task is bounded by S22: at most 200 seats a run.

### Rollout and rollback

1. Confirm that production has no published class. If it has one, the
   release still goes; the profile is told beforehand that its class goes
   off sale until it plans a lesson in a block (S49).
2. The uploader fix, on its own, and a check on staging that a PDF upload
   reaches "ready".
3. The author signs off any Chinese sentence the build added or changed.
   The sentences of this design were signed off on 2026-11-28.
4. The migration.
5. The API and the job image, with the certificates task's schedule off.
   Part 3 is live wherever classes are on from this step (D20).
6. Teach and Support, then the learner web app, then the native app.
7. On staging: walk CUJ 1 to 12; start one certificates run by hand and
   read its log line.
8. The certificates task's schedule on, per environment.

Rollback is a redeploy of the previous release. The migration is not
reversed; it only adds.

## Additional Resources

- [The scheduled classes RFC](./scheduled-classes-brief.md): its open
  decisions 3, 6 and 9 are settled here.
- [Part 1](./scheduled-classes-attendance.md) and
  [ADR 012](../adr/012-class-records-and-attendance.md): attendance states,
  the insert-only record, the learner database client.
- [Part 2](./scheduled-classes-selling.md) and
  [ADR 013](../adr/013-class-sales-and-held-payouts.md): "counted as
  attended", withdrawal, moves, cancellation, the release job, lock order,
  and the roles of a profile.
- [ADR 010](../adr/010-locale-resolution-and-email-language.md): error codes
  and the language of learner emails.
- [The review of this design](./reviews/scheduled-classes-materials/consolidated_review_report.md)
  and [the author's decisions after it](./reviews/scheduled-classes-materials/author_decisions.md).

## Future Improvements

- **The right to a refund after a changed venue**, as a Part 2 change, with
  its terms and the lawyer's reading.
- **The notice in the app when a class changes**, with a stored record of
  who was told and retries (D6).
- **Deleting stored media.** A removed class file, and any other unused
  upload, stays in storage today.
- **More kinds of class file.** Slides, spreadsheets and images.
- **Copying a plan** from one class to the next class of the same course.
- **Reminders**, by email first and push later, as the RFC orders them.
- **Class seats in My Learning's "Continue"**, with progress on the card.
- **A Support view** of a class's plan and of why a lesson is closed to a
  learner, and a screen to revoke a certificate.

## Detailed Implementation Plan

**Prerequisite.** Parts 1 and 2 are built, on the branch that holds both.
This plan extends their files and names them as they are in that branch.

**How this plan was made, and what that leaves unchecked.** The plan was
rewritten on 2026-11-27 for the specification above, after the review in
[consolidated_review_report.md](./reviews/scheduled-classes-materials/consolidated_review_report.md)
and the decisions in
[author_decisions.md](./reviews/scheduled-classes-materials/author_decisions.md).
Every entry was written from the code as read. Nothing was run: no migration
was generated, and no typecheck, test, lint or Terraform validation was done
against these changes. The migration's entry lists what the generated SQL is
expected to contain, and the implementer compares the two. Where an entry
and the code disagree at build time, the code is right for names and the
design is right for behaviour; the difference goes in that phase's "As
built" note, as in Parts 1 and 2.

**The work.** One small change ships first, as a pull request of its own.
Then nine phases, in build order.

| Phase | Delivers                                                    | Ends with                                                                           |
| ----- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 0     | The uploader fix                                            | `npx turbo run typecheck build`; `npm run lint`                                     |
| 1     | Tables, columns, the migration and a test of the grants     | `npx turbo run typecheck test --filter=@elevate/db`                                 |
| 2     | The rule for "open", the contract types and the error codes | The same, filtered to `@elevate/core` and `@elevate/i18n`                           |
| 3     | The plan, files, joining details, notices, schedule rules   | `npx turbo run test --filter=@elevate/api`                                          |
| 4     | Learning through a seat and the class page                  | `npx turbo run typecheck test --filter=@elevate/api`                                |
| 5     | Class certificates and the certificates task                | `npx turbo run typecheck test --filter=@elevate/api`                                |
| 6     | Teach                                                       | `npx turbo run typecheck build`, filtered to Teach and Support                      |
| 7     | The learner app                                             | `npx turbo run typecheck test`; `npm run lint`; `npx expo-doctor` in `apps/learner` |
| 8     | The certificates task, its schedule and its alarm           | Terraform and the workflow validated; nothing applied                               |
| 9     | The documents                                               | `npm run lint`                                                                      |

A local walkthrough follows Phase 7. The rollout to staging follows Phase 9
and needs the author's go-ahead.

**Rules that hold across phases.**

- **Each entry is one file.** Entries name the function to change and give
  no line numbers. A file that two phases change has an entry in each; part
  F of the shared definitions lists them.
- **Typechecks between phases.** Phase 2 writes the shared shapes that
  change (`ClassOnSaleInput`, `NOT_ON_SALE_REASONS`, `ClassForSale`,
  `ClassDetail` and `CertificateView`) in their final form. A package that
  uses one of them does not typecheck again until the phase that owns the
  using file, so each phase ends with a command filtered to the packages it
  finishes. The API's typecheck has one error left at the end of Phase 3,
  the missing `class` in `CertificatesService.view`, which Phase 4 fills.
  Teach typechecks again in Phase 6 and the learner app in Phase 7. The
  whole repository is expected to pass `npx turbo run typecheck test` at
  the end of Phase 7, for the first time since Phase 1.
- **"As built" notes** go directly under each phase's heading, where the
  designs of Parts 1 and 2 put theirs.
- **There is no setting for Part 3 (D20).** Everything is on wherever
  `CLASSES` is on, from the release. No entry adds an environment variable
  for the application. The one new switch is the Terraform variable that
  turns the certificates task's schedule on, per environment.
- **One release (D21).** Phases 1 to 7 go out together. Phase 0 goes out
  before them, on its own. Phase 8 is a commit of its own, apart from the
  application code, so that the application can be reverted without
  reverting the Terraform.
- **The Chinese text is signed off.** The author signed off, on
  2026-11-27, the Chinese sentences as they were then written. An entry
  marks a Chinese sentence "(new)" when it was written or changed after
  that; there are thirteen, and the author signed them off on 2026-11-28
  as part G of the shared definitions lists them. A sentence that the
  build adds or changes needs the author's sign-off again before the
  release. Part G gives the comment each kind carries in the code.
- **Teach class pages are English only,** as they are today. The new Teach
  sentences are fixed in the Phase 6 entries and have not been read by the
  author.
- **The demo seed and the shared test fixture plan a lesson (S50).** Under
  D19 a published class with no lesson in a block is off sale. So the demo
  seed plans one lesson in each block of its class, and the API tests'
  `createClass` fixture plans the course's first live lesson in the class's
  first block unless told not to. Part 2's suites are then expected to need
  no edit.

### Shared definitions used by the entries

The entries cite this section as "(shared definitions)". Where a name is
defined in full by an entry, this section gives the name and the entry's
file; the entry is the authority for its details.

#### A. Rules that hold in every phase

- **What is open.** `classAccess` in
  `packages/core/src/domain/class-access.ts` is the one rule. Nothing else
  decides whether a lesson or a file is open to a seat.
- **A lesson outside the plan** is not part of the class: it is not listed,
  not counted, and answers 404 through a seat.
- **A seat that is not active** answers 403 `enrollment_inactive` on the
  lesson, progress, quiz and file routes. Its class page still answers 200,
  with every set closed with the reason `seat_inactive`. `lesson_not_open`
  and `file_not_open` carry only `not_started` or `class_cancelled` as
  `details.reason`.
- **A class has ended** when it is published or cancelled, has a block, and
  its last block's end time has passed. Core's `classEnded(blocks, now)`
  reads the blocks; a caller that holds the class row tests the status.
- **A removed block's rows.** `ClassesService.update` calls
  `ClassPlanService.moveBlockRows` before it deletes a removed block. The
  foreign keys on `block_id` are `set null`, as a backstop.
- **The minimum (D19).** `planMeetsMinimum` in core is the one test. A
  refused publish reports the problem `plan_below_minimum` in Part 1's 422
  `class_not_publishable`; a refused plan save of a published class
  answers 409 `plan_below_minimum`; a published class below the minimum is
  off sale with the reason `plan_below_minimum`.
- **The demo seed and the tests' fixture plan a lesson (S50).** The entries
  for `packages/db/src/seed/index.ts` and
  `apps/api/test/helpers/test-app.ts` say how.
- **No setting.** Every route of Part 3 sits behind the existing `CLASSES`
  check and nothing else.
- **Teach words a refusal from the API's sentence.** Part D gives each
  sentence once. The API sends it as the error's message, and Teach's
  `REFUSAL_TEXT` holds the same sentence.

#### B. Names

- **Core, `packages/core/src/domain/class-access.ts`:**
  `classAccess(input)`, `classCertificateEarned(input)`,
  `classEnded(blocks, now)`, `planMeetsMinimum(planLessons,
  liveLessonIds)`, `isClassClosedReason`, `CLASS_CLOSED_REASONS`
  (`seat_inactive`, `not_started`, `class_cancelled`),
  `CLASS_CERTIFICATE_NEEDS` (`seat_inactive`, `class_cancelled`,
  `class_not_ended`, `attendance`, `lessons`), `CLASS_UNCOUNTED_REASONS`
  (`not_present`, `check_in_overturned`, `mark_voided`, `mark_open`,
  `mark_disputed`), `MAX_CLASS_FILES = 50`, `CLASS_FILE_LINK_SECONDS =
  300`, `CLASS_CERTIFICATE_LOOKBACK_MS` (8 days),
  `CLASS_CERTIFICATE_RUN_CAP = 200`, `MAX_REMOVAL_REASON = 500` and
  `CLASS_MATERIALS_AUDIT_ACTIONS`. `attendance.ts` gains `countedInBlock`.
- **Contracts, `packages/core/src/contracts/class-materials.ts`:** the
  request schemas `setPlanLessonsSchema`, `addClassFileSchema`,
  `updateClassFileSchema` and `setJoiningDetailsSchema`; the views
  `ClassPlanView`, `ClassFileView`, `JoiningDetailsView`,
  `LearnerClassPage` and `ClassFileDownload`.
- **Changed shapes,** written in final form in Phase 2: `ClassDetail` gains
  `plan: { lessons, courseLessons, files }` and `joiningDetailsSet`;
  `updateClassSchema` gains `removalReason`; `ClassForSale` gains
  `plannedLessons` and `courseLessons`; `ClassOnSaleInput` gains
  `planMeetsMinimum`; `NOT_ON_SALE_REASONS` gains `plan_below_minimum`;
  `CertificateView` gains `class: { name, timeZone, sessions: { startsAt,
  endsAt }[] } | null`, sessions earliest first.
- **Route answers.** Teach: `{ plan: ClassPlanView }` from `GET /plan` and
  from every plan or file write; `{ joining }` from the two joining
  routes. Learner: `{ class: LearnerClassPage }`, `{ lesson }`, the
  self-paced routes' bodies for progress and quizzes, `{ download:
  ClassFileDownload }` and `{ certificate: CertificateView }`.
- **Audit actions:** `class.plan_changed`, `class.file_added`,
  `class.file_changed`, `class.file_removed`,
  `class.joining_details_changed`, `class.details_changed`,
  `class.block_removed` and `class.plan_lesson_deleted`.

#### C. Services and the certificates task

- `ClassAccessService.forSeat(enrollmentId, { userId?, tx?, now? }):
  Promise<SeatFacts>`, in `apps/api/src/services/class-access.service.ts`.
- `ClassPlanService`, in `class-plan.service.ts`: the plan read, the
  lesson save, a file's add, change and removal, `moveBlockRows` and
  `meetsMinimum`. Only it writes `class_plan_lessons` and `class_files`.
- `ClassJoiningService.get`, `set` and `forLearner(classRow, seatActive)`,
  in `class-joining.service.ts`. Only it names `classJoiningDetails`.
- `ClassNoticesService.detailsChanged(classId, changed, actor)`, in
  `class-notices.service.ts`.
- `ClassLearningService`, in `class-learning.service.ts`, which extends
  nothing and shares `apps/api/src/services/learning-core.ts` with
  `LearningService`. It has `recordCompletion(enrollmentId)` and the hook
  `onCompleted`, which Phase 5 sets.
- `ClassCertificatesService.tryIssue(enrollmentId, now)` and `run(now)`,
  in `class-certificates.service.ts`.
- **The task's log events.** `class_certificates_run_finished` with
  `completionsRecorded`, `certificatesIssued`, `certificatesFinished`,
  `failed` and `capped`; `class_certificates_run_failed`;
  `class_certificates_run_locked`, which writes no finished line. The
  alarm counts finished lines only.
- **Who may read a seat.** Outside `class-access.service.ts`,
  `class-learning.service.ts` and `class-certificates.service.ts`,
  `apps/api/test/class-materials-guards.test.ts` fails: a
  `query.enrollments` read on the full client whose `with:` names
  `progress`, `attempts` or `certificate`; a reference to
  `s.artefactProgress` or `s.quizAttempts` outside those three files,
  `learning.service.ts` and `learning-core.ts`; and an insert into
  `certificates` outside the two certificate services.

#### D. Error codes

The two learner codes are in `USER_ERROR_CODES`, with messages in the
`apiError` area in English and Chinese. The Teach codes are worded by the
sentence below, which is the API's message and Teach's `REFUSAL_TEXT`.

| Code                      | Status | Details                         | English sentence                                                                                                                                                                                                               |
| ------------------------- | ------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lesson_not_open`         | 403    | `{ reason, blockId }`           | Learner code: `apiError.lesson_not_open` and its two reason keys                                                                                                                                                               |
| `file_not_open`           | 403    | `{ reason, blockId }`           | Learner code: `apiError.file_not_open` and its two reason keys                                                                                                                                                                 |
| `plan_set_started`        | 409    | `{ lessonIds }` or `{ fileId }` | A lesson or a file that learners can already open can move only to another open set. A lesson cannot leave the class. A file can be removed.                                                                                   |
| `plan_below_minimum`      | 409    | none                            | A published class needs at least one lesson in a block. Keep a lesson in a block, or add one.                                                                                                                                  |
| `lesson_not_in_course`    | 422    | `{ lessonIds }`                 | Some of these lessons are not live lessons of this class's course. Check the plan and save again.                                                                                                                              |
| `block_set_open`          | 409    | `{ blockId }`                   | This block has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another block that has started, on the plan page. |
| `schedule_locked`         | 409    | none                            | This class has ended. A block can still be removed, but none can be added or given new times.                                                                                                                                  |
| `removal_reason_required` | 422    | none                            | Give a reason for removing a block. Every learner with a seat is emailed the reason.                                                                                                                                           |
| `too_many_class_files`    | 422    | `{ max: 50 }`                   | A class can have at most 50 files.                                                                                                                                                                                             |
| `file_already_on_class`   | 409    | none                            | That file is already on this class.                                                                                                                                                                                            |
| `not_a_pdf`               | 422    | none                            | That file is not a PDF.                                                                                                                                                                                                        |
| `file_too_large`          | 422    | none                            | That file is larger than 25 MB.                                                                                                                                                                                                |
| `class_not_remote`        | 422    | none                            | Only a remote class has joining details.                                                                                                                                                                                       |
| `venue_address_missing`   | 422    | none                            | A published in-person class needs a venue address.                                                                                                                                                                             |

Existing codes are reused where they fit: `class_cancelled`,
`block_frozen`, `enrollment_inactive`, `asset_not_ready` and
`class_not_publishable`.

#### E. Email keys

| Email                                        | Keys                                    | Built in                                   | Phase |
| -------------------------------------------- | --------------------------------------- | ------------------------------------------ | ----- |
| Details changed (venue, instructor, joining) | `email.classDetailsChanged.*`           | `apps/api/src/emails/class-notices.ts`     | 3     |
| Changed times: the reason for a removal      | `email.classTimesChanged.removedReason` | `apps/api/src/emails/class-sales.ts`       | 3     |
| Manual mark: the certificate sentence        | `email.manualMark.certificate`          | `apps/api/src/emails/class-sales.ts`       | 3     |
| Class receipt and moved seat: joining        | `email.classReceipt.online`             | `apps/api/src/emails/class-sales.ts`       | 3     |
| Moved seat: the materials sentences          | `email.seatMoved.materials`             | `apps/api/src/emails/class-sales.ts`       | 3     |
| Class certificate                            | `email.classCertificate.*`              | `apps/api/src/emails/class-certificate.ts` | 5     |

Each is built with `simpleEmail`, in `users.locale ?? 'en'`.

#### F. Files with more than one entry

| File                                                     | Entries            | Split                                                                            |
| -------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------- |
| `packages/i18n/src/messages/areas/email.en.ts`, `.zh.ts` | 3.1, 3.2; 5.3, 5.4 | Per part E.                                                                      |
| `apps/api/test/class-materials-guards.test.ts`           | 3.16, 4.18, 5.19   | Created with the plan and joining rules; then the seat rules; then certificates. |
| `apps/api/src/services/certificates.service.ts`          | 4.9, 5.2           | `view` made public, answering `class: null`; then the class fields.              |
| `apps/api/src/routes/classes.ts`                         | 4.11, 5.7          | Learner routes 1 to 6; then the certificate route and the hook.                  |

No other file has two entries.

#### G. The Chinese text

A Chinese sentence carried over unchanged from the text the author signed
off on 2026-11-27 keeps the comment "drafted by Claude; signed off by the
author on 2026-11-27". A sentence written or changed after that is marked
"(new)" in its entry. There are thirteen, listed below. The author signed
them off on 2026-11-28, as written here, and each has the comment "drafted
by Claude; signed off by the author on 2026-11-28". A sentence that the
build adds or changes has the comment "drafted by Claude; needs the
author's sign-off before the release", which the deploy checklist searches
for.

| Key                                           | English                                                                                                                                                                                           | Chinese                                                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `learnerClass.materials.empty`                | Your teacher has not added lessons or files to this class yet.                                                                                                                                    | 教师尚未为这个班级添加课时或文件。                                                                                           |
| `learnerClass.certificate.needs.lessons.none` | This class has no lessons yet. You can earn the certificate only once it has lessons and you have finished them.                                                                                  | 这个班级尚无课时。班级有了课时且您全部完成后，才能获得证书。                                                                 |
| `learnerCertificate.card.sessions.one`        | {count} session                                                                                                                                                                                   | 共 {count} 节课                                                                                                              |
| `learnerCertificate.card.sessions.other`      | {count} sessions                                                                                                                                                                                  | 共 {count} 节课                                                                                                              |
| `learnerCourse.class.intro`                   | A class is this course taught live by an instructor on the dates shown. A seat is bought on its own. It includes the lessons the class covers, on your class page, and not the self-paced course. | 班级是由讲师在所示日期现场讲授的本课程。班级名额需单独购买。名额包含班级所涵盖的课时，您可以在班级页面学习；不包含自学课程。 |
| `learnerCourse.class.covers.one`              | Covers {planned} of {course} lesson                                                                                                                                                               | 涵盖本课程 {course} 个课时中的 {planned} 个                                                                                  |
| `learnerCourse.class.covers.other`            | Covers {planned} of {course} lessons                                                                                                                                                              | 涵盖本课程 {course} 个课时中的 {planned} 个                                                                                  |
| `learnerCheckout.classSuccess.remote`         | Remote class: the joining details are on your class page once your instructor has added them. Your instructor may also send them.                                                                 | 线上班级：讲师添加加入方式后，您可以在班级页面查看。讲师也可能直接发给您。                                                   |
| `learnerCheckout.class.covers.one`            | Covers {planned} of {course} lesson                                                                                                                                                               | 涵盖本课程 {course} 个课时中的 {planned} 个                                                                                  |
| `learnerCheckout.class.covers.other`          | Covers {planned} of {course} lessons                                                                                                                                                              | 涵盖本课程 {course} 个课时中的 {planned} 个                                                                                  |
| `email.classCertificate.congrats`             | Congratulations, {name}. You were recorded as present at every session of "{className}" and completed the lessons it covers. The class teaches "{course}" by {teacher}.                           | 恭喜您，{name}！您在“{className}”的每个课节均被记录为出席，并完成了该班级涵盖的课时。该班级讲授 {teacher} 的“{course}”。     |
| `email.classTimesChanged.removedReason`       | The teacher's reason for removing a session: {reason}                                                                                                                                             | 教师移除课节的原因：{reason}                                                                                                 |
| `email.classReceipt.online`                   | The class is taught online. The joining details are on your class page once your instructor has added them. Your instructor may also send them.                                                   | 本班级为线上授课。讲师添加加入方式后，您可以在班级页面查看。讲师也可能直接发给您。                                           |

### Phase 0: Before Phase 1: the uploader

**Built on 2026-11-29**, by hand, as the first commit on the branch that
holds Parts 1 and 2. Biome and `npx turbo run typecheck build` pass. Check
1 passed in a headless Chromium on the local Teach's `/apply/company` page:
with the local-disk driver the badge read "Ready" and
`POST /media/assets/:id/complete` answered 200. The fallback check also
passed (below). Check 2, on staging, is owed: it needs the author's
go-ahead to push to `staging`.

**As built.** Where the build found an entry wrong or silent:

- **0.1, the fallback:** MinIO's images could no longer be pulled from
  Docker Hub or quay.io, so the S3-compatible store was Adobe's S3Mock, in
  Docker. Before the change the uploader stayed on "Processing…" with the
  asset `pending`; after it, the browser PUT the PDF to the presigned URL,
  `complete` answered 200, the badge read "Ready" and the asset was
  `ready`. This answers the open question on the upload for an
  S3-compatible store only; AWS S3 is still to be checked on staging.
- **0.1, the pull request:** The results of both checks are in the pull
  request's description, not in a comment, because they were made before it
  was opened. At the build date that pull request into `main` is open and
  not merged, and the later phases were committed after this change on the
  branch that holds Parts 1 and 2, whose pull request was already open.
  Phase 6 was built after the fallback check, as the entry allows.

This phase is one entry. It makes a file uploaded by a plain PUT become
`ready` when files are stored in AWS S3, which a class file (S8) needs. It
needs nothing from another phase and ships as a pull request of its own,
into `main`, merged before the Phase 1 pull request is opened. It ends with
`npx turbo run typecheck build` and `npm run lint`.

#### 0.1 `packages/web-ui/src/components/MediaUploader.tsx` (Modify)

- **Change:** In `handleFile`, in the `instructions.mode === 'put'` branch,
  replace the call `pollUntilReady(instructions.asset.id)` that follows
  `putWithProgress(...)` with these steps.
  1. Call `api.media.assets[':id'].complete.$post({ param: { id:
     instructions.asset.id } })` through `unwrap`. The answer is
     `{ asset }`. The phase is not changed before the call, so the button
     keeps its uploading state ("Uploading 100%") until the answer.
  2. When `asset.status === 'ready'`: `stopPolling()`,
     `setPhase({ kind: 'idle' })`, `onChange(asset)`.
  3. Otherwise: `pollUntilReady(asset.id)`. This branch is defensive.
     `MediaService.complete` answers a ready asset or throws, so the branch
     is not reached today. It stays so that a later change to the route
     cannot leave the uploader with no end state.
  4. A thrown error reaches the existing `catch`, which shows
     `errorMessage(error)`. The route's refusals are 409
     `upload_incomplete`, 409 `not_storage_backed` and 404.

  The Mux branch is not touched: the `else` of `handleFile` and the
  `onSuccess` of `MuxUploader` still call `pollUntilReady`. No prop, no
  message key and no export is added.

  Replace the doc comment above `MediaUploader` with: "Picks a file, asks
  the API for an upload target and uploads it. After a plain PUT it asks the
  API to complete the upload, and polls only if the asset is not ready yet.
  A Mux upload (UpChunk) is polled until the provider reports it ready."

  No automated test is added. `packages/web-ui` has no test script, and the
  route is already covered by `apps/api/test/media.test.ts`, which completes
  an upload and checks the 409 for a file that was not uploaded. The change
  is checked by hand, in this order.

  **Check 1, local, before the pull request is opened.** The local API uses
  the local-disk driver (`STORAGE_DRIVER` defaults to `local`). In the local
  Teach, signed in as a person who can open the page, go to
  `/apply/company` and pick a PDF in the uploader labelled "Business profile
  (PDF)". Expected: the uploader shows the file's name with the badge
  "Ready", and the browser's network list shows
  `POST /api/media/assets/<id>/complete` answered 200. The form is not
  submitted. This checks that the new call does no harm where the API's own
  PUT route has already set the row `ready`.

  **The pull request.** It holds this file only and goes into `main`. Its
  description says which checks were done and which are owed.

  **Check 2, staging, after the merge.** The branch `staging` deploys on
  push (`.github/workflows/deploy.yml`). The push needs the author's
  go-ahead, and the author makes it or names who does. On staging's Teach
  (`teach.` and the staging domain), repeat the steps of check 1 with a PDF.
  Expected: the badge "Ready" within a few seconds. The uploader must not
  stay on "Processing…". The result is written as a comment on the pull
  request. The other shipped uploader of the `document` kind, on Support's
  profile recovery page, is not used for the check: it is reached only
  inside the recovery of a profile.

  **What waits for check 2.** The Phase 6 entry that puts an uploader on
  the class files page is not built until the comment of check 2, or of the
  fallback below, is on the pull request. Phases 1 to 5 do not wait.

  **If staging cannot be used** (no go-ahead yet, staging is not running, or
  its deploy fails for another reason): run the local API with
  `STORAGE_DRIVER=s3` and with `S3_ENDPOINT`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` set for a disposable
  S3-compatible store, for example a MinIO container, whose bucket accepts a
  browser PUT from the local Teach origin. Repeat the steps of check 1. With
  this driver the row is inserted as `pending` and the browser PUTs to a
  presigned URL, as on AWS S3. The comment on the pull request says the
  check was made on an S3-compatible store and not on staging. Phase 6 may
  then be built. Check 2 is still owed: it is step 2 of "Rollout and
  rollback", and the Part 3 migration is not applied to production before
  it is done.

  **If check 2 or the fallback fails** (the uploader stays on "Processing…"
  or shows an error): stop. The fault is corrected in this file, in a
  second pull request, and the check is repeated before Phase 6.

- **Why:** With the S3 driver, `MediaService.createUpload` inserts the row
  as `pending` and the browser PUTs the file to a presigned URL. Only
  `MediaService.complete` marks a stored file `ready`. The uploader never
  calls it, and `MediaService.getAsset`, which the poll calls, refreshes
  only a video. So a document, image or audio upload is expected to stay on
  "Processing…" on AWS S3. On local disk the API's own PUT route sets
  `ready`, and `complete` answers the view of a row that is already ready,
  so the call is harmless there. A class file (S8) must be a `document`
  asset that is `ready`. All of this was read from the code and not run,
  which is why the checks are steps of the entry. The specification's open
  question on the upload names the plan page as what waits for the staging
  check.

### Phase 1: Database

**Built on 2026-11-29**, by a workflow that built the phase, checked each
entry against the code and fixed what the check found.
`npx turbo run typecheck test --filter=@elevate/db` passes, also with
`--force`: 2 test files, 16 tests. Generated again into a scratch copy of
`drizzle/`, drizzle-kit reported no schema changes, so the snapshot matches
the schema, and the `init` migration came out unchanged. The API's
`schema-guard.test.ts` and `seed-classes.test.ts` pass unedited.

**As built.** Where the build found an entry wrong or silent:

- **1.7:** The folder is `20261128161522_class_materials`, and its SQL
  holds the statements the entry lists and no others. In
  `CREATE TABLE "class_plan_lessons"`, drizzle-kit writes `class_id` and
  `lesson_id` without `NOT NULL` and adds
  `CONSTRAINT "class_plan_lessons_pkey" PRIMARY KEY("class_id","lesson_id")`,
  as it does for `artefact_progress` in `init`. The primary key makes both
  columns not null.
- **1.9:** The check found that the `SeedOptions.classes` doc comment had
  the new words but had not been rewrapped. The fix rewrapped it and left
  the wording unchanged.
- **1.10:** The entry does not say what the update sets. The case sets
  `url` to `'https://example.com/k'`.
- **1.11:** `addClass` writes its position parameter as `$3::int`, also in
  the time arithmetic, so Postgres infers one type for the reused
  parameter. The unique refusals of cases 1 and 3 go through a local
  helper, `unique()`, which expects `23505`, beside `integrity()`.

This phase adds the three class-materials tables, five nullable columns on
`certificates`, one generated migration, `class_materials`, and the plan of
the demo seed's class (S50). It needs nothing from another phase; the
uploader fix of Phase 0 does not touch these files. It ends with
`npx turbo run typecheck test --filter=@elevate/db`, which is expected to
pass with no change to any file outside the entries below. No type that
another package uses changes in this phase, so no other package is expected
to stop typechecking here. That starts with Phase 2, and from there each
phase ends with a command filtered to the packages it finishes.

`classes`, `class_blocks` and `enrollments` gain no column, so the
`self_paced_enrollments` view is not recreated. No statement in
`packages/db/src/roles.ts` changes: its grant on all tables in `public` and
its default privileges cover a new table, and the entry for
`packages/db/test/api-role.test.ts` checks that. `media_kind` already has
`document`. `packages/db/src/pglite.ts` already migrates and then applies
`apiRoleGrantStatements`, so the tests of this phase run on the new tables
with no change to it. Comments that name the design use its path,
`docs/designs/scheduled-classes-materials.md`.

#### 1.1 `packages/db/src/schema/class-materials.ts` (Create)

- **Change:** A new schema file with three tables, each
  `snakeCase.table(...)`. A header comment names
  `docs/designs/scheduled-classes-materials.md` and the one writer of each
  table in the API: `ClassPlanService` for the first two,
  `ClassJoiningService` for the third. It adds that the demo seed
  (`../seed/index.ts`) inserts plan rows for its own class. The file
  imports `users` from `./auth`, `classBlocks` and `classes` from
  `./classes`, `createdAt`, `id` and `updatedAt` from `./columns`, `lessons`
  from `./courses` and `mediaAssets` from `./media`. None of those files
  imports this one, so every `references` is a plain callback.

  `classPlanLessons`, table `class_plan_lessons`. Primary key
  `(class_id, lesson_id)`, so a lesson is in one set at most. Two indexes,
  each written `index().on(...)` with no name: one on `block_id`, one on
  `lesson_id`. No row means the lesson is not part of the class.

  | Column       | Type        | Null | Default              | Foreign key, on delete      |
  | ------------ | ----------- | ---- | -------------------- | --------------------------- |
  | `class_id`   | uuid        | no   |                      | `classes.id`, cascade       |
  | `lesson_id`  | uuid        | no   |                      | `lessons.id`, cascade (D10) |
  | `block_id`   | uuid        | yes  |                      | `class_blocks.id`, set null |
  | `created_by` | uuid        | yes  |                      | `users.id`, set null        |
  | `created_at` | timestamptz | no   | `createdAt()` helper |                             |
  | `updated_at` | timestamptz | no   | `updatedAt()` helper |                             |

  A null `block_id` means "before the class". In both tables the reference
  on `block_id` is written `.references(() => classBlocks.id, { onDelete:
  'set null' })`. So a block deleted alone leaves its plan rows and its
  files in place with `block_id` null, which is "before the class", and a
  delete of the class, which cascades to its blocks and to its plan rows
  and files, removes all of them. `ClassesService.update` (Phase 3) still
  calls `ClassPlanService.moveBlockRows` before it deletes a removed block
  (S42): the move counts the rows for the audit entry and gives the moved
  files their places after the last file of "before the class". The key is
  the backstop, not the mechanism: a delete that skipped the move loses no
  lesson and no file. The previous release, whose `ClassesService.update`
  deletes a removed block with no move, can also run against this schema.
  The database does not check that the lesson is live, that it belongs to
  the class's course, or that the block belongs to the class;
  `ClassPlanService` does.

  `classFiles`, table `class_files`. A unique index on
  `(class_id, media_asset_id)`, written `uniqueIndex().on(t.classId,
  t.mediaAssetId)` with no name, so an asset appears once per class. One
  more index, `index().on(t.classId, t.blockId, t.position)`, with no name.

  | Column           | Type        | Null | Default              | Foreign key, on delete      |
  | ---------------- | ----------- | ---- | -------------------- | --------------------------- |
  | `id`             | uuid        | no   | `id()` helper        | primary key                 |
  | `class_id`       | uuid        | no   |                      | `classes.id`, cascade       |
  | `block_id`       | uuid        | yes  |                      | `class_blocks.id`, set null |
  | `media_asset_id` | uuid        | no   |                      | `media_assets.id`, restrict |
  | `title`          | text        | no   |                      |                             |
  | `position`       | integer     | no   | 0                    |                             |
  | `created_by`     | uuid        | yes  |                      | `users.id`, set null        |
  | `created_at`     | timestamptz | no   | `createdAt()` helper |                             |
  | `updated_at`     | timestamptz | no   | `updatedAt()` helper |                             |

  `position` orders the files within one set. The limit of 50 files, the
  `document` kind, the PDF check and the profile match are checked by the
  API (S8), not by the database.

  `classJoiningDetails`, table `class_joining_details`, with no third
  argument. A doc comment says it is a table of its own so that a load of
  the class row never holds the link, and that only `ClassJoiningService`
  names it. No row means "not provided yet" (S10).

  | Column       | Type        | Null | Default              | Foreign key, on delete             |
  | ------------ | ----------- | ---- | -------------------- | ---------------------------------- |
  | `class_id`   | uuid        | no   |                      | primary key; `classes.id`, cascade |
  | `url`        | text        | no   |                      |                                    |
  | `note`       | text        | yes  |                      |                                    |
  | `updated_at` | timestamptz | no   | `updatedAt()` helper |                                    |
  | `updated_by` | uuid        | yes  |                      | `users.id`, set null               |

- **Why:** The specification's "Data model": the plan (D1), a plan row that
  goes with its lesson (D10), a removed block's rows moved by the service
  (S42), one asset once per class, and joining details kept off the class
  row. The index on `block_id` serves the removal and the one on
  `lesson_id` serves the audit entry of D10. The three `cascade` rules on
  `class_id` let the existing delete of a draft class take its plan, files
  and joining details with it, and `set null` on `block_id` does not stand
  in the way of that delete. `set null` also keeps a removed block's
  lessons and files in the class when the block is deleted with no move,
  as the previous release deletes it, which the specification's rollback
  rests on. No unique index holds `position`, so the service can renumber
  the files of a set row by row.

#### 1.2 `packages/db/src/schema/classes.ts` (Modify)

- **Change:** Comment only. No column, index, constraint or import changes
  in this file. Add three sentences to the end of the doc comment on
  `classBlocks`: "Part 3 adds refusals of its own to a change of times
  (docs/designs/scheduled-classes-materials.md, S41 and S46). A plan row or
  a class file that points at a block stays when the block is deleted: its
  `block_id` becomes null, which is 'before the class'.
  `ClassesService.update` calls `ClassPlanService.moveBlockRows` before it
  deletes a removed block, to count the rows for the audit entry and to
  place the moved files (S42)."

- **Why:** The foreign keys that point at a block are declared in another
  file (`class-materials.ts`). A reader of `classBlocks` needs to find
  from here what a delete of a block does to the rows that point at it,
  and why the service still moves them first. A delete of the whole class
  takes those rows with it through their `class_id`.

#### 1.3 `packages/db/src/schema/learning.ts` (Modify)

- **Change:** Import `classes` from `./classes`. In `certificates`, after
  `revokedAt`, add five nullable columns with no default:

  | Field           | Column            | Type                 | Foreign key, on delete |
  | --------------- | ----------------- | -------------------- | ---------------------- |
  | `classId`       | `class_id`        | uuid                 | `classes.id`, restrict |
  | `className`     | `class_name`      | text                 |                        |
  | `classTimeZone` | `class_time_zone` | text                 |                        |
  | `classSessions` | `class_sessions`  | jsonb                |                        |
  | `emailedAt`     | `emailed_at`      | timestamptz (`ts()`) |                        |

  `classSessions` is written
  `jsonb().$type<{ startsAt: string; endsAt: string }[]>()`. The element
  type is written here, not imported from `@elevate/core`, because the
  contract type that matches it is added in Phase 2; the two have the same
  shape (shared definitions). The reference on `classId` is a plain
  callback, `() => classes.id`, with no `AnyPgColumn` import: `./classes`
  does not import `./learning`, so there is no cycle. `jsonb` and `ts` are
  already imported in this file.

  Doc comments say:
  - `classId`, `className`, `classTimeZone` and `classSessions` are a
    snapshot of the class the certificate was earned in. They are set
    together by `ClassCertificatesService.tryIssue`, or not at all, and are
    null on a self-paced certificate.
  - `classSessions` lists the blocks the certificate was earned on,
    earliest first, each as `{ startsAt, endsAt }` ISO strings, written
    once at issue (D13). A later change to the class's schedule does not
    change it.
  - `emailedAt` claims the one email of a class certificate (S45). It stays
    null on every self-paced row.

  No index, no CHECK constraint and no third table argument are added.
  `enrollmentId` stays unique as it is: a seat has room for one
  certificate.

- **Why:** The specification's "New columns on `certificates`": the class a
  certificate was earned in, the sessions it records (D13) and the claim of
  its one email (S45). `restrict` on `class_id` keeps a class that a
  certificate names from being deleted.

#### 1.4 `packages/db/src/schema/index.ts` (Modify)

- **Change:** Add `export * from './class-materials'` in sorted order,
  after `./auth` and before `./classes`. `@elevate/db` and its `schema`
  export then hold `classPlanLessons`, `classFiles` and
  `classJoiningDetails`.

- **Why:** `drizzle.config.ts` reads this file. Without the line the
  migration would not hold the three tables. The guard tests of Phase 3
  match these export names.

#### 1.5 `packages/db/src/schema/relations.ts` (Modify)

- **Change:** Import the three tables from `./class-materials` and add them
  to `tables`, after `attendanceEventLocations`. A key of `tables` is the
  name services use in `db.query.<name>`, so the full client gains
  `db.query.classPlanLessons`, `db.query.classFiles` and
  `db.query.classJoiningDetails`. Add these relations to the one
  `defineRelations` call, each with explicit `from` and `to`, and
  `optional: false` where the key column is not null:

  | Block                       | Key           | Kind | Target             | By               |
  | --------------------------- | ------------- | ---- | ------------------ | ---------------- |
  | `certificates`              | `class`       | one  | `classes`          | `classId` (null) |
  | `classes`                   | `planLessons` | many | `classPlanLessons` | `classId`        |
  | `classes`                   | `files`       | many | `classFiles`       | `classId`        |
  | `classBlocks`               | `planLessons` | many | `classPlanLessons` | `blockId`        |
  | `classBlocks`               | `files`       | many | `classFiles`       | `blockId`        |
  | `classPlanLessons` (new)    | `class`       | one  | `classes`          | `classId`        |
  | `classPlanLessons` (new)    | `block`       | one  | `classBlocks`      | `blockId` (null) |
  | `classFiles` (new)          | `class`       | one  | `classes`          | `classId`        |
  | `classFiles` (new)          | `block`       | one  | `classBlocks`      | `blockId` (null) |
  | `classFiles` (new)          | `media`       | one  | `mediaAssets`      | `mediaAssetId`   |
  | `classJoiningDetails` (new) | `class`       | one  | `classes`          | `classId`        |

  The three new blocks go after the `attendanceEvents` block. Two relations
  are left out on purpose, each with a comment that says so:
  - No relation from `classes` to `classJoiningDetails`, so no
    `with: { ... }` on a class can load the link. `ClassJoiningService`
    queries the table by `classId`.
  - No relation from `classPlanLessons` to `lessons`. Readers match
    `lessonId` against the `live_lessons` view, so a plan row cannot return
    a draft or raw lesson row.

  No new key is `lessons`, `artefacts`, `quiz` or `prerequisites`, so
  `apps/api/test/schema-guard.test.ts` must pass unedited.

- **Why:** `db.query.*` reads relations only from this call. The
  specification has every new service read lesson ids from the
  `live_lessons` view, and keeps the joining link out of every load of a
  class.

#### 1.6 `packages/db/src/learner-relations.ts` (Modify)

- **Change:** Comment only. `tables` and `learnerRelations` do not change:
  none of the three new tables is added, `enrollments` stays the
  `self_paced_enrollments` view, and `certificates` gets no `class`
  relation here. Add one paragraph to the end of the header comment: "A
  class seat is never read through this set. The class services
  (`class-access.service.ts`, `class-learning.service.ts`,
  `class-certificates.service.ts`) read the seat through the full client
  and the course's live lessons through this one
  (docs/designs/scheduled-classes-materials.md, D17). `certificates` has
  class columns, which are null on every row this client reaches through
  an enrollment."

- **Why:** D17: the learner relations do not change, and the class services
  use two clients. The header is where a reader looks for which reads go
  through this set.

#### 1.7 `packages/db/drizzle/<timestamp>_class_materials/migration.sql` (Create)

- **Change:** Generated with `npm run db:generate -- --name
  class_materials` after the entries above for the files under
  `src/schema`. It is not written or edited by hand. `<timestamp>` is the
  one the command gives. Read the SQL and confirm it contains these
  statements and nothing else:
  - `CREATE TABLE "class_plan_lessons"` with the six columns of the
    `class-materials.ts` entry and primary key `("class_id","lesson_id")`.
  - `CREATE TABLE "class_files"` with its nine columns and primary key
    `"id"`.
  - `CREATE TABLE "class_joining_details"` with its five columns and
    primary key `"class_id"`.
  - `ALTER TABLE "certificates" ADD COLUMN` five times: `class_id uuid`,
    `class_name text`, `class_time_zone text`, `class_sessions jsonb`,
    `emailed_at timestamp with time zone`.
  - Four indexes. The expected names follow the earlier migrations, which
    name an unnamed index `<table>_<columns>_index`:

    | Index                                          | On                                               | Unique |
    | ---------------------------------------------- | ------------------------------------------------ | ------ |
    | `class_plan_lessons_block_id_index`            | `class_plan_lessons ("block_id")`                | no     |
    | `class_plan_lessons_lesson_id_index`           | `class_plan_lessons ("lesson_id")`               | no     |
    | `class_files_class_id_media_asset_id_index`    | `class_files ("class_id","media_asset_id")`      | yes    |
    | `class_files_class_id_block_id_position_index` | `class_files ("class_id","block_id","position")` | no     |

  - Eleven foreign keys:

    | Table                   | Column           | References        | On delete |
    | ----------------------- | ---------------- | ----------------- | --------- |
    | `class_plan_lessons`    | `class_id`       | `classes.id`      | cascade   |
    | `class_plan_lessons`    | `lesson_id`      | `lessons.id`      | cascade   |
    | `class_plan_lessons`    | `block_id`       | `class_blocks.id` | set null  |
    | `class_plan_lessons`    | `created_by`     | `users.id`        | set null  |
    | `class_files`           | `class_id`       | `classes.id`      | cascade   |
    | `class_files`           | `block_id`       | `class_blocks.id` | set null  |
    | `class_files`           | `media_asset_id` | `media_assets.id` | restrict  |
    | `class_files`           | `created_by`     | `users.id`        | set null  |
    | `class_joining_details` | `class_id`       | `classes.id`      | cascade   |
    | `class_joining_details` | `updated_by`     | `users.id`        | set null  |
    | `certificates`          | `class_id`       | `classes.id`      | restrict  |

    Each of the eleven constraints has an `ON DELETE` clause. The two
    `block_id` keys read `ON DELETE set null`, in the letter case the
    earlier migrations give that rule (`ON DELETE SET NULL`, as on
    `classes.venue_set_by`). Neither may read `RESTRICT` or `CASCADE`, or
    have no `ON DELETE` clause.

  It must contain no `DROP`, no `ALTER COLUMN`, no `CREATE TYPE`, no `ALTER
  TYPE`, no `CREATE VIEW`, no `CHECK`, no `INSERT`, `UPDATE` or `DELETE`,
  and no grant or revoke. No `ALTER TABLE` adds a column to `classes`,
  `class_blocks` or `enrollments`. No new column on `certificates` is `NOT
  NULL` or has a default. If anything else appears, correct the schema
  files, delete the generated folder and generate again. The script also
  checks the `CREATE EXTENSION` lines of the `init` migration; that file
  must come out unchanged.

- **Why:** The specification: one migration, made with this command, that
  adds three tables and five nullable columns and changes no data. Because
  it only adds, and because the two `block_id` keys are `set null`, the
  previous release can run against the new schema, and a rollback does not
  reverse it. AGENTS.md: migrations are made through the script.

#### 1.8 `packages/db/drizzle/<timestamp>_class_materials/snapshot.json` (Create)

- **Change:** Generated by the same command, in the same folder. Not
  edited.

- **Why:** drizzle-kit computes the next migration from this snapshot.

#### 1.9 `packages/db/src/seed/index.ts` (Modify)

- **Change:** In `seedDemoClass`, after `classRow` is read and before the
  learners are gathered, plan the demo class when it has no plan (S50).
  The step runs on every seed run in demo mode with `classes` on, so it
  also plans a demo class that an earlier run made. It comes after the
  schema entries because it uses `s.classPlanLessons` and
  `db.query.classPlanLessons`.
  1. Read `db.query.classPlanLessons.findFirst({ where: { classId:
     classRow.id }, columns: { lessonId: true } })`. When a row comes back
     the class is planned already: no insert and no log line.
  2. Otherwise read the class's blocks, `db.query.classBlocks.findMany({
     where: { classId: classRow.id }, orderBy: { position: 'asc' },
     columns: { id: true } })`, and the course's live lessons in course
     order, `db.query.lessons.findMany({ where: { courseId:
     classRow.courseId, changeSetId: { isNull: true } }, orderBy: {
     position: 'asc' }, columns: { id: true } })`. `seedDatabase` already
     reads the demo learner's first lesson with this filter and order.
  3. Pair block n with lesson n, as far as the shorter list reaches. In one
     insert, write one `s.classPlanLessons` row per pair: `classId:
     classRow.id`, the pair's `lessonId` and `blockId`, `createdBy:
     owner.userId` (the profile's owner), `createdAt: now` and `updatedAt:
     now`, with `owner` and `now` as the function already takes them from
     `input`. With no pair, insert nothing.
  4. Call `log` with "<class name>: <count> lessons planned, one per
     block", where the name is `classRow.name` and the count is the number
     of rows inserted, 0 included.

  The demo class has three blocks (`DEMO_CLASS_DAYS`), so it gets up to
  three plan rows. No existing row is changed, and the enrollments step
  that follows is not edited.

  Two doc comments change. On `seedDemoClass`, add after the first
  sentence: "Then, for a class with no plan row, one live lesson of its
  course in each block, in course order, so that the class meets the
  minimum to be on sale (docs/designs/scheduled-classes-materials.md,
  S50)." On `SeedOptions.classes`, "with 20 class enrollments" becomes
  "with a lesson planned in each block and 20 class enrollments".

  `packages/db` has no test of the seed. Its case is in Phase 3's entry for
  `apps/api/test/seed-classes.test.ts`, where the demo class is tested
  today. None of the cases that file has now reads the plan table or the
  log, so they are expected to hold unedited after this entry.

- **Why:** S50. Under D19 a published class with no lesson in a block is
  off sale (S49), so without a plan the demo class could not be bought on
  a fresh environment, and the local walkthrough runs on a fresh demo
  seed. The seed writes the rows itself, as it writes the class, its
  blocks and its enrollments: it is in `packages/db` and cannot call the
  API's `ClassPlanService`. So the rule on a set that has opened (S3) is
  not applied to a demo class whose first block has started. The API's
  guard on writes to the plan tables reads `apps/api/src` only.

#### 1.10 `packages/db/test/api-role.test.ts` (Modify)

- **Change:** Keep the fixture, which `beforeAll` builds with raw SQL as
  the role `elevate_api`. Add one case to
  `describe('the API database role')`:
  1. "may write the class-materials tables": as the role, insert a
     `class_joining_details` row for the fixture class (`ids.class`) with
     `url` `'https://example.com/j'`, update its `url`, then delete it;
     each statement's `affectedRows` is 1.

  The existing cases are not edited and must still pass.

- **Why:** No grant statement is added for the new tables. The case checks
  that the grants as they stand let the API's database user insert, update
  and delete in one of them. `class_joining_details` is the one that needs
  no fixture row beyond the class. The other two tables are written as the
  same role by `packages/db/test/class-materials.test.ts`.

#### 1.11 `packages/db/test/class-materials.test.ts` (Create)

- **Change:** A new vitest file, modelled on `api-role.test.ts`:
  `({ client, db } = await createPgliteDb({ apiRole: 'elevate_api' }))` in
  `beforeAll`, `client.close()` in `afterAll`. `createPgliteDb` switches
  the connection to that role, so every statement of this file runs with
  the grants of the API's database user. `vitest.config.ts` has no include
  list, so the file is picked up with no config change.

  The shared fixture is three rows, inserted in `beforeAll` with the same
  three statements `api-role.test.ts` uses: one user, one profile, one
  course, under fixed ids `ids.user`, `ids.profile`, `ids.course`.

  Everything else is built per case by helpers this file defines. Each
  makes its ids with `randomUUID()` from `node:crypto`, so no case depends
  on another case or on the order.
  - `addClass(blocks: number): Promise<{ classId: string; blockIds:
    string[] }>`: inserts a `classes` row with the columns the
    `api-role.test.ts` fixture gives one (`name` 'Class', `delivery`
    'remote', `instructor_user_id` the user, `seats` 10; `status` defaults
    to `draft`), then `blocks` rows in `class_blocks` at positions 0
    upwards, block `i` starting at `now() + i * interval '1 day'` and
    ending one hour later, `code_secret` 'secret'.
  - `addLesson(): Promise<string>`: `insert into lessons (id, course_id,
    title)` with title 'L'. With no change set the row is a live row and
    meets the check `lessons_live_row_is_clean`.
  - `addAsset(): Promise<string>`: `insert into media_assets (id,
    profile_id, kind, provider, status, filename, mime_type)` with
    `'document'`, `'local'`, `'ready'`, `'a.pdf'`, `'application/pdf'`.
  - `plan(classId, lessonId, blockId: string | null): Promise<void>`:
    inserts a `class_plan_lessons` row.
  - `file(classId, assetId, blockId: string | null): Promise<string>`:
    inserts a `class_files` row with title 'F' and returns its id.
  - `addSeat(classId): Promise<string>`: inserts an `enrollments` row with
    the statement `api-role.test.ts` uses (`user_id`, `course_id`,
    `class_id`, `status` 'active') and returns its id.
  - `countFor(table, classId): Promise<number>`: counts the rows of one of
    `class_blocks`, `class_plan_lessons`, `class_files` or
    `class_joining_details` whose `class_id` is the class.
  - `integrity(statement, params): Promise<void>`: expects a rejection
    whose `code` matches `/^23(001|503)$/`. Postgres versions differ in
    which of the two codes they give a `restrict` refusal, and the test
    must not depend on the version PGlite embeds. A unique refusal is
    matched as `23505` where a case says so.

  Cases:
  1. "a lesson is in one set at most": `addClass(2)`, `addLesson()`;
     `plan` on block 0 succeeds; a second `plan` for the same class and
     lesson on block 1 is refused with `23505`.
  2. "a block deleted alone leaves its rows in 'before the class'" (S42):
     `addClass(2)`, `addLesson()`, `addAsset()`; `plan` on block 0 and
     `file` on block 1. `delete from class_blocks where id = $1` for block
     0 affects 1 row, and the plan row is still there with `block_id`
     null. Then `update class_plan_lessons set block_id = $1 where class_id
     = $2`, with block 1, affects 1 row, and `update class_files set
     position = 1 where id = $1` affects 1 row. The same delete for block 1
     affects 1 row; the plan row and the file row are both still there
     with `block_id` null, the file's `position` is still 1, and
     `countFor('class_blocks', classId)` is 0. Last, `delete from
     class_plan_lessons where class_id = $1` and `delete from class_files
     where class_id = $1` each affect 1 row.
  3. "an asset appears once per class, and stays while a file uses it":
     class A from `addClass(1)`, class B from `addClass(0)`, one
     `addAsset()`. `file(A, asset, null)` succeeds; `file(A, asset, block 0
     of A)` is refused with `23505`; `file(B, asset, null)` succeeds;
     `delete from media_assets where id = $1` is refused by `integrity`.
  4. "deleting a draft class takes its blocks, plan, files and joining
     details": `addClass(1)`, `addLesson()`, `addAsset()`; `plan` on the
     block, `file` on the block, and a `class_joining_details` row with
     `url` `'https://example.com/j'`. `delete from classes where id = $1
     and status = 'draft'`, the statement `ClassesService.remove` runs,
     affects 1 row. `countFor` is 0 for each of the four tables. The
     lesson row and the asset row are still there.
  5. "a plan row goes with its lesson" (D10): `addClass(1)`,
     `addLesson()`; `plan` on the block; `delete from lessons where id =
     $1` affects 1 row; `countFor('class_plan_lessons', classId)` is 0 and
     `countFor('class_blocks', classId)` is 1.
  6. "a class certificate records its sessions" (D13): `addClass(1)`,
     `addSeat(classId)`. Through `db`, insert a `certificates` row with
     `enrollmentId`, a `token` from `randomUUID()`, `learnerName` 'L',
     `courseTitle` 'C', `teacherName` 'P' and no class field. A
     `db.query.certificates.findFirst` by id with the columns `classId`,
     `className`, `classTimeZone`, `classSessions` and `emailedAt` returns
     null for all five. Then `db.update` sets `classId`, `className`
     'Class', `classTimeZone` 'Asia/Singapore', `classSessions` to a list
     of two sessions (`2027-01-05T01:00:00.000Z` to
     `2027-01-05T03:00:00.000Z`, and `2027-01-12T01:00:00.000Z` to
     `2027-01-12T03:00:00.000Z`) and `emailedAt` to
     `new Date('2027-01-13T00:00:00.000Z')`. The same read returns the
     list equal and in the same order, the date equal, and, with
     `with: { class: { columns: { id: true } } }`, the class's id.
  7. "a class that a certificate names cannot be deleted": class X from
     `addClass(0)`, class Y from `addClass(0)`, `addSeat(Y)`. With raw
     SQL, insert a `certificates` row for that seat whose `class_id` is X,
     with a `token` from `randomUUID()`, `learner_name` 'L', `course_title`
     'C', `teacher_name` 'P', `class_name` 'Class', `class_time_zone`
     'Asia/Singapore' and `class_sessions` `'[]'::jsonb`. `delete from
     classes where id = $1` for X is refused by `integrity`. X has no block
     and no seat, so only the certificate's foreign key can refuse the
     delete.

  No case asserts a CHECK constraint; this phase adds none.

- **Why:** The foreign-key rules carry D10 and the backstop of S42, and
  nothing else in `packages/db` exercises them. Case 2 checks that a block
  deleted alone leaves its plan rows and its files in the class with
  `block_id` null, with no move before the delete. Case 4
  guards the existing delete of a draft class: the class's `cascade` rules
  and the `set null` rule on `block_id` meet in one statement there, and
  the delete removes the blocks, the plan rows, the files and the joining
  details. Cases 6 and 7 check the `jsonb` list on `certificates`, the new
  relation and the `restrict` rule on `class_id`. Because the file runs as
  `elevate_api`, its inserts, the updates and deletes of case 2 and the
  test case in `packages/db/test/api-role.test.ts` together check that the
  role may insert, update and delete in all three tables with no new
  grant.

### Phase 2: Shared logic

**Built on 2026-11-29**, by the same workflow, after Phase 1.
`npx turbo run typecheck test --filter=@elevate/core --filter=@elevate/i18n`
passes, also with `--force`: core 17 test files and 293 tests, i18n 1 file
and 11 tests, with its catalog test unedited. Biome reformatted four of the
changed files and then found nothing. As the plan expects, `apps/api`,
`apps/teach` and `apps/learner` were not typechecked here; each typechecks
again in its own phase. The six Chinese sentences of 2.13 are carried over
as signed off on 2026-11-27, and the phase adds no other.

**As built.** Where the build found an entry wrong or silent:

- **2.2:** When `plan.lessons` lists one lesson twice, the first row
  decides its set and later rows are ignored. The entry does not cover
  this, and `setPlanLessonsSchema` refuses such a list.
- **2.10:** The https check is a `.refine` on `url`, so its issue is at
  `['url']`. A string that is not a URL also gets zod's `.url()` issue,
  while `http://example.com` gets only the https one. The check found that
  the parts of `ClassPlanView` and `LearnerClassPage` named no route and
  that the `LearnerClassPage` comment left out three facts of the entry;
  the fix added them, in comments only.
- **2.14:** The ties-by-id case adds a third block, `b1a`, with `b1`'s
  start, and passes the blocks as `[b1a, b2, b1]`. The case that opens a
  set whatever the attendance first checks each event fixture with
  `attendanceState`, so each is in the state it stands for.

This phase adds to `@elevate/core` the pure rules of Part 3 (`classAccess`,
`classCertificateEarned`, `classEnded`, `planMeetsMinimum`, `countedInBlock`
and the closed-lesson option of `computeLessonStates`), the minimum as a
reason a class is off sale, and every request schema and answer type, with
the two learner error codes and their messages in English and Chinese. It
needs nothing from Phases 0 and 1. It ends with
`npx turbo run typecheck test --filter=@elevate/core --filter=@elevate/i18n`.

Entries 2.4, 2.6, 2.8 and 2.9 write five shapes that the API, Teach and the
learner app already use, in their final form with required fields. So no
other package typechecks at the end of this phase, and each of those
entries names the file that must be filled. `apps/api` is expected to have
one error left at the end of Phase 3, the missing `class` in
`CertificatesService.view`, and to typecheck from Phase 4. `apps/teach`
typechecks again in Phase 6 and `apps/learner` in Phase 7, where
`npx turbo run typecheck test` for the whole repository is first expected
to pass.

#### 2.1 `packages/core/src/domain/attendance.ts` (Modify)

- **Change:** Add a section "Counted as attended" between the "State"
  section, which ends with `attendanceState`, and "Attendance for money".
  - `countedInBlock(events: readonly AttendanceEventFacts[], now: Instant):
    boolean`. It reads `attendanceState(events, now)` and answers true when
    the state is `present` or `present_flagged`, or when it is
    `marked_by_hand` with sub-state `settled`. Every other state and
    sub-state answers false. Doc comment: the one definition of "counted as
    attended" for one learner in one block; a mark the learner disputed
    never counts, even when it was upheld (S13).
  - In `moneyAttendance`, the two lines that set `counted` from `view.state`
    become one: `counted` turns true when `countedInBlock(events, now)` is
    true. The lines that work out `openMarkUntil` stay as they are. The
    signature and the answers do not change.
  - Reword the doc comment on `MoneyAttendance.counted` to: "Counted as
    attended: some block is `countedInBlock`. A mark the learner disputed
    never counts, even when upheld."
  - Nothing else in the file changes. `CLASS_AUDIT_ACTIONS` lives in this
    file and is not edited; the new audit actions are in entry 2.2.
- **Why:** "Changes to Parts 1 and 2": `moneyAttendance` calls the new
  helper in place of its own two tests. "Counted as attended" then has one
  definition for money and for the certificate (the AGENTS rule on
  "Attended"; S13).

#### 2.2 `packages/core/src/domain/class-access.ts` (Create)

- **Change:** A new pure module, laid out as `domain/class-sales.ts` is: a
  header comment naming `docs/designs/scheduled-classes-materials.md`, a
  local `type Instant = Date | string | number`, a local `toMillis`, value
  lists written `as const` with a derived type. Its only import is
  `AttendanceEventFacts`, `attendanceState` and `countedInBlock` from
  `./attendance`. No function reads a clock; every time comes in through
  the input.

  **Constants.**
  - `MAX_CLASS_FILES = 50` (S8).
  - `CLASS_FILE_LINK_SECONDS = 300` (S9).
  - `CLASS_CERTIFICATE_LOOKBACK_MS`: 8 days, in milliseconds (S22).
  - `CLASS_CERTIFICATE_RUN_CAP = 200` (S22).
  - `MAX_REMOVAL_REASON = 500` (S42).

  **Value lists,** each with its type, in this order:
  - `CLASS_CLOSED_REASONS = ['seat_inactive', 'not_started',
    'class_cancelled']`: `ClassClosedReason`.
  - `CLASS_CERTIFICATE_NEEDS = ['seat_inactive', 'class_cancelled',
    'class_not_ended', 'attendance', 'lessons']`: `ClassCertificateNeed`.
  - `CLASS_UNCOUNTED_REASONS = ['not_present', 'check_in_overturned',
    'mark_voided', 'mark_open', 'mark_disputed']`: `ClassUncountedReason`.
  - `CLASS_MATERIALS_AUDIT_ACTIONS = ['class.plan_changed',
    'class.file_added', 'class.file_changed', 'class.file_removed',
    'class.joining_details_changed', 'class.details_changed',
    'class.block_removed', 'class.plan_lesson_deleted']`:
    `ClassMaterialsAuditAction`. The API writes these as string literals;
    the list is the agreed spelling, as `CLASS_SALES_AUDIT_ACTIONS` is in
    `class-sales.ts`.

  **Input.**

  ```ts
  type ClassAccessInput = {
    seat: {
      status: string                 // enrollments.status
      completedAt: Instant | null    // read only by classCertificateEarned
    }
    class: {
      status: string                 // classes.status
      cancelledAt: Instant | null
    }
    blocks: readonly {               // every block the class has now
      id: string
      startsAt: Instant
      endsAt: Instant                // read only by classCertificateEarned
      // this learner's events in the block, in any order; read only by
      // classCertificateEarned
      events: readonly AttendanceEventFacts[]
    }[]
    plan: {
      // class_plan_lessons rows; blockId null is "before the class"
      lessons: readonly { lessonId: string; blockId: string | null }[]
      // class_files rows, in position order
      files: readonly { id: string; blockId: string | null }[]
    }
    liveLessonIds: readonly string[] // from live_lessons, in course order
    now: Instant
  }
  ```

  **Output.**

  ```ts
  type ClassAccessSet = {
    blockId: string | null           // null is "before the class"
    open: boolean
    reason: ClassClosedReason | null // null when open
    lessonIds: string[]              // planned live lessons, course order
    fileIds: string[]                // in plan.files order
  }
  type ClassLessonAccess = {
    lessonId: string
    blockId: string | null           // the set that holds it
    open: boolean
    reason: ClassClosedReason | null
  }
  type ClassFileAccess = {
    fileId: string
    blockId: string | null
    open: boolean
    reason: ClassClosedReason | null
  }
  type ClassAccess = {
    seatActive: boolean              // seat.status is 'active'
    sets: ClassAccessSet[]           // "before the class", then every block
    lessons: ClassLessonAccess[]     // one per planned live lesson
    files: ClassFileAccess[]         // plan.files order
    plannedLessonIds: string[]       // the ids of `lessons`, course order
    closedLessonIds: string[]        // planned live lessons that are closed
  }
  type ClassCertificateStatus = {
    earned: boolean                  // needs is empty
    needs: ClassCertificateNeed[]    // every one that applies, list order
    uncountedBlocks: { blockId: string; reason: ClassUncountedReason }[]
  }
  ```

  **Exports.** The constants, lists and types above, and five functions:

  ```ts
  isClassClosedReason(value: unknown): value is ClassClosedReason
  classEnded(blocks: readonly { endsAt: Instant }[], now: Instant): boolean
  planMeetsMinimum(
    planLessons: readonly { lessonId: string; blockId: string | null }[],
    liveLessonIds: readonly string[],
  ): boolean
  classAccess(input: ClassAccessInput): ClassAccess
  classCertificateEarned(input: ClassAccessInput): ClassCertificateStatus
  ```

  **`classEnded`.** True when the list is not empty and the latest `endsAt`
  is at or before `now`. It reads nothing else. The specification's test
  also needs the class to be published or cancelled; a caller that holds a
  class row tests the status itself. The element type asks for `endsAt`
  alone, so a caller passes the rows it holds as they are.
  `ClassesService.update` passes block rows whose times are Dates, with a
  Date for `now`. Teach's class form passes `ClassBlockView`s, whose times
  are ISO strings, with `Date.now()`.

  **`planMeetsMinimum`.** True when at least one row has a `blockId` that
  is not null and a `lessonId` that is in `liveLessonIds`. A row in "before
  the class" does not count, and files are not an input (S44). The row
  type asks for `lessonId` and `blockId` alone, so the function takes
  `class_plan_lessons` rows and the `lessons` of a `SetPlanLessons` body
  (entry 2.10) alike.

  **`classAccess`, in steps.**
  1. `seatActive` is `seat.status === 'active'`. The class reads as
     cancelled when `class.status === 'cancelled'` or `class.cancelledAt`
     is not null, as `classOnSale` reads it.
  2. The plan. A lesson row whose `lessonId` is not in `liveLessonIds` is
     dropped (the sixth rule for "open"). A live lesson with no row is not
     part of the class: it is in no list of the answer (the fifth rule). A
     lesson row or a file whose `blockId` is not null and names no block of
     `input.blocks` is read as `blockId: null`. That is where a removal
     puts the rows of a removed block (S42), and a read that straddles a
     removal can see the row before the move and the blocks after it.
  3. The sets. One for "before the class", with `blockId: null`, then one
     for every block of `input.blocks`, by `startsAt` ascending and then by
     `id`. A block with no rows still has a set, with two empty lists.
  4. Open or closed, for each set. The first line that applies:
     - `seatActive` is false: closed, `seat_inactive`.
     - "before the class": open.
     - a block's set in a class that is not cancelled: open when
       `now >= startsAt`; otherwise closed, `not_started`.
     - a block's set in a cancelled class: open when `cancelledAt` is not
       null and `startsAt <= cancelledAt`; otherwise closed,
       `class_cancelled`. That holds once `now` has passed the block's
       start too, and for every block when `cancelledAt` is null (S48).
  5. A lesson or a file takes `blockId`, `open` and `reason` from its set.
     An open set, lesson or file has `reason: null`.
  6. Order. `lessons`, `plannedLessonIds`, `closedLessonIds` and every
     set's `lessonIds` follow `liveLessonIds`. `files` and every set's
     `fileIds` follow `plan.files`.

  `classAccess` does not read `seat.completedAt`, a block's `endsAt` or a
  block's `events`: attendance is not an input to "open".

  **Which reasons travel.** `not_started` and `class_cancelled` can reach a
  learner inside a 403 `lesson_not_open` or `file_not_open`. `seat_inactive`
  shows on the class page only: a request through a seat that is not active
  answers 403 `enrollment_inactive` ("Learning through a seat").

  **`classCertificateEarned`.** `needs` holds each of these that applies,
  in the order of `CLASS_CERTIFICATE_NEEDS`:
  - `seat_inactive`: `seat.status` is not `active`.
  - `class_cancelled`: the class reads as cancelled, as in step 1.
  - `class_not_ended`: `class.status` is neither `published` nor
    `cancelled`, or `classEnded(input.blocks, now)` is false.
  - `attendance`: `uncountedBlocks` is not empty.
  - `lessons`: `seat.completedAt` is null.

  `earned` is `needs.length === 0`. `uncountedBlocks` lists, by `startsAt`
  ascending and then by `id`, every block of `input.blocks` whose `endsAt`
  is at or before `now` and for which `countedInBlock(events, now)` is
  false. A block that is running or has not started is not listed; once the
  class has ended every block's end has passed, so the list is then every
  block the learner is not counted in. The reason comes from
  `attendanceState(events, now)`: `not_arrived` gives `not_present`;
  `overturned` gives `check_in_overturned`; `mark_voided` gives
  `mark_voided`; `marked_by_hand` with sub-state `open` gives `mark_open`;
  with `disputed` or `upheld` it gives `mark_disputed` (S13).

  The function reads the blocks it is given and nothing else about the
  schedule, so removing a block from the class changes its answer (D12).
- **Why:** D1 to D5, D12, S1, S13, S42, S44, S48; the seven rules of "The
  rule for open"; "A class's end, and changes to its blocks"; "Progress,
  completion and the certificate". "Open" and "ended" are worked out each
  time, so the API, the certificates task and the tests share these
  definitions (shared definitions). The learner app narrows
  `details.reason` with `isClassClosedReason`.

#### 2.3 `packages/core/src/domain/lesson-state.ts` (Modify)

- **Change:** `computeLessonStates(lessons, progress, options?:
  LessonStateOptions)`, with the exported type `LessonStateOptions =
  { closedLessonIds?: Iterable<string> }`. The status choice becomes:
  `completed` first, as now; then `locked` when `blockedBy` is not empty or
  the lesson's id is in `closedLessonIds`; then `in_progress`; then
  `available`. `blockedBy` still lists only unfinished prerequisites, so a
  closed lesson with none has `blockedBy: []`. Artefact counts, `percent`,
  the totals, `isComplete` and `resume` are computed as now: `resume`
  already picks only from `available` and `in_progress` lessons, and
  `isComplete` is already false for an empty list. An id in
  `closedLessonIds` that is no lesson is ignored. With no third argument
  the output is unchanged. The doc comment gains: a lesson is also locked
  while it is closed to a class seat; for a seat the caller gives only the
  planned lessons, so the totals and `isComplete` are over the plan.
- **Why:** "Learning through a seat": the function takes an optional
  `{ closedLessonIds }` and is given only the planned lessons (D2). Given
  those, `isComplete` is S44's test for a seat: the class plans at least
  one live lesson and every planned lesson is complete. After a move, a
  lesson completed in the old class shows as completed in the new one, even
  while its set there is closed (S26). The self-paced path gives no third
  argument.

#### 2.4 `packages/core/src/domain/class-sales.ts` (Modify)

- **Change:**
  - `NOT_ON_SALE_REASONS` gains `'plan_below_minimum'`, placed after
    `'too_far_ahead'` and before `'profile_not_opted_in'`. The list stays
    in the order `classOnSale` tests its reasons.
  - `ClassOnSaleInput` gains, after `course`, the required field
    `planMeetsMinimum: boolean`. Doc comment: "At least one block's set
    holds a live lesson: `planMeetsMinimum` in `class-access.ts` (D19)."
  - `classOnSale` returns `'plan_below_minimum'` when
    `input.planMeetsMinimum` is false. The test goes straight after the
    `too_far_ahead` test and before the test of the profile's opt-in.
    Nothing else in the function changes.
  - The doc comment on `classOnSale` gains one sentence: "A published class
    in which no block's set holds a live lesson is `plan_below_minimum`."
  - This module does not import `class-access.ts`; the caller works the
    boolean out.

  Two files that other phases own use these shapes. The function `onSale`
  in `apps/api/src/services/class-checkout.service.ts` builds a
  `ClassOnSaleInput`, so `apps/api` does not typecheck until Phase 3 sends
  the new field. `apps/teach/src/routes/classes/detail.tsx` holds
  `NOT_ON_SALE`, a `Record<NotOnSaleReason, string>`, so `apps/teach` does
  not typecheck until Phase 6 adds a label for the new reason.
- **Why:** D19, S44 and S49: a published class below the minimum stays
  published and is off sale. The order puts the reason with the other
  facts about the class itself, ahead of the facts about the profile, its
  payout account and the course. This file is edited in Phase 2 alone, so
  the field is required from the start.

#### 2.5 `packages/core/src/domain/index.ts` (Modify)

- **Change:** Add `export * from './class-access'` after `./categories`
  and before `./class-code`.
- **Why:** The API, Teach and the learner app import the new names from
  `@elevate/core`.

#### 2.6 `packages/core/src/contracts/class-sales.ts` (Modify)

- **Change:** `ClassForSale` gains two required fields after
  `instructorName`:
  - `plannedLessons: number`. Doc comment: "The live lessons in the class's
    plan, in any set, counted when the page is read (S47)."
  - `courseLessons: number`. Doc comment: "The live lessons of the course,
    counted when the page is read."

  `ClassCheckoutView` carries a `ClassForSale` and needs no edit. Two files
  that other phases own use the type. `toClassForSale` in
  `apps/api/src/services/class-checkout.service.ts` returns a
  `ClassForSale`, so `apps/api` does not typecheck until Phase 3 fills the
  two counts. The fixture `forSale` in
  `apps/learner/src/__tests__/class-checkout.test.tsx` is typed
  `ClassForSale`, and the learner app's `tsc` covers its test files, so
  `apps/learner` does not typecheck until Phase 7 adds the two counts to
  that fixture.
- **Why:** D19 and S47: the course page and the class checkout page show
  "Covers {planned} of {course} lessons". The type has no test of its own;
  the API tests of Phase 3 check the numbers.

#### 2.7 `packages/core/src/contracts/errors.ts` (Modify)

- **Change:** Add two codes to `USER_ERROR_CODES`, after
  `'seat_has_no_payment'`, which is the last entry today, under a new
  comment line "Class materials (class-learning.service.ts)":
  - `'lesson_not_open'`, comment: `details.reason`, `not_started` or
    `class_cancelled`; `details.blockId`, or null.
  - `'file_not_open'`, same comment.

  Both are 403 with `details: { reason: ClassClosedReason; blockId: string
  | null }`. The reason sent is `not_started` or `class_cancelled` only: a
  seat that is not active answers 403 `enrollment_inactive` on the lesson,
  progress, quiz and file routes, so `seat_inactive` never travels in
  either code (entry 2.2). `enrollment_inactive` and `asset_not_ready`,
  which the routes of a seat also answer, are in the list today and are
  used as they are. No other code is added. The Teach codes of Part 3
  (`plan_set_started`, `plan_below_minimum`, `lesson_not_in_course`,
  `block_set_open`, `schedule_locked`, `removal_reason_required`,
  `too_many_class_files`, `file_already_on_class`, `not_a_pdf`,
  `file_too_large`, `class_not_remote`, `venue_address_missing`) are string
  literals in the API and are not listed in core, as the file's header
  comment says of codes only Teach produces.

  Three strings have more than one role, and none of the roles shares
  wording with another:
  - `venue_address_missing` is already a value in `details.problems` of
    422 `class_not_publishable` (`ClassesService.publish`); Part 3 also
    makes it a 422 code of its own.
  - `plan_below_minimum` is a 409 code, a new value in the same
    `details.problems` list, and a `NotOnSaleReason` (entry 2.4).
  - `class_cancelled` is already a code in `USER_ERROR_CODES`, with the
    message `apiError.class_cancelled`. It is also a `ClassClosedReason`
    and a `ClassCertificateNeed`, worded by other keys.
- **Why:** ADR 010: a code a learner can reach is in `USER_ERROR_CODES`,
  one code per meaning, with the variable part in `details`. A lesson and a
  file are two meanings: the sentences differ.

#### 2.8 `packages/core/src/contracts/learning.ts` (Modify)

- **Change:** `CertificateView` gains, after `teacherName`, the required
  field `class: { name: string; timeZone: string; sessions: { startsAt:
  string; endsAt: string }[] } | null`. Doc comment: "A class certificate's
  class, as recorded on the certificate when it was issued (D13): its name,
  its time zone and the sessions it was earned on, earliest first, as ISO
  strings. Null for a self-paced certificate." `CertificateVerification` is
  built from `CertificateView` and needs no edit.

  `CertificatesService.view` in
  `apps/api/src/services/certificates.service.ts` returns a
  `CertificateView`, so `apps/api` does not typecheck until an entry for
  that file fills `class`. Phase 3 has no entry for the file, so this is
  the one error the API's typecheck is expected to have left at the end of
  Phase 3. Phase 4's entry for the file makes `view` public and answers
  `class: null`; Phase 5's entry replaces the null with the class the
  certificate records. No start or end date is a field: a reader takes the
  first session's start and the last session's end (S28). The element of
  `sessions` has the shape Phase 1 writes inline on
  `certificates.class_sessions` in `packages/db/src/schema/learning.ts`.
- **Why:** "The PDF and the verify page gain a class line"; D13 and S28;
  the `certificates` columns `class_name`, `class_time_zone` and
  `class_sessions` of Phase 1.

#### 2.9 `packages/core/src/contracts/classes.ts` (Modify)

- **Change:**
  - Header comment: add the sentence "No type in this file carries a
    joining link."
  - `updateClassSchema` gains `removalReason` inside the object, before
    `.partial()`: a string, trimmed, 1 to `MAX_REMOVAL_REASON` characters.
    `.partial()` makes it optional, as it makes every other key. The value
    `MAX_REMOVAL_REASON` is imported from `../domain/class-access`. The
    schema's doc comment gains: "`removalReason` is the reason for the
    blocks this save removes; a published class needs one (S42)." The
    inferred type `UpdateClass` gains `removalReason?: string` with no
    other edit. An empty string, or one of spaces only, fails the schema,
    so a caller leaves the key out when it has no reason to send.
  - `ClassDetail` gains two required fields after `seatsWithChangeRight`.
    - `plan: { lessons: number; courseLessons: number; files: number }`.
      Doc comment: "The live lessons in the class's plan, in any set; the
      live lessons of its course; its class files."
    - `joiningDetailsSet: boolean`. Doc comment: "Joining details have
      been saved for the class. Never the link."
  - `LearnerClass`, doc comment only. It becomes: "`GET /me/classes`.
    `GET /me/classes/:enrollmentId` answers `LearnerClassPage`
    (`contracts/class-materials.ts`), which is this type and more."
  - `ClassBlockView`, `ClassSummary` and every other type and schema in the
    file are unchanged. `SupportClass` is `ClassDetail` and a profile, so
    Support's class answer carries the two new fields too.

  `ClassesService.detail` in `apps/api/src/services/classes.service.ts`
  returns a `ClassDetail`, so `apps/api` does not typecheck until Phase 3
  fills the two fields. Teach casts the API's answers to `ClassDetail` in
  `apps/teach/src/lib/classes.ts` and builds none, so it needs no edit for
  them. `plan.lessons` and `plan.courseLessons` are the two numbers of
  `ClassPlanView.coverage` (entry 2.10) and of `ClassForSale` (entry 2.6):
  the planned live lessons and the course's live lessons.
- **Why:** "Routes": the class update route gains one field, the reason
  for a removal, and `ClassDetail` gains two additive fields, plan counts
  and whether joining details are set. D12 and S42 for the reason; S10 for
  the Teach warning that reads `joiningDetailsSet`. This file has this one
  entry in the plan, so the fields are required from the start.

#### 2.10 `packages/core/src/contracts/class-materials.ts` (Create)

- **Change:** A new contracts file, laid out as `contracts/class-sales.ts`
  is: a header comment naming the design, a "Requests" section, then an
  "Answers" section, each item with its route in a doc comment. The header
  says: instants are ISO strings; only `JoiningDetailsView` and
  `LearnerClassPage.joining` carry a joining link.

  Imports. Values: `z` from `zod`, and `uuidSchema` from `./common`. Types
  only: `ClassCertificateNeed`, `ClassClosedReason` and
  `ClassUncountedReason` from `../domain/class-access`; `ClassStatus` and
  `LearnerClass` from `./classes`; `CertificateView`, `CourseProgressView`
  and `LessonProgressView` from `./learning`.

  **Requests** (a zod schema and its inferred type):
  - `setPlanLessonsSchema`, `SetPlanLessons` (PUT `/plan/lessons`):
    `{ lessons: { lessonId: uuid; blockId: uuid | null }[] }`, at most 500
    rows. `blockId` is required and may be null.
  - `addClassFileSchema`, `AddClassFile` (POST `/files`):
    `{ mediaAssetId: uuid; blockId: uuid | null; title: string }`, the
    title trimmed, 1 to 120 characters.
  - `updateClassFileSchema`, `UpdateClassFile` (PATCH `/files/:fileId`):
    `{ title?: string; blockId?: uuid | null; position?: number }`, the
    title as above, the position an integer of 0 or more. Doc comment on
    `position`: "The 0-based place among the other files of the target
    set; a value past the end means last."
  - `setJoiningDetailsSchema`, `SetJoiningDetails` (PUT
    `/joining-details`): `{ url: string; note?: string }`. `url` is
    trimmed, 1 to 2048 characters. `note` is trimmed, at most 1000
    characters.

  Rules on top of the shapes, each with its issue path and message:
  - `setPlanLessonsSchema`: the list is the whole plan; a live lesson left
    out of it is not in the class. A `lessonId` listed twice adds an issue
    on the second row, at `['lessons', index, 'lessonId']`, with the
    message "This lesson is listed twice".
  - `updateClassFileSchema`: at least one of the three keys must be
    present. `{}` adds an issue at the root path `[]` with the message
    "Send at least one of title, blockId or position". `{ blockId: null }`
    is accepted.
  - `setJoiningDetailsSchema`: `url` is required on every save (S34). It
    must be a URL by zod's `.url()`, the check `teachingSampleUrl` in
    `contracts/teach.ts` uses, and it must start with `https://`, compared
    without regard to case. A link that does not adds an issue at `['url']`
    with the message "The link must start with https://". The start is
    tested on the string and not through the `URL` global: the package
    compiles with `lib: ["ES2023"]` and no DOM types
    (`packages/tsconfig/base.json`). `note` may be missing or empty; the
    API stores both as null.
  - DELETE `/files/:fileId` takes no body.

  **Teach answers.**

  ```ts
  type ClassFileView = {
    id: string; blockId: string | null; title: string; position: number
    mediaAssetId: string; filename: string; sizeBytes: number | null
    createdAt: string
  }
  type ClassPlanLesson = { id: string; title: string; position: number }
  type ClassPlanSetView = {
    blockId: string | null          // null is "before the class"
    startsAt: string | null         // null for "before the class"
    endsAt: string | null           // null for "before the class"
    // the open set of S3 and S40: "before the class" once the class has
    // an active seat, or a block whose start has passed. A lesson or file
    // here can move only to another set whose started is true.
    started: boolean
    lessons: ClassPlanLesson[]      // live lessons, in course order
    files: ClassFileView[]          // in position order
  }
  type ClassPlanView = {
    classId: string; courseId: string
    // "before the class" first, then every block in position order,
    // which is start order and the order of ClassDetail.blocks
    sets: ClassPlanSetView[]
    // live lessons of the course with no plan row, in course order
    unplannedLessons: ClassPlanLesson[]
    // S47: planned live lessons, in any set, over the course's live lessons
    coverage: { planned: number; course: number }
    editable: boolean               // false for a cancelled class
    filesCount: number
    maxFiles: number                // MAX_CLASS_FILES
  }
  type JoiningDetailsView = {
    url: string; note: string | null
    updatedAt: string; updatedByName: string | null
  }
  ```

  `GET /plan` and every plan or file write answer `{ plan: ClassPlanView }`.
  `GET /joining-details` answers `{ joining: JoiningDetailsView | null }`,
  null meaning no row; `PUT /joining-details` answers
  `{ joining: JoiningDetailsView }`. On a cancelled class `editable` is
  false and removing a file is still allowed (S4).

  **Learner answers.**

  ```ts
  type LearnerClassLesson = LessonProgressView & {
    open: boolean; reason: ClassClosedReason | null
  }   // prerequisiteIds and blockedBy are always [] for a seat (S2)
  type LearnerClassFile = {
    id: string; title: string
    open: boolean; reason: ClassClosedReason | null
  }
  type LearnerClassSet = {
    blockId: string | null          // null is "before the class"
    open: boolean; reason: ClassClosedReason | null
    lessons: LearnerClassLesson[]   // course order
    files: LearnerClassFile[]       // position order
  }
  type LearnerClassCertificate = {
    issued: CertificateView | null  // whatever the seat's state (S27)
    needs: ClassCertificateNeed[]
    uncountedBlocks: { blockId: string; reason: ClassUncountedReason }[]
  }
  type LearnerClassMaterials = {
    // "before the class" first, then every block by start
    sets: LearnerClassSet[]
    progress: CourseProgressView    // over the planned live lessons (D2)
    certificate: LearnerClassCertificate
  }
  type LearnerClassPage = LearnerClass & {
    course: { id: string; slug: string; title: string }
    classStatus: ClassStatus
    instructorName: string | null   // never the email address (S35)
    joining: { url: string; note: string | null } | null
    materials: LearnerClassMaterials
  }
  type ClassFileDownload = {
    url: string; filename: string; expiresAt: string
  }
  ```

  All of these types are exported. `materials` is always present. `joining`
  is null unless the class is remote and not cancelled, the seat is active
  and a row exists. `instructorName` is null when no name is set, and the
  app then shows "your instructor". `GET /me/classes/:enrollmentId` answers
  `{ class: LearnerClassPage }`. `GET .../files/:fileId` answers
  `{ download: ClassFileDownload }`. The lesson, progress and quiz routes
  answer the existing self-paced types in the shapes the self-paced routes
  answer; `GET .../certificate` answers `{ certificate: CertificateView }`.
  A seat that is not active still gets its page, with every set closed
  with `seat_inactive`. The app works out a session's number and an open
  mark's date from `LearnerClassPage.blocks`; no field carries them.
- **Why:** "Routes"; S2, S3, S8, S27, S34, S35, S38, S40, S47. These are
  the names and shapes the API, Teach and the learner app share (shared
  definitions).

#### 2.11 `packages/core/src/contracts/index.ts` (Modify)

- **Change:** Add `export * from './class-materials'` after `./checkout`
  and before `./class-sales`.
- **Why:** `@elevate/core` re-exports the contracts folder.

#### 2.12 `packages/i18n/src/messages/areas/apiError.en.ts` (Modify)

- **Change:** Add six keys after `'apiError.seat_has_no_payment'`, which
  is the last key of the object today. The file has no group comments, so
  the key is the anchor. Leave one blank line before the new keys and put
  this comment above them: "Class materials. The `.<reason>` keys are
  picked by `details.reason`, which is `not_started` or `class_cancelled`;
  anything else gets the base sentence." Keys:
  - `apiError.lesson_not_open`: "This lesson is not open to you yet."
  - `apiError.lesson_not_open.not_started`: "This lesson belongs to a
    session that has not started. It opens when that session starts."
  - `apiError.lesson_not_open.class_cancelled`: "This class was cancelled
    before this lesson opened for you, so it stays closed."
  - `apiError.file_not_open`: "This file is not open to you yet."
  - `apiError.file_not_open.not_started`: "This file belongs to a session
    that has not started. It opens when that session starts."
  - `apiError.file_not_open.class_cancelled`: "This class was cancelled
    before this file opened for you, so it stays closed."

  Each code has a key for each of the two reasons that travel in an error
  (entry 2.2). `seat_inactive` has no key. No key takes a placeholder.
  Until Phase 7 teaches `errorMessage` in
  `apps/learner/src/lib/api-error.ts` to read `details.reason`, the app
  shows the base sentence for both codes, through that function's closing
  ``t(`apiError.${error.code}`)``.
- **Why:** ADR 010 and the catalog test
  (`packages/i18n/test/catalog.test.ts`, which must pass unedited): every
  code in `USER_ERROR_CODES` needs `apiError.<code>` in English, and the
  learner app's typed ``t(`apiError.${error.code}`)`` does not compile
  without it. The reason is the variable part, so it gets a sentence per
  value, as `lesson_locked` has `.after`.

#### 2.13 `packages/i18n/src/messages/areas/apiError.zh.ts` (Modify)

- **Change:** The same six keys, after `'apiError.seat_has_no_payment'`,
  under the comment line "Class materials: drafted by Claude; signed off by
  the author on 2026-11-27." All six sentences are carried over unchanged
  from the text the author signed off; none is new. They use the glossary's
  words in `packages/i18n/src/messages/zh.ts` (课时 for a lesson, 课节 for
  a session, 班级 for a class).
  - `apiError.lesson_not_open`: 本课时尚未对您开放。
  - `apiError.lesson_not_open.not_started`:
    本课时所属的课节尚未开始。该课节开始后，本课时即会开放。
  - `apiError.lesson_not_open.class_cancelled`:
    这个班级在本课时对您开放之前已取消，因此本课时不会开放。
  - `apiError.file_not_open`: 此文件尚未对您开放。
  - `apiError.file_not_open.not_started`:
    此文件所属的课节尚未开始。该课节开始后，此文件即会开放。
  - `apiError.file_not_open.class_cancelled`:
    这个班级在此文件对您开放之前已取消，因此此文件不会开放。

  The comment at the top of the file is not edited.
- **Why:** The object is checked with `satisfies Record<keyof typeof
  apiErrorEn, string>`, so a key missing here is a type error. The comment
  is the plan's wording for a Chinese sentence that is already signed off
  (shared definitions).

#### 2.14 `packages/core/test/class-access.test.ts` (Create)

- **Change:** A vitest file that imports from `../src`.

  **Fixture.** Everything is built in this file; no helper is imported.
  - `MIN`, `HOUR`, `DAY`, `T0 = Date.UTC(2026, 2, 7, 1, 0)` and
    `at(offsetMs)`, written as `class-sales.test.ts` writes them.
  - The event builders `event`, `checkIn`, `overturn`, `mark`, `dispute`,
    `decision`, `refusal` and `voidedMark`, copied into this file from
    `attendance.test.ts`, where they are locals that are not exported.
  - `base(overrides)`, which returns a `ClassAccessInput`:
    - seat `{ status: 'active', completedAt: at(0) }`;
    - class `{ status: 'published', cancelledAt: null }`;
    - blocks `b1`, from `at(DAY)` to `at(DAY + 2 * HOUR)`, and `b2`, from
      `at(8 * DAY)` to `at(8 * DAY + 2 * HOUR)`, each with `events: []`;
    - plan lessons `l1` in "before the class", `l2` in `b1`, `l3` in `b2`;
    - plan files `f0` in "before the class", `f1` in `b1`, `f2` in `b2`;
    - `liveLessonIds: ['l1', 'l2', 'l3', 'l4']`, so `l4` has no plan row;
    - `now: at(0)`.
  - `blocks(events1 = [], events2 = [])`: the two blocks of `base`, with
    those event lists for `b1` and `b2`.
  - `ENDED = at(8 * DAY + 2 * HOUR)`, the end of `b2`.
  - `attended(overrides)`: `base` with `now: ENDED` and
    `blocks([checkIn('ok', DAY)], [checkIn('ok', 8 * DAY)])`, a standing
    check-in in each block, and then the overrides.

  **Lists, guard and constants.**
  - Each of the four value lists holds exactly the values of entry 2.2, in
    order.
  - `isClassClosedReason` accepts every value of `CLASS_CLOSED_REASONS`;
    it refuses `'attendance'`, a number, null and undefined.
  - `MAX_CLASS_FILES` is 50, `CLASS_FILE_LINK_SECONDS` 300,
    `CLASS_CERTIFICATE_LOOKBACK_MS` 8 days, `CLASS_CERTIFICATE_RUN_CAP` 200
    and `MAX_REMOVAL_REASON` 500.

  **`classEnded`.**
  - No blocks: false.
  - False one millisecond before the last block's end; true at the end
    exactly, and after it.
  - The latest end decides, whatever the order of the list.
  - A Date, an ISO string and a number give the same answer.

  **`planMeetsMinimum`.**
  - An empty plan: false.
  - Rows in "before the class" only: false.
  - One row in a block whose lesson is live: true.
  - One row in a block whose lesson is not in `liveLessonIds`: false.

  **The seat.**
  - An active seat has `seatActive: true`.
  - For each of `refunded`, `cancelled` and `pending_payment`:
    `seatActive` is false; every set, lesson and file is closed with
    `seat_inactive`; `closedLessonIds` is every planned lesson.
  - The same holds for a seat that is not active in a cancelled class: the
    reason is `seat_inactive`, not `class_cancelled`.

  **"Before the class".**
  - Open for an active seat before any block starts: `l1` and `f0` are
    open with `reason: null`.
  - Open in a cancelled class whose `cancelledAt` is before every block.
  - Still open with `now` ten years later (D4).

  **A block's set.**
  - `not_started` one millisecond before the start; open at the start
    exactly.
  - While `b1` is open and `b2` has not started, `l3` and `f2` are closed
    with `not_started` and `blockId: 'b2'`.
  - Open once started with each of these in the block's `events`: nothing;
    refused attempts only; a standing check-in, flagged or not; an
    overturned check-in; a manual mark in each sub-state (open, settled,
    disputed, upheld); a voided mark. Attendance plays no part.
  - A set open today is still open with `now` ten years later (D4).
  - A block with no rows has a set with empty `lessonIds` and `fileIds`.

  **Not in the plan.**
  - `l4` is in no set, and is not in `lessons`, `plannedLessonIds` or
    `closedLessonIds`.
  - An empty plan gives empty `lessons`, `files`, `plannedLessonIds` and
    `closedLessonIds`, and three sets with empty lists (D8).
  - A plan row for a lesson that is not in `liveLessonIds` is ignored.
  - A lesson row and a file that name a block the class does not have are
    read as "before the class" and are open for an active seat.

  **A cancelled class.**
  - With `cancelledAt: at(DAY + HOUR)` and `now: at(9 * DAY)`: `b1`'s set
    is open, and `b2`'s is closed with `class_cancelled` though `now` has
    passed its start.
  - A block that starts at exactly `cancelledAt` is open.
  - Status `cancelled` with `cancelledAt: null`: every block's set is
    closed with `class_cancelled`; "before the class" is open.
  - Status `published` with a `cancelledAt` reads as cancelled.

  **Shape.**
  - Sets are "before the class" and then blocks by start, with ties by
    id, whatever the order of `input.blocks`.
  - `lessons` and each set's `lessonIds` follow `liveLessonIds`, whatever
    the order of the plan rows; `files` and `fileIds` follow `plan.files`.
  - `closedLessonIds` is the planned lessons that are not open.
  - Instants given as Dates, as ISO strings and as numbers give the same
    answer.
  - `classAccess` gives the same answer with `completedAt: null` and with
    events in every block as it gives without them.

  **`classCertificateEarned`.**
  - `attended()` answers `{ earned: true, needs: [], uncountedBlocks: [] }`.
  - Each need alone, starting from `attended()`: a `refunded` seat gives
    `['seat_inactive']`; `cancelledAt: ENDED` gives `['class_cancelled']`;
    `now` one millisecond before `ENDED` gives `['class_not_ended']`;
    status `draft` gives `['class_not_ended']`; no events in `b1` gives
    `['attendance']`; `completedAt: null` gives `['lessons']`.
  - A class with no blocks gives `['class_not_ended']` and no uncounted
    block.
  - All five at once come in the order of `CLASS_CERTIFICATE_NEEDS`: a
    refunded seat, `cancelledAt: at(0)`, `now: at(8 * DAY)`, no events in
    `b1`, `completedAt: null`.
  - Each uncounted reason, on `b1` of `attended()`, read at `ENDED`: no
    events, and `refusal('code_wrong', DAY)` alone (`not_present`); a
    check-in at `DAY` overturned a minute later (`check_in_overturned`);
    `voidedMark(2 * DAY)` (`mark_voided`); `mark(2 * DAY)` alone, which is
    still inside its 7 days at `ENDED` (`mark_open`); that mark disputed,
    and disputed then upheld (`mark_disputed`).
  - A manual mark in `b2` made at `at(8 * DAY + HOUR)`, with no check-in
    there: at exactly `DISPUTE_WINDOW_MS` after the mark the answer is not
    earned, with `b2` listed as `mark_open`; one millisecond later it is
    earned.
  - Before the class has ended, with `now: at(8 * DAY + HOUR)` and no
    events anywhere: `uncountedBlocks` lists `b1` only, since `b2` is
    running. With `now: at(0)` it is empty.
  - `uncountedBlocks` is ordered by start, whatever the order of
    `input.blocks`.
  - With no events in `b1`, the answer needs `attendance`; the same input
    with `b1` taken out of `blocks` is earned (D12).
- **Why:** The rules for "open", "ended", the minimum and the certificate
  have one definition each, so their cases are checked here once. The D4
  cases are among them.

#### 2.15 `packages/core/test/attendance.test.ts` (Modify)

- **Change:** Add `countedInBlock` to the file's import list. Add a new
  `describe('countedInBlock')` before `describe('moneyAttendance')`, built
  with the builders the file already has (`checkIn`, `overturn`, `mark`,
  `dispute`, `decision`, `refusal`, `voidedMark`, `at`):
  - no events, and refused attempts only: false;
  - a standing check-in, `ok` and `out_of_range`: true;
  - an overturned check-in: false;
  - a manual mark at exactly `DISPUTE_WINDOW_MS` after it was made: false;
    one millisecond later: true;
  - a disputed mark and an upheld mark, past the window: false;
  - a voided mark: false.

  One more case in `describe('moneyAttendance')`: for each of five event
  lists (a standing check-in; an overturned check-in; a mark at exactly
  `DISPUTE_WINDOW_MS`; the same mark one millisecond later; a disputed
  mark), `moneyAttendance({ b1: events }, now).counted` equals
  `countedInBlock(events, now)`. The existing cases are not edited and
  must pass.
- **Why:** S13 at the level of one block. The unedited `moneyAttendance`
  cases check that its answers did not move.

#### 2.16 `packages/core/test/lesson-state.test.ts` (Modify)

- **Change:** New cases in `describe('computeLessonStates')`. Each uses
  the file's `lessons` list (`l1` to `l4`) and builds its progress rows in
  the case, as the existing cases do; the S19 case adds a lesson of its
  own beside that list:
  - no third argument, `{}` and `{ closedLessonIds: [] }` all give the
    same output for the same lessons and progress;
  - a closed lesson with no progress is `locked` with `blockedBy: []`
    (`l3` closed);
  - a closed lesson part-way through has its `percent` and
    `completedArtefacts` as without the option, and is `locked` (`l1`
    closed, `a1` completed);
  - a closed lesson that is completed stays `completed` and counts in
    `completedLessons` (S26);
  - `totalLessons` counts closed lessons, and `isComplete` is true when
    every lesson is complete though some are closed;
  - `resume` skips a closed lesson, even when its artefact is the latest
    one in progress;
  - a lesson both closed and blocked by a prerequisite is `locked` with
    the prerequisite in `blockedBy` (`l2` closed, `l1` not complete);
  - an id in `closedLessonIds` that is no lesson is ignored;
  - an array and a `Set` are both accepted;
  - an empty lessons list has `totalLessons: 0` and `isComplete: false`
    (S44: a seat whose class plans nothing is never complete);
  - a lesson with no artefacts is never `completed`: with every other
    lesson complete it still counts in `totalLessons`, `completedLessons`
    is one short and `isComplete` is false (S19). The case builds its own
    lesson, `{ id: 'l5', position: 4, artefactIds: [], prerequisiteIds:
    [] }`, and calls the function with the file's `lessons` and that
    lesson, with every artefact of `l1` to `l4` completed and no third
    argument.

  The existing cases are not edited and must pass.
- **Why:** D2, S19, S26 and S44, and the promise that the self-paced
  output is unchanged. S19 rests on one existing line of
  `lesson-state.ts`, which gives a lesson with no artefacts no way to be
  `completed`; a seat's completion (S44) and the certificate depend on it,
  and no case held it before.

#### 2.17 `packages/core/test/class-sales.test.ts` (Modify)

- **Change:** In `describe('classOnSale')`:
  - the `onSale` helper's base input gains `planMeetsMinimum: true`;
  - "returns each reason" gains the row `[onSale({ planMeetsMinimum:
    false }), 'plan_below_minimum']`, placed after the `too_far_ahead`
    row. The case's closing check, that the reasons tried are the set of
    `NOT_ON_SALE_REASONS`, stays and now needs this row;
  - "tests the reasons in order" gains three checks: with
    `planMeetsMinimum: false` and `now` at the first block's start the
    answer is `started`; with `planMeetsMinimum: false` and the
    too-far-ahead `now` of the row above it is `too_far_ahead`; with
    `planMeetsMinimum: false` and `profile: { classSalesAcceptedAt: null }`
    it is `plan_below_minimum`;
  - a new case checks that `NOT_ON_SALE_REASONS` is, in order,
    `sales_off`, `not_published`, `cancelled`, `started`, `too_far_ahead`,
    `plan_below_minimum`, `profile_not_opted_in`, `profile_leaving`,
    `account_not_payable`, `course_not_on_sale`.

  No other `describe` in the file builds a `ClassOnSaleInput`, and no
  other case is edited.
- **Why:** Entry 2.4. D19 and S49: the minimum is one more reason a
  published class is off sale, tested after the class's own dates and
  before the profile.

#### 2.18 `packages/core/test/class-materials.test.ts` (Create)

- **Change:** A vitest file for the request schemas of entry 2.10 and for
  `removalReason` of entry 2.9. It imports from `../src` and calls each
  schema's `safeParse`. Ids are literal version 4 UUIDs declared at the
  top of the file, such as `'11111111-1111-4111-8111-111111111111'`,
  because `uuidSchema` refuses a string that is not a valid UUID.
  - `setJoiningDetailsSchema` accepts `https://example.com/room` and
    `HTTPS://example.com/room`, and trims spaces around the link;
  - it refuses `http://example.com`, with the issue at `['url']` and the
    message "The link must start with https://"; it refuses
    `javascript:alert(1)`, `/room`, `example.com`, an empty string, a
    missing `url` and a link of 2049 characters;
  - it accepts a missing note, an empty note and a note of 1000
    characters, and refuses one of 1001;
  - `setPlanLessonsSchema` accepts an empty list and a `blockId` of null;
    it refuses a `lessonId` listed twice, with the issue at `['lessons',
    1, 'lessonId']` and the message "This lesson is listed twice"; it
    refuses a row with no `blockId` key and an id that is not a UUID; it
    accepts 500 rows and refuses 501, each row with its own id, made by
    writing the row's index into the last group of a UUID;
  - `addClassFileSchema` refuses an empty title, a title of spaces only
    and a title of 121 characters; it trims a title; it accepts a
    `blockId` of null;
  - `updateClassFileSchema` refuses `{}`, with one issue at the root path
    and the message "Send at least one of title, blockId or position"; it
    accepts `{ blockId: null }`, `{ title }` alone and `{ position: 0 }`;
    it refuses a negative position and a position that is not an integer;
  - `updateClassSchema` accepts `{}`; it accepts a `removalReason` of
    "Venue closed" with a space on each side, which parses to "Venue
    closed"; it accepts a reason of 500 characters; it refuses an empty
    reason, a reason of spaces only and a reason of 501 characters.
- **Why:** The API answers 400 from these schemas alone, so their limits
  are checked where they are written: S34 for the link, S42 for the
  reason, and an empty PATCH of a file.

### Phase 3: API: the class record and the Teach side

**Built on 2026-11-29**, in the working tree, and committed with Phases 4
and 5. The API has 56 test files and 651 tests, and they pass. As the plan
expected, the API's typecheck has one error left, the missing `class` in
`CertificatesService.view`. Part 2's existing cases passed unedited once
`createClass` planned a lesson. Two checks of the code and the tests
against the entries found five minor gaps, which were fixed. No Chinese
sentence was added or changed beyond those the entries give.

**As built.** Where the build found an entry wrong or silent:

- **3.2:** In `email.zh.ts` the `email.classDetailsChanged.*` group, under
  its 2026-11-27 comment, is at the end of the file, so the file's
  "Classes: ..." comment still covers the keys after it. In `email.en.ts`
  the group is straight after `email.classTimesChanged.*`, as 3.1 says.
- **3.5:** The `changed` argument has an exported type,
  `ClassDetailsChange`, which `classes.service.ts` also uses. A class id
  that names no row answers 0, as a draft does.
- **3.8:** Files with the same `position` are ordered by `createdAt`, then
  `id`, and numbering a set from 0 writes only the rows whose place
  changes. A plan row or file whose `blockId` is not a block of the class
  reads as not started. `removeFile` finds the file inside the locked
  transaction, as the other writes do.
- **3.10:** The three schedule refusals are in a private
  `assertScheduleChange`, called straight after the class row lock.
  `clearLessons` runs before the step that returns when the body has no
  blocks, so a draft's course change clears its plan also when no block is
  sent.
- **3.10, the imports:** `classes.service.ts` imports `ClassPlanService`
  and `ClassJoiningService`, and each of them imports `ClassesService`. The
  cycle works because each side builds the other only inside a method; a
  use at module level would break it.
- **3.14:** The plan rows and files the fixtures write take `createdAt` and
  `updatedAt` from the test clock. The owner of a class's profile is found
  by a private helper, `classOwner`.
- **3.15:** A checker found that the new rows were tested only against the
  role rule. Each `Route` now has an optional `answer`, which `callAll`
  checks for an actor the table allows: row 2 leaves the fixture's plan as
  it was, row 5 answers `{ joining: null }`, and row 6 answers 422
  `class_not_remote`.
- **3.17:** The cases make draft classes unless they say otherwise, through
  a local `newClass`, so the minimum does not mix with the S3 refusals. The
  coverage case uses a course of its own, so the lesson it adds reaches no
  other case.
- **3.20:** The draft-removal case uses a draft with no seats. Part 1 still
  emails changed times to a draft's seats, so "no mail is sent" holds only
  because a draft has no seat in real use.
- **3.20, 3.21, 3.24:** A checker found three cases that checked less than
  their entries. The S41 case with a file now checks that no mail was sent,
  the approval case checks both classes before the approval, and the
  details-changed case checks each paragraph that must be absent.
- **3.22:** The S49 removal case uses one-hour blocks 14 and 15 days out.
  With three-hour blocks, the clock that earlier cases had moved put the
  kept block's end past midnight in Singapore, and the edit answered 422
  `blocks_invalid`.

This phase delivers the services that write the plan, class files and
joining details; the change email; the three schedule refusals and the
removal of a block with a reason; the publish minimum, the off-sale reason
and the coverage counts; the audit entry for each class when a planned
lesson is deleted; and the seven Teach routes. It needs Phase 1 (the three
tables, and the demo seed that plans its class) and Phase 2
(`class-access.ts`, the contracts in `contracts/class-materials.ts`,
`removalReason` on `updateClassSchema`, the two new fields of `ClassDetail`,
the two counts of `ClassForSale`, and `planMeetsMinimum` in `classOnSale`'s
input). It ends with `npx turbo run test --filter=@elevate/api`.

Phase 2 writes the changed shared shapes with required fields, so `apps/api`
does not typecheck between Phase 2 and this phase. Three entries of this
phase fill them. `class-checkout.service.ts` passes `planMeetsMinimum` to
`classOnSale` in `onSale`, and fills `plannedLessons` and `courseLessons` in
`toClassForSale`. `catalog.service.ts` is the other caller of those two
functions. `classes.service.ts` fills `ClassDetail.plan` and
`joiningDetailsSet` in `detail`. After this phase the API's typecheck is
expected to have one error left, the missing `class` in
`CertificatesService.view`, which Phase 4's entry for
`apps/api/src/services/certificates.service.ts` fills. So this phase ends
with the API's tests and not with a typecheck. Teach is expected to
typecheck again in Phase 6 and the learner app in Phase 7.

#### 3.1 `packages/i18n/src/messages/areas/email.en.ts` (Modify)

- **Change:** Add twelve keys and reword one. Phase 5 adds
  `email.classCertificate.*` to this file in its own entry.

  A new group straight after the `email.classTimesChanged.*` group, under
  this translator comment: "The teacher changed the venue, the instructor or
  the joining details of a class where the learner has a seat. {className}
  is the class's name; {address} is a venue as the teacher typed it;
  {before} and {after} are instructors' names. The joining link is never in
  this email."

  | Key                                          | English                                                                                            |
  | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
  | `email.classDetailsChanged.title`            | Changes to {className}                                                                             |
  | `email.classDetailsChanged.changed`          | The teacher has changed "{className}", a class you have a seat in.                                 |
  | `email.classDetailsChanged.venueBefore`      | The venue was: {address}                                                                           |
  | `email.classDetailsChanged.venueAfter`       | The new venue is: {address}                                                                        |
  | `email.classDetailsChanged.instructor`       | Your instructor was {before}. Your instructor is now {after}.                                      |
  | `email.classDetailsChanged.instructorNow`    | Your instructor is now {after}.                                                                    |
  | `email.classDetailsChanged.instructorNoName` | Your instructor for this class has changed.                                                        |
  | `email.classDetailsChanged.joining`          | The joining details for this class have been updated. Open your class page in Elevate to see them. |
  | `email.classDetailsChanged.button`           | View your class                                                                                    |

  Three keys in groups that exist. Each group's translator comment gains
  one sentence, given in the last column.

  | Key                                     | Goes after                      | English                                                                                                                   | Added to the group's comment                                                                     |
  | --------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
  | `email.classTimesChanged.removedReason` | `email.classTimesChanged.after` | The teacher's reason for removing a session: {reason}                                                                     | ".removedReason is only for an edit that removed a session; {reason} is what the teacher typed." |
  | `email.manualMark.certificate`          | `email.manualMark.dispute`      | If you dispute the mark, the session will not count towards your class certificate, whatever the teacher decides.         | ".certificate follows .dispute."                                                                 |
  | `email.seatMoved.materials`             | `email.seatMoved.when`          | You now see the materials of your new class on its class page. The materials of your old class are no longer open to you. | ".materials follows the place line."                                                             |

  Reword one key. Today it reads "The class is taught online. Your
  instructor will email you how to join."

  | Key                         | English                                                                                                                                         |
  | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
  | `email.classReceipt.online` | The class is taught online. The joining details are on your class page once your instructor has added them. Your instructor may also send them. |

  The class receipt and the moved-seat email both use this key, so both
  change. The file's header comment says tests match the English text; no
  test matches the old sentence of this key.
- **Why:** AGENTS: a new string in a learner email is a key in the `email`
  area. D6, D12, D14, S11, S13, S14, S35, S42; "Words" in the
  specification: the sentence "your instructor will email you how to join"
  becomes wrong once joining details are on the class page.

#### 3.2 `packages/i18n/src/messages/areas/email.zh.ts` (Modify)

- **Change:** The same thirteen keys, in the glossary's words
  (`packages/i18n/src/messages/zh.ts`: 讲师, 上课地点, 课节, 申诉). Phase 5
  adds `email.classCertificate.*` to this file in its own entry.

  Eleven sentences are carried over unchanged from the text the author
  signed off. They go in under the comment "Class changes: drafted by
  Claude; signed off by the author on 2026-11-27.", except the last two,
  which join their groups under the file's existing "Classes: ..." comment.

  | Key                                          | Chinese, signed off                                                        |
  | -------------------------------------------- | -------------------------------------------------------------------------- |
  | `email.classDetailsChanged.title`            | “{className}”有变动                                                        |
  | `email.classDetailsChanged.changed`          | 教师已更改您所报名的班级“{className}”。                                    |
  | `email.classDetailsChanged.venueBefore`      | 原上课地点：{address}                                                      |
  | `email.classDetailsChanged.venueAfter`       | 新上课地点：{address}                                                      |
  | `email.classDetailsChanged.instructor`       | 您的讲师原为 {before}，现为 {after}。                                      |
  | `email.classDetailsChanged.instructorNow`    | 您的讲师现为 {after}。                                                     |
  | `email.classDetailsChanged.instructorNoName` | 本班级的讲师已更换。                                                       |
  | `email.classDetailsChanged.joining`          | 本班级的加入方式已更新。请打开 Elevate 的班级页面查看。                    |
  | `email.classDetailsChanged.button`           | 查看班级                                                                   |
  | `email.manualMark.certificate`               | 如果您对该标记提出申诉，无论教师如何决定，这节课都不会计入您的班级证书。   |
  | `email.seatMoved.materials`                  | 您现在可以在新班级的班级页面上查看该班级的资料。原班级的资料不再向您开放。 |

  Two sentences are new in this revision. The author signed them off on
  2026-11-28. Each goes in with its own comment line above it. The comment
  is one line and reads exactly `// Class changes (Part 3), new sentence:
  drafted by Claude; signed off by the author on 2026-11-28.` A sentence
  the build changes after that takes the other comment of the shared
  definitions, which the deploy checklist of Phase 9 searches for.

  | Key                                     | Chinese, signed off on 2026-11-28                                                        |
  | --------------------------------------- | ---------------------------------------------------------------------------------------- |
  | `email.classTimesChanged.removedReason` | (new) 教师移除课节的原因：{reason}                                                       |
  | `email.classReceipt.online`             | (new) 本班级为线上授课。讲师添加加入方式后，您可以在班级页面查看。讲师也可能直接发给您。 |

  `email.classReceipt.online` sits inside the block that the existing
  comment dates to 2026-11-27; its own comment line gives this one key its
  later date. No other string of the file is touched.
- **Why:** AGENTS: every key has an `en` and a `zh` message; learner emails
  are sent in `users.locale ?? 'en'` (ADR 010). The rule for Chinese text
  (shared definitions): a carried-over sentence was signed off on 2026-11-27,
  and the two new ones on 2026-11-28.

#### 3.3 `apps/api/src/emails/class-sales.ts` (Modify)

- **Change:**
  - Export `classScreen`, which is a private const today, so
    `class-notices.ts` builds the same link.
  - `classTimesChangedEmail` gains the input `removedReason: string |
    null`. When it is not null, one paragraph is added,
    `email.classTimesChanged.removedReason` with `{ reason }`, straight
    after the block lines that follow `email.classTimesChanged.after` and
    before `email.classTimesChanged.withdraw`. The reason goes in through
    `simpleEmail`'s `paragraphs`, as every other typed text of this file
    does.
  - `manualMarkEmail` adds one paragraph on every call,
    `email.manualMark.certificate`, straight after
    `email.manualMark.dispute`. Its input does not change.
  - `seatMovedEmail` adds one paragraph on every call,
    `email.seatMoved.materials`, straight after the place line and before
    `email.seatMoved.withdraw`. Its input does not change.
  - No code change for `email.classReceipt.online`: `classReceiptEmail` and
    `seatMovedEmail` keep using the key, and only its text changes.
  - The header comment names
    `docs/designs/scheduled-classes-materials.md` beside Part 2's design.

  `SeatsService.move` and `AttendanceService.manualMark` call the two
  builders with the inputs they pass today, so neither service file changes
  in this phase.
- **Why:** S13 (a mark the learner disputes never counts for the
  certificate, and the email says so); D14 (the moved-seat email says the
  learner now sees the new class's materials); D12 and S42 (the
  changed-times email carries the teacher's reason for a removal).

#### 3.4 `apps/api/src/emails/class-notices.ts` (Create)

- **Change:** One learner email, built with `simpleEmail` and
  `translate(locale, key, vars)` from the `email` area, as the functions in
  `emails/class-sales.ts` are. The header comment says that every address,
  name and class name in it was typed by a person and goes in only through
  `simpleEmail`, and names `docs/designs/scheduled-classes-materials.md`.

  `classDetailsChangedEmail(input: { to: string; locale: Locale;
  learnerUrl: string; enrollmentId: string; className: string; venue: {
  before: string; after: string } | null; instructor: { before: string |
  null; after: string | null } | null; joiningChanged: boolean }):
  MailMessage`.
  - Title: `email.classDetailsChanged.title`.
  - Paragraphs, in this order:
    1. `.changed`.
    2. When `venue` is set: `.venueBefore` with `venue.before`, then
       `.venueAfter` with `venue.after`.
    3. When `instructor` is set: `.instructor` when both names are set;
       `.instructorNow` when only `after` is set; `.instructorNoName` when
       `after` is null, whatever `before` is.
    4. When `joiningChanged`: `.joining`.
  - Button: `.button`, to `classScreen(learnerUrl, enrollmentId)`.

  The input has no field for the joining link or note, so neither can
  reach the email. The class certificate email is not here: Phase 5 creates
  `apps/api/src/emails/class-certificate.ts`.
- **Why:** D6, S11, S14, S35; "Joining details and change emails": one
  email with a paragraph for each of venue, instructor and joining details.
  AGENTS: typed text goes into an email only through `simpleEmail`.

#### 3.5 `apps/api/src/services/class-notices.service.ts` (Create)

- **Change:** `ClassNoticesService(deps)` with one method. It imports
  `Deps`, `recordAudit`, `classDetailsChangedEmail` and the `ProfileActor`
  type, and no other service, so `ClassesService` can build one in its
  constructor.

  `detailsChanged(classId: string, changed: { venue?: { before: string;
  after: string }; instructor?: { before: string | null; after: string |
  null }; joining?: true }, actor: ProfileActor): Promise<number>`. It
  answers the number of seats told.
  1. Read the class row by id through `deps.db`: `profileId`, `name`,
     `status`, `cancelledAt`. Answer 0 and do nothing unless the status is
     `published`, `cancelledAt` is null and `changed` has at least one key.
  2. Recipients: every enrollment of the class whose status is `active`,
     with the user's `email` and `locale`. With none, answer 0: no audit
     row and no email.
  3. One audit row through `recordAudit`: action `class.details_changed`,
     entity type `class`, entity id the class id, `profileId`, actor
     `actor.userId`, metadata `{ fields, seats }`. `fields` lists, in this
     order, those of `'venue'`, `'instructor'`, `'joining'` whose key is
     set; `seats` is the number of recipients. No address, name or link
     goes into the metadata.
  4. Then one `classDetailsChangedEmail` per recipient, through
     `deps.mailer.send`, in `seat.locale ?? 'en'`, with `learnerUrl:
     deps.env.LEARNER_URL`, the class's name as read in step 1, `venue:
     changed.venue ?? null`, `instructor: changed.instructor ?? null` and
     `joiningChanged: changed.joining === true`. The audit row is written
     before the first email, as the changed-times step of
     `ClassesService.update` does. A send that throws is not caught, as
     there: the caller's change is already committed, and the learners
     after the failed one are not told (the specification accepts this in
     "Risks").

  Callers call it after their commit. Nothing is stored per learner. A
  caller passes an instructor's name as `users.name` trimmed, or null when
  that is empty; it never passes `nameOf(...)`, which falls back to the
  email address.
- **Why:** D6, S11, S14, S35, S36; "Joining details and change emails":
  sent after the commit, for a published class that is not cancelled, to
  every active seat; an audit entry records which fields changed and how
  many seats were told.

#### 3.6 `apps/api/src/services/class-checkout.service.ts` (Modify)

- **Change:** The one read of how much of its course a class covers, the
  minimum passed to `classOnSale`, and the two counts on `ClassForSale`.
  - New export `type PlanCoverage = { planned: number; course: number;
    meetsMinimum: boolean }`.
  - New export `planCoverage(tx: Tx, classes: readonly { id: string;
    courseId: string }[]): Promise<Map<string, PlanCoverage>>`, placed
    after `seatsTaken`. `Tx` is the type this file already imports from
    `seat-refunds.service.ts`, so a client or an open transaction can be
    passed.
    1. An empty list answers an empty map and reads nothing.
    2. One read of `s.liveLessons` (never `s.lessons`): `id` and `courseId`
       for the distinct course ids.
    3. One read of `s.classPlanLessons`: `classId`, `lessonId`, `blockId`
       for the class ids.
    4. For each class: `live` is the live lesson ids of its course; `rows`
       is its plan rows. `planned` is the number of rows whose lesson is
       in `live`; `course` is `live.length`; `meetsMinimum` is core's
       `planMeetsMinimum(rows, live)`. Every class passed in has an entry.

    Its doc comment says: the one count of a class's plan against its
    course; the course page, class checkout, the Teach class answer and
    the plan page all use it (S47: both numbers are counted when read).
  - `onSale` gains a fourth parameter, `planMeetsMinimum: boolean`, and
    passes it to `classOnSale` as `planMeetsMinimum`. It stays
    synchronous. Its three callers are `ClassCheckoutService.assertOnSale`
    here, `CatalogService.classesOf` (`catalog.service.ts`) and
    `ClassesService.detail` (`classes.service.ts`).
  - `toClassForSale` gains a third parameter, `coverage: Pick<PlanCoverage,
    'planned' | 'course'>`, and returns `plannedLessons: coverage.planned`
    and `courseLessons: coverage.course` after `seatsLeft`.
  - `ClassCheckoutService`: a new private `coverageOf(row:
    ClassForSaleRow): Promise<PlanCoverage>`, which calls
    `planCoverage(this.deps.db, [row])` and returns the row's entry.
    `assertOnSale(row, coverage)` takes it as a second argument and passes
    `coverage.meetsMinimum` to `onSale`. `view()` and `start()` each call
    `coverageOf(row)` straight after `loadForSale` and before
    `assertOnSale`. `view()` passes the coverage to `toClassForSale`.
    A class below the minimum therefore answers 409 `class_not_on_sale`
    with `details.reason: 'plan_below_minimum'` from both, through the
    existing `notOnSale`.
  - Nothing else in the file changes: the reservation, fulfilment and
    `seatsTaken` are as built, and a seat already sold is not affected
    when its class falls below the minimum (S49).
- **Why:** D19, S44, S47, S49: a published class is off sale while no
  block's set holds a live lesson, and a class shown for sale carries the
  two counts. The read sits beside `seatsTaken`, the other count that
  checkout, the course page and the Teach class answer share.

#### 3.7 `apps/api/src/services/catalog.service.ts` (Modify)

- **Change:** In `classesOf`, straight after the published classes of the
  course are read: `const coverage = await planCoverage(db, rows)`. In the
  loop, read `const c = coverage.get(row.id)`; skip the row when `c` is
  missing; pass `c.meetsMinimum` as the fourth argument of `onSale`; pass
  `c` as the third argument of `toClassForSale`. Add `planCoverage` to the
  import from `./class-checkout.service`. Nothing else changes: the order
  of the classes and `viewerClassSeats` are as built, so a learner's seat
  in a class that is off sale is still listed in `viewerClassSeats`.
- **Why:** D19, S47, S49: the course page lists a class only while it is on
  sale, and shows "Covers {planned} of {course} lessons" from the two
  counts. `onSale` and `toClassForSale` change their parameters in
  `class-checkout.service.ts`, and this is their other caller.

#### 3.8 `apps/api/src/services/class-plan.service.ts` (Create)

- **Change:** The only file under `apps/api/src` that inserts, updates or
  deletes `class_plan_lessons` and `class_files`. `ClassPlanService(deps)`
  holds a `ClassesService` and a `MediaService`, built in its constructor.
  It reads lesson ids and titles from `s.liveLessons`, never from
  `s.lessons`, and names neither `class_joining_details` nor Stripe.

  **Two rules that the later entries of this phase also follow.**
  - Errors. A 409 with details is `new HttpError(409, code, message,
    details)`, as `planBlocks` in `classes.service.ts` builds
    `block_frozen`, because `errors.conflict` takes no details. A 409
    without details is `errors.conflict(code, message)`. A 422 is
    `errors.unprocessable(code, message, details?)`. Teach shows the
    message, so each code below has its exact message.
  - Audit rows. A row written inside a transaction is
    `tx.insert(s.auditLog).values({ actorId, action, entityType: 'class',
    entityId: <class id>, profileId, metadata })`, as `seats.service.ts`
    writes its rows. `recordAudit` writes through `deps.db` and is used
    only after a commit.

  **The shape of every write** (`setLessons`, `addFile`, `updateFile`,
  `removeFile`): `this.classes.load(actor, classId)` first, so a class of
  another profile, or one a writer does not instruct, is 404; then one
  `deps.db.transaction` that locks the class row with `for('update')`,
  reads the row again, runs every check, writes, and inserts its audit row;
  then the answer is `this.get(actor, classId)`. `now` is `deps.now()`,
  read once before the transaction.

  **Open sets (S3, S40).** A block's set is started when `block.startsAt <=
  now`. "Before the class" is started when the class has an enrollment
  whose status is `active`. A started set is what S3 and S40 call an open
  set. Both are read inside the transaction.

  **`get(actor, classId): Promise<ClassPlanView>`.** After `load`, reads
  the class's blocks by position; the live lessons of its course (`id`,
  `title`, `position`) ordered by `position` then `createdAt`; the plan
  rows; the class's files with each asset's `filename` and `sizeBytes`,
  ordered by `position`; and whether an active enrollment exists. It
  fills:
  - `classId`, `courseId`.
  - `sets`: "before the class" first (`blockId`, `startsAt` and `endsAt`
    null), then one per block by `position`, each with `started`, its
    `lessons` in course order and its `files` in position order. A block's
    `position` follows its start, and `ClassDetail.blocks` is in the same
    order, so Teach numbers "Block n" from this answer alone. A block with
    no rows still has its set. A plan row whose lesson is not in the live
    list is left out, so each live lesson is in one set or in
    `unplannedLessons`, never in both.
  - `unplannedLessons`: the live lessons with no plan row, in course
    order.
  - `coverage`: `{ planned, course }` from `planCoverage(deps.db, [row])`
    (`class-checkout.service.ts`).
  - `editable`: false when the class is cancelled, else true.
  - `filesCount`: the number of the class's files. `maxFiles`:
    `MAX_CLASS_FILES`.

  **`setLessons(actor, classId, input: SetPlanLessons):
  Promise<ClassPlanView>`.** `input.lessons` is the whole wanted plan; a
  live lesson left out is wanted in no set. Checks under the lock, in this
  order, all before any write:

  | #   | When                                                                                                                  | Answer                                      | Message                                                                                                                                      |
  | --- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1   | The class's status is `cancelled` or `cancelledAt` is set                                                             | 409 `class_cancelled`                       | This class was cancelled                                                                                                                     |
  | 2   | A `lessonId` is not a live lesson of the class's course                                                               | 422 `lesson_not_in_course`, `{ lessonIds }` | Some of these lessons are not live lessons of this class's course. Check the plan and save again.                                            |
  | 3   | A non-null `blockId` is not a block of this class                                                                     | 404, `errors.notFound('Block')`             | Block not found                                                                                                                              |
  | 4   | A stored row in a started set is wanted in no set, or in a set that is not started (S3)                               | 409 `plan_set_started`, `{ lessonIds }`     | A lesson or a file that learners can already open can move only to another open set. A lesson cannot leave the class. A file can be removed. |
  | 5   | The class's status is `published` and core's `planMeetsMinimum(input.lessons, <live lesson ids>)` is false (D19, S44) | 409 `plan_below_minimum`                    | A published class needs at least one lesson in a block. Keep a lesson in a block, or add one.                                                |

  `lessonIds` in rows 2 and 4 lists every offending lesson, in the order
  of `input.lessons` for row 2 and in course order for row 4. Row 4's
  message is the one message of `plan_set_started`: `updateFile` sends the
  same sentence, so Teach's table of refusals holds one sentence for the
  code. Row 5 is tested on the wanted plan whether or not it differs from
  the stored one, so a published class that is already below the minimum
  can only be saved with a lesson in a block. A row in a started set may
  move to another started set. A row in a set that is not started moves
  freely and may leave the plan. A lesson with no row may be added to any
  set.

  Then the differences only are written: insert the new rows (`createdBy:
  actor.userId`, `createdAt` and `updatedAt` `now`); update `blockId` and
  `updatedAt` of the moved rows; delete the rows wanted in no set. An
  untouched row is not written. A stored row whose lesson is not in the
  live list is left alone. When at least one row was written: audit
  `class.plan_changed` with `{ added, moved, removed }` (three counts). The
  same body sent again writes no row and no audit row. An empty list is
  allowed on a class that is not published.

  **`addFile(actor, classId, input: AddClassFile):
  Promise<ClassPlanView>`.** Before the transaction, after `load`:
  1. `this.media.getProfileAsset(actor.profileId, input.mediaAssetId, {
     ready: true, kind: 'document' })`. Its own answers apply: 404 for an
     asset that is not this profile's, 409 `asset_not_ready`, 400
     `wrong_kind`.
  2. `asset.storageKey` is null, or `deps.storage.head(asset.storageKey)`
     answers null: 409 `asset_not_ready`, "That file has not finished
     uploading" (the code and message `getProfileAsset` uses).
  3. The size from `head` is over `MAX_UPLOAD_BYTES.document`: 422
     `file_too_large`, "That file is larger than 25 MB."
  4. The PDF marker. `StorageProvider.get` has no range read, so: call
     `deps.storage.get(asset.storageKey)`; a null answer is 409
     `asset_not_ready` as in step 2; take `body.getReader()`; read chunks
     until five bytes are held or the stream ends; then `await
     reader.cancel()` in every case, so the rest of the object is not
     downloaded. Unless the five bytes are `%PDF-` (hex 25 50 44 46 2D):
     422 `not_a_pdf`, "That file is not a PDF."

  Under the lock, in this order: row 1 of the table above; `input.blockId`
  is null or a block of the class, else `errors.notFound('Block')`; the
  class already has `MAX_CLASS_FILES` files: 422 `too_many_class_files`
  with `{ max: MAX_CLASS_FILES }`, "A class can have at most 50 files.";
  the asset is already on the class: 409 `file_already_on_class`, "That
  file is already on this class." Then insert the row with `title:
  input.title`, `createdBy: actor.userId` and `position` one more than the
  highest in that set, or 0 for the set's first file. Audit
  `class.file_added` with `{ fileId, mediaAssetId, blockId }`. Any set
  takes a new file, a started one included (S40).

  **`updateFile(actor, classId, fileId, input: UpdateClassFile):
  Promise<ClassPlanView>`.** Under the lock, in this order:
  1. The file is found by `id` and `classId` in one query, else
     `errors.notFound('File')`.
  2. Row 1 of the table above.
  3. When `input.blockId` is present it is null or a block of the class,
     else `errors.notFound('Block')`. The target set is `input.blockId`
     when the key is present, else the file's set.
  4. S40: when the target set differs from the file's set, the file's set
     is started and the target set is not: 409 `plan_set_started` with `{
     fileId }` and the message of row 4 of the table above.
  5. The place. Take the target set's other files in position order.
     `input.position` is the 0-based place among them; a value past the
     end means last. With no `input.position`: the file keeps its place
     when the set does not change, and goes last when it does.
  6. When the title (if sent) equals the stored one, the set does not
     change and the place does not change, nothing is written: no audit
     row.
  7. Otherwise update the row (`title`, `blockId`, `updatedAt`) and number
     the target set, and the set the file left, from 0 in order. The row
     keeps its id. Audit `class.file_changed` with `{ fileId, fields }`,
     where `fields` lists, in this order, those of `'title'`, `'blockId'`,
     `'position'` whose stored value changed.

  A new title or place inside the same set is never refused by step 4.

  **`removeFile(actor, classId, fileId): Promise<ClassPlanView>`.** The
  file is found by `id` and `classId`, else `errors.notFound('File')`. This
  is the one write with no `class_cancelled` check (S4). It deletes the
  `class_files` row and numbers the set it left from 0. The `media_assets`
  row and the stored object stay. Audit `class.file_removed` with `{
  fileId, mediaAssetId, blockId, title }`.

  **Methods for `ClassesService`**, each taking the caller's client or
  open transaction as `tx: Tx` (the type exported by
  `seat-refunds.service.ts`). None calls `load`; the caller has loaded and
  locked the class.
  - `moveBlockRows(tx, classId, blockIds: readonly string[]): Promise<{
    lessons: number; files: number }>`. With no ids it answers zeros and
    reads nothing. It sets `blockId = null` and `updatedAt = deps.now()`
    on the class's plan rows in those blocks. It moves the class's files
    in those blocks to "before the class": they go after that set's last
    file, ordered by their old block's position and then their own, each
    with the next position. It answers how many rows of each kind moved.
    It writes no audit row; the caller does.
  - `meetsMinimum(tx, classId): Promise<boolean>`. Reads the class's
    `courseId`, calls `planCoverage(tx, [{ id, courseId }])` and answers
    its `meetsMinimum`; false when the class is not found.
  - `blocksWithMaterials(tx, blockIds: readonly string[]):
    Promise<Set<string>>`: the ids, among those given, of blocks with at
    least one plan row or one file. An empty list answers an empty set.
  - `counts(tx, classRow: { id: string; courseId: string }): Promise<{
    lessons: number; courseLessons: number; files: number; meetsMinimum:
    boolean }>`: `planned`, `course` and `meetsMinimum` from
    `planCoverage`, and the number of the class's files.
  - `clearLessons(tx, classId): Promise<void>`: deletes the class's plan
    rows. Files stay.

  **One module-level export for the two places a live lesson is deleted.**
  `recordPlannedLessonDeleted(tx: Tx, input: { lessonId: string; title:
  string; actorId: string; via: 'course_edit' | 'change_set' }):
  Promise<number>`. It reads the plan rows of that lesson with each class's
  `profileId` (`s.classPlanLessons` joined to `s.classes`), and inserts one
  audit row per class: action `class.plan_lesson_deleted`, entity type
  `class`, entity id the class id, the class's `profileId`, actor
  `input.actorId`, metadata `{ lessonId, title, blockId, via }`, where
  `blockId` is the set the lesson was in (null for "before the class"). It
  answers the number of rows written and deletes nothing: the database
  removes the plan rows with the lesson.
- **Why:** D1, D2, D10, D19, S3, S4, S8, S40, S42, S44; "The plan and
  class files": one writer of the two tables, every lookup through
  `ClassesService.load`, every write under the class row's lock; the risk
  row "Uploaded bytes are not what the file says".

#### 3.9 `apps/api/src/services/class-joining.service.ts` (Create)

- **Change:** The only file under `apps/api/src` that names
  `s.classJoiningDetails`. `ClassJoiningService(deps)` holds a
  `ClassesService` and a `ClassNoticesService`, built in its constructor.
  The link and the note never go into an email, a log line or an audit
  row. Errors and in-transaction audit rows follow the two rules in
  `class-plan.service.ts`.
  - `get(actor, classId): Promise<JoiningDetailsView | null>`.
    `this.classes.load(actor, classId)` first, so a writer who does not
    instruct the class gets 404. Then `can(actor, 'class.manage') ||
    isAssignedInstructor(actor, classRow)`, else `errors.forbidden()`:
    staff get 403. It answers `{ url, note, updatedAt, updatedByName }`,
    or null when there is no row. `updatedByName` is `nameOf` the user who
    last saved (Teach shows it to the profile's own people), or null when
    `updated_by` is null. It does not test the delivery or the status, so
    an in-person class answers null and a cancelled class answers its row.
  - `set(actor, classId, input: SetJoiningDetails):
    Promise<JoiningDetailsView>`. After `load`, one transaction: lock the
    class row and read it again. Cancelled: 409 `class_cancelled`, "This
    class was cancelled". `delivery !== 'remote'`: 422 `class_not_remote`,
    "Only a remote class has joining details." Read the stored row and
    compare `input.url` with the stored `url`, and `input.note` with the
    stored `note` (a missing or empty note equals null; the schema has
    trimmed both). When neither differs, write nothing: no audit row, no
    email. Otherwise upsert by `classId` (`url`, `note` or null,
    `updatedAt: now`, `updatedBy: actor.userId`) and insert audit
    `class.joining_details_changed` with `{ first: boolean, urlChanged:
    boolean, noteChanged: boolean }`, where `first` is true when no row
    was stored. After the commit, when something was written, call
    `this.notices.detailsChanged(classId, { joining: true }, actor)`. That
    method emails only a published class, so the first save on a published
    class counts as a change and a draft sends nothing. The answer is the
    view as `get` builds it. No method clears or deletes the row (S34).
  - `forLearner(classRow: Pick<ClassRow, 'id' | 'delivery' | 'status' |
    'cancelledAt'>, seatActive: boolean): Promise<{ url: string; note:
    string | null } | null>`. Null unless `seatActive` is true, the class
    is remote, its status is not `cancelled`, `cancelledAt` is null and a
    row exists. Phase 4's class page calls it; it is the only way learner
    code reaches the link.
  - `isSet(tx: Tx, classId: string): Promise<boolean>`: a row exists.
    `ClassesService.detail` calls it.

  A draft class that changes from remote to in person keeps its row.
  Nothing shows it while the class is in person: `forLearner` answers
  null, and `ClassDetail.joiningDetailsSet` is false for a class that is
  not remote.
- **Why:** S10, S11, S34; "Joining details and change emails": one file
  names the table, the link must be `https` (the schema), remote classes
  only, three kinds of reader. "Routes": the read asks `class.read` at the
  route and the service then needs `class.manage` or the assigned
  instructor.

#### 3.10 `apps/api/src/services/classes.service.ts` (Modify)

- **Change:** The three schedule refusals, removal with a reason, the
  refusal to clear a published in-person class's address, the change
  email, the publish minimum, and two new fields on the class answer. The
  private helpers `planBlocks`, `timesChange` and `timesChangedSeats` do
  not change. Errors and in-transaction audit rows follow the two rules in
  `class-plan.service.ts`.

  **How the other services are reached.** The constructor becomes one that
  also builds `this.notices = new ClassNoticesService(deps)`
  (`ClassNoticesService` holds no service, so nothing loops). A
  `ClassPlanService` and a `ClassJoiningService` each hold a
  `ClassesService`, so they are built where they are used, `new
  ClassPlanService(this.deps)` inside the method, as `detail` already
  builds `new AttendanceService(this.deps)`. A transaction is passed to
  them as `tx as unknown as Tx`, as `update` already passes it to
  `seatsTaken`.

  **`update()`, before the transaction.**
  - Straight after the `class_published` check: when `published`,
    `row.delivery === 'in_person'`, `input.venueAddress !== undefined` and
    `input.venueAddress.trim() === ''`, throw 422 `venue_address_missing`,
    "A published in-person class needs a venue address." (S33). A draft
    may clear its address.
  - `venueChanges = published && row.delivery === 'in_person' &&
    input.venueAddress !== undefined && input.venueAddress.trim() !==
    (row.venueAddress ?? '').trim()`. A new map pin (`setVenueLocation`)
    and a new name are not venue changes.
  - `planBlocks` then runs as today, so Part 1's refusals (404 for an
    unknown block, `blocks_invalid`, `block_frozen`, `block_has_attempts`)
    come before the three new ones.

  **`update()`, in the transaction,** straight after the class row lock
  and before the capacity check, when `plan` is not null. `retimed` is the
  blocks of `plan.kept` whose `startsAt` or `endsAt` differs from their
  entry in `plan.before`. The three checks run in this order:

  | #   | When                                                                                                                                                                                                                                    | Answer                              | Message                                                                                                                                                                                                                        |
  | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | 1   | `published`, core's `classEnded(plan.before, now)` is true, and `plan.added` or `retimed` is not empty (S46)                                                                                                                            | 409 `schedule_locked`               | This class has ended. A block can still be removed, but none can be added or given new times.                                                                                                                                  |
  | 2   | A block of `retimed` whose start in `plan.before` is at or before `now`, whose id is in `blocksWithMaterials(tx, <those ids>)`, in a class that has an enrollment with status `active` (S41). The first such block in `plan.kept` order | 409 `block_set_open`, `{ blockId }` | This block has started and learners can open its lessons and files, so its times cannot change. To change them, first move its lessons and files to "Before the class" or to another block that has started, on the plan page. |
  | 3   | `published`, `plan.removed` is not empty and `input.removalReason` is undefined (S42)                                                                                                                                                   | 422 `removal_reason_required`       | Give a reason for removing a block. Every learner with a seat is emailed the reason.                                                                                                                                           |

  Row 1 comes first because once a class has ended every block has
  started: answering `block_set_open` there would send the teacher to move
  lessons for an edit that is refused anyway. The active-seat read and
  `blocksWithMaterials` of row 2 run only when `retimed` holds a block
  that has started. `published` is `row.status === 'published'` as `update`
  computes it today. Each of the three is thrown before the transaction's
  first write, and a refusal thrown later in it (`capacity_below_taken`,
  `class_too_late_for_seat`) rolls it back, so a refused edit changes
  nothing. The capacity check and `timesChangedSeats` follow, as today.

  **`update()`, the writes.**
  - After `tx.update(s.classes)`: when `courseChanges` (a draft only),
    call `clearLessons(tx, row.id)`. Files stay.
  - Where the removed blocks are deleted today, when `plan.removed` is not
    empty: first `const moved = await moveBlockRows(tx, row.id,
    plan.removed)`; then, when `published`, insert one audit row, action
    `class.block_removed`, actor `actor.userId`, metadata `{ reason:
    input.removalReason, blocks, lessonsMoved: moved.lessons, filesMoved:
    moved.files }`, where `blocks` lists each removed block as `{ blockId,
    startsAt, endsAt }` with ISO strings from `plan.before`; then the
    existing `tx.delete(s.classBlocks)`. A draft class moves the rows too,
    needs no reason and writes no `class.block_removed` row. The move
    comes before the delete because `moveBlockRows` counts the rows for
    the audit entry and gives the moved files their places after the last
    file of "before the class". The foreign keys on `block_id` of
    `class_plan_lessons` and `class_files` are `onDelete: 'set null'`
    (`packages/db/src/schema/class-materials.ts`), so a row left in a
    deleted block would still go to "before the class": the key is the
    backstop, not the mechanism.
  - `removalReason` is not a column: it is not added to `fields`. A reason
    sent with an edit that removes no block is ignored. The existing
    `class.updated` row lists `removalReason` among its `fields` when the
    key was sent, since it lists the keys of the input.

  **`update()`, after the commit.**
  - The `class.times_changed` row and the `classTimesChangedEmail` loop
    keep their condition (`change && told.length > 0`). The email gains
    `removedReason`: `input.removalReason` when `published` and
    `plan.removed` is not empty, else null. So a removal from a published
    class emails every active seat the old and new times and the reason,
    and a removal from a class with no active seat emails nobody.
  - Last, after the `class.updated` row and `auditInstructor`: when
    `published && (venueChanges || instructorChanges)`, call
    `this.notices.detailsChanged(row.id, changed, actor)`. `changed.venue`
    is `{ before: (row.venueAddress ?? '').trim(), after:
    input.venueAddress.trim() }`, present only when `venueChanges`.
    `changed.instructor` is `{ before, after }`, present only when
    `instructorChanges`, from the new private `instructorNames(beforeId,
    afterId)`: one `db.query.users.findMany` for the two ids, columns `id`
    and `name`, each name trimmed, or null when empty or missing. One save
    that changes a time and the address sends two emails to each seat
    (S36).

  **`setInstructor()`.** Inside the existing `if (userId !==
  row.instructorUserId)`, after `auditInstructor`: when `row.status ===
  'published'`, call `this.notices.detailsChanged(row.id, { instructor:
  await this.instructorNames(row.instructorUserId, userId) }, actor)`.
  Choosing the current instructor still does nothing.

  **`publish()`.** Add `meetsMinimum(db, row.id)` to the `Promise.all`.
  After the `venue_address_missing` test: when it answered false, push the
  problem `'plan_below_minimum'` (D19, S44). The problems are still
  reported together in `class_not_publishable`. A refused publish answers
  422 `class_not_publishable` with the problem `plan_below_minimum`, as
  the shared definitions have it, not a 409 of its own; 409
  `plan_below_minimum` is the plan save's answer only. The check and the
  status update are not in one transaction: a plan save that lands between
  them can leave a published class below the minimum, and that class is
  then off sale, which is the state S49 describes.

  **`detail()`.** After the row is read: `const counts = await
  planService.counts(db, row)`. Pass `counts.meetsMinimum` as the fourth
  argument of `onSale`, so `notOnSaleReason` can be `plan_below_minimum`.
  Add two fields to the answer, after `seatsWithChangeRight`:
  - `plan: { lessons: counts.lessons, courseLessons: counts.courseLessons,
    files: counts.files }`.
  - `joiningDetailsSet`: `row.delivery === 'remote'` and
    `joiningService.isSet(db, id)`; false for an in-person class without
    the read.

  `blockView`, `summaryOf`, `SUMMARY_RELATIONS` and `list()` do not
  change. Support's class answer is built from `detail()`
  (`AttendanceService`'s Support read spreads it), so it gains the same
  two fields and never the link.

  **No change:** `create()` and `remove()`. Deleting a draft class removes
  its plan rows, files and joining details through the foreign keys' own
  cascades from `classes`.

  The class comment gains: this service reads the plan and joining details
  through `ClassPlanService` and `ClassJoiningService` and never writes
  their tables; the two writes it asks `ClassPlanService` for are
  `moveBlockRows`, when a block is removed, and `clearLessons`, when a
  draft's course changes.
- **Why:** D12, S41, S42, S46 and "A class's end, and changes to its
  blocks" (the three refusals, inside the transaction after the lock, after
  Part 1's own; removal moves the set and records the reason); S33; D6,
  S14, S35, S36 (the change email); D19, S44, S49 (the publish problem and
  the off-sale reason); "Routes" (`ClassDetail` gains plan counts and
  whether joining details are set); "The plan and class files" (a draft's
  course change deletes its plan lessons).

#### 3.11 `apps/api/src/services/courses.service.ts` (Modify)

- **Change:** In `removeLesson`, the second branch only (the comment "A
  live lesson, or a draft the writer added"). Today it is one statement,
  `this.deps.db.delete(s.lessons)`, outside any transaction. It becomes
  one `this.deps.db.transaction`:
  1. When `scope === null` (the row is a live row): `await
     recordPlannedLessonDeleted(tx as unknown as Tx, { lessonId:
     lesson.id, title: lesson.title, actorId: actor.userId, via:
     'course_edit' })`.
  2. `tx.delete(s.lessons).where(eq(s.lessons.id, lesson.id))`.

  With `scope !== null` the row is a draft a writer added; no class can
  plan it, so step 1 is skipped. The first branch (a writer's copy of a
  live lesson is marked removed) does not change: the live lesson is
  deleted at approval, in `change-sets.service.ts`. Import
  `recordPlannedLessonDeleted` from `./class-plan.service` and the type
  `Tx` from `./seat-refunds.service`. `this.edited(course.id, scope)` still
  runs after the transaction. A lesson of a course that is not live is a
  live row too (`scope` is null), so a draft class that plans it gets its
  entry.
- **Why:** D10; "When the course changes": each of the two places a live
  lesson is deleted first reads the classes that plan it and writes one
  `class.plan_lesson_deleted` entry per class, in the transaction that
  deletes it. The database removes the plan rows.

#### 3.12 `apps/api/src/services/change-sets.service.ts` (Modify)

- **Change:** In `approve`, step 8 ("Delete the live rows the writer
  removed"), in the loop over `draft.lessons`. Straight before
  `tx.delete(s.lessons).where(eq(s.lessons.id, d.sourceId))`, inside the
  same `if`: `await recordPlannedLessonDeleted(tx as unknown as ClientTx, {
  lessonId: d.sourceId, title: live.lessons.get(d.sourceId)?.title ??
  d.title, actorId: actor.userId, via: 'change_set' })`. `live` is the map
  `loadContent` returned in step 1, already locked. The actor is the
  person who approves, not the writer. This file has a private type named
  `Tx`, so import the other as `type Tx as ClientTx` from
  `./seat-refunds.service`; import `recordPlannedLessonDeleted` from
  `./class-plan.service`. Nothing else in `approve` changes: the loops
  over artefacts and quizzes, `deleteDrafts` and the after-commit steps
  are as built. `discard` deletes only draft rows and gets no call.
- **Why:** D10; "When the course changes": the approval of a change set is
  the second place a live lesson is deleted. An approval that is refused
  later in the same transaction (`prerequisite_cycle`) rolls the entries
  back with the deletion.

#### 3.13 `apps/api/src/routes/teach-classes.ts` (Modify)

- **Change:** Build `const plan = new ClassPlanService(deps)`, `const
  joining = new ClassJoiningService(deps)` and `const fileId =
  uuidParam('fileId', 'File')`. Add seven routes under `${base}/:id`,
  after the seats routes and before `POST /:id/cancel`. Each starts with
  `enabled, on(<capability>), classId`, then `fileId` where the path has
  it, then `validate('json', schema)` where it has a body, and answers
  `c.json(body, 200)`. Each handler passes `ensureActor(c.get('actor'))`,
  the `id` parameter and, where it has them, the `fileId` parameter and
  `c.req.valid('json')`.

  | #   | Method and path         | Capability     | Body schema               | Call              | Answer body                                   |
  | --- | ----------------------- | -------------- | ------------------------- | ----------------- | --------------------------------------------- |
  | 1   | GET `/plan`             | `class.read`   | none                      | `plan.get`        | `{ plan: ClassPlanView }`                     |
  | 2   | PUT `/plan/lessons`     | `class.manage` | `setPlanLessonsSchema`    | `plan.setLessons` | `{ plan }`                                    |
  | 3   | POST `/files`           | `class.manage` | `addClassFileSchema`      | `plan.addFile`    | `{ plan }`                                    |
  | 4   | PATCH `/files/:fileId`  | `class.manage` | `updateClassFileSchema`   | `plan.updateFile` | `{ plan }`                                    |
  | 5   | DELETE `/files/:fileId` | `class.manage` | none                      | `plan.removeFile` | `{ plan }`                                    |
  | 6   | GET `/joining-details`  | `class.read`   | none                      | `joining.get`     | `{ joining }`: a `JoiningDetailsView` or null |
  | 7   | PUT `/joining-details`  | `class.manage` | `setJoiningDetailsSchema` | `joining.set`     | `{ joining: JoiningDetailsView }`             |

  Route 6 asks `class.read` at the route because `requireProfile` takes
  one capability and a writer who instructs the class lacks
  `class.manage`; the service then lets in `class.manage` or the assigned
  instructor and answers 403 to staff. It answers `{ joining: null }` when
  no row exists. An empty body on route 4, an `http:` link on route 7 and
  a repeated lesson id on route 2 are 400 from the schemas. No route gets
  `recentSignIn`. No capability is added to `permissions.ts`. The existing
  PATCH `/:id` route does not change: `updateClassSchema` carries
  `removalReason` (Phase 2). The header comment gains two sentences: the
  plan, file and joining-details routes are in
  `docs/designs/scheduled-classes-materials.md`; the joining-details read
  asks `class.read` and the service then refuses staff.
- **Why:** "Routes", the Teach table: seven routes, each under
  `/teach/profiles/:profileId/classes/:id` with `requireProfile`. AGENTS:
  every Teach route names a capability and returns `c.json(body, 200)`.
  With `CLASSES` off, `enabled` answers 404 for all seven.

#### 3.14 `apps/api/test/helpers/test-app.ts` (Modify)

- **Change:** One changed fixture and four new ones, each written straight
  to the database, and each exported on the returned object. The tests of
  Phases 4 and 5 use them too.
  - `createClass` gains the option `plan?: boolean`, default true. When it
    is true, the class has at least one block and the course has a live
    lesson, it inserts one `class_plan_lessons` row: the course's first
    live lesson (lowest `position`) in the class's first block,
    `createdBy` the profile's `ownerUserId`. So every fixture class with a
    block meets the minimum of D19, and the existing suites, which buy
    seats in such classes, are expected to need no edit for it. With
    `plan: false` no row is inserted. The doc comment says so.
  - `createDocumentMedia(profileId: string, options?: { bytes?:
    Uint8Array; status?: 'pending' | 'ready'; filename?: string }):
    Promise<string>`. With a counter `n`, as `createVideoMedia` has: the
    key is `document/fixture/<n>.pdf`; the bytes are `options.bytes`, or
    the ASCII bytes of `%PDF-1.4` followed by a line feed; it calls
    `storage.put(key, bytes, 'application/pdf')` and inserts a
    `media_assets` row with `profileId`, `kind: 'document'`, `provider:
    'local'`, `status: options.status ?? 'ready'`, `storageKey: key`,
    `filename: options.filename ?? 'fixture-<n>.pdf'`, `mimeType:
    'application/pdf'` and `sizeBytes: bytes.byteLength`. It answers the
    media id.
  - `planLessons(classId: string, rows: { lessonId: string; blockId:
    string | null }[]): Promise<void>`: inserts `class_plan_lessons` rows,
    `createdBy` the owner of the class's profile. A lesson that already
    has a row in the class, the default row of `createClass` included,
    gets the given `blockId` instead (`onConflictDoUpdate` on the primary
    key `(class_id, lesson_id)`, setting `blockId` and `updatedAt`). A
    lesson that is not listed keeps its row. An empty `rows` list writes
    nothing and returns. So a fixture that needs a lesson left out of the
    plan makes its class with `plan: false`. The doc comment says so.
  - `classFile(classId: string, blockId: string | null, mediaAssetId:
    string, title = 'Fixture file'): Promise<string>`: inserts a
    `class_files` row with the next `position` in its set (0 for the
    first), `createdBy` as above, and answers its id.
  - `joiningDetails(classId: string, url: string, note: string | null =
    null): Promise<void>`: inserts a `class_joining_details` row,
    `updatedAt` the test clock, `updatedBy` the owner of the class's
    profile.
- **Why:** The file tests need a ready PDF with real bytes in the test
  storage; the plan, schedule and joining tests need rows in a known state
  without going through the routes under test; and D19 would otherwise
  take every fixture class off sale.

#### 3.15 `apps/api/test/role-routes.test.ts` (Modify)

- **Change:** One row per new route in `ROUTES`. Rows 1 to 6 go after the
  seat refund row and before `POST classes/:id/cancel`; row 7 goes
  straight after the cancel row and before `DELETE invitations/:id`, so
  it runs while the course and the class still exist.

  | #   | Row                                | Capability     | Body                                                                     | What an allowed actor gets                             |
  | --- | ---------------------------------- | -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------ |
  | 1   | `GET classes/:id/plan`             | `class.read`   | none                                                                     | 200                                                    |
  | 2   | `PUT classes/:id/plan/lessons`     | `class.manage` | `{ lessons: [{ lessonId: f.lessonA, blockId: f.blockId }] }`             | 200; it equals the fixture's plan, so nothing moves    |
  | 3   | `POST classes/:id/files`           | `class.manage` | `{ mediaAssetId: f.documentMediaId, blockId: null, title: 'Worksheet' }` | 200                                                    |
  | 4   | `PATCH classes/:id/files/:fileId`  | `class.manage` | `{ title: 'Renamed by the table' }`                                      | 200                                                    |
  | 5   | `GET classes/:id/joining-details`  | `joining`      | none                                                                     | 200 with `{ joining: null }`                           |
  | 6   | `PUT classes/:id/joining-details`  | `class.manage` | `{ url: 'https://example.com/room' }`                                    | 422 `class_not_remote`: the fixture class is in person |
  | 7   | `DELETE classes/:id/files/:fileId` | `class.manage` | none                                                                     | 200, on the class the cancel row has cancelled (S4)    |
  - `Route['capability']` gains the marker `'joining'`, and `allowed()`
    its rule: `can(actor, 'class.read') && (can(actor, 'class.manage') ||
    actor.role === 'writer')`. The fixture's class is taught by a writer,
    so here "the assigned instructor" is "a writer". The header comment
    documents the marker beside `roster`.
  - `Fixture` gains `documentMediaId` and `fileId`. In `fixture()`:
    `documentMediaId = await t.createDocumentMedia(profileId)`; a second
    `t.createDocumentMedia(profileId)` is put on the class with `fileId =
    await t.classFile(classes.classId, null, <that id>)`, so row 3 does not
    meet `file_already_on_class`. The fixture class comes from
    `t.createClass` with its default plan, which is `lessonA` in the
    block, the body of row 2.
  - The written-out lists. `CLASS_MANAGE_ROUTES` gains rows 2, 3, 4, 6 and
    7. A new list `JOINING_READ = ['GET classes/:id/joining-details']` is
    added to the staff case's refusals only. The owner, manager and writer
    cases gain nothing but what `CLASS_MANAGE_ROUTES` adds to the writer's
    refusals.
  - In "lets only the assigned instructor run a class, and hides it from a
    writer who is not", `GET plan` and `GET joining-details` join the
    routes that are 404 for the writer.
  - The 401 case, the stranger's 404 case and the two cases for a profile
    awaiting approval cover the new rows through `ROUTES` and need no
    edit.
- **Why:** AGENTS: a new Teach route needs a row here; the first case of
  the file fails for a route without one. "Routes": the joining-details
  read gets its own marker because staff hold `class.read` and are
  refused.

#### 3.16 `apps/api/test/class-materials-guards.test.ts` (Create)

- **Change:** A source guard over every file under `apps/api/src`, built
  as `class-guards.test.ts` is: `sourceFiles` walks the directory,
  comments are stripped before matching, and `violations(source, file)`
  answers the names of the rules a file breaks. `class-guards.test.ts` is
  not edited. This phase creates the file with two rules; Phases 4 and 5
  each add rules to it in their own entries, so `violations` is written as
  a list of rules to which a rule can be added.

  | Rule name       | A file fails when                                                                                          | Allowed file                        |
  | --------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------- |
  | `plan write`    | it calls `.insert(`, `.update(` or `.delete(` on `classPlanLessons` or `classFiles` (with or without `s.`) | `services/class-plan.service.ts`    |
  | `joining table` | it holds the identifier `classJoiningDetails` anywhere                                                     | `services/class-joining.service.ts` |

  Cases:
  - No file under `apps/api/src` breaks either rule. The failure message
    lists each file with the rules it breaks.
  - `services/class-plan.service.ts` does contain an insert into
    `classPlanLessons` and one into `classFiles`, and
    `services/class-joining.service.ts` does name `classJoiningDetails`,
    so a moved or renamed file cannot make the first case pass for the
    wrong reason.
  - "fires on each rule": `violations` is given one offending line per
    rule, as a string with a file name that is not the allowed one
    (`tx.update(s.classPlanLessons)`, `db.delete(classFiles)`,
    `db.query.classJoiningDetails.findFirst()`), and answers that rule;
    the same line with the allowed file's name answers none.
  - A line that only reads (`tx.select().from(s.classPlanLessons)`)
    breaks no rule, since `class-checkout.service.ts` reads the plan
    table for the coverage counts.

  The fixtures are strings and the repository's own source; no helper and
  no database is used. The identifier is the whole of the `joining table`
  rule because Phase 1 defines no relation from `classes` to
  `classJoiningDetails` (`packages/db/src/schema/relations.ts`), so no
  `with:` key loads the table under another name. The relation keys
  `planLessons` and `files` on `classes` and `classBlocks` only read, and
  the `plan write` rule does not match them.
- **Why:** "The plan and class files": `ClassPlanService` is the only
  writer of the two tables and the guard test holds it to that. "Joining
  details and change emails": one file names `class_joining_details`.

#### 3.17 `apps/api/test/class-plan.test.ts` (Create)

- **Change:** The plan, through the Teach routes.

  **Fixture, shared by this file and by `class-files.test.ts`,
  `class-joining.test.ts` and `class-schedule.test.ts`** (each file builds
  its own copy in `beforeAll`): `createTestApp()`;
  `t.createProfile('owner@example.com')`; `t.createCourse(profileId, {
  status: 'live' })`, whose answer gives `courseId`, `lessonA` and
  `lessonB`; `t.addMember(profileId, 'writer@example.com', 'writer')`;
  Teach tokens from `t.signIn(email, 'teach')`. Every case makes its own
  class with `t.createClass(profileId, courseId, { plan: false, ... })`
  and blocks given as offsets from the test clock: a block with a negative
  `startMs` has started. Plan rows and files that a case starts from are
  written with `t.planLessons` and `t.classFile`
  (`apps/api/test/helpers/test-app.ts`). A seat is `t.enrolInClass(email,
  classId)`. A cancelled class is made as `classes.test.ts` makes one, by
  updating the row to `status: 'cancelled'` with a `cancelledAt`. Audit
  rows are read with a local `audits(action, classId)` over
  `t.db.query.auditLog`, as `classes.test.ts` has.

  Cases:
  - An empty plan on a draft with two blocks: three sets, "before the
    class" first; no lessons in any; `unplannedLessons` is the two lessons
    in course order; `coverage` is `{ planned: 0, course: 2 }`; `editable`
    true; `filesCount` 0; `maxFiles` 50.
  - A save assigns `lessonA` to a block and `lessonB` to "before the
    class"; the view shows each in its set and `coverage.planned` 2. The
    same body again writes nothing: the rows keep their `updatedAt` after
    `t.advanceClock(60_000)`, and there is still one `class.plan_changed`
    row.
  - On a draft, a body that moves one lesson and leaves the other out
    writes only those two rows and one `class.plan_changed` row with `{
    added: 0, moved: 1, removed: 1 }`.
  - Refused with 422 `lesson_not_in_course` and the offending ids: a
    lesson of a second course; a writer's draft lesson. The draft lesson
    is made by `POST courses/:id/lessons` as `writer@example.com` on the
    live course, then read from `lessons` by its title with a
    `changeSetId` that is not null.
  - Refused: a block of another class (404); a lesson id listed twice
    (400); a cancelled class (409 `class_cancelled`).
  - S3, a started block: a lesson in it cannot be moved to a block that
    has not started, nor left out of the body (409 `plan_set_started` with
    `lessonIds`), and no row changes.
  - S3, "before the class" with an active seat: the same two refusals.
  - A lesson in a started set moves to another started set: from one
    started block to another, and to and from "before the class" when a
    seat is active. With no active seat, a move from a started block to
    "before the class" is 409 `plan_set_started`.
  - A lesson in a block that has not started, or in "before the class"
    with no active seat, moves to any set and can be left out.
  - A lesson with no row can be added to any set, a started one included.
  - `started` on each set matches the cases above; a cancelled class has
    `editable: false`.
  - The minimum on a draft: any plan saves, the empty list included.
  - The minimum on a published class (`status: 'published'`, two future
    blocks, `lessonA` in a block): a body that moves `lessonA` to "before
    the class" is 409 `plan_below_minimum` and writes nothing; a body that
    keeps it in a block and adds `lessonB` to "before the class" is 200.
  - A published class with no plan rows: a body with both lessons in
    "before the class" is 409 `plan_below_minimum`; an empty list is 409;
    a body with one lesson in a block is 200.
  - Coverage follows the course: after the owner adds a lesson with `POST
    courses/:id/lessons` (it is live at once for an owner), `GET plan`
    shows `coverage.course` one higher and the lesson in
    `unplannedLessons`; `GET classes/:id` shows `plan.courseLessons` one
    higher and `plan.lessons` unchanged.
  - A draft whose `courseId` is changed by `PATCH classes/:id` to a second
    course of the profile has no plan rows afterwards and keeps its file.
  - A writer reads the plan of a class they instruct (200), gets 404 for
    a class they do not, and 403 on `PUT plan/lessons`.
  - With `CLASSES` off: the case builds a second app with
    `createTestApp({ CLASSES: 'false' })`, as the last case of
    `classes-setting.test.ts` builds one, makes a profile, a course and a
    class in it, calls the seven routes as the owner, expects 404 from
    each, and closes it.
- **Why:** D1, D2, D8, D19, S3, S44, S47; "The plan and class files". The
  last case checks that nothing of this phase is served while `CLASSES`
  is off.

#### 3.18 `apps/api/test/class-files.test.ts` (Create)

- **Change:** The Teach writes of class files, with the fixture of
  `class-plan.test.ts`. A PDF asset is `t.createDocumentMedia(profileId)`.
  The learner download is Phase 4's `class-file-download.test.ts`. Cases:
  - Adding a ready PDF of the profile puts it in its set with `position`
    0; a second one in the same set gets 1. The view's file carries the
    asset's `filename` and `sizeBytes`.
  - Refused, another profile's asset (404): the asset is made with
    `t.createDocumentMedia` on a second profile, on which
    `owner@example.com` is also a writer (`t.addMember`).
  - Refused, by the asset: a video from `t.createVideoMedia` (400
    `wrong_kind`); `createDocumentMedia(profileId, { status: 'pending' })`
    (409 `asset_not_ready`); a ready asset whose object the case deletes
    from `t.storage.objects` (409 `asset_not_ready`).
  - Refused, by the bytes: `{ bytes: new TextEncoder().encode('hello') }`
    and a three-byte object `%PD` (422 `not_a_pdf` for both); a size one
    byte over `MAX_UPLOAD_BYTES.document`, given by `vi.spyOn(t.storage,
    'head')` for that one call (422 `file_too_large`).
  - Refused, by the class: the same asset twice (409
    `file_already_on_class`); a 51st file, on a class given 50 files by 50
    calls of `t.createDocumentMedia` and `t.classFile` (422
    `too_many_class_files` with `{ max: 50 }`); a cancelled class (409
    `class_cancelled`).
  - A file can be added to a started block's set (S40).
  - `PATCH` with a title, a new set or a new position keeps the file's id;
    after a move both sets are numbered from 0 with no gap.
  - A position past the end of the set puts the file last. A new set with
    no position puts it last.
  - `PATCH` with the title the file already has writes no
    `class.file_changed` row.
  - S40: a file in a started block, or in "before the class" with an
    active seat, cannot be moved to a set that is not started (409
    `plan_set_started` with `fileId`). It can be moved to another started
    set, and its title and position can change.
  - A file in a block that has not started moves to any set.
  - An empty `PATCH` body is 400.
  - A file id of another class is 404 on `PATCH` and on `DELETE`.
  - `DELETE` is allowed on a cancelled class, writes `class.file_removed`
    with `{ fileId, mediaAssetId, blockId, title }`, numbers the set it
    left from 0, and leaves the `media_assets` row and the object in
    `t.storage.objects` (S4).
  - Each write has its audit row (`class.file_added`,
    `class.file_changed` with the changed `fields`,
    `class.file_removed`); `filesCount` on the view and `plan.files` on
    `GET classes/:id` follow.
- **Why:** S4, S8, S40; the risk row "Uploaded bytes are not what the
  file says"; the limit of 50 files per class.

#### 3.19 `apps/api/test/class-joining.test.ts` (Create)

- **Change:** Joining details, with the fixture of `class-plan.test.ts`
  and these additions: the profile is made with `{ payable: true }` and
  opted in with `t.optIn(profileId)`, as `class-checkout.test.ts` does, and
  this file's classes keep `t.createClass`'s default plan (no `plan:
  false`), so a published one with a future block is on sale and the
  course page lists it; a corporate profile with a manager
  (`t.createProfile(email, { type: 'corporate' })`, `t.addMember(...,
  'manager')`); staff from `t.grantRole('root@example.com',
  'super_admin')`; a Support agent from `t.grantRole('agent@example.com',
  'support_agent')`. Remote classes are `t.createClass(..., { delivery:
  'remote', instructorUserId: <the writer> })`. Seats are
  `t.enrolInClass`; one learner's `users.locale` is set to `zh` in the
  database. The link used is a string no other fixture holds, such as
  `https://meet.example.com/room-7Q`. Cases:
  - A read before any save answers `{ joining: null }`. A save answers the
    view with `url`, `note`, `updatedAt` and `updatedByName`; a read then
    answers the same.
  - Refused: an `http:` link (400); a missing `url` (400); an in-person
    class (422 `class_not_remote`); a cancelled class (409
    `class_cancelled`).
  - Readers: the owner, the manager of the corporate profile's class and
    the assigned instructor (a writer) get 200; staff get 403; a writer
    who does not instruct the class gets 404. A writer gets 403 on `PUT`.
  - The first save on a published class emails every active seat. Each
    mail holds `email.classDetailsChanged.joining` in that learner's
    language and a button to the class page. One `class.details_changed`
    row has `{ fields: ['joining'], seats: <the count> }`, and one
    `class.joining_details_changed` row has `{ first: true, urlChanged:
    true, noteChanged: <whether a note was sent> }`.
  - A save on a draft emails nobody and writes no `class.details_changed`
    row. A published class with no active seat: the same.
  - The same values again write nothing: no audit row, no email. A changed
    note alone emails again, with `{ first: false, urlChanged: false,
    noteChanged: true }`.
  - The link string is in no mail's `html` or `text` and in no `audit_log`
    row's metadata. With details saved, it is in none of these answers'
    text: `GET /api/support/classes?q=`, `GET /api/support/classes/:id`,
    `GET /api/support/classes/:id/blocks/:blockId`, `GET
    /api/support/audit-log`, `GET /api/catalog/courses/:slug`, `GET
    /api/checkout/classes/:classId`, and `GET
    /api/teach/.../classes/:id`, which carries `joiningDetailsSet: true`.
  - `forLearner`, called on `new ClassJoiningService(t.deps)` with the
    class row: null for `seatActive: false`, for an in-person class, for a
    cancelled class and for a class with no row; else `{ url, note }`.
  - A draft that changes from remote to in person keeps its row; its
    detail says `joiningDetailsSet: false`; changed back to remote, a
    read answers the same details.
  - A remote class with no details publishes; its detail says
    `joiningDetailsSet: false` (S10).
- **Why:** S10, S11, S34; "Joining details and change emails"; the
  security requirement that tests ask as staff, as Support and through
  the catalog and expect no link, and search the audit entries and emails
  for it.

#### 3.20 `apps/api/test/class-schedule.test.ts` (Create)

- **Change:** The three schedule refusals and the removal of a block,
  through `PATCH classes/:id`, with the fixture of `class-plan.test.ts`.
  The file has a local `asInput(block)` that turns a block row into the
  route's `{ id, date, startTime, endTime }` with core's `instantToZoned`
  and `CLASS_TIME_ZONE`, and a local `blocksOf(classId)`, both as
  `class-checkout.test.ts` has. Attendance rows are written straight to
  `attendance_events`, as `withEvent` in `classes.test.ts` writes them.
  Classes are published unless a case says draft. Cases:

  **S41, `block_set_open`.** The class has a started block (one hour ago
  to one hour from now) and a block tomorrow.
  - With `lessonA` planned in the started block and an active seat,
    moving that block by one hour is 409 `block_set_open` with its
    `blockId`; the blocks are unchanged and no mail is sent.
  - The same with a file in the block and no lesson.
  - The same edit is 200 when the block has neither; when the class has
    no active seat; and for the block tomorrow, which holds `lessonB`.
  - With `lessonB` in tomorrow's block, the teacher moves `lessonA` to
    "before the class" by `PUT plan/lessons`; the started block can then
    be moved.

  **S46, `schedule_locked`.** The class has two blocks, both ended.
  - Adding a block is 409 `schedule_locked`. Giving a block new times is
    409 `schedule_locked`.
  - When the re-dated block also holds a lesson and the class has an
    active seat, the answer is still `schedule_locked`, not
    `block_set_open`.
  - Removing one of the two blocks with a reason is 200.
  - While the last block is still running (one block ended, one started
    and not ended), adding a block is 200.
  - A draft with the same two ended blocks accepts a new block.
  - A block with a check-in, re-dated after the end, is 409
    `block_frozen`: Part 1's refusal comes first.

  **S42, removal.** The class has two future blocks, `lessonA` in the
  first, `lessonB` and a file in the second, a file already in "before the
  class", and two seats, one with `users.locale` `zh`.
  - `PATCH` with the first block only and no `removalReason` is 422
    `removal_reason_required`; the blocks, plan rows and files are
    unchanged and no mail is sent.
  - With `removalReason: 'The venue was closed that day'` it is 200. The
    second block is gone. `lessonB`'s plan row and the file have `blockId`
    null, and the file is last in "before the class". `GET plan` shows
    them there with `started: true`.
  - One `class.block_removed` row: `{ reason, blocks: [{ blockId,
    startsAt, endsAt }], lessonsMoved: 1, filesMoved: 1 }`. The
    `class.times_changed` row is written as today.
  - Each seat holder gets one mail with the changed-times subject. Its
    text holds `email.classTimesChanged.removedReason` with the reason, in
    that learner's language, after the new times.
  - A reason holding `<script>` is escaped in the mail's `html`.
  - A class with no active seat: the removal is 200, the
    `class.block_removed` row is written, and no mail is sent.
  - A draft: the same removal with no reason is 200, the rows move, no
    `class.block_removed` row is written and no mail is sent.
  - `removalReason` sent with an edit that only moves a block: 200, no
    `class.block_removed` row, and the changed-times mail has no reason
    line.
  - A reason of spaces only, and one of 501 characters, are 400.
  - Part 1's refusals come first: removing a block that has a check-in,
    with no reason, is 409 `block_frozen`; removing one with only a
    refused attempt is 409 `block_has_attempts`.
- **Why:** D12, S41, S42, S46; "A class's end, and changes to its blocks":
  the order of the refusals, that a refused edit writes nothing, and that
  a removed block's set moves to "before the class" and is open at once.

#### 3.21 `apps/api/test/class-plan-course.test.ts` (Create)

- **Change:** The audit entry per class when a planned lesson is deleted,
  through the two Teach paths. Fixture: `createTestApp()`; a profile from
  `t.createProfile('owner@example.com')`; a live course from
  `t.createCourse(profileId, { status: 'live' })`; a writer from
  `t.addMember`; Teach tokens from `t.signIn`. Classes come from
  `t.createClass(..., { plan: false })` and plan rows from
  `t.planLessons`. The owner deletes with `DELETE lessons/:id`; the writer
  removes with the same route, which opens a change set on a live course;
  the owner approves with `POST courses/:id/change-set/approve` and
  discards with `POST courses/:id/change-set/discard`. Each case uses its
  own course, so one case's deletion does not reach another. Cases:
  - The owner deletes a live lesson that class 1 plans in a block and
    class 2 plans in "before the class", and that class 3 does not plan.
    Two `class.plan_lesson_deleted` rows are written, one with each
    class's id as `entityId`, the profile's id, the owner as actor and
    metadata `{ lessonId, title, blockId, via: 'course_edit' }`, with
    `blockId` the block for class 1 and null for class 2. Class 3 has no
    row. The plan rows of the lesson are gone.
  - `GET classes/:id` for class 1 then shows `plan.lessons` and
    `plan.courseLessons` each one lower.
  - A lesson no class plans: its deletion writes no such row.
  - A writer removes a planned live lesson: no `class.plan_lesson_deleted`
    row yet, and the plan row is still there. The owner approves: one row
    per class that plans it, with the owner as actor and `via:
    'change_set'`; the plan rows are gone.
  - The owner discards a change set that removed a planned lesson: no row
    is written and the plan row stays.
  - A writer adds a lesson in a change set and removes it again: no row.
  - A draft class on a course that is not live plans a lesson; the owner
    deletes the lesson; the class gets its row.
- **Why:** D10; "When the course changes"; CUJ 10: the audit log has an
  entry for the class.

#### 3.22 `apps/api/test/class-checkout.test.ts` (Modify)

- **Change:** New cases for the coverage counts and the off-sale reason.
  The file's `beforeAll` also keeps `lessonA` and `lessonB` from the
  answer of the `t.createCourse` call it already makes. The file's own
  `newClass` passes its options to `t.createClass`, so `newClass({ plan:
  false })` gives a published class with no plan rows. The existing cases
  are expected to need no edit: their classes come from `newClass`, which
  now plans `lessonA` in the first block.

  In "when a class is on sale":
  - `GET /api/checkout/classes/:classId` answers `class.plannedLessons: 1`
    and `class.courseLessons: 2` for a class from `newClass()`. After
    `t.planLessons(classId, [{ lessonId: lessonB, blockId: null }])` it
    answers 2 and 2.
  - `GET /api/catalog/courses/:slug` lists the class with the same two
    counts.
  - A class with no plan rows is not in the course page's `classes`; the
    checkout view and `POST /api/checkout/classes/:classId` both answer
    409 `class_not_on_sale` with `details.reason: 'plan_below_minimum'`.
  - The same for a class whose two lessons are both in "before the
    class", and for a class with a file in its block and no lesson.
  - After `t.planLessons` puts a lesson in the block, the class is listed
    and a seat can be bought with `t.buySeat`.

  In "the Teach class page and edits once seats are sold":
  - `GET classes/:id` says `notOnSaleReason: 'plan_below_minimum'` for a
    published class with no plan rows, and null once a lesson is in a
    block.
  - A class with two future blocks, `lessonA` in the second and a sold
    seat: removing the second block with a reason is 200, the answer says
    `notOnSaleReason: 'plan_below_minimum'`, and the seat is still listed
    by `GET /api/me/classes` for its learner (S49).
  - On a course of its own (a second `t.createCourse(profileId, {
    status: 'live', priceCents: 50000 })`, so the file's course keeps its
    lessons): the owner deletes, with `DELETE lessons/:id`, the one lesson
    a class plans in a block; the class is then off sale with the same
    reason.
- **Why:** D19, S44, S47, S49: a class is sold only while a block's set
  holds a live lesson; "before the class" alone and a file do not count; a
  buyer is shown the two counts; seats already sold are not affected.

#### 3.23 `apps/api/test/classes.test.ts` (Modify)

- **Change:** Two existing cases are edited and new cases are added. The
  file's `beforeAll` also keeps `liveLessonA` from the answer of
  `t.createCourse(profileId, { status: 'live' })`. Seats are
  `t.enrolInClass`.

  Edited, in "publishing":
  - "reports every failed check together": the expected problems of the
    class with no blocks gain `'plan_below_minimum'`. The class with one
    ended block comes from `t.createClass`, which plans a lesson in its
    block, so its expected `['block_ended']` stays.
  - "publishes a class once; publishing again answers it unchanged": the
    class is made through the route and has no plan, so before the first
    publish the case calls `t.planLessons(c.id, [{ lessonId: liveLessonA,
    blockId: c.blocks[0].id }])`.

  New, in "publishing":
  - A draft with a block and no plan rows is 422 `class_not_publishable`
    with problems `['plan_below_minimum']`. The same with its lessons only
    in "before the class", and with a file in a block and no lesson. With
    a lesson in a block it publishes.

  New, in "creating and editing":
  - A class made through the route has `plan: { lessons: 0,
    courseLessons: <the live course's lessons, counted by the case>,
    files: 0 }` and `joiningDetailsSet: false`.
  - Clearing the address of a published in-person class (`venueAddress:
    ''`) is 422 `venue_address_missing` and changes nothing; a draft may
    clear it.
  - Changing the address of a published in-person class with two seats
    sends each seat holder one mail with
    `email.classDetailsChanged.venueBefore` (the old address) and
    `.venueAfter` (the new one), and writes one `class.details_changed`
    row with `{ fields: ['venue'], seats: 2 }`.
  - Nothing is sent, and no `class.details_changed` row is written, for:
    the same address sent again; a new name alone; a new map pin (`PUT
    venue-location`); an address edit on a draft; an address edit on a
    published class with no seat.
  - One `PATCH` that changes a block's time and the address sends each
    seat holder two mails, the changed-times one and the details one
    (S36).

  New, in "the instructor":
  - On a draft a reassignment emails nobody.
  - On a published class with a seat, a reassignment by `PUT instructor`,
    and one by `PATCH` with `instructorUserId`, each send the seat holder
    `email.classDetailsChanged.instructor` with both names and write
    `class.details_changed` with `{ fields: ['instructor'], seats: 1 }`.
    The two instructors are members made with `t.ensureUser(email, name)`
    and `t.addMember`.
  - When the new instructor has no name the mail holds
    `.instructorNoName` and not that person's email address. When only
    the old one has no name it holds `.instructorNow`.
  - `PUT instructor` with the current instructor sends nothing.

  New, in "deleting":
  - A draft with plan rows (`t.planLessons`), a file (`t.classFile`) and
    joining details (`t.joiningDetails`) is deleted, and its
    `class_plan_lessons`, `class_files` and `class_joining_details` rows
    are gone.
- **Why:** D19 and S44 (the publish problem); S33; D6, S14, S35, S36 (the
  change email for a venue or an instructor); "Routes" (the two new fields
  of `ClassDetail`); the data model's rule that the three tables' rows go
  with their class.

#### 3.24 `apps/api/test/emails.test.ts` (Modify)

- **Change:** New cases, each run for `en` and `zh` with `it.each` as the
  sign-in case is. Each builds the mail by calling the function with
  literal inputs and compares with `translate(locale, key, vars)`; no
  database is used. The class certificate email is tested in Phase 5's
  `apps/api/test/class-certificates.test.ts`, not here.
  - `classDetailsChangedEmail`: the title and `.changed` are always there;
    the two venue paragraphs appear only with `venue`; the joining
    sentence only with `joiningChanged`; with all three inputs the
    paragraphs come in the order venue, instructor, joining.
  - Its instructor paragraph: `.instructor` with both names,
    `.instructorNow` with only the new one, `.instructorNoName` with no
    new name.
  - An address, an instructor's name and a class name holding `<script>`
    are escaped in `html`.
  - The only link in `text` is the class page,
    `http://learner.test/class/<enrollmentId>`.
  - `classTimesChangedEmail` with `removedReason: null` has no reason
    line; with a reason it has `email.classTimesChanged.removedReason`
    after the new times and before `.withdraw`; a reason holding
    `<script>` is escaped in `html`.
  - `manualMarkEmail` holds `email.manualMark.certificate` after
    `.dispute`.
  - `seatMovedEmail` holds `email.seatMoved.materials` before
    `.withdraw`.
  - `classReceiptEmail` and `seatMovedEmail` for a remote class hold the
    reworded `email.classReceipt.online`.
- **Why:** S11, S13, S35, D12, D14; AGENTS: typed text is escaped by
  `simpleEmail`.

#### 3.25 `apps/api/test/attendance-corrections.test.ts` (Modify)

- **Change:** In "emails the learner in their language with the date the
  dispute window ends", add one expectation: the mail's text holds
  `translate(<that learner's locale>, 'email.manualMark.certificate')`.
  No other case changes.
- **Why:** S13: the manual-mark email says that a mark the learner
  disputes never counts for the certificate. This checks the sentence in
  the mail `AttendanceService.manualMark` sends, not only in the builder.

#### 3.26 `apps/api/test/seats.test.ts` (Modify)

- **Change:** In "moving a learner", in the case that checks the moved
  learner's mail by its subject, add one expectation: that mail's text
  holds `translate('en', 'email.seatMoved.materials')`. No other case
  changes; the file's classes come from the selling helpers, which use
  `t.createClass`, so they keep a lesson in their first block and stay on
  sale.
- **Why:** D14: the moved-seat email says the learner now sees the new
  class's materials. This checks the sentence in the mail
  `SeatsService.move` sends.

#### 3.27 `apps/api/test/support-classes.test.ts` (Modify)

- **Change:** In "reads the class with its profile and blocks", add: the
  answer has `plan` with its three counts; and for a remote class of the
  same profile, made with `t.createClass(..., { delivery: 'remote' })` and
  given details by `t.joiningDetails(classId,
  'https://meet.example.com/room-7Q')`, `GET /api/support/classes/:id`
  answers `joiningDetailsSet: true` and the response text does not hold
  that link. The case "has no write route under /support/classes but
  Elevate's cancellation and review" must pass unedited: this phase adds
  no Support route.
- **Why:** S18: Support's screens do not change, and its class answer is
  the Teach one, so it gains the two fields. "Joining details and change
  emails": Support's views never carry the link.

#### 3.28 `apps/api/test/staff-acting.test.ts` (Modify)

- **Change:** One new case, "reads a class's plan and is refused its
  joining details and every plan write", for staff acting in the file's
  profile. Fixture: a class from `t.createClass(profileId,
  fixture.courseId, { delivery: 'remote' })`, a file from
  `t.createDocumentMedia` and `t.classFile`, details from
  `t.joiningDetails`. With the file's `staff` token:
  - `GET classes/:id/plan` is 200.
  - `GET classes/:id/joining-details` is 403.
  - `PUT plan/lessons`, `POST files`, `PATCH files/:fileId`, `DELETE
    files/:fileId` and `PUT joining-details` are 403.
  - No `staff.*` audit row is written for any of the seven calls, and the
    plan rows, the file and the joining row are unchanged.
- **Why:** "Routes": staff hold `class.read`, so they read the plan; the
  joining-details read answers 403 to staff; staff lack `class.manage`.
  The file's existing rule is that a read and a refusal record nothing.

#### 3.29 `apps/api/test/seed-classes.test.ts` (Modify)

- **Change:** The demo seed now plans its class (Phase 1's entry for
  `packages/db/src/seed/index.ts`): block n holds the course's nth live
  lesson. One new case and two added expectations. The file gains two
  local helpers: `planRows(classId)`, which reads the class's
  `class_plan_lessons` rows through `t.db`, and `liveLessonIds(courseId)`,
  which reads `s.liveLessons` for the course, ordered by `position` and
  then `createdAt`, and answers the ids. It imports `eq` from
  `drizzle-orm` and `planCoverage` from
  `../src/services/class-checkout.service`. The header comment gains "and
  a plan with one lesson in each block
  (docs/designs/scheduled-classes-materials.md, D19)".
  - New case, "plans one lesson in each block, so the class meets the
    minimum", placed straight after the first case. It reads the class
    that case seeded.
    1. The class has three plan rows. The row of block n, by `position`,
       holds the nth id of `liveLessonIds(demo.courseId)`. The demo course
       has four live lessons (`packages/db/src/seed/content.ts`), so every
       block has a row and the fourth lesson has none.
    2. Each row's `createdBy` is the `ownerUserId` of the class's profile.
    3. `planCoverage(t.db, [{ id: demo.id, courseId: demo.courseId }])`
       answers, for the class, `planned: 3`, `course` equal to the length
       of `liveLessonIds(demo.courseId)`, and `meetsMinimum: true`.
    4. The case deletes the class's plan rows through `t.db` and runs
       `seed({ classes: true, now: NOW })` again. The three rows are back,
       on the same blocks: the seed plans a demo class that exists and has
       no plan row.
  - "creates no class and no enrollment on a second run the same day"
    gains: the class still has three plan rows.
  - "creates a second class once the last block has ended" gains: the new
    class has three plan rows, one in each of its blocks.

  Step 3 is how the case checks that `classOnSale` gives no
  `plan_below_minimum` for the demo class: `meetsMinimum` is the value
  `onSale` passes to `classOnSale` as `planMeetsMinimum`, and
  `classOnSale` answers that reason only when the value is false. The case
  does not read `notOnSaleReason`, because at `NOW` the class has started
  and `classOnSale` tests that first.
- **Why:** D19, S49 and S50: a published class with no lesson in a block
  is off sale, so the demo seed plans its class, also one that an earlier
  release seeded. This file is where the demo class is tested.

### Phase 4: API: learning through a seat

**Built on 2026-11-29**, in the working tree, and committed with Phases 3
and 5. The API typechecks with no error, and its 59 test files and 703
tests pass. `learning.test.ts`, `schema-guard.test.ts` and
`class-guards.test.ts` pass unedited, which is the check that the
self-paced path did not change. Two checks against the entries found one
major and five minor gaps in the tests and one in `downloadName`; all were
fixed.

**As built.** Where the build found an entry wrong or silent:

- **4.1, 4.10:** `contentDisposition` calls `encodeURIComponent`, which
  throws on a lone UTF-16 surrogate; the entry did not cover that.
  `downloadName` cuts a title at 120 code points, not UTF-16 units, so its
  cut never makes one.
- **4.5:** Three private types, `GraphLesson`, `GraphArtefact` and
  `GraphQuiz`, taken from `CourseGraph`, type the `find` functions and
  their `found` parameters, and `st` is core's `CourseProgress`. The
  `lessonStarted` properties come from one private helper,
  `startedProperties`. The self-paced graph was assignable to
  `LearnerGraph` with no correction.
- **4.6:** `EnrollmentGraph` stays in use as the type of the graph in
  `recomputeCompletion`. The 400 `quiz_completion` now comes from
  `writeProgress`, still after the `lesson_locked` check.
- **4.7:** `forSeat` runs its reads one after another, not together,
  because with a `tx` they share one connection. The plan rows are read
  with the columns `lessonId` and `blockId` only.
- **4.8:** The `with:` of `listForLearner` is a module constant,
  `LEARNER_CLASS_WITH`, which `learnerClass` shares. A private type,
  `LearnerSeatRow`, types what `learnerClassOf` takes.
- **4.10:** The seat row has a local type, `SeatRow`, with a local
  `CertificateRow`, because `certificates.service.ts` exported none in
  Phase 4; Phase 5 exports one, and this file keeps its own. Step 8 of
  `page` is a private `pageCertificate`.
- **4.10, missing facts:** Where a lesson, a file or a lesson view has no
  entry in the seat's facts, which can happen only when the course or the
  files change between two reads, `assertOpen` answers 404 `Lesson`,
  `fileDownload` answers 404 `File`, and `page` leaves the row out.
- **4.10, `downloadName`:** It removes C0 and C1 control characters and
  DEL. A checker found that removing them before white space is collapsed
  joined words split by a tab or a newline; white space is now turned into
  spaces first, so `Week\t1\nnotes` gives `Week 1 notes.pdf`.
- **4.12:** `completeLessons` upserts each progress row, so it also
  completes a row that exists. `seatClass` throws for a block index that
  does not exist, and the file exports the types `SeatClass` and
  `LearnerSeat`.
- **4.14:** The suite's clock only moves forward, so the D4 case runs last
  and signs in again, as the 30-day session has lapsed by then.
- **4.14 to 4.17:** A checker found 404 checks that could not fail: the
  submit used a made-up attempt id and route 6 a made-up file id, which
  answer 404 anyway. These cases now submit a real attempt and ask for a
  real file. The download case also checks a class the learner has no seat
  in, and the S45 page case sets `completed_at` first, so only the
  unfinished row can call the hook.
- **4.15:** The `pending_payment` enrollment belongs to a user of its own,
  because the unique index `enrollments_one_per_class` allows one
  enrollment per user and class.
- **4.17:** The existing case that asks the self-paced routes with the
  seat's id still submits a made-up attempt id, so its submit check cannot
  fail either.
- **4.18:** The "seat read" rule matches the call
  `.query.enrollments.findFirst(` or `findMany(` whatever its receiver, and
  skips it when the code before it ends in `learnerDb`; a checker found
  that the first version missed a receiver in brackets. The rule does not
  follow a `with:` held in a constant, such as `LEARNER_CLASS_WITH`, and
  the file's comment says so.

This phase lets a learner read lessons, record progress, take quizzes and
download class files through a seat, and serves the class page. It needs
Phase 1's tables, Phase 2's `classAccess`, `classCertificateEarned`, the
`closedLessonIds` option of `computeLessonStates`, the contracts and the two
learner error codes, and Phase 3's `ClassJoiningService.forLearner`, its
Teach routes and its test helpers. It ends with `npx turbo run typecheck
test --filter=@elevate/api`. Phase 3 leaves the API's typecheck with one
error, the missing `class` in `CertificatesService.view`; the entry for
`certificates.service.ts` in this phase fills it with `null`, so the API's
typecheck is expected to pass at the end of this phase. Teach and the
learner app typecheck again only in Phases 6 and 7.

#### 4.1 `apps/api/src/providers/storage/types.ts` (Modify)

- **Change:**
  - `StorageProvider.getUrl` becomes `getUrl(key: string, ttlSeconds?:
    number, options?: { downloadName?: string }): Promise<string>`. The doc
    comment says: only the AWS S3 driver applies `downloadName`, and only to
    a private key.
  - Add `export function contentDisposition(name: string): string`, in these
    steps:
    1. Remove control characters (U+0000 to U+001F and U+007F), double
       quotes, backslashes and forward slashes. Trim. When nothing is left,
       use `file`.
    2. The ASCII form is that text with every character outside U+0020 to
       U+007E replaced by `_`.
    3. The encoded form is `encodeURIComponent` of the text of step 1, with
       `'`, `(`, `)` and `*` then replaced by `%27`, `%28`, `%29` and `%2A`.
    4. Return `attachment; filename="<ASCII form>";
       filename*=UTF-8''<encoded form>`.
  - `LocalDiskStorage.getUrl(key, ttlSeconds)` has fewer parameters than
    the new signature and still satisfies the interface, so
    `local-disk.ts` gets no edit. The local driver ignores the name (S9).
    `providers/video/local.ts`, `courses.service.ts` and
    `catalog.service.ts` call `getUrl` with one or two arguments and do not
    change.
- **Why:** S9. A signed link must download under a name the caller gives.
  Today a link carries the stored key's name.

#### 4.2 `apps/api/src/providers/storage/s3.ts` (Modify)

- **Change:** `getUrl(key, ttlSeconds = DEFAULT_TTL, options: {
  downloadName?: string } = {})`. For a private key with
  `options.downloadName`, the `GetObjectCommand` gains
  `ResponseContentDisposition: contentDisposition(options.downloadName)`
  beside the `ResponseContentType` it has today. Without a name the command
  is as today. A `public/` key returns before the name is read.
- **Why:** S9, for the deployed driver.

#### 4.3 `apps/api/src/providers/storage/fake.ts` (Modify)

- **Change:** `getUrl(key: string, ttlSeconds?: number, options?: {
  downloadName?: string })` pushes one entry per call onto a new public
  field `readonly urlRequests: { key: string; ttlSeconds: number |
  undefined; downloadName: string | undefined }[] = []`. The URL it returns
  is exactly as today in every case, because existing tests compare it.
- **Why:** S9: the test driver records the name it was given. The file
  route's tests read the link's lifetime and download name from
  `t.storage.urlRequests`.

#### 4.4 `apps/api/src/services/media.service.ts` (Modify)

- **Change:** Add `async downloadFor(asset: MediaAssetRow, downloadName:
  string, ttlSeconds: number): Promise<{ url: string; filename: string;
  expiresAt: string }>`. `MediaAssetRow` is this file's own alias and stays
  private; a caller passes a `media_assets` row it read.
  1. When `asset.status !== 'ready'`: `errors.conflict('asset_not_ready',
     'This file is still processing')`.
  2. When `asset.storageKey` is null: `errors.conflict('asset_not_ready',
     'This file has no storage key')`. Both sentences are the ones
     `playbackFor` uses; `asset_not_ready` is already a learner code.
  3. `url = await this.deps.storage.getUrl(asset.storageKey, ttlSeconds, {
     downloadName })`.
  4. Return `{ url, filename: downloadName, expiresAt }`, where `expiresAt`
     is `this.deps.now()` plus `ttlSeconds` seconds, as an ISO string.

  `playbackFor` does not change, so lesson media keeps the self-paced
  lifetime.
- **Why:** S9: a link that lasts 5 minutes and carries the file's name.

#### 4.5 `apps/api/src/services/learning-core.ts` (Create)

- **Change:** A module of functions, with no class, that both learning
  services call (D17). Every body below is the code that is in
  `learning.service.ts` today, moved with no change other than the ones
  named. It imports `quizFromRow` from `./courses.service` and the type
  `MediaService` from `./media.service`. It imports nothing from
  `learning.service.ts` or `class-learning.service.ts`. Its header comment
  says: the self-paced service and the class service share these; a change
  here changes both.

  **Types and constants.**
  - `COURSE_GRAPH`: the object that is today the value of `course.with` in
    `LearningService.loadGraph`: `thumbnail`, `profile`, and `liveLessons`
    ordered by `position` then `createdAt`, each with `livePrerequisites`
    and with `liveArtefacts` in the same order, those with `media` and
    `liveQuiz`. It is declared `as const`, as `SUMMARY_RELATIONS` in
    `classes.service.ts` is, so the `orderBy` values keep their literal
    types and the query's result type does not widen.
  - `loadCourseGraph(deps: Deps, courseId: string)`: returns
    `deps.learnerDb.query.courses.findFirst({ where: { id: courseId },
    with: COURSE_GRAPH })`. Only the class service calls it. `CourseGraph`
    is the non-null result type of this function.
  - `ArtefactProgressRow` and `QuizAttemptRow`: the `$inferSelect` types of
    `s.artefactProgress` and `s.quizAttempts`.
  - `LearnerGraph = { id: string; userId: string; courseId: string; course:
    CourseGraph; progress: ArtefactProgressRow[]; attempts: QuizAttemptRow[]
    }`: what every function below reads. The self-paced `loadGraph` result
    and the class service's graph are both passed as it. Both come from the
    same relation config, so each is expected to be assignable. If the
    compiler reports a difference, correct the type here (for example by
    typing `course` from the nested query); do not change either query.
  - `SeatOptions = { classId: string; closedLessonIds: ReadonlySet<string>
    }`. A function that takes an optional last parameter `seat?:
    SeatOptions` behaves exactly as today when it is absent. The self-paced
    service never passes it.
  - `ScoredAttempt = { grade: QuizGrade; expired: boolean;
    attemptsRemaining: number }`.

  **Functions, each exported.** The name in brackets is where the code is
  today.
  1. `artefactProgressView(row: ArtefactProgressRow | undefined):
     ArtefactProgressView` (the module function `progressView`).
  2. `lessonStates(graph: LearnerGraph, seat?: SeatOptions)` (the method
     `states`). Without `seat` it calls `computeLessonStates(lessons,
     progress)` with two arguments and each lesson's `prerequisiteIds` from
     `livePrerequisites`, as today. With `seat`, every lesson's
     `prerequisiteIds` is `[]` (S2) and the call has a third argument `{
     closedLessonIds: seat.closedLessonIds }`.
  3. `courseProgressView(st): CourseProgressView`: the five fields
     `percent`, `completedLessons`, `totalLessons`, `isComplete` and
     `resume` of what `lessonStates` returned (the method
     `progressView(enrollment)` and the `progress` object in `detail`).
  4. `lessonViews(graph: LearnerGraph, st, seat?: SeatOptions):
     LessonProgressView[]` (the `lessons` mapping in `detail`, with its
     `byLesson`, `byArtefact` and `titles` maps). With `seat`, each
     `prerequisiteIds` is `[]`.
  5. `attemptSummary(graph: LearnerGraph, quizId: string | null, max:
     number, now: Date): QuizAttemptSummary` (the private method; it takes
     `now` in place of reading `deps.now()`).
  6. `findLesson(graph, lessonId): { lesson; index: number }`: the lesson
     and its index in `graph.course.liveLessons`, or
     `errors.notFound('Lesson')` (the first lines of `lessonContent`).
  7. `findArtefact(graph, artefactId): { lesson; artefact }`, or
     `errors.notFound('Artefact')` (the first lines of `updateProgress`).
  8. `findQuiz(graph, quizId): { lesson; artefact; quizRow }`, where
     `quizRow` is the artefact's `liveQuiz`, or `errors.notFound('Quiz')`
     (the first lines of `startAttempt`).
  9. `lessonContentView(media: MediaService, graph: LearnerGraph, index:
     number, st, now: Date): Promise<LessonContentView>`: everything in
     `lessonContent` from `const byArtefact` to the `return`, the
     `neighbour` function included. Quiz artefacts call `attemptSummary`
     with `now`.
  10. `writeProgress(deps: Deps, graph: LearnerGraph, found: { lesson;
      artefact }, input: ProgressUpdate, seat?: SeatOptions):
      Promise<ArtefactProgressRow | undefined>`: everything in
      `updateProgress` from the `quiz_completion` check to the
      `lessonStarted` event, in that order: the 400 `quiz_completion`, the
      status rule, the upsert through `deps.db`, and, when the artefact had
      no row, `trackEvent` with `userId: graph.userId` and properties `{
      courseId: graph.courseId, lessonId: found.lesson.id }`. With `seat`
      the properties also hold `classId: seat.classId`. It returns the
      upserted row.
  11. `startQuizAttempt(deps: Deps, graph: LearnerGraph, found: { lesson;
      artefact; quizRow }, seat?: SeatOptions): Promise<QuizAttemptStart>`:
      everything in `startAttempt` from `quizFromRow` to the `return`: 409
      `quiz_empty`, 409 `already_passed`, the open attempt answered again,
      409 `no_attempts_left`, the insert, and the `lessonStarted` event
      with the same properties as in item 10.
  12. `scoreQuizAttempt(deps: Deps, graph: LearnerGraph, found: { artefact;
      quizRow }, attemptId: string, answers: QuizAnswers, seat?:
      SeatOptions): Promise<ScoredAttempt>`: everything in `submitAttempt`
      from the attempt lookup to the `quizSubmitted` event: 404 `Attempt`,
      409 `already_submitted`, the grade (zero when expired, with the
      15-second allowance), the attempt update, the progress upsert, and
      the event with properties `{ courseId, quizId, score, passed, expired
      }`, plus `classId` with `seat`. `attemptsRemaining` is `Math.max(0,
      quiz.maxAttempts - used)`, where `used` is the submitted attempts of
      that quiz in `graph.attempts` plus one.
  13. `submitResult(scored: ScoredAttempt, progress: CourseProgressView):
      QuizSubmitResult`: when `scored.expired`, throws `new HttpError(409,
      'attempt_expired', 'Time ran out for this attempt', {
      attemptsRemaining })`. Otherwise returns `{ grade, passed:
      grade.passed, attemptsRemaining: grade.passed ? 0 :
      attemptsRemaining, progress }` (the last lines of `submitAttempt`).

  No function here loads an enrollment, tests `lesson_locked`, tests
  whether a lesson is open, or records completion. Those stay with the
  service that calls it. No `with:` block uses the keys `lessons`,
  `artefacts`, `quiz` or `prerequisites`, so `schema-guard.test.ts` must
  pass unedited.
- **Why:** D17 and "Learning through a seat": the pieces both services
  need (a lesson's content view, writing progress, starting and scoring a
  quiz attempt, working out lesson states) are functions both call, and the
  class service extends nothing.

#### 4.6 `apps/api/src/services/learning.service.ts` (Modify)

- **Change:** `LearningService` calls the functions of `learning-core.ts`.
  A self-paced request must run the same database statements, in the same
  order, with the same answers as today, and `apps/api/test/learning.test.ts`
  must pass unedited. That is the check that nothing moved. The class
  keeps its constructor, `onCompleted` and its public method signatures.
  1. `loadGraph`: the query's `course` becomes `course: { with:
     COURSE_GRAPH }`. Nothing else in it changes: the read through
     `deps.learnerDb`, the 404 for a missing row or another user's, and
     the 403 `enrollment_inactive`.
  2. Delete the module function `progressView`, the methods `states`,
     `progressView(enrollment)` and `attemptSummary`. Their code is in
     `learning-core.ts`.
  3. `detail`: `st = lessonStates(enrollment)`; `lessons:
     lessonViews(enrollment, st)`; `progress: courseProgressView(st)`. The
     other fields are built as today.
  4. `lessonContent`: `loadGraph`; `findLesson`; `st =
     lessonStates(enrollment)`; the `lesson_locked` check with its titles,
     which stays in this method word for word; then `return
     lessonContentView(this.media, enrollment, index, st,
     this.deps.now())`.
  5. `updateProgress`: `loadGraph`; `findArtefact`; the `lesson_locked`
     check, which stays in this method; `row = await
     writeProgress(this.deps, enrollment, found, input)`; `progress = await
     this.recomputeCompletion(user, enrollmentId)`; return `{ artefact:
     artefactProgressView(row), progress }`.
  6. `startAttempt`: `loadGraph`; `findQuiz`; the `lesson_locked` check,
     which stays in this method; `return startQuizAttempt(this.deps,
     enrollment, found)`.
  7. `submitAttempt`: `loadGraph`; `findQuiz` in place of the `flatMap`
     lookup (the same 404 `Quiz`); `scored = await
     scoreQuizAttempt(this.deps, enrollment, found, attemptId, answers)`;
     `progress = await this.recomputeCompletion(user, enrollmentId)`;
     `return submitResult(scored, progress)`. No `lesson_locked` check is
     added here; there is none today.
  8. `recomputeCompletion` keeps its body, with `courseProgressView(
     lessonStates(enrollment))` in place of `this.progressView(enrollment)`.
  9. The local type `EnrollmentGraph` stays. Remove the imports that are
     now unused.
- **Why:** "Changes to Parts 1 and 2": the self-paced service's behaviour
  does not change and its tests must pass unedited (D17).

#### 4.7 `apps/api/src/services/class-access.service.ts` (Create)

- **Change:** New `ClassAccessService`, constructor `(deps: Deps)`. It
  loads a seat's facts and calls core's `classAccess`. It writes nothing.

  Exports:
  - `type EnrollmentRow = typeof s.enrollments.$inferSelect` and `type
    ClassFileRow = typeof s.classFiles.$inferSelect`. Neither is exported
    anywhere today (`attendance.service.ts` has a private `EnrollmentRow`).
    `ClassRow`, `ClassBlockRow` and `toFacts` are imported from
    `classes.service.ts`, which exports them.
  - `type SeatFacts = { seat: EnrollmentRow; classRow: ClassRow; blocks:
    ClassBlockRow[]; planLessons: { lessonId: string; blockId: string | null
    }[]; files: ClassFileRow[]; input: ClassAccessInput; access: ClassAccess
    }`.
  - `forSeat(enrollmentId: string, options?: { userId?: string; tx?:
    Deps['db']; now?: Date }): Promise<SeatFacts>` (shared definitions).

  `forSeat`, with every read on `options.tx ?? this.deps.db`:
  1. The seat: `query.enrollments.findFirst` with `where: { id:
     enrollmentId, classId: { isNotNull: true } }`, plus `userId` only when
     `options.userId` is given. Leave the key out otherwise; never pass
     `undefined`. No `with:`. None: `errors.notFound('Class')`. A seat of
     any status is returned; rule 1 of "open" decides.
  2. The class: the `classes` row of `seat.classId` (none:
     `errors.notFound('Class')`); its `class_blocks` by `startsAt`
     ascending; every `class_plan_lessons` row of the class; every
     `class_files` row of the class by `position` ascending, then `id`; the
     live lesson ids of `classRow.courseId`, selected from `s.liveLessons`
     in `position` then `createdAt` order. Never `s.lessons`.
  3. The seat's attendance: its `attendance_events` rows with `classId`
     equal to the seat's class, oldest first, grouped by `blockId` and
     mapped through `toFacts`. They are loaded for `classCertificateEarned`
     alone; what is open does not read them. A moved seat's rows in its old
     class are left out by the class filter.
  4. Build `ClassAccessInput` with the field names core gives it: the
     seat's `status` and `completedAt`; the class's `status` and
     `cancelledAt`; each block's `id`, `startsAt`, `endsAt` and its events
     from step 3 (an empty list when it has none); the plan's lessons
     (`lessonId`, `blockId`) and files (`id`, `blockId`); `liveLessonIds`;
     `now: options.now ?? this.deps.now()`.
  5. `access = classAccess(input)`. Return the rows read, `input` and
     `access`.

  With a `tx`, every read goes through it, the live lesson ids included:
  the test database has one session, and a query on another client waits
  for the open transaction. No `with:` block in this file uses the keys
  `lessons`, `artefacts`, `quiz` or `prerequisites`.
- **Why:** "The rule for open" (the facts `classAccess` reads); D14 (the
  seat's current class decides); D17. `forSeat` always loads the events,
  because its signature in the shared definitions has no switch for them;
  a class has tens of blocks ("Performance").

#### 4.8 `apps/api/src/services/attendance.service.ts` (Modify)

- **Change:** This is the file's only entry in the plan. The manual-mark
  email gains its sentence inside the builder (the Phase 3 entry for
  `apps/api/src/emails/class-sales.ts`), with no change to this file.
  1. Move the body of the loop in `listForLearner`, from `out.push({` to
     its closing, into a private `learnerClassOf(enrollment, now, seats):
     Promise<LearnerClass>` that returns the one object. `enrollment` is a
     row with the relations `listForLearner` loads (`class` with `course`
     and `blocks`, and `attendanceEvents`). `listForLearner` calls it. Its
     query, its 30-day rule and its output do not change: `GET /me/classes`
     does not change.
  2. New public `learnerClass(user: SessionUser, enrollmentId: string):
     Promise<LearnerClass | null>`: `db.query.enrollments.findFirst` with
     `where: { id: enrollmentId, userId: user.id, classId: { isNotNull:
     true }, status: { in: ['active', 'refunded', 'cancelled'] } }` and the
     same `with:` as `listForLearner`, passed through `learnerClassOf`
     with `this.deps.now()` and a `new SeatsService(this.deps)`. No row, or
     a row with no class: null. It has no 30-day rule. A reservation
     (`pending_payment`) answers null.
  3. The doc comment on `learnerClass` says: the class page reads one seat
     in any state, so a refunded learner still sees where the refund is
     and an issued certificate (S27).
- **Why:** "Routes": `LearnerClassPage` is today's `LearnerClass` plus new
  fields, for one seat. CUJ 7: a refunded learner's class page still
  answers, with nothing open.

#### 4.9 `apps/api/src/services/certificates.service.ts` (Modify)

- **Change:** Two changes to `view`, and nothing else in this phase.
  1. `view` loses `private`.
  2. The object it returns gains `class: null`, after `teacherName`.
     `CertificateView.class` is a required field from Phase 2, and its
     absence here is the one error Phase 3 leaves in the API's typecheck.
     No certificate has a class before Phase 5, so null is the answer for
     every row.

  The Phase 5 entry for this file replaces the null with the class
  recorded on the row.
- **Why:** The class page builds `certificate.issued` with
  `certificates.view(row)` (the entry for `class-learning.service.ts`).
  `CertificateView.class` must be filled for the API to typecheck at the
  end of this phase.

#### 4.10 `apps/api/src/services/class-learning.service.ts` (Create)

- **Change:** `export class ClassLearningService`, constructor `(deps:
  Deps)`. It extends nothing (D17). The constructor builds a
  `MediaService`, a `ClassAccessService`, an `AttendanceService`, a
  `ClassJoiningService` and a `CertificatesService`. It has a public field
  `onCompleted: ((enrollmentId: string) => Promise<void>) | null = null`,
  as `LearningService` has; the Phase 5 entry for
  `apps/api/src/routes/classes.ts` sets it.

  **Loading.** Local type `LoadedSeat = { row; facts: SeatFacts; graph:
  LearnerGraph; seat: SeatOptions }`, where `row` is the enrollment with
  its `progress`, `attempts` and `certificate`. Private
  `loadSeat(enrollmentId: string, userId?: string): Promise<LoadedSeat>`:
  1. The seat through `this.deps.db`: `query.enrollments.findFirst` with
     `where: { id: enrollmentId, classId: { isNotNull: true } }`, plus
     `userId` only when given, and `with: { progress: true, attempts: true,
     certificate: true }`. None: `errors.notFound('Class')`.
  2. `facts = await this.access.forSeat(enrollmentId, userId ? { userId } :
     {})`.
  3. `course = await loadCourseGraph(this.deps, row.courseId)`, which
     reads through `deps.learnerDb`. None: `errors.notFound('Class')`.
  4. `graph` is `{ id, userId, courseId, progress, attempts }` of the row
     with `course: { ...course, liveLessons: <the planned ones> }`: the
     course's `liveLessons`, in their order, whose id is in
     `facts.access.plannedLessonIds`. A lesson with no plan row is not in
     the graph, so it is not listed, not counted, and answers 404 from the
     `find` functions (rule 5 of "open").
  5. `seat` is `{ classId: facts.classRow.id, closedLessonIds: new
     Set(facts.access.closedLessonIds) }`. Core's `closedLessonIds` is the
     planned live lessons that are closed.

  **An unfinished certificate row.** A `certificates` row is unfinished
  when its `revokedAt` is null and either its `pdfStorageKey` is null or
  its `emailedAt` is null: its PDF or its email is still owed (S45). A
  seat's certificate row is always a class certificate, so a null
  `emailedAt` never means a self-paced row here. A private module function
  `unfinished(certificate): boolean` holds the test; `afterWrite` and
  `page` call it.

  **Private helpers.**
  - `requireActive(loaded)`: when `loaded.facts.access.seatActive` is
    false, throws `new HttpError(403, 'enrollment_inactive', 'This
    enrollment is not active')`, the code and sentence the self-paced path
    uses. So `seat_inactive` never travels as the reason of a 403.
  - `assertOpen(loaded, lessonId)`: reads the lesson's entry in
    `facts.access.lessons`. When it is not open, throws `new HttpError(403,
    'lesson_not_open', 'This lesson is not open', { reason, blockId })`
    with that entry's `reason` and `blockId`. After `requireActive` the
    reason is `not_started` or `class_cancelled`. A closed lesson that is
    already completed is refused too.
  - `markComplete(row, now: Date): Promise<boolean>`: `update enrollments
    set completed_at = now where id = row.id and completed_at is null
    returning id`, through `deps.db`. When a row came back: `trackEvent`
    with `userId: row.userId`, name `ANALYTICS_EVENTS.courseCompleted` and
    properties `{ courseId: row.courseId, classId: row.classId }`; then
    `recordAudit` with `actorId: row.userId`, `action:
    'enrollment.completed'`, `entityType: 'enrollment'`, `entityId:
    row.id` and `metadata: { classId: row.classId }`. The actor is the
    learner on every path, the certificates task included: the learner's
    own progress made the seat complete. It returns whether a row came
    back. The column is never cleared (D11).
  - `settleCompletion(loaded, st): Promise<Date | null>`: the one
    completion test (S23, S44). `st` is `lessonStates(loaded.graph,
    loaded.seat)`; its `isComplete` is true only when the graph holds at
    least one planned lesson and every one is complete. With
    `row.completedAt` set, return it. When `st.isComplete` is false, or
    the seat's status is not `active`, return null. Otherwise `now =
    deps.now()`, `await this.markComplete(row, now)` and return `now`. When
    another request won the update, the stored time differs from `now` by
    moments; callers read only whether the answer is null.
  - `issue(enrollmentId)`: when `onCompleted` is set, awaits it inside a
    `try`. A throw is caught and logged with `deps.log.warn('class
    certificate hook failed', { enrollmentId, error })`, where `error` is
    the error's message. It never throws (S45).
  - `afterWrite(enrollmentId, userId): Promise<CourseProgressView>`:
    `loaded = await this.loadSeat(enrollmentId, userId)` again, so the
    write is counted; `st = lessonStates(loaded.graph, loaded.seat)`;
    `completedAt = await this.settleCompletion(loaded, st)`. When
    `completedAt` is not null and `loaded.row.certificate` is null or
    unfinished, `await this.issue(enrollmentId)`. So a write that leaves
    the seat complete asks for the certificate when the seat has none,
    and asks for the PDF and the email again when its row lacks one. A
    finished or revoked row calls nothing. Return
    `courseProgressView(st)`.

  **The four lesson methods.** Each has the signature and the return type
  of the `LearningService` method of the same name. Each starts with
  `loaded = await this.loadSeat(enrollmentId, user.id)` and
  `this.requireActive(loaded)`, and passes `loaded.seat` as the last
  argument of every shared function that takes one.
  - `lessonContent`: `findLesson`; `assertOpen`; `st = lessonStates`;
    `return lessonContentView(this.media, loaded.graph, index, st,
    deps.now())`.
  - `updateProgress`: `findArtefact`; `assertOpen(loaded, lesson.id)`;
    `row = await writeProgress(...)`; `progress = await
    this.afterWrite(enrollmentId, user.id)`; return `{ artefact:
    artefactProgressView(row), progress }`.
  - `startAttempt`: `findQuiz`; `assertOpen`; `return
    startQuizAttempt(...)`.
  - `submitAttempt`: `findQuiz`; `assertOpen`, before the attempt is
    looked up; `scored = await scoreQuizAttempt(...)`; `progress = await
    this.afterWrite(...)`; `return submitResult(scored, progress)`.

  So the order of answers on these routes is: 404 `Class` (no such seat,
  another user's, or a self-paced id); 403 `enrollment_inactive`; 404
  `Lesson`, `Artefact` or `Quiz` (not live, or not in the plan); 403
  `lesson_not_open`; then what the self-paced path answers. No
  `lesson_locked` is ever thrown (S2).

  **`recordCompletion(enrollmentId: string): Promise<{ completedAt: Date |
  null; recorded: boolean }>`,** for the Phase 5 issuer and task. It takes
  no user. `loaded = await this.loadSeat(enrollmentId)`. With
  `row.completedAt` set: `{ completedAt: row.completedAt, recorded: false
  }`. Otherwise `st = lessonStates(...)`; when `st.isComplete` is false or
  the seat is not `active`: `{ completedAt: null, recorded: false }`.
  Otherwise `now = deps.now()`, `recorded = await this.markComplete(row,
  now)`, and return `{ completedAt: now, recorded }`. It does not call
  `issue`.

  **`page(user: SessionUser, enrollmentId: string):
  Promise<LearnerClassPage>`.**
  1. `base = await this.attendance.learnerClass(user, enrollmentId)`.
     Null: `errors.notFound('Class')`.
  2. `loaded = await this.loadSeat(enrollmentId, user.id)`. A seat that is
     not active is not refused here: the page answers 200 with every set
     closed (CUJ 7).
  3. `st = lessonStates(loaded.graph, loaded.seat)` and `completedAt =
     await this.settleCompletion(loaded, st)` (S23).
  4. `instructorName`: read the `name` column of the `users` row of
     `facts.classRow.instructorUserId` through `deps.db`. The value is the
     trimmed name, or null when it is null or empty. Never the email
     (S35).
  5. `joining = await this.joining.forLearner(facts.classRow,
     facts.access.seatActive)`.
  6. `materials.sets`: one entry per entry of `facts.access.sets`, in
     that order ("before the class", then blocks by start), each `{
     blockId, open, reason, lessons, files }`. `lessons`: for each id of
     the set's `lessonIds`, in that order, the lesson's entry in
     `lessonViews(loaded.graph, st, loaded.seat)` plus `open` and `reason`
     from its entry in `facts.access.lessons`. Core gives `lessonIds` in
     course order, and a lesson's `position` is its position in the
     course, as on the self-paced path, not its place in the set. A closed
     lesson that is not completed has `status: 'locked'`. `files`: for
     each id of the set's `fileIds`, in that order, `{ id, title, open,
     reason }`, with the title from `facts.files` and `open` and `reason`
     from `facts.access.files`. A block with no rows is still a set, with
     two empty lists.
  7. `materials.progress = courseProgressView(st)`.
  8. `materials.certificate`. When `loaded.row.certificate` is set: `{
     issued: this.certificates.view(row), needs: [], uncountedBlocks: []
     }`, whatever the seat's state (S27). `row` is
     `loaded.row.certificate`, except for an unfinished row: then `await
     this.issue(enrollmentId)` first, read the certificate of the
     enrollment again with the query named below, and answer the row
     read. So a read of the class page tries the PDF and the email of an
     unfinished certificate again (S45), and the answer carries what the
     hook stored. When the seat has no certificate row:
     `status = classCertificateEarned({ ...facts.input, seat: {
     ...facts.input.seat, completedAt } })`, with the `completedAt` of
     step 3, so the read that records completion is also tested with it.
     When `status.earned`: `await this.issue(enrollmentId)`, then read the
     certificate of the enrollment again
     (`deps.db.query.certificates.findFirst({ where: { enrollmentId } })`);
     when a row exists answer it as `issued` with empty `needs` and
     `uncountedBlocks`. In every other case: `{ issued:
     null, needs: status.needs, uncountedBlocks: status.uncountedBlocks }`.
     An earned certificate that the hook did not issue therefore answers
     `issued: null` with empty `needs`; the next read tries again.
  9. Return `{ ...base, course: { id, slug, title } of loaded.graph.course,
     classStatus: facts.classRow.status, instructorName, joining,
     materials: { sets, progress, certificate } }`.

  **`fileDownload(user: SessionUser, enrollmentId: string, fileId:
  string): Promise<ClassFileDownload>`.**
  1. `facts = await this.access.forSeat(enrollmentId, { userId: user.id
     })`. No seat: 404 `Class`.
  2. When `facts.access.seatActive` is false: 403 `enrollment_inactive`,
     with the sentence of `requireActive`.
  3. One query finds the file by its id and the seat's class:
     `deps.db.query.classFiles.findFirst({ where: { id: fileId, classId:
     facts.classRow.id }, with: { media: true } })`. No row, or no media
     row: `errors.notFound('File')`. A file id of another class answers
     404 this way.
  4. When the file's entry in `facts.access.files` is not open: `new
     HttpError(403, 'file_not_open', 'This file is not open', { reason,
     blockId })` with that entry's values.
  5. `return this.media.downloadFor(file.media, downloadName(file.title),
     CLASS_FILE_LINK_SECONDS)`. A file that is not ready answers 409
     `asset_not_ready` from there.

  **Module function `downloadName(title: string): string`,** exported for
  the test: remove control characters and each of `/ \ : * ? " < > |`;
  replace each run of white space with one space; trim; remove one
  trailing `.pdf` in any letter case and trim again; cut to 120
  characters and trim; when nothing is left use `file`; add `.pdf`. So
  `Week 1: notes` gives `Week 1 notes.pdf` and `Handout.PDF` gives
  `Handout.pdf`.

  **Rules for the new files of this phase,** stated once. None inserts,
  updates or deletes `attendance_events`, or sets an enrollment's
  `class_id`. Lesson, artefact and quiz rows come only through the live
  views. `class-guards.test.ts` and `schema-guard.test.ts` must pass
  unedited.
- **Why:** "Learning through a seat" (D17, S2, `assertOpen` in four
  places, the 403 and 404 rules, `classId` on events); D2, D11, S23, S44
  (one completion test over the planned lessons, recorded by any caller);
  S9, S27, S35, S45 (the hook never fails a write or a read; a completing
  write and a page read try an unfinished certificate again); "Routes"
  (`LearnerClassPage`, the file route);
  "Security and privacy" (a class file is found by its id and the seat's
  class in one query).

#### 4.11 `apps/api/src/routes/classes.ts` (Modify)

- **Change:** In `classRoutes(deps)` build once `const learning = new
  ClassLearningService(deps)` and `const fileId = uuidParam('fileId',
  'File')`. Add six routes to the chain, after the withdraw route. Each
  starts with `requireUser()`, `enabled` and the existing `enrollmentId`
  guard, passes `ensureUser(c.get('user'))` and the path values to the
  service, and returns `c.json(body, 200)`.
  1. GET `/:enrollmentId`: `learning.page`; body `{ class:
     LearnerClassPage }`.
  2. GET `/:enrollmentId/lessons/:lessonId`: `learning.lessonContent`;
     body `{ lesson }`.
  3. POST `/:enrollmentId/artefacts/:artefactId/progress`: also
     `validate('json', progressUpdateSchema)`; `learning.updateProgress`
     with `c.req.valid('json')`; the body is the result itself.
  4. POST `/:enrollmentId/quizzes/:quizId/attempts`:
     `learning.startAttempt`; the body is the result itself.
  5. POST `/:enrollmentId/quizzes/:quizId/attempts/:attemptId/submit`:
     also `validate('json', quizSubmitSchema)`; `learning.submitAttempt`
     with `c.req.valid('json').answers`; the body is the result itself.
  6. GET `/:enrollmentId/files/:fileId`: also the `fileId` guard;
     `learning.fileDownload`; body `{ download }`.

  Routes 2 to 5 answer in the shapes the routes of `routes/learning.ts`
  answer. Only `enrollmentId` and `fileId` get a `uuidParam` guard,
  because only they are put in a query before anything has matched them.
  `lessonId`, `artefactId`, `quizId` and `attemptId` get none, as on the
  self-paced routes, where `routes/learning.ts` guards no path id: each is
  first compared in memory with the ids of the loaded graph, and one that
  matches nothing answers 404. With `CLASSES` off, `enabled` answers 404
  on all six, as the file's comment already says of "the other routes".
  The file comment gains one line naming
  `docs/designs/scheduled-classes-materials.md` for the six routes.
  `app.ts`, `routes/learning.ts` and `routes/certificates.ts` do not
  change: `classRoutes(deps)` is already mounted at `/me/classes`, and the
  typed client takes the routes from `AppType`. The Phase 5 entry for this
  file adds the seventh route and sets `learning.onCompleted`.
- **Why:** "Routes", the learner table; every handler returns
  `c.json(body, 200)`.

#### 4.12 `apps/api/test/helpers/class-learning.ts` (Create)

- **Change:** Not a test. Fixture helpers for the suites of Phases 4 and
  5. Each takes the `TestApp` `t` first and writes straight to the
  database unless it says otherwise, as the helpers of `test-app.ts` do.
  It imports `HOUR` and `DAY` from `./selling`.
  - `quizWithQuestion(t, quizId): Promise<Record<string, string>>`:
    updates the quiz row to `questionsJson: [{ id: 'q1', prompt: 'Pick A',
    options: [{ id: 'a', text: 'A', correct: true }, { id: 'b', text: 'B',
    correct: false }] }]` and `maxAttempts: 3`, and returns the passing
    answers `{ q1: 'a' }`. `t.createCourse` makes its quiz with no
    questions, and `startQuizAttempt` answers 409 `quiz_empty` for it.
  - `seatClass(t, options: { plan: { a: Place; b: Place }; blocks?: {
    startMs: number; endMs: number }[]; delivery?: 'in_person' | 'remote';
    prerequisite?: boolean })`, with `type Place = 'before' | number |
    null`. Steps:
    1. `t.createProfile('owner-<n>@example.com', { payable: true })`, with
       a counter of this file for `<n>`.
    2. `course = await t.createCourse(profile.id, { status: 'live' })`: two
       live lessons, `lessonA` with a text artefact and `lessonB` with a
       quiz artefact.
    3. `answers = await quizWithQuestion(t, course.quizId)`.
    4. With `prerequisite`: one `lesson_prerequisites` row, lesson B
       requiring lesson A.
    5. `t.createClass(profile.id, course.courseId, { blocks, delivery,
       plan: false })`. `plan: false` is the option Phase 3 adds to
       `createClass`: without it the fixture plans the course's first live
       lesson in the first block, and a lesson whose place is null could
       not be left out of the plan: `planLessons` moves a row that exists
       and never deletes one. The default `blocks` is `[{ startMs: -HOUR,
       endMs: HOUR }, { startMs: DAY, endMs: DAY + 2 * HOUR }]`: block 0
       has started and block 1 starts tomorrow.
    6. `t.planLessons(classId, rows)` (the Phase 3 helper in
       `test-app.ts`), one row per lesson whose place is not null:
       `'before'` gives `blockId: null`, a number gives that index of
       `blockIds`. A null place leaves the lesson out of the plan.
    7. Returns `{ ownerEmail, profileId, course, classId, blockIds, answers
       }`.
  - `learnerSeat(t, classId)`: `t.enrolInClass('seat-<n>@example.com',
    classId)` and `t.signIn` for that email. Returns `{ email, userId,
    enrollmentId, token }`, which the `attendance` helper of `selling.ts`
    accepts as its learner.
  - `completeLessons(t, enrollmentId, lessonIds?: string[])`: one
    completed `artefact_progress` row for every live artefact (a row of
    `artefacts` with no `change_set_id`) of those lessons. Without
    `lessonIds` it takes every live lesson (a row of `lessons` with no
    `change_set_id`) of the enrollment's course. It sets no `completed_at`
    on the enrollment. Phase 5's fixtures call it with the list.
  - `refundSeat(t, enrollmentId)`: sets the enrollment's `status` to
    `refunded`.
  - `cancelClass(t, classId)`: sets the class's `status` to `cancelled`
    and `cancelledAt` to `t.now()`.
  - `overturn(t, checkIn)`: `checkIn` is the row the `attendance` helper
    of `selling.ts` returned. Inserts an `attendance_events` row of type
    `overturn` with the check-in's `classId`, `blockId`, `enrollmentId`
    and `learnerUserId`, `refersToEventId: checkIn.id`, `reasonCode:
    'not_in_room'`, the class profile's owner as `actorUserId`,
    `actorRole: 'owner'`, `requestId: 'fixture'` and `createdAt: t.now()`.
    Core's `attendanceState` then reads the block as `overturned`.
  - `seatPath(enrollmentId, rest = '')`: `/api/me/classes/<id><rest>`.
- **Why:** The class suites need a course whose quiz can be taken, a plan
  in a known shape, a seat with lessons complete where the routes would
  refuse the write, and an overturned check-in. None of these exists in
  `test-app.ts` or `selling.ts` today.

#### 4.13 `apps/api/test/storage-s3.test.ts` (Modify)

- **Change:** New cases in the `S3Storage` block, built with the file's
  existing `storage()` helper:
  - `getUrl('document/d1.pdf', 300, { downloadName: 'Week 1 notes.pdf' })`
    presigns with `X-Amz-Expires` `300` and a
    `response-content-disposition` equal to `attachment; filename="Week 1
    notes.pdf"; filename*=UTF-8''Week%201%20notes.pdf`.
  - Without a name the URL has no `response-content-disposition`, and its
    `response-content-type` is `application/pdf`, as today.
  - A `public/` key with a name returns the same URL as without one.
  - `contentDisposition('Résumé "notes"\n.pdf')` is `attachment;
    filename="R_sum_ notes.pdf";
    filename*=UTF-8''R%C3%A9sum%C3%A9%20notes.pdf`.
  - `contentDisposition('a/b\\c')` is `attachment; filename="abc";
    filename*=UTF-8''abc`, and `contentDisposition('"/"')` falls back to
    `file`.
  - `contentDisposition("it's (1)*")` encodes `'`, `(`, `)` and `*` in the
    `filename*` part.
- **Why:** S9.

#### 4.14 `apps/api/test/class-learning.test.ts` (Create)

- **Change:** Cases through learner routes 2 to 5 of the entry for
  `routes/classes.ts`. One `createTestApp()` for the file. Each case
  builds its own class with `seatClass` and its seats with `learnerSeat`
  (both in `helpers/class-learning.ts`), with the default blocks unless it
  says otherwise. "The four routes" means: read the lesson; write
  `{ positionSeconds: 1 }` to one of its artefacts; start an attempt at
  its quiz; submit an attempt.
  - "Before the class" is open. Plan `{ a: 'before', b: 1 }`. Lesson A
    reads with 200 and its text artefact completes with 200. For lesson B
    each of the four routes answers 403 `lesson_not_open` with `details`
    `{ reason: 'not_started', blockId: blockIds[1] }`; the submit uses a
    made-up attempt id. No progress row and no attempt row is written for
    lesson B.
  - A block's set opens at its start, whoever attends. Same plan. One
    millisecond before block 1's start (`t.setClock`) lesson B is still
    403, also for a second seat that has a `manual_mark` row in block 1
    (the `attendance` helper of `selling.ts`). At the start, a learner
    with no attendance row reads lesson B, starts an attempt and submits
    `answers`: each 200, and the submit has `passed: true`.
  - An overturned check-in closes nothing. Plan `{ a: 0, b: 0 }`. The
    learner completes lesson A, gets a check-in row in block 0
    (`attendance`), then `overturn`. The four routes on lesson B each
    answer 200, and lesson B's content has `previous.status` `completed`.
  - A lesson outside the plan is not part of the class. Plan `{ a:
    'before', b: null }`. For lesson B each of the four routes answers
    404, and nothing is written.
  - Prerequisites lock nothing (S2). `prerequisite: true`, plan `{ a: 0,
    b: 0 }`. With lesson A untouched, lesson B reads with 200 and an
    attempt starts with 200. No answer has the code `lesson_locked`.
  - A cancelled class (S48). Plan `{ a: 0, b: 1 }`, then `cancelClass`.
    An active seat reads lesson A with 200. Lesson B answers 403
    `lesson_not_open` with `{ reason: 'class_cancelled', blockId:
    blockIds[1] }`, and still does once the clock has passed block 1's
    start. In a second class with plan `{ a: 'before', b: 0 }`, both
    lessons still read with 200 after the cancellation.
  - A refunded seat is refused everywhere. Plan `{ a: 'before', b: 0 }`,
    then `refundSeat`. The read and the progress write of lesson A, and
    the four routes of lesson B, each answer 403 `enrollment_inactive`,
    and no row is written.
  - A closed lesson that is already complete is refused. Plan `{ a:
    'before', b: 1 }`, `completeLessons` for lesson B. Lesson B reads with
    403 `lesson_not_open`.
  - Seat progress is apart from self-paced progress. One email has a seat
    and a self-paced enrollment of the course (`t.enrol`). Completing
    lesson A's artefact through the seat leaves lesson A at 0 percent on
    `GET /api/me/enrollments/<self-paced id>`.
  - Another learner's token answers 404 on routes 2 to 5 for the seat.
  - Events carry the class. Plan `{ a: 0, b: 0 }`. The learner completes
    lesson A's artefact, then passes lesson B's quiz, which completes the
    seat. The newest `analytics_events` rows named
    `ANALYTICS_EVENTS.lessonStarted`, `quizSubmitted` and
    `courseCompleted` each have `properties.classId` equal to the class
    id.
  - Progress counts the planned lessons only (D2). Plan `{ a: 'before',
    b: null }`. Completing lesson A's artefact answers `progress` with
    `totalLessons: 1`, `completedLessons: 1` and `isComplete: true`.
  - Completion is recorded once and not taken back (D11, S23). After the
    case above the enrollment's `completed_at` is the clock's time and one
    `enrollment.completed` audit row exists, with the learner as
    `actorId` and `metadata.classId`. A further progress write adds no
    audit row. After `t.planLessons` adds lesson B to block 0, a progress
    write answers `isComplete: false` and `completed_at` is unchanged.
  - No end date (D4). With the clock moved five years on, a lesson that
    was open still reads with 200.
- **Why:** D1, D2, D4, D5, D11, S2, S23, S48; "Security and privacy" (the
  check runs in four places on the server; a refunded seat is refused on
  every lesson and quiz route).

#### 4.15 `apps/api/test/class-page.test.ts` (Create)

- **Change:** Cases for `GET /api/me/classes/:enrollmentId`. One
  `createTestApp()` for the file, except the last case. Fixtures come from
  `helpers/class-learning.ts` (`seatClass`, `learnerSeat`,
  `completeLessons`, `refundSeat`, `cancelClass`, `overturn`), from
  `selling.ts` (`attendance`, and for the moved seat `seller`, `newClass`,
  `block`, `seat`, `teachToken`) and from Phase 3's helpers in
  `test-app.ts` (`t.createDocumentMedia`, `t.classFile`).
  The values of `needs` and of an uncounted block's `reason` are core's
  (shared definitions).
  - The shape. Plan `{ a: 'before', b: 1 }`. The answer is `{ class }`,
    and `class` holds the four fields of the seat's entry in `GET
    /api/me/classes` with equal values, plus `course` (`id`, `slug`,
    `title` of the fixture course), `classStatus: 'published'`,
    `instructorName`, `joining: null` and `materials` with `sets`,
    `progress` and `certificate`.
  - The sets. Same class, with a file titled `Reading list` in "before
    the class" and one titled `Worksheet` in block 1 (`t.classFile`).
    `sets` has three entries in this order: `blockId: null`, open, with
    lesson A (`open: true`, `reason: null`, `status: 'available'`,
    `prerequisiteIds: []`, `blockedBy: []`) and the first file (`open:
    true`); block 0, open, with two empty lists; block 1, `open: false`,
    `reason: 'not_started'`, with lesson B (`open: false`, `reason:
    'not_started'`, `status: 'locked'`) and the second file (`open: false`,
    `reason: 'not_started'`). With the clock at block 1's start, block 1's
    set and both its rows are open for a learner with no attendance row.
  - A lesson outside the plan is not listed. Plan `{ a: 'before', b: null
    }`: no set holds lesson B, and `progress.totalLessons` is 1.
  - An empty plan. Plan `{ a: null, b: null }`: the sets have empty
    lists, `progress` is `{ percent: 0, completedLessons: 0, totalLessons:
    0, isComplete: false, resume: null }`, and the read sets no
    `completed_at`.
  - The instructor's name. With the instructor's `users.name` set to
    `'  Mei Tan '` the page answers `instructorName: 'Mei Tan'`; with it
    null, `instructorName: null`. No value of the answer holds the
    instructor's email.
  - A changed venue and instructor show at once. After the class row's
    `venueAddress` is set to `2 New Road` and its `instructorUserId` to a
    user made with `t.ensureUser('second@example.com', 'Tan Wei')`, the
    page answers that address and `instructorName: 'Tan Wei'`.
  - A cancelled class. Plan `{ a: 0, b: 1 }`, then `cancelClass`. For an
    active seat `classStatus` is `cancelled`, block 0's set is open, and
    block 1's set is closed with `class_cancelled`, also once the clock
    has passed its start. `certificate.needs` holds `class_cancelled`.
  - Joining details. A class made with `delivery: 'remote'`: `joining` is
    null before any are set. After `PUT
    /api/teach/profiles/<profileId>/classes/<classId>/joining-details`
    with the owner's Teach token (`t.signIn(ownerEmail, 'teach')`) and
    body `{ url: 'https://meet.example.com/abc', note: 'Passcode 1234' }`,
    an active seat gets `joining` equal to that `url` and `note`. It is
    null for a seat after `refundSeat`, and for an active seat after
    `cancelClass`.
  - What the certificate still needs. Plan `{ a: 0, b: 1 }`, nothing
    complete, no attendance. While block 0 is running: `{ issued: null,
    needs: ['class_not_ended', 'lessons'], uncountedBlocks: [] }`. With
    the clock past block 0's end: `needs` is `['class_not_ended',
    'attendance', 'lessons']` and `uncountedBlocks` is `[{ blockId:
    blockIds[0], reason: 'not_present' }]`.
  - An overturned check-in closes nothing and is named. Same plan; the
    learner has a check-in row in block 0 and the clock is past its end:
    `uncountedBlocks` is empty. After `overturn`: block 0's set is still
    open, and `uncountedBlocks` is `[{ blockId: blockIds[0], reason:
    'check_in_overturned' }]`.
  - A refunded seat sees nothing open (CUJ 7). After `refundSeat` the
    page answers 200, every set, lesson and file has `open: false` and
    `reason: 'seat_inactive'`, and `certificate.needs` starts with
    `seat_inactive`.
  - A read records completion once (S23). Plan `{ a: 'before', b: null
    }`, `completeLessons` for lesson A. The first read sets `completed_at`
    to the clock's time and writes one `enrollment.completed` audit row;
    a second read writes none. The same fixture with `refundSeat` first:
    the read sets no `completed_at`.
  - Who gets 404: another learner's token; a class enrollment whose
    status is `pending_payment` (inserted for the case); a self-paced
    enrollment id; an id that is not a UUID.
  - `GET /api/me/classes` is as before. A refunded seat with no
    `seat_refunds` row is not in the list, and its page still answers
    200.
  - A moved seat (D14, S26). `sell = await seller(t)`; `from = await
    newClass(t, sell)` and `to = await newClass(t, sell, [block(20)])`.
    `newClass` calls `t.createClass`, which plans the course's first live
    lesson in each class's first block (the Phase 3 entry for
    `test-app.ts`). So both classes meet the minimum and are on sale, and
    this case adds no plan row: `planLessons` would only move that row,
    and the case needs it where it is. The first lesson, the live lesson
    of `sell.courseId` with the lowest `position`, is read from the
    database. `learner = await seat(t, from.classId)`; `completeLessons`
    for the first lesson. Then the move route Part 2 built, `POST
    .../classes/<from.classId>/learners/<enrollmentId>/move` under
    `/api/teach/profiles/<sell.profileId>`, with `teachToken(t, sell)` and
    body `{ toClassId: to.classId }`, answers 200. The page now has
    `class.id` equal to `to.classId`; no set has `from`'s block id; the
    first lesson is in `to`'s block set with `status: 'completed'` and
    `open: false`; and reading it through route 2 answers 403
    `lesson_not_open`.
  - The read that records completion also asks for the certificate. These
    cases call the service, because the routes set no hook until Phase 5.
    Fixture: `seatClass` with `blocks: [{ startMs: -HOUR, endMs: HOUR }]`
    and plan `{ a: 0, b: null }`; a seat with a check-in row in block 0;
    the clock moved two hours on, so the class has ended;
    `completeLessons` for lesson A, so `completed_at` is still null. Build
    `new ClassLearningService(t.deps)`, set `onCompleted` to a function
    that records its argument, and call `page` with the learner's user row
    cast to `SessionUser` (the service reads its `id` only). The hook was
    called once with the enrollment id, `completed_at` is set, and the
    answer's certificate is `{ issued: null, needs: [], uncountedBlocks:
    [] }`, because this hook issues nothing.
  - Same fixture with a hook that throws: `page` still resolves with the
    same answer.
  - Same fixture with no check-in row: `page` does not call the hook, and
    `needs` is `['attendance']`. A call of `updateProgress` on the service
    that leaves that seat complete does call the hook once.
  - A read hands an unfinished certificate to the hook (S45). The first
    fixture of this group, with a `certificates` row inserted for the
    enrollment by a direct statement: a token of the case's own, a
    `pdfStorageKey`, the three names as text, `issuedAt` at the clock,
    `classId`, `className`, `classTimeZone` and `classSessions` from the
    class row and its block, and `emailedAt` null. `page` with the
    recording hook calls the hook once with the enrollment id, and the
    answer's certificate has `issued.token` equal to the row's token and
    empty `needs` and `uncountedBlocks`. After a direct update sets the
    row's `emailedAt`, a further `page` call does not call the hook
    again.
  - With `CLASSES` off (`createTestApp({ CLASSES: 'false' })`), learner
    routes 1 to 6 answer 404 for a signed-in learner.
- **Why:** "Routes" (`LearnerClassPage`); "The rule for open"; D2, D11,
  D14, S23, S26, S27, S35, S44, S45, S48; CUJ 3, 4, 7 and 11. The service
  cases check that completion found on a read reaches the certificate test
  in the same read, and that a read asks the hook to finish a certificate
  row that has no email yet.

#### 4.16 `apps/api/test/class-file-download.test.ts` (Create)

- **Change:** Cases for `GET /api/me/classes/:enrollmentId/files/:fileId`.
  Fixture: `seatClass` with plan `{ a: 'before', b: 1 }`; three ready PDFs
  from `t.createDocumentMedia(profileId)`; `t.classFile` puts one titled
  `Week 1: notes` in "before the class", one titled `Slides` in block 0
  and one titled `Worksheet.PDF` in block 1; one active seat.
  - An open file answers 200 with `{ download: { url, filename, expiresAt
    } }`. `filename` is `Week 1 notes.pdf`. `expiresAt` is 300 seconds
    after `t.now()`. The last entry of `t.storage.urlRequests` is `{ key:
    <the media row's storage key>, ttlSeconds: 300, downloadName: 'Week 1
    notes.pdf' }`, and `url` is what the fake storage returned for that
    key.
  - `downloadName`, called directly: `'Handout.PDF'` gives `Handout.pdf`;
    `'///'` gives `file.pdf`; a title of 130 letters gives its first 120
    and `.pdf`; `'a\u0000b   c'` gives `ab c.pdf`.
  - The file in block 1 answers 403 `file_not_open` with `details` `{
    reason: 'not_started', blockId: blockIds[1] }`. With the clock at the
    block's start, a learner with no attendance row gets 200 and
    `filename` `Worksheet.pdf`.
  - An overturned check-in closes nothing: after a check-in row in block
    0 and `overturn`, the file in block 0 still answers 200.
  - A file of another class answers 404, also when the learner has a seat
    in that class: a second `seatClass` of its own with one file; the
    learner's first seat id with the second class's file id is 404.
  - Another learner's token answers 404. A file id that is not a UUID
    answers 404, and so does a UUID that names no file.
  - A file whose media is not ready answers 409 `asset_not_ready`:
    `t.createDocumentMedia(profileId, { status: 'pending' })` put on the
    class with `t.classFile`.
  - A refunded seat answers 403 `enrollment_inactive` for every file, the
    one in "before the class" included.
  - A cancelled class. After `cancelClass`, an active seat still
    downloads the files of "before the class" and of block 0. The file in
    block 1 answers 403 `file_not_open` with `reason: 'class_cancelled'`,
    also once the clock has passed block 1's start.
  - A file taken off the class (its `class_files` row deleted) answers
    404.
- **Why:** S4, S8, S9, S48; "Security and privacy" (a file is found by
  its id and the seat's class in one query; a refunded seat is refused on
  the file route).

#### 4.17 `apps/api/test/class-entitlement.test.ts` (Modify)

- **Change:** The existing cases stay as they are: a seat's id answers
  404 on every self-paced route and earns no self-paced certificate. Add
  one case, with the file's existing fixture: the self-paced enrollment's
  id answers 404 on learner class routes 1 to 6 (`GET
  /api/me/classes/<id>`, the lesson, progress, attempt-start and submit
  routes with the fixture's `lessonA`, `textArtefactId` and `quizId`, and
  `GET .../files/00000000-0000-4000-8000-000000000000`), and the number of
  `artefact_progress` and `quiz_attempts` rows of that enrollment is the
  same before and after. Reword the head comment: a seat opens nothing
  through the self-paced routes; it opens its class's plan through the
  class routes; a self-paced enrollment opens nothing through the class
  routes.
- **Why:** "Security and privacy": a test asks every route of each kind
  with the other kind's id and expects 404.

#### 4.18 `apps/api/test/class-materials-guards.test.ts` (Modify)

- **Change:** This entry adds to the file Phase 3 creates. Add the two
  rules for reading a seat (shared definitions), with comments stripped
  first, as the file's other rules do.
  - `SEAT_READERS = ['services/class-access.service.ts',
    'services/class-learning.service.ts',
    'services/class-certificates.service.ts']`. The third file is created
    in Phase 5. It is named here already, and no case of this entry needs
    it to exist; the Phase 5 entry adds the case that it does.
  - Rule "seat read": outside `SEAT_READERS`, a
    `query.enrollments.findFirst(` or `findMany(` call whose receiver does
    not end in `learnerDb` and whose argument text has a `with:` that
    names `progress`, `attempts` or `certificate`.
  - Rule "seat progress": outside `SEAT_READERS`,
    `services/learning.service.ts` and `services/learning-core.ts`, any
    reference to `s.artefactProgress` or `s.quizAttempts`.

  Cases:
  - No file under `apps/api/src` breaks either rule. Today the one
    enrollment read with `certificate` is in `certificates.service.ts`,
    through `learnerDb`, and no file but `learning.service.ts` names the
    two progress tables.
  - `class-learning.service.ts` does make the read that "seat read"
    names, and `learning-core.ts` does name `s.artefactProgress`, so a
    moved file cannot pass for the wrong reason.
  - Each rule fires alone on a sample line.
  - Neither fires on a `learnerDb` read, on the seat reads Parts 1 and 2
    already make (`with: { user }`, `with: { class }`), or on words in a
    comment.

  The Phase 5 entry for this file adds the rule on certificate inserts.
- **Why:** D17: three services may read a seat's learning rows through
  `deps.db`, and a test holds every other file to the learner client.

### Phase 5: API: certificates and the certificates task

**Built on 2026-11-29**, in the working tree, and committed with Phases 3
and 4. The API typechecks with no error, its 62 test files and 785 tests
pass, and its build emits `dist/class-certificates.js`.
`release.service.ts` and `routes/certificates.ts` are not edited. Two
checks against the entries found two comments past 100 columns and three
tests weaker than their entries; all were fixed. The local walkthrough
after Phase 8 issued class certificates on a read of the class page and
through `POST /dev/class-certificates-run`, and found no fault in the API.
No Chinese sentence was added or changed beyond those the entries give.

**As built.** Where the build found an entry wrong or silent:

- **5.1, 5.13:** `certificate-pdf.ts` exports a type, `CertificateClass`,
  for the class shape. `helpers/class-certificates.ts` exports an unrelated
  type of the same name for its fixture, beside `CertificateLearner`.
- **5.2:** `classOfCertificate` tests each of the four columns against
  null, so an empty string counts as set.
- **5.5:** With an empty session list the email leaves out the dates
  paragraph; the entry did not cover that case.
- **5.6:** A missing user or course row in step 4 throws 404 `Class`. An
  `exists` answer after an insert conflict carries `completionRecorded`
  from step 2. The enrollment lock of step 5 selects only `class_id`.
- **5.6, a failed send:** When the claim's own update throws, `finish`
  writes the warn line "class certificate email not sent" and answers
  `unfinished: true`, with nothing to release. When the read or the send
  throws, the claim is released before the warn line is written.
- **5.6, the clock:** `recordCompletion` stamps `completed_at` with
  `deps.now()`, not the `now` that `tryIssue` was given. The two are one
  clock in the hourly task, and the dev route moves `deps.now` too.
- **5.7:** The hook's parameter is named `id`, because `enrollmentId` is
  the name of the path guard in `classRoutes`.
- **5.14:** A checker found that the code-point case could not fail, as its
  width left room for an even number of UTF-16 units. The width is now
  `10 * 16`, and the case asserts the exact cut text.
- **5.16:** The case of two calls at once runs on PGlite, which serialises
  the two transactions, so it does not test a race on Postgres.
- **5.16, 5.19:** A checker found two checks weaker than their entries. The
  audit row's metadata is now compared whole. The guard case finds the
  `query.enrollments` read whose `with:` names `certificate` with the
  file's own `ENROLLMENT_READ` and `balanced` helpers, as the checker's
  regular expression could match across two calls.
- **5.17:** With the dev endpoints off a sign-in answers no code, so that
  case writes its eligible seat with `ensureUser` and `enrolInClass`, and
  the seat has no token.
- **5.19:** No case of its own tests that no file breaks the certificate
  rule: the first case of the file runs every rule in `RULES`.

This phase issues the class certificate, with its PDF line, its footer and
its email, serves it on the learner certificate route, and adds the hourly
certificates task with its program and its dev route. It needs Phase 4's
`ClassAccessService`, `ClassLearningService` and test helpers, Phase 3's
`planLessons` test helper and `classScreen` link, Phase 2's
`classCertificateEarned` and constants, and Phase 1's columns on
`certificates`. It ends with `npx turbo run typecheck test
--filter=@elevate/api`: Teach is expected to typecheck again only in Phase
6 and the learner app in Phase 7, so the command is kept to the API.

#### 5.1 `apps/api/src/lib/certificate-pdf.ts` (Modify)

- **Change:**
  1. `CertificateInput` gains `class?: { name: string; timeZone: string;
     sessions: { startsAt: string; endsAt: string }[] } | null`. The times
     are ISO strings, the shape of `CertificateView.class` (shared
     definitions), so one value serves the view, the PDF and the email.
  2. Export `classDatesLabel(cls: { timeZone: string; sessions: {
     startsAt: string; endsAt: string }[] }): string`. It takes the
     earliest `startsAt` and the latest `endsAt` of the list and formats
     each with `toLocaleDateString('en-SG', { day: 'numeric', month:
     'long', year: 'numeric', timeZone: cls.timeZone })`. The dates part is
     `<first> to <last>`, or `<first>` alone when the two formatted strings
     are equal. The count part is `1 session` for one session and
     `<n> sessions` otherwise. It answers `<dates>, <count>`, for example
     `3 March 2027 to 24 March 2027, 4 sessions`. An empty list answers an
     empty string.
  3. Export `fitClassLine(name: string, tail: string, widthAt: (text:
     string, size: number) => number, maxWidth: number): { text: string;
     size: 12 | 10 }`. Steps:
     - The line is `<name> (<tail>)`. With an empty `name` it is `tail`
       alone; with an empty `tail` it is `name` alone.
     - When `widthAt(line, 12) <= maxWidth`, answer the line at size 12.
     - Otherwise, when `widthAt(line, 10) <= maxWidth`, answer it at
       size 10.
     - Otherwise cut the name. Split it into code points with the spread
       operator. Remove the last one, trim trailing white space, and try
       `<cut>... (<tail>)`, where the mark is three full stops and is
       measured with the rest. Repeat until the line fits at size 10 or
       the cut name is empty. An empty cut name answers `tail` alone at
       size 10.
  4. Export `certificateFooter(hasClass: boolean): string`. For true it
     answers S32's sentence: "Recorded as present at every session of
     this class, and completed the lessons it covers. Single tier, no
     scheme claim attached." For false it answers today's sentence,
     unchanged: "Elevate verifies completion of self-directed online
     courses. Single tier, no scheme claim attached."
     `renderCertificatePdf` draws `certificateFooter(!!input.class)` in
     place of the inline string, at the footer's present position, size,
     font and colour.
  5. In `renderCertificatePdf`, when `input.class` is set:
     - `picked = await chain.pick(input.class.name, text)`: the base font
       is `text` (Inter Regular), as for the "taught by" line.
     - `fit = fitClassLine(picked.text, classDatesLabel(input.class), (t,
       size) => picked.font.widthOfTextAtSize(t, size), width - 200)`.
     - When `fit.text` is not empty, draw it with `centre(fit.text,
       picked.font, fit.size, afterTitle - 60, COLORS.inkSecondary)`. The
       whole line is drawn in the picked font, as the "taught by" line is.
     - The issue date is drawn at `afterTitle - 84`, with the font, size
       and colour it has today.
     - The footer is `certificateFooter(true)`, by item 4.
  6. Without `input.class`, every drawn string and every position is as
     today; the footer is `certificateFooter(false)`, today's sentence.
     `doc.setTitle`, the heading, the "has completed" line and the
     verification block do not change in either case.
- **Why:** "The PDF and the verify page gain a class line: the class's
  name, its dates (S28) and the number of its sessions"; S32 gives the
  footer. The three exported functions make the wording of the line, the
  cut rule and the two footer sentences testable without reading text
  back out of a PDF. A self-paced certificate is unchanged.

#### 5.2 `apps/api/src/services/certificates.service.ts` (Modify)

- **Change:** The Phase 4 entry for this file makes `view` public and has
  it answer `class: null`, so that the API typechecks from Phase 4. This
  entry replaces that null with the certificate's class, adds the class
  to a reprint, and exports what `ClassCertificatesService` needs.
  1. Export the type alias `CertificateRow` and the module helper
     `displayName`. Both exist in the file today and are not exported.
  2. Export `classOfCertificate(row: CertificateRow):
     CertificateView['class']`. When `row.classId`, `row.className`,
     `row.classTimeZone` and `row.classSessions` are all set, it answers
     `{ name: row.className, timeZone: row.classTimeZone, sessions:
     row.classSessions }`. Otherwise it answers `null`. The sessions are
     answered in the stored order, which is earliest first: the order
     core's doc comment on `CertificateView.class` gives, and the order
     `tryIssue` writes.
  3. `view` answers `class: classOfCertificate(row)` in place of the
     `class: null` of the Phase 4 entry. A self-paced row still answers
     `class: null`. `verify` builds its answer with `view`, so the verify
     route carries the class with no further change.
  4. `refreshName` loses `private`. Its `renderCertificatePdf` input gains
     `class: classOfCertificate(certificate)`, so a reprint keeps the
     class line. Nothing else in it changes; it already gives the
     renderer the fallback fonts.
  5. `issueForEnrollment`, `forEnrollment`, `verify`, `pdf` and
     `routes/certificates.ts` do not change. `issueForEnrollment` reads
     the enrollment through `deps.learnerDb` and is not used for a seat.
     `pdf` answers 404 for a row with no stored PDF, so a class
     certificate's PDF link answers 404 until
     `ClassCertificatesService` has stored the file.
- **Why:** D13, S27, S28; "The PDF and the verify page gain a class
  line"; "The existing `issueForEnrollment` is not used for a seat".

#### 5.3 `packages/i18n/src/messages/areas/email.en.ts` (Modify)

- **Change:** The Phase 3 entry for this file adds the keys of its
  emails. This entry adds four keys after the `email.certificate.*`
  block, under a comment that names the placeholders: `{className}` is
  the class's name; `{name}` is the name printed on the certificate;
  `{course}` and `{teacher}` are as in the certificate email; `{start}`,
  `{end}` and `{date}` are dates in the class's time zone. Add "the class
  certificate" to the list of emails in the file's head comment. The
  verify line and the button reuse `email.certificate.verify` and
  `email.certificate.button`.
  - `email.classCertificate.title`: Your class certificate: {className}
  - `email.classCertificate.congrats`: Congratulations, {name}. You were
    recorded as present at every session of "{className}" and completed
    the lessons it covers. The class teaches "{course}" by {teacher}.
  - `email.classCertificate.dates`: The class ran from {start} to {end}.
  - `email.classCertificate.date`: The class was held on {date}.
- **Why:** S14: a certificate issued emails the learner. A new string in
  a learner email is a key in the `email` area. The congratulation
  sentence follows S32 and D2: the certificate records presence and the
  lessons the class covers, which may be part of the course.

#### 5.4 `packages/i18n/src/messages/areas/email.zh.ts` (Modify)

- **Change:** The Phase 3 entry for this file adds the keys of its
  emails. This entry adds the same four keys as the English file, with
  the same placeholders. Three sentences are carried over and are signed
  off; they sit under the comment "drafted by Claude; signed off by the
  author on 2026-11-27". One is new; it sits under the comment "drafted
  by Claude; signed off by the author on 2026-11-28".
  - `email.classCertificate.title`: 您的班级证书：{className}
  - `email.classCertificate.congrats` (new):
    恭喜您，{name}！您在“{className}”的每个课节均被记录为出席，并完成了
    该班级涵盖的课时。该班级讲授 {teacher} 的“{course}”。
    The value is one string with no line break.
  - `email.classCertificate.dates`: 班级上课日期：{start} 至 {end}。
  - `email.classCertificate.date`: 班级上课日期：{date}。
- **Why:** Every new learner string is in English and Chinese, and the
  catalog test fails on a key one language lacks. The glossary gives 课节
  for a session, 课时 for a lesson and 班级 for a class.

#### 5.5 `apps/api/src/emails/class-certificate.ts` (Create)

- **Change:** `classCertificateEmail(input: { to: string; locale: Locale;
  learnerUrl: string; enrollmentId: string; learnerName: string; course:
  string; teacher: string; class: { name: string; timeZone: string;
  sessions: { startsAt: string; endsAt: string }[] }; verifyUrl: string
  }): MailMessage`, built with `simpleEmail` and `translate`, with
  `locale` passed to `simpleEmail`.
  - Title: `email.classCertificate.title` with `className`.
  - A date is formatted by a helper in this file: `new
    Intl.DateTimeFormat(intlLocale(locale), { timeZone, day: 'numeric',
    month: 'long', year: 'numeric' })`. `start` is the earliest
    `startsAt` of the sessions and `end` is the latest `endsAt`.
  - Paragraphs, in order: `email.classCertificate.congrats` with `name`,
    `className`, `course` and `teacher`; then
    `email.classCertificate.dates` with `start` and `end`, or
    `email.classCertificate.date` with `date` when the two formatted
    dates are equal; then `email.certificate.verify` with `url`.
  - Button: label `email.certificate.button`, link
    `classScreen(learnerUrl, enrollmentId)` followed by `/certificate`,
    which is `<learnerUrl>/class/<enrollmentId>/certificate`.
    `classScreen` is the function the Phase 3 entry for
    `apps/api/src/emails/class-sales.ts` exports. The learner app's
    screen at that address is Phase 7's
    `apps/learner/src/app/class/[enrollmentId]/certificate.tsx`.
  - The head comment says that every name and title in the email was
    typed by a person and goes in only through `simpleEmail`, which
    escapes it, and that the email carries no joining link (S11).
- **Why:** S14; "The new learner emails (details changed, class
  certificate) are built with `simpleEmail`, in `users.locale ?? 'en'`,
  from keys in the `email` area". The email keys of this file belong to
  this phase (shared definitions).

#### 5.6 `apps/api/src/services/class-certificates.service.ts` (Create)

- **Change:** `export class ClassCertificatesService`: the issuer of the
  class certificate and the home of the certificates task's run.
  `tryIssue` is the only code that inserts a certificate with a class.
  A failure to make the PDF or to send the email is logged and never
  stops an issued certificate being answered (S45).

  **Construction.** `constructor(deps: Deps, options: { lock?:
  TakeRunLock; cap?: number } = {})`. `RunLock` and `TakeRunLock` are
  imported as types from `release.service.ts`; nothing else comes from
  that file, and it is not edited. The service builds a
  `ClassAccessService`, a `ClassLearningService` and a
  `CertificatesService`. Its own `ClassLearningService` has no
  `onCompleted` set, so recording completion from here cannot call back
  into this service. The cap defaults to core's
  `CLASS_CERTIFICATE_RUN_CAP`; the look-back is core's
  `CLASS_CERTIFICATE_LOOKBACK_MS`.

  **Module exports.** `CLASS_CERTIFICATES_LOCK_KEY = 7_310_258_422`, one
  above `RELEASE_LOCK_KEY`. `classCertificatesRunLock(db: Deps['db']):
  TakeRunLock`: a copy of `advisoryRunLock` of `release.service.ts` with
  this key and a `WeakSet` of its own, so neither program's lock refuses
  the other. `type IssueResult = { status: 'not_earned' | 'issued' |
  'exists'; certificate: CertificateRow | null; completionRecorded:
  boolean; finished: boolean; unfinished: boolean }`. `type RunResult =
  { status: 'locked' } | { status: 'finished'; completionsRecorded:
  number; certificatesIssued: number; certificatesFinished: number;
  failed: number; capped: boolean }`. `CertificateRow` comes from
  `certificates.service.ts`.

  **`tryIssue(enrollmentId: string, now: Date): Promise<IssueResult>`.**
  `certificate` is null only for `not_earned`. `finished` is true when
  this call stored a PDF or sent the email for a row that existed before
  the call. `unfinished` is true when the row is left without a PDF or
  without an email because a step of `finish` failed in this call.
  1. Read the `certificates` row of the enrollment through `deps.db`.
     When one exists: `done = await this.finish(row)`; answer `{ status:
     'exists', certificate: done.row, completionRecorded: false,
     finished: done.finished, unfinished: done.unfinished }`. No state of
     the seat is tested (D13, S27).
  2. `recorded = (await learning.recordCompletion(enrollmentId))
     .recorded` (S23). `recordCompletion` is the method of the Phase 4
     entry for `class-learning.service.ts`: it takes no user, answers `{
     completedAt, recorded }`, records completion for an active seat
     only, calls no hook, and throws 404 for an id that is not a class
     enrollment.
  3. Test without a lock: `facts = await access.forSeat(enrollmentId, {
     now })`. `facts` is Phase 4's `SeatFacts`: this service reads its
     `seat`, `classRow`, `blocks` and `input`. When
     `classCertificateEarned(facts.input).earned` is false, answer
     `not_earned` with `completionRecorded: recorded` and both flags
     false. Core's function tests the seat's and the class's status
     itself, so nothing here does.
  4. Read, outside the transaction and through `deps.db`, what the
     snapshot needs: the user's `name` and `email` (by
     `facts.seat.userId`), the course's `title` and its profile's
     `displayName` (by `facts.seat.courseId`). The teacher's name on the
     certificate is the profile's display name (S15).
  5. One transaction on `deps.db`:
     - Select the `classes` row by `facts.classRow.id` with
       `.for('update')`, then the `enrollments` row by `enrollmentId`
       with `.for('update')`. The class is locked first, as every
       transaction that locks both does.
     - When the enrollment's `classId` is not that class, answer
       `not_earned` as in step 3: the seat was moved, and the next call
       reads its new class.
     - `again = await access.forSeat(enrollmentId, { tx: tx as unknown
       as Tx, now })`, with the type `Tx` imported from
       `./seat-refunds.service` (it is `Deps['db']`), the cast
       `ClassesService.update` already uses. `forSeat` types its `tx`
       option as `Deps['db']`, and a Drizzle transaction is not
       assignable to it without the cast. When
       `classCertificateEarned(again.input).earned` is false, answer
       `not_earned` as in step 3.
     - Insert into `certificates` with
       `.onConflictDoNothing().returning()`: `enrollmentId`; `token:
       certificateToken()`; `pdfStorageKey: null`; `learnerName:
       displayName(user)`; `courseTitle`; `teacherName`; `issuedAt: now`;
       `classId: again.classRow.id`; `className: again.classRow.name`;
       `classTimeZone: again.classRow.timeZone`; `classSessions`: one `{
       startsAt, endsAt }` pair of ISO strings (`toISOString()`) for each
       row of `again.blocks`, earliest first, the order `forSeat` reads
       the blocks in; `emailedAt: null`. The four class columns are
       always written together, in this one insert: Phase 1 gives them
       no CHECK constraint, and `classOfCertificate` reads a row that
       lacks any of them as a self-paced one.
     - When a row came back, insert the audit row with
       `tx.insert(s.auditLog)` in the same transaction, not through
       `recordAudit`, which writes on `deps.db`: `actorId: null`, action
       `certificate.issue`, `entityType: 'certificate'`, `entityId` the
       row's id, `profileId: null`, metadata `{ enrollmentId, classId }`.
  6. After the commit, when the insert won: `trackEvent` with `userId:
     facts.seat.userId`, name `ANALYTICS_EVENTS.certificateIssued` and
     properties `{ courseId, classId, certificateId }`.
  7. Take the row: this call's, or the one read by `enrollmentId` when
     the insert met a conflict. `done = await this.finish(row)`. When
     this call inserted it, answer `{ status: 'issued', certificate:
     done.row, completionRecorded: recorded, finished: false, unfinished:
     done.unfinished }`. Otherwise answer `exists` with `finished:
     done.finished` and `unfinished: done.unfinished`.

  **`private finish(row: CertificateRow): Promise<{ row: CertificateRow;
  finished: boolean; unfinished: boolean }>`.** It never throws. It runs
  for every caller that holds a row, and it answers the row as it stands
  afterwards.
  - `cls = classOfCertificate(row)`. A row with `revokedAt` set, or
    for which `cls` is null (a self-paced row): nothing; both flags
    false.
  - **The PDF step**, when `pdfStorageKey` is null. Inside one try block:
    - `pdf = await renderCertificatePdf({ learnerName: row.learnerName,
      courseTitle: row.courseTitle, teacherName: row.teacherName,
      issuedAt: row.issuedAt, verifyUrl:
      certificates.verifyUrl(row.token), token: row.token, class: cls
      }, { fallbackFonts: await
      listFallbackFonts(deps.env.CERTIFICATE_FALLBACK_FONTS) })`. The
      second argument is what `issueForEnrollment` and `refreshName`
      pass; without it a Chinese name would not be drawn.
    - `key = 'certificates/<enrollmentId>/<token>.pdf'`;
      `deps.storage.put(key, pdf, 'application/pdf')`.
    - `update certificates set pdf_storage_key = key where id = row.id
      and pdf_storage_key is null`.
    - `finished` becomes true and the row answered carries the key.

    On a throw: one `warn` line "class certificate PDF not stored" with
    `{ certificateId, enrollmentId, error }` (the error's message);
    `unfinished` becomes true; the email step is skipped.
  - **The email step**, when the row has a PDF key and `emailedAt` is
    null. The email waits for the PDF so that the link the learner
    follows finds one.
    - Claim: `update certificates set emailed_at = deps.now() where id =
      row.id and emailed_at is null returning id`. When no row comes
      back, another caller holds the claim: stop, with no flag changed.
    - Read the recipient through `deps.db`: the enrollment by
      `row.enrollmentId` with its user's `email` and `locale`.
    - `deps.mailer.send(classCertificateEmail({ to: user.email, locale:
      user.locale ?? 'en', learnerUrl: deps.env.LEARNER_URL,
      enrollmentId: row.enrollmentId, learnerName: row.learnerName,
      course: row.courseTitle, teacher: row.teacherName, class: cls,
      verifyUrl: certificates.verifyUrl(row.token) }))`. The names come
      from the row's snapshot, not from the user row.
    - `finished` becomes true and the row answered carries `emailedAt`.

    When the read or the send throws: release the claim with `update
    certificates set emailed_at = null where id = row.id`; one `warn`
    line "class certificate email not sent" with `{ certificateId,
    enrollmentId, error }`; `unfinished` becomes true. When the release
    itself throws, one `error` line "class certificate email claim not
    released" with the same fields.

  **`forSeat(user: SessionUser, enrollmentId: string):
  Promise<CertificateView>`**, for the learner certificate route.
  1. Read the enrollment through `deps.db` by `id`, `userId: user.id`
     and `classId: { isNotNull: true }`, with `certificate` and the
     user's `name` and `email`. None: `errors.notFound('Class')`. The
     seat's status is not tested (S27).
  2. With a certificate row: `done = await this.finish(row)`. Then, in a
     try block, answer `await certificates.refreshName(user, done.row,
     enrollment.user)`. When `refreshName` throws, write one `warn` line
     "class certificate not reprinted" with `{ certificateId,
     enrollmentId, error }` and answer `certificates.view(done.row)`.
  3. With no row: `result = await this.tryIssue(enrollmentId,
     deps.now())`. `issued` or `exists` answers
     `certificates.view(result.certificate)`. `not_earned` throws
     `errors.notFound('Certificate')`, which is 404 `not_found`.

  **`candidates(now: Date): Promise<{ ids: string[]; capped: boolean
  }>`.** Public, so a test can replace it. `since = now - look-back`.
  - Group (a), the unfinished certificates: `enrollment_id` of every
    `certificates` row where `class_id is not null`, `revoked_at is
    null`, and `pdf_storage_key is null` or `emailed_at is null`. Order:
    `issued_at` descending, then `id`. Limit: `cap + 1`.
  - Group (b), read only when (a) answered at most `cap` rows, with the
    limit `cap + 1` less the size of (a): `id` of every `enrollments`
    row with `status = 'active'` and a class whose `status` is
    `published`, with no `certificates` row, where either
    - the latest `ends_at` among the class's `class_blocks` is at or
      before `now` and at or after `since`; or
    - an `attendance_events` row exists for that enrollment and that
      class with `type = 'manual_mark'` and `created_at >= since`.

    Order: `random()`, so that a cap does not leave out the same seats
    every hour.
  - The list is (a) then (b). `capped` is true when the list is longer
    than `cap`. `ids` is its first `cap` entries. So when (a) alone
    fills the cap, only unfinished certificates are processed in that
    run, newest first, and `capped` is true.

  **`run(now: Date): Promise<RunResult>`.**
  1. Take the lock: `options.lock ?? classCertificatesRunLock(deps.db)`.
     Held elsewhere: one `info` line "class certificates run skipped:
     another run holds the lock" with `event:
     'class_certificates_run_locked'`; answer `{ status: 'locked' }`.
     No finished line is written, so a task that never gets the lock
     raises the alarm.
  2. `{ ids, capped } = await this.candidates(now)`.
  3. For each id, inside try and catch: `r = await this.tryIssue(id,
     now)`. Count `completionsRecorded` when `r.completionRecorded`;
     `certificatesIssued` when `r.status` is `issued`;
     `certificatesFinished` when `r.status` is `exists` and
     `r.finished`; `failed` when `r.unfinished` or when the call threw.
     A seat can count in `certificatesIssued` and in `failed` in one
     run: its row was written and its PDF or email was not. A throw
     writes one `warn` line "class certificate not issued in a run" with
     `{ enrollmentId, error }`, and the loop goes on.
  4. One `info` line "class certificates run finished" with `event:
     'class_certificates_run_finished'` and the five fields
     `completionsRecorded`, `certificatesIssued`, `certificatesFinished`,
     `failed` and `capped`. Answer them with `status: 'finished'`. The
     line is written by every run that got the lock and reached this
     step, also when `candidates` answered no id: the alarm of Phase 8
     counts these lines and nothing else. The logger writes the data's
     keys at the top level of its JSON line, so `event` is a top-level
     field, as `release_run_finished` is.
  5. Release the lock in `finally`.

  `run` throws only when taking the lock or `candidates` throws. It then
  writes no finished line; the program logs
  `class_certificates_run_failed`.

  The file holds no update or delete of `attendance_events` and sets no
  enrollment's `class_id`. It reads no lesson: completion is recorded by
  `ClassLearningService`.
- **Why:** "Progress, completion and the certificate" (issuing steps 1
  to 5, the callers, the task); D3, D11, D13, D16; S13, S15, S22, S23,
  S27, S28, S29, S45; the log events and the candidates (shared
  definitions). ADR 013 gives the lock order.

#### 5.7 `apps/api/src/routes/classes.ts` (Modify)

- **Change:** The Phase 4 entry for this file adds the six learning
  routes and builds `const learning = new ClassLearningService(deps)`
  inside `classRoutes(deps)`. This entry adds the certificate: the hook
  and the seventh learner route.
  1. Build `const certificates = new ClassCertificatesService(deps)`
     beside `learning`.
  2. Set `learning.onCompleted`, which is null until here, to `async
     (enrollmentId) => { await certificates.tryIssue(enrollmentId,
     deps.now()) }`. The function has no catch of its own.
     `ClassLearningService` awaits the hook inside a `try` and logs a
     throw as "class certificate hook failed" (the Phase 4 entry for
     `class-learning.service.ts`). So a progress write, or a read of the
     class page, that has already done its own work is not failed by the
     certificate. From here on, a seat that is eligible when the class
     page is read gets `certificate.issued` in that same answer, unless
     the issue failed. The Phase 4 service also calls the hook for a
     seat whose certificate row is unfinished (no PDF or no email, and
     not revoked), after a completing write and on a read of the class
     page; step 1 of `tryIssue` then runs `finish` for that row.
  3. Add `GET /:enrollmentId/certificate` to the chain, after the file
     route, with `requireUser()`, `enabled` and the existing
     `enrollmentId` guard. It calls
     `certificates.forSeat(ensureUser(c.get('user')),
     c.req.param('enrollmentId'))` and returns `c.json({ certificate },
     200)`. With `CLASSES` off, `enabled` answers 404, as on the other
     six.
  4. The file comment's list of routes gains the certificate route:
     "the class certificate, issued if now earned".
- **Why:** "Routes", the learner table: `GET /certificate`. "Callers":
  the class learning service after any write that leaves the seat
  complete, and a read of the class page or of the certificate when the
  seat is found eligible with no certificate.

#### 5.8 `apps/api/src/services/analytics.service.ts` (Modify)

- **Change:** In `summary`, the drop-off query (`starts`): the `where`
  keeps its test of the event name and gains a second one, joined with
  `and`: a `sql` fragment that reads `->>'classId' is null` on
  `s.analyticsEvents.properties`. `and` and `sql` are already imported.
  Add a one-line comment: a class seat's events carry `classId` and are
  left out, as class enrollments are left out of the completion numbers.
  No other query changes.
- **Why:** "Learning through a seat": every analytics event a seat
  writes carries `classId`, and the one self-paced summary a seat event
  could move, the drop-off query, leaves those events out.

#### 5.9 `apps/api/src/class-certificates.ts` (Create)

- **Change:** The certificates task's program, in the shape of
  `src/release.ts`: `loadEnv()`, `createDeps(env)`, then `await new
  ClassCertificatesService(deps).run(new Date())` in a `try`. On a
  throw: one `error` line "class certificates run failed" with `event:
  'class_certificates_run_failed'` and `error: error instanceof Error ?
  error.message : String(error)`, the two fields `release_run_failed`
  carries in `src/release.ts`; and exit code 1. `deps.close()` in
  `finally`, then `process.exit(code)`. Exit 0 for `locked` and for
  `finished`, including a run in which seats were counted in `failed`.
  The program writes no line of its own for those two: `run` has
  written `class_certificates_run_locked` or
  `class_certificates_run_finished`.

  Head comment: a schedule starts the program once an hour as a one-off
  task from the API's image, whose task definition has the command `node
  dist/class-certificates.js`; it connects as `elevate_api` with
  `DATABASE_URL`. Its lock, its schedule, its scheduler role and its log
  events are its own. It shares with the release job the image, the
  database user, the log group, the SNS topic and address its one alarm
  sends to, and the metric namespace. A stopped certificates task does
  not stop a release run, and a stopped release job does not stop a
  certificates run. The comment does not say that the task shares no
  alarm with the release job: the alarm is the task's own, and the
  topic it sends to is shared. It ends with the exit codes above.

  The program has no unit test: `run` is tested in
  `apps/api/test/class-certificates-run.test.ts`, and the rollout starts
  one run by hand on staging and reads its log line.
- **Why:** D16, S29: a program of its own, run on a schedule from the
  API's image. "Progress, completion and the certificate" lists what is
  its own and what it shares. Phase 8's task definition
  (`infra/terraform/modules/environment/api.tf`) has the command `node
  dist/class-certificates.js`, and its alarm (`alarms.tf` in that
  folder) counts the finished lines that `run` writes, in the release
  job's metric namespace, and sends to the release alarms' topic.

#### 5.10 `apps/api/tsup.config.ts` (Modify)

- **Change:** Add `'src/class-certificates.ts'` to `entry`, after
  `'src/release.ts'`. The comment says eight entries and names the new
  one: `class-certificates`, the certificates task that a schedule
  starts every hour to issue class certificates. `package.json` does not
  change.
- **Why:** The program is built to `dist/class-certificates.js` the way
  `dist/release.js` is.

#### 5.11 `apps/api/Dockerfile` (Modify)

- **Change:** Comment only. Add to the list of entry files in the head
  comment: `dist/class-certificates.js`, the certificates task, which
  its own task definition runs as its command on a schedule every hour.
  No instruction changes: the `COPY` of `dist` already carries every
  entry.
- **Why:** The image comment lists every entry file the image runs.

#### 5.12 `apps/api/src/routes/dev.ts` (Modify)

- **Change:** Add `POST /class-certificates-run` to `devRoutes`,
  validated with `releaseRunSchema`, the schema `/release-run` uses: an
  optional body with an optional `now`, an ISO date-time with an offset.
  `now` is the body's value or `deps.now()`. It returns `c.json({ run:
  await new ClassCertificatesService({ ...deps, now: () => now
  }).run(now) }, 200)`. A `now` that is not a date-time answers 400 from
  `validate`. The file comment gains a paragraph: the route runs the
  certificates task inside the API with its clock moved, for instance
  past the 7 days of a manual mark; page reads still use the real clock.
- **Why:** The components list gives `routes/dev.ts` this job: "runs
  the certificates task at a given time". The walkthrough of CUJ 6 needs
  a run after a mark's 7 days, and nothing else can move the task's
  clock.

#### 5.13 `apps/api/test/helpers/class-certificates.ts` (Create)

- **Change:** Not a test. Fixture helpers for the two certificate
  suites and the analytics suite of this phase. Each takes the test app
  `t` of `helpers/test-app.ts`. A module counter numbers the email addresses.
  - `recordingLogger(): { log: Logger; lines: { level: string; msg:
    string; data?: Record<string, unknown> }[] }`: a logger that keeps
    what it is given. `release.test.ts` has the same function as a local
    one; that file is not edited.
  - `certificateClass(t, options?: { name?: string; days?: number[] })`.
    Steps: `t.createProfile('cert-owner-<n>@example.com', { displayName:
    'Daniel Goh' })`; `t.createCourse(profile.id, { status: 'live',
    title: 'Wheel throwing' })`, which makes two lessons; `t.createClass(
    profile.id, course.courseId, { name: options.name ?? 'Saturday
    wheel', blocks, plan: false })`, where `blocks` is `block(day)` of
    `helpers/selling.ts` for each of `options.days ?? [1, 2]`, so each
    block is two hours long and starts that many days after the test
    clock; then `t.planLessons(classId, [{ lessonId: lessonA, blockId:
    <the first block> }, { lessonId: lessonB, blockId: <the last block>
    }])`. `plan` and `planLessons` are what the Phase 3 entry for
    `helpers/test-app.ts` adds. `plan: false` keeps the fixture's plan
    to the two rows written here; `planLessons` would otherwise move the
    default row of `lessonA`, which gives the same plan. It reads the
    class's `class_blocks` rows and answers `{ ownerEmail, profileId,
    courseId, lessonA, lessonB, textArtefactId, classId, className,
    blockIds, blocks: { id, startsAt, endsAt }[], lastEndsAt }`, blocks in
    start order. `className` is the name the class was made with. The class is published and in person, and its instructor is
    the profile's owner, which is what `createClass` does by default.
  - `certificateLearner(t, fixture, options?: { name?: string; locale?:
    'zh' })`. Steps: `t.ensureUser('cert-learner-<n>@example.com',
    options.name ?? 'Grace Lim')`; `token = await t.learnerToken(email)`;
    with `locale`, a direct update of `users.locale` after the sign-in;
    `t.enrolInClass(email, fixture.classId)`, which writes an active
    class enrollment straight to the database. Answers `{ email, userId,
    enrollmentId, token }`.
  - `attend(t, learner, fixture, index, type: 'check_in' | 'manual_mark'
    = 'check_in')`: moves the clock to 10 minutes after that block's
    start with `t.setClock`, then writes the row with `attendance(t,
    learner, fixture.classId, fixture.blockIds[index], type)` of
    `helpers/selling.ts`. Answers the row.
  - `completeAll(t, learner, fixture)`: `completeLessons(t,
    learner.enrollmentId, [fixture.lessonA, fixture.lessonB])`, with
    `completeLessons` of `helpers/class-learning.ts` (Phase 4), which
    takes the lesson ids, writes completed progress for their live
    artefacts and sets no `completed_at`. The suites below say "lessons
    complete" for this call.
  - `earn(t, learner, fixture)`: `attend` for every block in order;
    `completeAll(t, learner, fixture)`; then `t.setClock` to one minute
    after `fixture.lastEndsAt`. After it, the seat has no certificate
    row and lacks nothing for one but a recorded completion: its
    `completed_at` is null, and `tryIssue` records it first.
  - `certificateEmails(t, learner, fixture, locale: Locale = 'en')`:
    the entries of `t.mailer.sent` addressed to `learner.email` whose
    subject equals `translate(locale, 'email.classCertificate.title', {
    className: fixture.className })`. The fixture's sign-in
    email and the manual-mark email are so left out of a count.
- **Why:** The certificate suites need a seat that has attended every
  block and completed every planned lesson of a class that has ended.
  No seat is bought through checkout, so no fixture depends on the
  class being on sale.

#### 5.14 `apps/api/test/certificate-pdf.test.ts` (Modify)

- **Change:** New cases. The existing ones, which pass no `class`, are
  not edited.
  - `classDatesLabel`, four sessions in `Asia/Singapore`, the first
    starting `2027-03-03T02:00:00.000Z` and the last ending
    `2027-03-24T04:00:00.000Z`: expects `3 March 2027 to 24 March 2027,
    4 sessions`.
  - One session, from `2027-03-03T02:00:00.000Z` to
    `2027-03-03T04:00:00.000Z` in `Asia/Singapore`: expects `3 March
    2027, 1 session`.
  - Two sessions on that day: expects `3 March 2027, 2 sessions`.
  - A session from `2027-03-02T17:00:00.000Z` to
    `2027-03-02T19:00:00.000Z`: expects `3 March 2027, 1 session` in
    `Asia/Singapore` and `2 March 2027, 1 session` in `UTC`.
  - A list given out of order uses its earliest start and latest end.
  - An empty list answers an empty string.
  - `fitClassLine` with a fake `widthAt` of `text.length * size`: a line
    that fits at size 12 comes back whole at 12.
  - A line too wide at 12 and not at 10 comes back whole at 10.
  - A line too wide at 10 comes back at 10 with the name cut from the
    end and followed by `...`, with `(tail)` whole, at most `maxWidth`
    wide; the same answer with one more character of the name would be
    wider than `maxWidth`.
  - A cut that lands after a space leaves no space before `...`.
  - A name made of characters outside the basic plane is cut at whole
    code points: the answer holds no lone surrogate.
  - An empty name answers `tail` alone; an empty `tail` answers the name
    alone.
  - `certificateFooter(true)` equals S32's sentence whole: "Recorded as
    present at every session of this class, and completed the lessons it
    covers. Single tier, no scheme claim attached."
  - `certificateFooter(false)` equals "Elevate verifies completion of
    self-directed online courses. Single tier, no scheme claim
    attached."
  - `renderCertificatePdf` with `class` (a name, `Asia/Singapore`, two
    sessions) returns bytes that start with `%PDF-`.
  - A Chinese class name with a fallback font path that does not exist
    does not throw.
  - A class name of 300 characters does not throw.
  - Skipped when the macOS font the file already names is absent, as
    the existing fallback case is: a Chinese learner name and a Chinese
    class name with that font as the fallback return a PDF.
- **Why:** S28, S32; the class line's wording, its cut rule and the two
  footer sentences are fixed by the entry for
  `apps/api/src/lib/certificate-pdf.ts` and checked here.

#### 5.15 `apps/api/test/certificates-earnings.test.ts` (Modify)

- **Change:** In "issues a certificate on completion with a public
  verify URL and PDF", assert `class: null` on the route's
  `certificate` and on the verify answer's `certificate`. The reprint
  assertions at the end of the same case are not edited and are expected
  to hold.
- **Why:** A self-paced certificate is unchanged apart from the new
  null field.

#### 5.16 `apps/api/test/class-certificates.test.ts` (Create)

- **Change:** Cases for `tryIssue`, `finish`, the certificate route and
  the email. A fresh `createTestApp()` in `beforeEach`, closed in
  `afterEach`. Fixtures come from `helpers/class-certificates.ts`:
  `fixture = await certificateClass(t)`, `learner = await
  certificateLearner(t, fixture)`, then `earn` or single `attend` calls.
  `issuer` is `new ClassCertificatesService(t.deps)`. "Route" below is
  `GET /api/me/classes/<enrollmentId>/certificate` with the learner's
  token. "One email" and "no email" below count the entries of
  `certificateEmails(t, learner, fixture)`. A spy made with `vi.spyOn`
  is restored with `mockRestore()` at the end of its case.

  The file mocks `../src/lib/certificate-pdf` with `vi.mock` and
  `importOriginal`: every export is the original, and
  `renderCertificatePdf` is a `vi.fn` that calls the original. So a case
  can read the arguments of a render, and every PDF is still made.

  Not earned. Each case expects `status: 'not_earned'`, no
  `certificates` row and no email:
  - The class has not ended: both blocks attended, lessons complete, the
    clock one minute before `lastEndsAt`.
  - A block the learner missed: `attend` for block 0 only, lessons
    complete, the clock past the end.
  - An open manual mark: block 0 by check-in, block 1 by `attend(...,
    'manual_mark')`, lessons complete, the clock one minute past the
    end. Then the clock is set to the mark's `createdAt` plus core's
    `DISPUTE_WINDOW_MS` plus one minute, and the same call answers
    `issued`.
  - A mark disputed and upheld (S13). Block 0 by check-in. With the
    clock inside block 1, the owner marks the learner through `POST
    /api/teach/profiles/<profileId>/classes/<classId>/blocks/<blockId>/
    learners/<enrollmentId>/manual-mark`, body `{ reasonCode:
    'phone_not_working', idDocumentType: 'nric' }`, with the token of
    `t.signIn(fixture.ownerEmail, 'teach')`. The learner disputes it
    through `POST /api/me/classes/attendance/<markEventId>/dispute`,
    body `{ reason: 'Not me.' }`. The owner decides through `POST
    /api/teach/profiles/<profileId>/classes/<classId>/disputes/
    <disputeEventId>/decision`, body `{ decision: 'upheld', reason:
    'Seen in the room.' }`. Event ids are read from `attendance_events`.
    Lessons complete, the clock 8 days past the end.
  - A removed block (D12, CUJ 12). `fixture = await certificateClass(t,
    { days: [1, 2, 3] })`, so `lessonA` is planned in block 0 and
    `lessonB` in block 2. The learner attends blocks 0 and 2 (`attend`),
    lessons complete, the clock one minute past `lastEndsAt`: `tryIssue`
    answers `not_earned`. The owner then sends `PATCH
    /api/teach/profiles/<profileId>/classes/<classId>` with the token of
    `t.signIn(fixture.ownerEmail, 'teach')` and the body `{ blocks,
    removalReason: 'The venue was closed that day' }`, where `blocks`
    holds blocks 0 and 2, each as the route's `{ id, date, startTime,
    endTime }` made from its row with core's `instantToZoned` and
    `CLASS_TIME_ZONE`, as `class-schedule.test.ts` of Phase 3 makes
    them. It answers 200. The same `tryIssue` call then answers
    `issued`, and the row's `classSessions` holds exactly the two
    remaining blocks, in start order.
  - Lessons not complete: both blocks attended, `completeLessons(t,
    enrollmentId, [fixture.lessonA])`.
  - The class is cancelled: after `earn`, a direct update sets the
    class's `status` to `cancelled` and `cancelledAt` to the clock.
  - The seat is not active: after `earn`, a direct update sets the
    enrollment's `status` to `refunded`.

  Earned, after `earn`:
  - `tryIssue` answers `status: 'issued'`, `completionRecorded: true`,
    `finished: false`, `unfinished: false`. The one `certificates` row
    has `classId`, `className: 'Saturday wheel'`, `classTimeZone:
    'Asia/Singapore'`, `classSessions` equal to the two blocks' start
    and end as ISO strings in start order, `teacherName: 'Daniel Goh'`,
    `learnerName: 'Grace Lim'`, `courseTitle: 'Wheel throwing'`,
    `issuedAt` equal to the `now` passed, a `pdfStorageKey` whose object
    is in `t.storage.objects`, and `emailedAt` set.
  - The same issue writes one `audit_log` row with action
    `certificate.issue`, a null actor and metadata `{ enrollmentId,
    classId }`, and one `analytics_events` row named
    `certificate_issued` whose properties hold `classId`.
  - It sends one email to the learner. Its subject equals
    `translate('en', 'email.classCertificate.title', { className:
    'Saturday wheel' })`.
  - A learner made with `locale: 'zh'` gets one email, counted with
    `certificateEmails(..., 'zh')`, whose text holds the congratulation
    sentence that `translate('zh', ...)` gives.
  - The render call recorded by the mock has `class` with the name, the
    zone and two sessions, `verifyUrl` equal to
    `http://learner.test/c/<token>` and the row's `token`.
  - Fallback fonts. An app of its own, `createTestApp({
    CERTIFICATE_FALLBACK_FONTS: '/fonts/one.ttf' })`, and a learner
    named `陈美玲`: the recorded render call's second argument has
    `fallbackFonts` whose first entry is `/fonts/one.ttf`, and its first
    argument has `learnerName: '陈美玲'`. The file does not exist; the
    renderer skips a font it cannot read, so the issue still answers
    `issued`.
  - Two calls one after the other: the second answers `exists` with
    `finished: false`; one row, one email, one audit row.
  - Two calls at once, with `Promise.all`: one row, one email, one
    audit row; the two statuses are `issued` and `exists`.

  Failures in `finish`:
  - `vi.spyOn(t.storage, 'put').mockRejectedValueOnce(new Error('storage
    down'))`: `tryIssue` answers `issued` with `unfinished: true` and
    does not throw. The row has `pdfStorageKey: null` and `emailedAt:
    null`; no email was sent. The next call answers `exists` with
    `finished: true` and `unfinished: false`; the PDF is stored and one
    email was sent.
  - `vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new Error('mail
    down'))`: `tryIssue` answers `issued` with `unfinished: true`. The
    row has a `pdfStorageKey` and `emailedAt: null`, so the claim was
    released. The next call sends one email and sets `emailedAt`.
  - A row with `revokedAt` set by a direct update, and no email yet, is
    left as it is by a further call: no email, `finished: false`.

  The route:
  - Earned with no row: 200 `{ certificate }` with `class: { name,
    timeZone, sessions }`, `verifyUrl` and `pdfUrl`; one row exists
    afterwards.
  - Not earned (a missed block): 404 with `error.code` `not_found`.
  - Another learner's token, and the id of a self-paced enrollment made
    with `t.enrol`, each answer 404.
  - With `CLASSES` off (an app of its own, `createTestApp({ CLASSES:
    'false' })`, closed at the end of the case, with a class enrollment
    inserted for a signed-in learner by `certificateClass`,
    `certificateLearner` and `earn`, which write straight to the
    database), the route answers 404 and no `certificates` row is
    written.
  - After issue, direct updates set the enrollment to `refunded` and the
    class to `cancelled`: the route still answers 200 with the
    certificate, and `GET /api/certificates/verify/<token>` answers
    `valid: true` (D13, S27).
  - After issue, direct updates change the class's `name` and move one
    block's `starts_at`: the verify answer's `certificate.class` still
    has the name and the sessions recorded at issue (D13).
  - Storage down for a row with no PDF. The row is made by a `tryIssue`
    whose `put` fails; `put` is then mocked to fail on every call. The
    route answers 200 with the certificate, and `GET
    /api/certificates/<token>/pdf` answers 404. After `mockRestore`, the
    route answers 200 again and the PDF route answers 200 with content
    type `application/pdf` and bytes that start with `%PDF-`.
  - Mailer down for a row with no email: with `send` mocked to fail on
    every call, the route answers 200 and `emailedAt` stays null.
  - A changed name. After issue, `PATCH /api/me` with `{ name: 'Grace
    Lim Mei Ling' }`, then the route: `learnerName` is the new name; the
    row keeps `classId`, `className` and `classSessions`; one
    `certificate.reprint` audit row exists; the last recorded render
    call has the `class` input.
  - A reprint that fails. After the same name change, `put` is mocked to
    fail once: the route answers 200 with the certificate as stored,
    under the old name.

  The other callers:
  - A progress write issues. Both blocks attended, `completeLessons(t,
    enrollmentId, [fixture.lessonB])`, the clock past the end. `POST
    /api/me/classes/<enrollmentId>/artefacts/<textArtefactId>/progress`
    with `{ status: 'completed' }` answers 200; afterwards one
    `certificates` row and one email exist.
  - A later write attempts issue again. The same fixture, with block 1
    attended by an open manual mark: the write answers 200 and leaves
    no row. With the clock past the mark's 7 days, the same write
    answers 200 and one row exists.
  - A failing issue does not fail the write.
    `vi.spyOn(ClassCertificatesService.prototype,
    'tryIssue').mockRejectedValueOnce(new Error('down'))`: the write
    answers 200 and leaves no `certificates` row. The hook of the
    routes has no catch; the one in `ClassLearningService` (Phase 4)
    holds the throw.
  - The class page issues an older case (S22). After `earn`, the clock
    is set 20 days past `lastEndsAt`: outside the task's 8 days, and
    inside the 30 days a session lasts. `GET
    /api/me/classes/<enrollmentId>` answers
    `class.materials.certificate.issued` with a token, and one row
    exists.
  - A read of the class page finishes an unfinished certificate (S45).
    After `earn`, `vi.spyOn(t.mailer, 'send').mockRejectedValueOnce(new
    Error('mail down'))` and one `tryIssue`: the row has a
    `pdfStorageKey` and `emailedAt: null`, and no email exists. `GET
    /api/me/classes/<enrollmentId>` then answers 200 with
    `class.materials.certificate.issued` holding the row's token.
    Afterwards one email exists and the row's `emailedAt` is set. A
    second read sends no further email.
  - A progress write does the same. The same start: a `tryIssue` whose
    `send` failed once. `POST
    /api/me/classes/<enrollmentId>/artefacts/<textArtefactId>/progress`
    with `{ status: 'completed' }`, a further write to an artefact that
    is already complete, answers 200. Afterwards one email exists and
    the row's `emailedAt` is set.

  The email builder, `classCertificateEmail`, called directly:
  - In `en` and in `zh`, the subject, the congratulation paragraph and
    the verify paragraph equal what `translate` gives for the inputs.
  - With sessions on two days, the text holds
    `email.classCertificate.dates` with both dates formatted in the
    class's time zone by `Intl.DateTimeFormat(intlLocale(locale), ...)`.
    A session that starts at `2027-03-02T17:00:00.000Z` gives 3 March
    in `Asia/Singapore`.
  - With every session on one day, the text holds
    `email.classCertificate.date` and not the two-date sentence.
  - A class name of `<b>Wheel</b>` is escaped in the HTML part and
    whole in the text part.
  - The button links to
    `http://learner.test/class/<enrollmentId>/certificate`.
- **Why:** D3, D11, D12, D13; S13, S14, S15, S22, S23, S27, S28, S45;
  "Issuing", steps 1 to 5; "Callers" ("Steps 4 and 5 run for any caller
  that finds a row unfinished"); "What a removal changes" (CUJ 12);
  "With `CLASSES` off, nothing here is served".

#### 5.17 `apps/api/test/class-certificates-run.test.ts` (Create)

- **Change:** Cases for `run`, `candidates`, the lock and the dev route.
  A fresh `createTestApp()` in `beforeEach`. Fixtures and
  `recordingLogger` come from `helpers/class-certificates.ts`. A run is
  `new ClassCertificatesService({ ...t.deps, log }, options).run(
  t.now())`, with `log` from `recordingLogger()` where a case reads the
  lines.
  - An eligible seat with no row, the clock one hour past the end: the
    run answers `status: 'finished'`, `completionsRecorded: 1`,
    `certificatesIssued: 1`, `certificatesFinished: 0`, `failed: 0`,
    `capped: false`. The row, its PDF and one certificate email exist.
  - CUJ 6. Block 0 by check-in, block 1 by `attend(..., 'manual_mark')`,
    lessons complete. A run one hour past the end issues nothing. A run
    at the mark's `createdAt` plus `DISPUTE_WINDOW_MS` plus one minute
    answers `certificatesIssued: 1`.
  - Completion alone. Lessons complete, one block missed, the clock past
    the end: the run sets the enrollment's `completed_at` and answers
    `completionsRecorded: 1`, `certificatesIssued: 0`, `failed: 0`.
  - The look-back (S22). After `earn`, the clock is set 9 days past
    `lastEndsAt`: the run answers every count as zero, writes no row and
    leaves `completed_at` null.
  - A late mark (S22). Block 0 by check-in, lessons complete. With the
    clock 3 days past `lastEndsAt`, `attendance(t, learner, classId,
    blockIds[1], 'manual_mark')` of `helpers/selling.ts` writes a mark
    for block 1. A run at that mark's `createdAt` plus
    `DISPUTE_WINDOW_MS` plus one minute, which is more than 8 days past
    the end, answers `certificatesIssued: 1`.
  - Unfinished rows. Two learners in one class. One row is left with no
    PDF by a `tryIssue` whose `put` fails once; the other is left with
    no email by a `tryIssue` whose `send` fails once. Both enrollments
    are then set to `refunded`, and the clock is set 30 days on. The run
    answers `certificatesFinished: 2`, `certificatesIssued: 0`, `failed:
    0`. Both rows have a PDF and `emailedAt`, and each learner has one
    certificate email.
  - A revoked row with no email is not a candidate:
    `candidates(t.now())` answers no id for it.
  - A cancelled class and a refunded seat are not candidates of group
    (b): after `earn`, with the class set to `cancelled` in one case and
    the enrollment set to `refunded` in another, `candidates` answers an
    empty list.
  - One seat throws. Two eligible seats. `tryIssue` is replaced on the
    instance with a function that rejects for the first learner's id and
    calls the original for any other. The run answers `failed: 1` and
    `certificatesIssued: 1`; one `warn` line carries the first
    enrollment's id; one finished line was written.
  - An email fails in a run. One eligible seat, `send` mocked to fail
    once: the run answers `certificatesIssued: 1` and `failed: 1`. The
    next run answers `certificatesFinished: 1` and `failed: 0`.
  - The cap. Two eligible seats and `{ cap: 1 }`: one row is written and
    `capped` is true. With `{ cap: 2 }`: two rows and `capped` is false.
  - Unfinished rows come first. One unfinished row and one eligible seat
    with `{ cap: 1 }`: the run answers `certificatesFinished: 1`,
    `certificatesIssued: 0`, `capped: true`.
  - The lock. `held = await classCertificatesRunLock(t.db)()`. A run
    answers `{ status: 'locked' }`, and the events of its lines are
    exactly `['class_certificates_run_locked']`. After `held.release()`
    a run answers `finished`.
  - The two locks are apart. While `advisoryRunLock(t.db)()` of
    `release.service.ts` is held, a certificates run answers `finished`.
    While the certificates lock is held, `new
    ReleaseService(t.deps).run(t.now())` answers `finished`.
  - The finished line. A run that finishes writes exactly one line with
    `event: 'class_certificates_run_finished'`. Besides `event`, its
    data holds exactly `completionsRecorded`, `certificatesIssued`,
    `certificatesFinished`, `failed` and `capped`.
  - No candidate. On a test app with no class at all, a run answers
    `finished` with the four counts zero and `capped: false`, and still
    writes the one finished line: Phase 8's alarm counts that line.
  - A failing query. With `candidates` replaced on the instance by a
    function that rejects, `run` rejects and writes no finished line. A
    following run on a new instance answers `finished`, so the lock was
    released.
  - The dev route. CUJ 6's fixture. `POST
    /api/dev/class-certificates-run` with `{ now }` set past the mark's
    7 days answers 200 with `run.status: 'finished'` and
    `run.certificatesIssued: 1`. With `{ now: 'tomorrow' }` it answers
    400. With no body it answers 200.
  - The dev route is absent when the dev endpoints are off: an app made
    with `createTestApp({ DEV_ENDPOINTS_ENABLED: 'false' })` answers 404
    and writes no `certificates` row.
- **Why:** D16, S22, S29, S45; the log events, the candidates and the
  cap (shared definitions); "It catches errors per seat, counts them,
  stops after 200 seats, and exits with a failure only when the run as
  a whole could not proceed".

#### 5.18 `apps/api/test/class-analytics.test.ts` (Create)

- **Change:** One case, on a `createTestApp()` of its own. Fixture:
  `certificateClass(t, { days: [0] })` and `certificateLearner` of
  `helpers/class-certificates.ts`, with the clock moved one hour on so
  that the block has started and its set is open; a Support agent made
  with `t.grantRole('agent@example.com', 'support_agent')` and signed in
  with `t.signIn('agent@example.com', 'support')`; a self-paced learner
  made with `t.enrol` on the same course and signed in with
  `t.learnerToken`. Steps:
  1. Read `GET /api/support/analytics`: `analytics.dropOff.lessons` is
     empty.
  2. The class learner posts `{ status: 'in_progress' }` to `POST
     /api/me/classes/<enrollmentId>/artefacts/<textArtefactId>/progress`,
     which answers 200. One `analytics_events` row named
     `lesson_started` now exists, and its properties hold `classId`.
  3. Read the summary again: `analytics.dropOff.lessons` is still
     empty.
  4. The self-paced learner posts the same body to the self-paced
     progress route of `routes/learning.ts` for the same artefact.
  5. Read the summary again: `analytics.dropOff.lessons` has one entry,
     `{ position: 0, starts: 1 }`.
- **Why:** "Learning through a seat": the drop-off query leaves a
  seat's events out, and a self-paced start still counts.

#### 5.19 `apps/api/test/class-materials-guards.test.ts` (Modify)

- **Change:** Phase 3 creates this file and the Phase 4 entry adds the
  two seat rules, "seat read" and "seat progress", with the list
  `SEAT_READERS`. This entry adds the certificate rule to the list of
  rules that `violations` reads, and one case to the seat rules.
  Comments are stripped first, as for the file's other rules.
  - Rule "certificate insert": a call of `.insert(` on `certificates`,
    with or without `s.`, in any file under `apps/api/src` other than
    `services/certificates.service.ts` and
    `services/class-certificates.service.ts` fails.
  - Cases for it: no file under `apps/api/src` breaks the rule;
    `class-certificates.service.ts` does hold an insert into
    `certificates`, so a moved file cannot pass for the wrong reason;
    the rule fires on a sample line.
  - A case for the seat rules: `services/class-certificates.service.ts`
    exists and holds a `query.enrollments` read whose `with:` names
    `certificate`, the read `forSeat` makes. The Phase 4 entry names the
    file in `SEAT_READERS` before it exists, and its own cases do not
    need the file to be there.
- **Why:** "`ClassCertificatesService.tryIssue` is the only code that
  inserts a certificate with a class"; the guard rule for reading a seat
  and for inserting a certificate (shared definitions).

### Phase 6: Teach and Support

**Built on 2026-11-29**, in the working tree, as a commit of its own.
`npx turbo run typecheck build --filter=@elevate/teach --filter=@elevate/support`
ran 7 of 7 tasks, and `npm -w @elevate/teach test` passed 28 tests in the
one helper test file. A check of every entry against the code found one
problem, in 6.6, which was fixed (below). The screens have no rendered
test. The local walkthrough after Phase 8 used them in journeys 1 and 8 to
12 and found nothing wrong in them; it did not make a background read fail,
so the 6.6 fix has not been seen in a browser.

**As built.** Where the build found an entry wrong or silent:

- **6.2:** `refusalText` tests the code with `Object.hasOwn`, so a key of
  the object prototype, such as `constructor`, answers the fallback. The
  test checks this, and that `REFUSAL_TEXT` holds exactly the twelve codes.
- **6.2, the helpers:** `groupLessons` puts a lesson whose change names a
  set that is not in the plan under its saved set, so a change not yet
  pruned loses no lesson. `fileTitleFrom` trims before it cuts to 120
  characters, not after; the API's title schema trims again.
- **6.5:** Built once the Phase 0 pull request's description recorded the
  fallback check, made against Adobe's S3Mock because MinIO's images could
  not be pulled; the entry asked for a comment. The check on staging is
  still owed.
- **6.5, the page:** Each set's files and uploader sit under a "Files"
  heading at the foot of the set's card, a word the entry does not give.
  The Edit dialog takes its starting values in the handler that opens it,
  not in an effect. Adding a file does not set `busy`. A failed add, change
  or removal has `classRefusal(error)` as its toast's description.
- **6.6:** With TanStack Query 5, a failed background read keeps its data
  and sets `isError`. `ClassPlanPage` then replaced `PlanView` with an
  error state, and the unsaved lesson changes were lost: after a file
  action, which reads the class again, or after the refetch that follows a
  refused save. The two error states now show only when there is no data
  (`query.isError && !query.data`, and the same for the plan).
- **6.6, the order:** The checks run in the written order, so a class that
  answers 404 shows the skeleton until the plan query has also settled. On
  "Not in this class", the caption shows only when the card lists lessons;
  with none, the card shows only "Every lesson of the course is in this
  class." The sticky footer puts "Discard changes" before "Save plan".
- **6.8:** The dialog's form has `noValidate`, so the browser's own check
  of a URL does not come before the `https://` test. The link's error shows
  once Save has been pressed, and is cleared each time the dialog opens.
- **6.11:** Teach's TypeScript settings include `noUncheckedIndexedAccess`,
  so `REFUSAL_TEXT.x` may be undefined. The form reads the sentences
  through a local `refusal(code)` that falls back to the code. The local
  venue check reads the form's delivery, which a published class cannot
  change. The ended note is a muted box, since the entry gives no tint,
  under the alert for `errors.schedule`.

This phase delivers the Teach screens of Part 3: the plan page with its
class files, the joining card, the new parts of the class page, the reason
for a removed block on the class form, and one line in the move dialog. It
needs the seven Teach routes, the two `ClassDetail` fields and the error
codes of Phase 3, the types and functions of Phase 2, and the uploader fix
of Phase 0. `apps/teach` has not typechecked since Phase 2 added
`plan_below_minimum` to `NOT_ON_SALE_REASONS`; entry 6.10
(`apps/teach/src/routes/classes/detail.tsx`) adds the label that makes it
typecheck again, so its typecheck is expected to fail until that entry is
built. The phase ends with `npx turbo run typecheck build
--filter=@elevate/teach --filter=@elevate/support` and `npm -w
@elevate/teach test`, which runs the helper test of entry 6.3. The learner
app does not typecheck until Phase 7, so the command for the whole
repository is not this phase's.

Rules that hold for every entry below, stated once:

- **Support has no entry.** No file under `apps/support/src` names
  `NotOnSaleReason` or `notOnSaleReason`, so Support shows no on-sale
  reason and has no list of reasons to extend. Support's class view reads
  its own type, `SupportClass`, which is `ClassDetail` and a profile; it
  gains the two new fields in Phase 2 and Support builds no value of it,
  so Support needs no edit. S18 leaves Support's screens as they are. The
  ending command still typechecks and builds Support.
- **English only.** The Teach class pages are English literals, as they are
  today. No message key is added, so there is no Chinese text in this
  phase. Sentences are written here with the typographic apostrophe and
  quotation marks that Teach's literals use. The one exception is the
  table of refusals in entry 6.2, which holds the API's own characters.
- **Refusals.** Unless an entry says otherwise, a failed call is shown as a
  danger toast whose description is `classRefusal(error)` (entry 6.4).
  That function words the twelve Teach codes of the shared definitions
  from the table in entry 6.2 and falls back to the API's message, so an
  existing code such as `class_cancelled` or `asset_not_ready` reads as
  the API words it. The table's sentences are the API's messages, word
  for word, as Phase 3 writes them in its entries for
  `apps/api/src/services/class-plan.service.ts`,
  `apps/api/src/services/class-joining.service.ts` and
  `apps/api/src/services/classes.service.ts`. Phase 3 is the source: a
  sentence is changed there first and copied here.
- **No file bytes are read in Teach.** The file picker accepts
  `application/pdf` only (`ACCEPTED_MIME.document`). The check of the PDF
  marker and of the size is the API's attach step.
- **No rendered tests.** `apps/teach` has no DOM test setup. Rules that can
  be wrong live in `class-plan.ts`, where a node test reaches them; the
  screens are checked by the walkthrough.

#### 6.1 `apps/teach/src/lib/keys.ts` (Modify)

- **Change:** Add two keys to `classKeys`:
  - `plan: (profileId, id) => ['teach', profileId, 'class', id, 'plan']`
  - `joining: (profileId, id) =>
    ['teach', profileId, 'class', id, 'joining-details']`

  Both are `as const` and start with the `detail` key, as `seats` does, so
  an invalidation of the class reaches them.
- **Why:** Cache keys for GET `/plan` and GET `/joining-details`.

#### 6.2 `apps/teach/src/lib/class-plan.ts` (Create)

- **Change:** Pure functions and constants. No React, no fetch, and only
  type imports from `@elevate/core` (`ClassPlanView`, `ClassFileView`,
  `ClassBlockView`, `ClassStatus`, `SetPlanLessons`), so the node test of
  entry 6.3 loads nothing else.

  **Sets and lessons**
  - `BEFORE = 'before'`, `NONE = 'none'` and `type SetKey = string`: a set
    is named by `BEFORE`, by a block id, or by `NONE` for "Not in this
    class".
  - `setKey(blockId: string | null): SetKey`: `BEFORE` for null, else the
    id.
  - `type PlanSet = { key: SetKey; blockId: string | null; label: string;
    startsAt: string | null; endsAt: string | null; started: boolean;
    files: ClassFileView[] }`.
  - `planSets(plan: ClassPlanView): PlanSet[]`: one entry per item of
    `plan.sets`, in its order. The label is "Before the class" for a null
    `blockId`, else "Block n", where n counts from 1 over the items whose
    `blockId` is not null, in the order given. Numbers come from the plan
    view alone, so a set always has a label.
  - `type PlanLesson = { id: string; title: string; position: number;
    saved: SetKey }`.
  - `planLessons(plan): PlanLesson[]`: every lesson of every set, with
    `saved` the set's key, and every item of `plan.unplannedLessons`, with
    `saved: NONE`; sorted by `position`, lowest first.

  **Unsaved changes.** The plan page keeps only what differs from the
  saved plan.
  - `type Changes = ReadonlyMap<string, SetKey>`: lesson id to the set
    chosen for it. A lesson with no entry is in its saved set.
  - `changeLesson(plan, changes, lessonId, key): Changes`: a new map with
    the entry set, or with the entry deleted when `key` is the lesson's
    saved set.
  - `pruneChanges(plan, changes): Changes`: drops an entry whose lesson is
    not in `planLessons(plan)`, an entry equal to the lesson's saved set,
    and an entry whose value is not `BEFORE`, `NONE` or the key of a set in
    `planSets(plan)`. It returns the map it was given when it drops
    nothing.
  - `groupLessons(plan, changes): Map<SetKey, PlanLesson[]>`: a list for
    every key of `planSets(plan)` and for `NONE`, empty lists included.
    Each lesson is under `changes.get(id) ?? saved`, in `position` order.
  - `lessonChoices(plan, lesson: PlanLesson, readOnly: boolean):
    { locked: boolean; allowed: SetKey[] }` (S3). `locked` is `readOnly`.
    When the lesson's saved set is a set of `plan.sets` whose `started` is
    true, `allowed` is that set's key and the key of every other set whose
    `started` is true. Otherwise (a saved set that has not started, or
    `NONE`) `allowed` is every set's key and `NONE`.
  - `lessonsBody(plan, changes): SetPlanLessons`: `{ lessons: [{ lessonId,
    blockId }] }`, one row for every lesson of `planLessons(plan)` whose
    current set is not `NONE`, in `position` order. `blockId` is null for
    `BEFORE`. The list is the whole plan.
  - `LESSON_SET_STARTED`: "Learners can already open this lesson’s set, so
    it can move only to another set that is already open, and it cannot be
    taken out of the class."

  **Files**
  - `fileChoices(sets: PlanSet[], from: SetKey): SetKey[]` (S40): when the
    set `from` has `started` true, `from` and the key of every other set
    whose `started` is true, in the order of `sets`; otherwise every key,
    in order.
  - `movedFile(before: readonly string[], after: readonly string[]):
    { id: string; position: number } | null`: which one file a reorder
    moved. Lists of different lengths answer null. Let i be the first
    index at which the lists differ and j the last; with no difference the
    answer is null. When `after[j] === before[i]`, the file `before[i]`
    moved down: `{ id: before[i], position: j }`. Otherwise the file
    `before[j]` moved up: `{ id: before[j], position: i }`. An adjacent
    swap meets the first test, so it is read as the earlier file moving
    down one place; the saved order is the same either way.
  - `fileTitleFrom(filename: string): string`: the name without a trailing
    `.pdf` in any case, trimmed, cut to 120 characters; "File" when
    nothing is left.

  **Lines of text**
  - `coverageLine(planned: number, course: number): string`: "This class
    covers {planned} of the course’s {course} lessons", with "lesson" in
    place of "lessons" when `course` is 1. No full stop.
  - `filesLine(count: number): string`: "No files", "1 file" or
    "{count} files".

  **The class page and the class form**
  - `blocksWithoutAttendance(detail: { status: ClassStatus; enrolledCount:
    number; blocks: readonly Pick<ClassBlockView, 'id' | 'startsAt' |
    'endsAt' | 'frozen' | 'removable'>[] }, now: number): { id: string;
    number: number; startsAt: string; endsAt: string; removable: boolean
    }[]`. Empty unless `detail.status === 'published'` and
    `detail.enrolledCount > 0`. Otherwise every block with
    `Date.parse(endsAt) <= now` and `frozen === false`, with its 1-based
    place in `detail.blocks`. `frozen` false means the block has no
    check-in and no manual mark, so nobody is counted as attended in it.
    The class having ended changes nothing here: a block can still be
    removed then (S46).
  - `removedBlocks(savedIds: readonly string[], keptIds: readonly (string
    | undefined)[]): { id: string; number: number }[]`: the ids of
    `savedIds` that are not in `keptIds`, each with its 1-based place in
    `savedIds`.

  **The words for a refusal.** `REFUSAL_TEXT: Record<string, string>` holds
  one English sentence for each Teach code of the shared definitions. Each
  sentence is the API's message for the code, copied character for
  character from Phase 3's entries for
  `apps/api/src/services/class-plan.service.ts`,
  `apps/api/src/services/class-joining.service.ts` and
  `apps/api/src/services/classes.service.ts`: the same full stops, the
  straight apostrophe in `lesson_not_in_course` and the straight
  quotation marks in `block_set_open`. `plan_set_started` has one
  sentence, as every code has: the API sends the same message for a plan
  save and for a file edit. `refusalText(code: string | undefined,
  fallback: string): string` answers `REFUSAL_TEXT[code]` when the code
  is in the table, otherwise `fallback`. The table, with each code's
  status and where Teach meets it:
  - `plan_set_started` (409, with `details.lessonIds` on a plan save or
    `details.fileId` on a file edit): "A lesson or a file that learners
    can already open can move only to another open set. A lesson cannot
    leave the class. A file can be removed."
  - `plan_below_minimum` (409; a plan save on a published class): "A
    published class needs at least one lesson in a block. Keep a lesson
    in a block, or add one."
  - `lesson_not_in_course` (422; a plan save): "Some of these lessons are
    not live lessons of this class's course. Check the plan and save
    again."
  - `block_set_open` (409 with `details.blockId`; the class form): "This
    block has started and learners can open its lessons and files, so its
    times cannot change. To change them, first move its lessons and files
    to "Before the class" or to another block that has started, on the
    plan page."
  - `schedule_locked` (409; the class form): "This class has ended. A
    block can still be removed, but none can be added or given new
    times."
  - `removal_reason_required` (422; the class form): "Give a reason for
    removing a block. Every learner with a seat is emailed the reason."
  - `too_many_class_files` (422; adding a file): "A class can have at
    most 50 files."
  - `file_already_on_class` (409; adding a file): "That file is already
    on this class."
  - `not_a_pdf` (422; adding a file): "That file is not a PDF."
  - `file_too_large` (422; adding a file): "That file is larger than 25
    MB."
  - `class_not_remote` (422; saving joining details): "Only a remote class
    has joining details."
  - `venue_address_missing` (422; the class form): "A published in-person
    class needs a venue address."
- **Why:** S3, S38, S40 (what a lesson or a file may move to); D19, S47
  (the coverage line); D12 and the risk row "A session that was not held
  stays in the schedule" (the warning); S42 (the removed blocks). The map
  of changes is what lets a file action replace the plan view without
  losing unsaved lesson assignments. `movedFile` exists because
  `SortableList.onReorder` gives the whole new order and PATCH
  `/files/:fileId` takes one file's place. The table and the API hold one
  wording for each refusal (shared definitions), so a teacher reads the
  same sentence whether it comes from the table, from the API's message,
  or from the class form's own check made before a call (entry 6.11).

#### 6.3 `apps/teach/src/lib/class-plan.test.ts` (Create)

- **Change:** Vitest in the node environment, which is the default:
  `apps/teach` has no Vitest config and its `test` script is `vitest run
  --passWithNoTests`. `describe`, `it` and `expect` are imported from
  `vitest`. This is the first test file in `apps/teach`; its `tsconfig`
  includes `src`, so `tsc` typechecks it.

  Fixtures. `apps/teach` has no test helpers, so the file defines four
  local builders and uses nothing else:
  - `lesson(n)`: `{ id: 'l' + n, title: 'Lesson ' + n, position: n }`.
  - `file(id, blockId)`: a `ClassFileView` with that id and set, the title
    `'File ' + id`, and a fixed value for each other field of the type.
  - `planOf(sets, unplanned = [])`: a `ClassPlanView` with `classId: 'c1'`,
    `courseId: 'k1'`, the sets given (each `{ blockId, started, lessons,
    files }`, with `startsAt` and `endsAt` null for a null `blockId` and
    two fixed ISO times otherwise), `unplannedLessons: unplanned`,
    `coverage` counted from the two, `editable: true`, `filesCount` counted
    from the sets and `maxFiles: 50`.
  - `block(id, endsAt, over = {})`: `{ id, startsAt: endsAt, endsAt,
    frozen: false, removable: true, ...over }`.

  The default plan for the cases below has "before the class" (started),
  block `b1` (started), block `b2` and block `b3` (neither started).

  Cases:
  - `setKey` answers `'before'` for null and the id for a block.
  - `planSets` puts "Before the class" first and labels the blocks "Block
    1", "Block 2", "Block 3" in the order of `plan.sets`.
  - `planLessons` lists every set lesson and every unplanned lesson once,
    in course order, each with its saved set; an unplanned lesson has
    `'none'`.
  - `changeLesson` records a change, and deletes the entry when the saved
    set is chosen again.
  - `pruneChanges` drops an entry for a lesson that left the plan view, an
    entry equal to the saved set and an entry for a block that is gone;
    it keeps the rest.
  - `pruneChanges` returns the same map for a plan view that differs only
    in one set's `files`. This is the case of a file added while lesson
    changes are unsaved.
  - `groupLessons` puts a changed lesson under its chosen set, keeps
    course order within a set, and has an empty list for a set with no
    lesson and for `'none'`.
  - `lessonChoices`, for a lesson saved in `b1`: allows `b1` and
    `'before'`, and neither `b2`, `b3` nor `'none'`.
  - `lessonChoices`, for a lesson saved in `b2`, and for an unplanned
    lesson: allows every set and `'none'`.
  - `lessonChoices` is locked when `readOnly` is true and not otherwise.
  - `lessonsBody` sends one row per lesson that has a set, in course
    order, with `blockId: null` for `'before'`; it leaves out a lesson
    under `'none'` and applies the changes.
  - CUJ 1: for 16 lessons of which 13 have a set, `lessonsBody` has 13
    rows and `groupLessons` lists 3 under `'none'`.
  - `fileChoices` from `b1` answers `b1` and `'before'`; from `b2` it
    answers all four sets.
  - `movedFile`: the first file moved to the end; the last moved to the
    start; a middle file moved up and moved down; an adjacent swap answers
    the earlier file with the later place; the same order answers null;
    lists of different lengths answer null.
  - `fileTitleFrom` strips `.pdf` and `.PDF`, trims, cuts to 120
    characters, and answers "File" for `.pdf` alone.
  - `coverageLine(13, 16)` is "This class covers 13 of the course’s 16
    lessons"; `coverageLine(1, 1)` ends "1 lesson".
  - `filesLine` for 0, 1 and 3.
  - `blocksWithoutAttendance` returns an ended block with `frozen` false of
    a published class with one seat, with its number and its `removable`
    value; it returns a block whose end equals `now`.
  - `blocksWithoutAttendance` still returns that block when every block of
    the class has ended.
  - `blocksWithoutAttendance` returns nothing for a draft, for a cancelled
    class, for `enrolledCount` 0, for a block with `frozen` true and for a
    block that ends after `now`.
  - `removedBlocks` answers the saved blocks missing from the kept ids,
    with their 1-based numbers; a kept row with no id changes nothing; no
    removal answers an empty list.
  - `refusalText` answers a sentence from the table for each of the twelve
    codes, which the test lists by name, so a code missing from the table
    fails; it answers the fallback for an unknown code and for
    `undefined`.
  - Six sentences are compared whole, so a reworded copy fails:
    - `REFUSAL_TEXT.plan_set_started` is "A lesson or a file that learners
      can already open can move only to another open set. A lesson cannot
      leave the class. A file can be removed."
    - `REFUSAL_TEXT.lesson_not_in_course` is "Some of these lessons are
      not live lessons of this class's course. Check the plan and save
      again."
    - `REFUSAL_TEXT.block_set_open` is "This block has started and
      learners can open its lessons and files, so its times cannot
      change. To change them, first move its lessons and files to "Before
      the class" or to another block that has started, on the plan page."
    - `REFUSAL_TEXT.venue_address_missing` is "A published in-person class
      needs a venue address."
    - `REFUSAL_TEXT.removal_reason_required` is "Give a reason for
      removing a block. Every learner with a seat is emailed the reason."
    - `REFUSAL_TEXT.schedule_locked` is "This class has ended. A block can
      still be removed, but none can be added or given new times."
- **Why:** These are the rules of entries 6.5, 6.6, 6.10 and 6.11 that a
  node test can reach. The screens have no rendered test. Left to the
  walkthrough alone: the file dialogs, the reorder and the line at 50
  files (6.5); the inline sentence, the read-only states and the two
  notes of the plan page (6.6); the joining card (6.8); the warning boxes
  and the plan card (6.10); the reason field and the notes of the class
  form (6.11).

#### 6.4 `apps/teach/src/lib/classes.ts` (Modify)

- **Change:** Import from `@elevate/core` the types `ClassPlanView`,
  `JoiningDetailsView`, `SetPlanLessons`, `AddClassFile`, `UpdateClassFile`
  and `SetJoiningDetails`; from `@elevate/web-ui/portal` also
  `errorMessage`; from `./class-plan` `refusalText`.
  - New export `classRefusal(error: unknown): string`:
    `refusalText(error instanceof ApiError ? error.code : undefined,
    errorMessage(error))`.
  - New hook `usePlan(id: string)`: GET `scoped.classes[':id'].plan`,
    returns `.plan` as `ClassPlanView`. Key `classKeys.plan(profileId,
    id)`, `enabled: !!id`, `retry: retryUnlessRefused`, `staleTime: 0`.
  - New hook `useJoiningDetails(id: string, enabled = true)`: GET
    `scoped.classes[':id']['joining-details']`, returns `.joining` as
    `JoiningDetailsView | null`. Key `classKeys.joining(profileId, id)`,
    `enabled: enabled && !!id`, `retry: retryUnlessRefused`.
  - In `useClassActions`, a helper `storePlan(id, plan: ClassPlanView)`:
    `setQueryData(classKeys.plan(profileId, id), plan)`, then
    `invalidateQueries({ queryKey: classKeys.detail(profileId, id), exact:
    true })` without waiting for it (the counts, the on-sale reason), and
    return the plan.
  - New functions on the object `useClassActions` returns. Each sends
    `param: { profileId, id }` (the file routes add `fileId`), and each
    answer is read by the key named:
    - `savePlanLessons(id, input: SetPlanLessons)`: PUT `/plan/lessons`,
      `storePlan` of `.plan`.
    - `addClassFile(id, input: AddClassFile)`: POST `/files`, `storePlan`
      of `.plan`.
    - `updateClassFile(id, fileId, input: UpdateClassFile)`: PATCH
      `/files/:fileId`, `storePlan` of `.plan`.
    - `removeClassFile(id, fileId)`: DELETE `/files/:fileId`, `storePlan`
      of `.plan`.
    - `setJoiningDetails(id, input: SetJoiningDetails)`: PUT
      `/joining-details`; puts `.joining` under `classKeys.joining(
      profileId, id)`, invalidates `classKeys.detail(profileId, id)` with
      `exact: true`, and returns it.
  - The existing `update` also invalidates `classKeys.plan(profileId, id)`
    after `storeClass`, without waiting: removing a block moves its plan
    rows and files.
- **Why:** Client functions for the seven Teach routes of the design's
  route table. `classRefusal` is here, and not in `class-plan.ts`, because
  it needs `ApiError` from the portal package, which the node test must
  not load.

#### 6.5 `apps/teach/src/components/class-files.tsx` (Create)

- **Change:** This entry is not built until the Phase 0 pull request (the
  entry for `packages/web-ui/src/components/MediaUploader.tsx`) carries
  the comment of its check 2, made on staging, or of its fallback check,
  made on an S3-compatible store. Entry 6.6 mounts this component and
  entry 6.7 routes to that page, so they wait with it. The other entries
  do not wait.

  `ClassFiles({ classId, set, sets, manages, cancelled, total,
  max })` shows the files of one set and the uploader. `set` is one
  `PlanSet` and `sets` the whole list from `planSets`; `total` is
  `plan.filesCount` and `max` is `plan.maxFiles`. It uses
  `useClassActions`, `useToast`, `useCurrentProfile` (for `profileId`) and
  one `busy` flag.
  - **List.** `SortableList` from `./sortable-list` over the set's files,
    which arrive in `position` order. `disabled` unless `manages &&
    !cancelled && !busy` and the set has at least two files. An empty set
    shows "No files in this set." in place of the list.
  - **Reorder.** `SortableList.onReorder` gives the whole new order of
    ids. The handler calls `movedFile(savedIds, ids)`, where `savedIds` are
    the ids of `set.files`; a null answer does nothing. Otherwise it holds
    `ids` in a local state `order` and shows the files in that order, sets
    `busy`, and calls `actions.updateClassFile(classId, move.id, {
    position: move.position })`. When the call ends, either way, `order`
    goes back to null, so the list shows `set.files` again: the answered
    plan after a success, the old order after a failure. A failure toasts
    "Could not change the file".
  - **Row.** The drag handle, a `FileText` icon and the title. For
    `manages`, two `Button variant="ghost" size="sm"`: "Edit", hidden on a
    cancelled class, and "Remove", shown on every class (S4).
  - **Edit dialog.** `Dialog` titled "Edit {title}", with a form. Both
    fields take their starting values each time the dialog opens.
    - `Input` "Title": required, `maxLength={120}`, starting from the
      file's title.
    - `NativeSelect` "Set": one option per key of `fileChoices(sets,
      set.key)`, shown by the set's label, starting from `set.key`. When
      there is one option, the select is disabled and its hint reads
      "Learners can already open this set. The file can move only to
      another set that is already open, and there is none."
    - Buttons "Cancel" (`variant="ghost"`) and "Save" (submit, `loading`
      while busy, disabled when the trimmed title is empty or nothing
      differs).
    - Save sends only what differs: `{ title }` when the trimmed title
      differs from the file's, `{ blockId }` when the set differs (null
      for "Before the class"). On success the dialog closes and a success
      toast reads "File saved". On failure the dialog stays open and the
      toast is titled "Could not change the file".
  - **Remove dialog.** `Dialog` titled "Remove {title}?", description "The
    file is taken off this class, and learners cannot download it after
    that. The PDF itself stays in your profile’s media, where your
    profile’s members and Elevate Support can still open it." Footer
    buttons "Keep the file" (`variant="ghost"`) and "Remove"
    (`variant="danger"`, `loading` while busy). Confirm calls
    `actions.removeClassFile(classId, file.id)`; success toast "File
    removed"; failure toast titled "Could not remove the file".
  - **Uploader**, shown when `manages && !cancelled && total < max`:
    `MediaUploader` with `api` (from `../lib/api`), `profileId`,
    `kind="document"`, `value={null}`, `label="Add a file"` and
    `hint="PDF, up to 25 MB."`. Its `onChange(asset)` returns at once for
    a null asset. For an asset it calls `actions.addClassFile(classId, {
    mediaAssetId: asset.id, blockId: set.blockId, title:
    fileTitleFrom(asset.filename) })`; success toast "File added"; failure
    toast titled "Could not add the file". With `value` always null the
    uploader goes back to its empty state after each upload.
  - When `manages && !cancelled && total >= max`, in place of the
    uploader: "This class has {max} files, the most a class can hold."
- **Why:** Goal "a teacher can add files for a class". S8 (PDF, 25 MiB, 50
  files), S4 (removal at any time; the PDF stays in the profile's media,
  said on the dialog), S40 (a file in an open set moves only to another
  open set). The limit is read from the plan view, so Teach holds no copy
  of `MAX_CLASS_FILES`. Each file action answers the whole plan view, which
  entry 6.4 puts in the cache; entry 6.6 says why that leaves unsaved
  lesson changes alone.

#### 6.6 `apps/teach/src/routes/classes/plan.tsx` (Create)

- **Change:** `ClassPlanPage`, at `/p/:profileId/classes/:id/plan`.
  - **Loading.** It calls `useClass(id)` and `usePlan(id)`, both on every
    render and in that order. It does not read the course tree: titles,
    order and the `started` flags come in `ClassPlanView`. A back link to
    `path('/classes/' + id)` shows the class name, or "Class" until the
    class has loaded. While either query is pending: `Skeleton
    className="h-96 w-full rounded-card"`. When the class query fails:
    the `EmptyState` that `ClassDetailPage` shows for it ("Class not
    found" for a 404, else "Could not load the class"). When the plan
    query fails: `EmptyState tone="danger"` titled "Could not load the
    plan", body `errorMessage(error)`. Otherwise it renders `PlanView`
    with the class, the plan and the plan query's `refetch`.
  - **`PlanView`, its values.** `manages = can('class.manage')`;
    `cancelled = detail.status === 'cancelled'`; `readOnly = !manages ||
    !plan.editable`; `zone = detail.timeZone`; `sets = planSets(plan)`.
  - **`PlanView`, its state.** `changes` (a `Changes` map, empty at
    first), `refused` (a `Map` from lesson id to a sentence, empty at
    first) and `busy`. Every render works out `current =
    pruneChanges(plan, changes)` and reads only `current`. Nothing copies
    the plan into state and no effect refills anything. So when a file
    action or a refetch replaces the plan view, every unsaved lesson
    change that still differs from the saved plan is kept. The page is
    dirty when `current.size > 0`. No prompt is shown when the page is
    left while dirty.
  - **Header.** `PageHeader`: eyebrow the class name, title "Plan",
    description "Choose what each block covers. A block’s lessons and
    files open for every learner with a seat when the block starts,
    whether or not the learner attends. A lesson in no set is not part of
    this class." Under it, one paragraph: `coverageLine(
    plan.coverage.planned, plan.coverage.course)` followed by a full
    stop. The line shows the saved plan and changes when a save is
    answered.
  - **Cancelled class.** A `role="status"` box, under the header: "This
    class was cancelled, so its plan cannot change. A file can still be
    removed."
  - **Body.** One `Card` per entry of `sets`, then a last card "Not in
    this class".
    - A block's card header shows its label and `formatBlockSpan({
      startsAt, endsAt }, zone)`.
    - The "Before the class" card carries the D9 note in a warning-tint
      box: "Every learner with a seat can read this set as soon as they
      have paid. That is before the withdrawal deadline, so a learner can
      read or download it and still withdraw."
    - A set with `started` true shows the caption "Learners can already
      open this set. A lesson or file in it can move only to another set
      that is already open, and a lesson cannot be taken out of the
      class."
    - Each card lists its lessons from `groupLessons(plan, current)`. A
      row has the title, a `Badge tone="warning"` "Not saved" when
      `current` has the lesson, and a `NativeSelect` (S38) with
      `aria-label` "Set for {title}". Its options, in order: "Before the
      class"; for each block, its label, a comma and its
      `formatBlockSpan`; "Not in this class". Its value is the lesson's
      current set. From `lessonChoices(plan, lesson, readOnly)`: the
      select is disabled when `locked` or `busy`, and an option not in
      `allowed` is disabled. `lessonChoices` reads the saved set, not the
      chosen one.
    - Choosing an option calls `setChanges(changeLesson(plan, current,
      lesson.id, key))` and deletes the lesson's entry from `refused`.
    - Under a row whose lesson is in `refused`: that sentence, in a
      `role="alert"` paragraph in the danger colour.
    - A set with no lesson shows "No lessons in this set."
    - Every set's card ends with `<ClassFiles classId={detail.id}
      set={set} sets={sets} manages={manages} cancelled={cancelled}
      total={plan.filesCount} max={plan.maxFiles} />` (entry 6.5).
    - The last card, "Not in this class", lists the lessons under `NONE`
      with the same row. Its caption: "These lessons of the course are
      not part of this class. Learners cannot open them through a seat,
      and they are not counted in a seat’s progress." With no lesson:
      "Every lesson of the course is in this class." It has no files.
  - **Saving.** While the page is dirty, a sticky footer shows "Save
    plan" (`loading` while busy) and "Discard changes" (`variant="ghost"`,
    disabled while busy). Discard empties `changes` and `refused`. Save
    empties `refused`, sets `busy`, and calls
    `actions.savePlanLessons(detail.id, lessonsBody(plan, current))`. On
    success it empties `changes` and toasts "Plan saved".
  - **A refused save.** In every case: a danger toast titled "Could not
    save the plan" with `classRefusal(error)`, then the plan query's
    `refetch()`. For `plan_set_started` whose `details.lessonIds` is a
    list, first: delete those lessons from `changes`, so they go back to
    their saved sets, and put `LESSON_SET_STARTED` in `refused` for each.
    For any other code (`plan_below_minimum`, `lesson_not_in_course`,
    `class_cancelled`, a 404 for a block that is gone) `changes` is left
    as it is; `pruneChanges` drops what the refetched plan makes
    pointless.
  - **When an inline sentence clears.** For one lesson, when its select
    changes. For all, at the next press of "Save plan" or of "Discard
    changes". A file action and a refetch clear none.
- **Why:** Goal "a teacher can plan what each block covers". D1; D2 (a
  lesson in no set is not part of the class, said in the header and on the
  last card); D9 (the note on "before the class"); D19 and S47 (the
  coverage line, CUJ 1 and CUJ 10); S3 and the risk row "A wrong
  assignment to an open set is permanent" (the caption on a started set);
  S38 (a select per lesson, no drag and drop; Teach says "block"); S44
  (`plan_below_minimum` on a published class).

#### 6.7 `apps/teach/src/router.tsx` (Modify)

- **Change:** Import `ClassPlanPage` from `./routes/classes/plan`. Add
  `{ path: 'classes/:id/plan', element: <ClassPlanPage /> }` under
  `p/:profileId`, straight after `classes/:id/edit`.
- **Why:** The Teach portal mirrors
  `/teach/profiles/:profileId/classes/:id/plan` under `/p/:profileId`.

#### 6.8 `apps/teach/src/components/joining-details-card.tsx` (Create)

- **Change:** `JoiningDetailsCard({ detail }: { detail: ClassDetail })`,
  mounted by the class page for a remote class (entry 6.10). It is not on
  the class form.
  - `manages = can('class.manage')`; `canRead = manages ||
    detail.viewerIsInstructor`; `cancelled = detail.status ===
    'cancelled'`. It calls `useJoiningDetails(detail.id, canRead &&
    detail.joiningDetailsSet)`, so staff never call the route, which
    answers them 403.
  - `Card` with `CardHeader title="Joining details"`. The body is the
    first of these that holds:
    1. `detail.joiningDetailsSet` is false: "No joining details yet."
    2. Not `canRead`: "Joining details are set. Only the instructor, the
       owner and managers can see them."
    3. The query is pending: `Skeleton className="h-16 w-full"`.
    4. The query failed: a danger-coloured paragraph "Could not load the
       joining details." followed by `errorMessage(error)`, and a
       `Button variant="ghost" size="sm"` "Try again" that calls
       `refetch()`.
    5. The answer is null: as 1.
    6. Otherwise: the link as `<a href={url} target="_blank"
       rel="noreferrer">` showing the URL; the note, when there is one,
       with its line breaks kept; and the caption "Last changed
       {formatClassInstant(updatedAt, detail.timeZone)} by
       {updatedByName}", with " by …" left out when `updatedByName` is
       null or empty.
  - For `manages` on a class that is not cancelled, a `Button
    variant="secondary" size="sm"` under the body: "Add joining details"
    when `detail.joiningDetailsSet` is false, else "Change joining
    details". "Change joining details" is disabled until the query has
    data. The button opens a `Dialog` whose title is the button's label.
    - Description: "Once saved, joining details can be replaced but not
      removed." On a published class it goes on: " Learners with a seat
      are emailed that the joining details changed. The link is never in
      the email; they open it from their class page."
    - `Input` "Link": `type="url"`, required, `maxLength={2048}`,
      `placeholder="https://"`. After the first press of Save it shows
      the error "The link must start with https://" while its trimmed
      value does not start with `https://`, in any case of letters.
    - `Textarea` "Note": optional, `maxLength={1000}`, `rows={3}`, hint
      "Shown to learners with a seat, under the link. For example, a
      meeting passcode."
    - Both fields start from the current `url` and `note` (empty when
      there are none) each time the dialog opens, in an effect on `open`,
      as `ReassignDialog` sets its value.
    - Buttons "Cancel" (`variant="ghost"`) and "Save" (submit, `loading`
      while busy). Save does nothing but show the error while the link
      fails the test above. Otherwise it calls
      `actions.setJoiningDetails(detail.id, { url, note })` with both
      trimmed and `note` left out when empty. On success: a success toast
      "Joining details saved", and the dialog closes. On failure: a danger
      toast titled "Could not save the joining details", and the dialog
      stays open.
- **Why:** Goal "a remote class has joining details". "Joining details and
  change emails": the owner, a manager and the assigned instructor read
  the link; the owner or a manager sets it. S34 (the link is required on
  every save, so the fields start from the current values; replaced and
  never cleared), S10, S11, D6, CUJ 9.

#### 6.9 `apps/teach/src/components/seat-dialogs.tsx` (Modify)

- **Change:** In `MoveSeatDialog`, add one paragraph as the first child of
  the `<form>`, above the list of classes and shown in every state of the
  targets query: `<p className="text-small text-ink-secondary">` with "The
  learner will see the new class’s materials and lose access to this
  class’s." The dialog's `description`, its props, its success toast and
  `MOVE_PROBLEM_LABEL` do not change.
- **Why:** D14 and the risk row "A moved learner loses the old class's
  materials": the move dialog says so before the move. CUJ 11.

#### 6.10 `apps/teach/src/routes/classes/detail.tsx` (Modify)

- **Change:** Import `blocksWithoutAttendance`, `coverageLine` and
  `filesLine` from `../../lib/class-plan`, and `JoiningDetailsCard` from
  `../../components/joining-details-card`. Items 3 to 5 are in
  `ClassView`.
  1. **`PUBLISH_PROBLEM`** gains `plan_below_minimum: 'No block covers a
     lesson yet. On the plan page, put at least one lesson in a block.'`
     The box that lists the publish problems does not change.
  2. **`NOT_ON_SALE`** gains `plan_below_minimum: 'No block covers a
     lesson, so no seats are sold. On the plan page, put at least one
     lesson in a block.'` The "Not on sale" box does not change.
  3. **Plan card**, first in the right column, above "Details", for every
     viewer of the page. `CardHeader title="Plan"`, then two lines:
     `coverageLine(detail.plan.lessons, detail.plan.courseLessons)` with a
     full stop, and `filesLine(detail.plan.files)`. Then a `Button asChild
     variant="secondary" size="sm"` link to `path('/classes/' + detail.id
     - '/plan')`: "Plan lessons and files" for `manages && !cancelled`,
     else "View plan".
  4. **A past block with no attendance.** Above the grid, after the
     publish-problems box, one box for each entry of
     `blocksWithoutAttendance(detail, Date.now())`, with the markup of
     the "Not on sale" box (`role="status"`, warning tint). `{n}`is the
     entry's`number`and`{time}`is`formatBlockSpan(entry, zone)`.
     * `removable` true: "Block {n} ({time}) has ended with no attendance.
       While it stays in the schedule, nobody in this class can earn the
       certificate. If it was not held, remove it and give the reason."
       For `manages`, followed by a link "Edit the schedule" to
       `path('/classes/' + detail.id + '/edit')`.
     * `removable` false (check-in attempts and no check-in): the first
       two sentences, then "Check-in attempts were made for it, so it
       cannot be removed." No link.
  4. **Remote class**, when `detail.delivery === 'remote'`:
     `<JoiningDetailsCard detail={detail} />` in the right column, between
     the plan card and "Details". When also `!cancelled &&
     !detail.joiningDetailsSet`, for a draft and for a published class: a
     `role="status"` warning box above the grid, after the boxes of item
     4: "This remote class has no joining details. Learners with a seat
     see “Joining details have not been provided yet” on their class
     page." It does not block Publish (S10).
  5. **`ReassignDialog`**: when `detail.status === 'published'`, its
     description gains a last sentence: "Learners with a seat are emailed
     the new instructor’s name."

  `SeatsSection` and the blocks table do not change.
- **Why:** The design's "Screens" list for Teach. D19, S44 and S49 (items
  1 and 2: the publish problem, and the reason a published class is off
  sale). D19 and S47 (item 3). D12 and the risk row "A session that was
  not held stays in the schedule" (item 4; Part 1 refuses the removal of a
  block with a check-in attempt, so the box does not offer it then). S10
  and CUJ 9 (item 5). D6 and "Changes to Parts 1 and 2" (item 6).
  `NOT_ON_SALE` is a `Record<NotOnSaleReason, string>`, so `apps/teach`
  does not typecheck from the moment `NOT_ON_SALE_REASONS` gains
  `plan_below_minimum` until item 2 is made.

#### 6.11 `apps/teach/src/routes/classes/form.tsx` (Modify)

- **Change:** In `ClassForm`. Import `classEnded` and `MAX_REMOVAL_REASON`
  from `@elevate/core` (shared definitions), `Textarea` from
  `@elevate/web-ui`, `formatBlockSpan` and `classRefusal` from
  `../../lib/classes`, and `REFUSAL_TEXT` and `removedBlocks` from
  `../../lib/class-plan`.
  1. **New values.** State `removalReason` (a string, empty at first) and
     `reasonForced` (false at first). Each render: `removed =
     initial ? removedBlocks(initial.blocks.map((b) => b.id), rows.map((r)
     => r.id)) : []`; `needsReason = removed.length > 0 && (published ||
     reasonForced)`; `ended = published && classEnded(initial.blocks,
     Date.now())`. `classEnded` takes the ISO strings of `ClassBlockView`
     and a time in milliseconds.
  2. **The removed blocks.** In the Schedule card, under
     `<ClassScheduleEditor>`, when `removed.length > 0`: a `role="status"`
     box in the warning tint with one paragraph per removed block. `{n}`
     is the entry's `number`, and `{time}` is `formatBlockSpan` of that
     block of `initial.blocks` in the class's zone.
     - Draft: "Block {n} ({time}) will be removed. Any lessons and files
       planned for it move to “Before the class”."
     - Published: "Block {n} ({time}) will be removed. Any lessons and
       files planned for it move to “Before the class”, where every
       learner with a seat can open them at once."
  3. **The reason field.** Under that box, when `needsReason`: a
     `Textarea` with the label "Reason for removing the block" ("Reason
     for removing the blocks" for more than one), the hint "Learners with
     a seat are emailed the new schedule with this reason. It is kept on
     the record.", `required`, `rows={3}`, `maxLength={MAX_REMOVAL_REASON}`
     and `error={errors.removalReason}`. One reason covers every block
     removed in the save.
  4. **`submit`, for an edit.** After the `local.size > 0` test and before
     `patchBody`, collect two local problems; when there is any, pass them
     to `setErrors`, call `focusFirstInvalid(formRef.current)` and return:
     - `venueAddress: REFUSAL_TEXT.venue_address_missing` when the class
       is published, in person, and the trimmed address is empty (S33).
     - `removalReason: REFUSAL_TEXT.removal_reason_required` when
       `needsReason` and the trimmed reason is empty.

     After `patchBody(initial)`: when `needsReason`, set
     `patch.removalReason` to the trimmed reason. The confirmation for
     changed times that follows is unchanged, and holds this patch too.
     `patchBody` itself does not change and never sets the key. So the
     PATCH carries `removalReason` only with a reason of at least one
     character, and leaves the key out whenever `needsReason` is false,
     which covers a save that removes no block and a draft the form has
     not been told is published. `updateClassSchema` answers
     400 to an empty reason or one of spaces only (the Phase 2 entry for
     `packages/core/src/contracts/classes.ts`).
  5. **`showRefusal`.**
     - `block_set_open`: beside the row whose `id` is `details.blockId`,
       `REFUSAL_TEXT.block_set_open`. The row is in `rows`, since the
       refusal is for a block that was kept.
     - `schedule_locked`: `fields.schedule = REFUSAL_TEXT.schedule_locked`.
       `errors.schedule` is shown in the Schedule card, under its
       introduction, as a `role="alert"` paragraph in the danger colour.
     - `removal_reason_required`: `fields.removalReason =
       REFUSAL_TEXT.removal_reason_required` and `setReasonForced(true)`,
       so the field shows also when the form opened on a draft that was
       published in the meantime.
     - `venue_address_missing`: `fields.venueAddress =
       REFUSAL_TEXT.venue_address_missing`.
     - The toast's description becomes `classRefusal(error)` where it is
       `errorMessage(error)` today. The `class_too_late_for_seat` sentence
       stays.
     - `block_frozen` and `block_has_attempts` keep `error.message`.
  6. **The class has ended.** When `ended`, a `role="status"` box in the
     Schedule card, under its introduction: "This class has ended. A block
     cannot be added now, and no block’s times can change. A block with no
     check-in attempt and no manual mark can still be removed, with a
     reason." The inputs and buttons of the schedule editor stay as they
     are: the browser's clock decides only whether the note shows, and the
     API decides the save.
  7. **Page description** for a published class: "This class is published.
     Its course and delivery are fixed. A block’s times cannot change once
     it has attendance, or once it has started with lessons or files that
     learners can open."
  8. **Venue address hint** for a published in-person class, in place of
     today's hint: "Changing the address emails every learner with a seat
     the old address and the new one. A published class must keep an
     address." A draft keeps today's hint.
  9. **Course select hint.** For a draft with `initial.plan.lessons > 0`,
     the hint reads: "Only courses on sale are listed. This class’s plan
     has {n} lessons. If you change the course, saving takes them out of
     the plan; class files stay." For one lesson: "Only courses on sale
     are listed. This class’s plan has 1 lesson. If you change the course,
     saving takes it out of the plan; class files stay."

  `apps/teach/src/components/class-schedule-editor.tsx` does not change:
  the note, the box and the field above are all in this file.
- **Why:** Goals "a block is removed from a published class only with a
  reason" and "once a class has ended, its schedule cannot grow or move".
  D12, S42 and CUJ 12 (items 1 to 4; the risk row "Removing a block that
  has not started opens its set at once" is why the box says "at once").
  S41, S46, S42 and S33 (item 5: the four refusals of `ClassesService.
  update` that this form can meet). S46 (item 6). S41 (item 7). D6 and
  CUJ 8 (item 8). "Other edits" under "The plan and class files" (item
  9).

### Phase 7: Learner app

**Built on 2026-11-29**, in the working tree, as a commit of its own.
`npx turbo run typecheck test --filter=@elevate/learner --filter=@elevate/i18n --force`
passed: the learner app typechecks, with 23 suites and 209 tests, and i18n
has 11 tests. Then, across the repository,
`npx turbo run typecheck test build --force` ran 23 of 23 tasks (API 785
tests, learner 209, core 293, tokens 45, Teach 28, db 16, i18n 11), and
`npm run lint`, `npm run check:dupes` and `npx expo-doctor` (20 of 20
checks) passed. The learner typecheck reads the generated, untracked
`apps/learner/.expo/types/router.d.ts`, which was out of date and was
regenerated before these runs. After Phase 8, a local walkthrough of the
twelve journeys of the Verification Plan passed, against a disposable
Postgres, a fake payments provider, and local Teach and learner web in
headless Chromium. It found one bug, fixed in a commit of its own (7.6, 7.7
and 7.22 below). Not run: opening a file link on an iOS and an Android dev
build, which is a step of the staging rollout.

**As built.** Where the build found an entry wrong or silent:

- **7.2:** The entry does not say which number the plural of
  `learnerClass.certificate.needs.lessons.*` follows. Its comment says
  `{total}`, as the existing progress keys do. The new English keys are
  grouped by where they are used, each group under a comment, rather than
  in one block.
- **7.6, 7.7, 7.22:** The walkthrough found that the public verify page,
  `apps/learner/src/app/c/[token].tsx`, used the self-paced sentence
  ("completed every lesson and passed every quiz in this course") for a
  class certificate. The entry said that file needs no edit. It now shows
  `learnerCertificate.verify.classBody` when `certificate.class` is set, in
  the wording of the PDF footer and the certificate email, with assertions
  in `apps/learner/src/__tests__/class-certificate.test.tsx`.
- **7.7, the Chinese text:** The Chinese sentence of
  `learnerCertificate.verify.classBody` was drafted by Claude on 2026-11-29
  and needed the author's sign-off before the release. The author signed
  it off on 2026-11-30, and its comment in `learnerCertificate.zh.ts` now
  reads "drafted by Claude; signed off by the author on 2026-11-30".
- **7.13:** `applyClassUpdate` starts the invalidation of the page key
  without waiting for it, since the function returns `void`.
- **7.20:** The props type is exported as `LessonPlayerProps`. The
  component destructures its props, so that each `useCallback` lists its
  exact dependencies.
- **7.21, 7.29:** Besides the functions in `useCallback`, `lessonKey` and
  `back` are made with `useMemo`. Without that, the player's callbacks
  would change on every render, because a key builder such as
  `learningKeys.lesson` makes a new array each time. In 7.29, `lessonTitle`
  reads a memoised map built from the lessons of every set.
- **7.26:** `ClassFileRow` keeps its error as `{ error }` or null, as
  `QuizRunner` does, so a rejection whose value is null still shows.
- **7.27:** The entry names no variant for the "View certificate" button;
  it is the default (primary) one.
- **7.28:** The "before the class" `ClassSet` is rendered only when the
  page has that set and the seat is active.
- **7.34:** `certificateView` also has an `id` (`'cert-1'`) and fixed
  values for `issuedAt`, `verifyUrl` and `pdfUrl`, which the entry does not
  give.
- **7.36:** Redefining `window.location` with `Object.defineProperty` works
  in this Jest environment, so the entry's fallback of stubbing `assign`
  was not needed.
- **7.38, 7.40, 7.41:** The three lesson tests mock
  `@/components/media/AudioArtefact` and `@/components/media/VideoArtefact`
  as components that render nothing, because expo-audio's native module
  does not load in Jest. The entries do not say so. The harness's query in
  7.38 has `retry: false`, so a refusal shows at once.
- **7.38, the first item:** The case "opens the first item that is not
  completed" could not fail, because the default lesson's first item is not
  completed. It now completes `a1` first and expects the quiz to be the
  active item.
- **7.41:** "Inside the quiz card" is checked only as the reason's sentence
  shown with "Start quiz" still there, because the card has no testID.
- **7.43:** Two cases built pages the API never sends. The completed lesson
  of a closed set now carries `reason: 'not_started'`, and the joining case
  for a seat that is not active closes every set with `seat_inactive`,
  through a helper `inactiveMaterials` that the seat-not-active cases
  share. The case that presses that completed lesson uses `userEvent`,
  because `fireEvent.press` calls `Trail`'s own `onPress` prop.

This phase gives a class learner the class page with its sets, files,
joining details, progress and certificate, the lesson and certificate
screens of a seat, the coverage line on the course page and the class
checkout page, and two reworded sentences, in English and Chinese. It needs
Phase 2 (`LearnerClassPage`, `ClassFileDownload`, `CLASS_CLOSED_REASONS`,
`isClassClosedReason`, the two counts on `ClassForSale`,
`CertificateView.class` and the `apiError` messages of the two new codes),
Phase 3 (the two counts filled on `ClassForSale`) and Phases 4 and 5 (the
seven routes under `/me/classes/:enrollmentId`). It ends with `npx turbo run
typecheck test` for the whole repository, which is expected to pass here for
the first time since Phase 1, then `npm run lint` at the root and `npx
expo-doctor` inside `apps/learner`. Opening a file link on an iOS and an
Android dev build is a step of the staging rollout, not of this phase.

**What makes the learner app typecheck again.** From Phase 2 the learner
app cannot typecheck, for one reason: the `forSale` fixture of
`apps/learner/src/__tests__/class-checkout.test.tsx` is typed
`ClassForSale` and lacks the two counts. Entry 7.46 adds them. No other
learner file builds a shape that Phase 2 changed: the app only reads
`CertificateView`, and it has no record keyed by `NotOnSaleReason`. Inside
this phase, entry 7.19 changes the props of `QuizRunner`, and entries 7.20,
7.21 and 7.37 are the callers that follow it. So the typecheck is expected
to pass only once every entry is in.

Three rules hold for every entry of this phase and are stated here once.

- **Expo.** Before a route file or `download.ts` is written, the
  implementer reads the SDK 58 pages for expo-router and expo-web-browser
  (AGENTS). No package is added.
- **Hooks.** Every hook is called at the top of its component, before any
  early return, on every render. A query that must wait is switched with
  its `enabled` option, never by calling the hook inside a condition.
- **Chinese comments.** A Chinese sentence carried over from the text the
  author signed off goes under the comment "drafted by Claude; signed off by
  the author on 2026-11-27". A sentence marked "(new)" below goes at the end
  of its file's object, under the comment "drafted by Claude; signed off by the author on 2026-11-28". Each entry gives the full comment
  line. The mark "(new)" in a table is this plan's and is not part of the
  sentence. The order of keys in a Chinese file does not matter:
  `satisfies` checks the set of keys only.

The shapes this phase reads are those of the shared definitions:
`LearnerClassPage` is `LearnerClass` plus `course`, `classStatus`,
`instructorName`, `joining` and `materials: { sets, progress, certificate
}`. A set is `{ blockId, open, reason, lessons, files }`. A lesson of a set
is a `LessonProgressView` plus `open` and `reason`; a file is `{ id, title,
open, reason }`; `progress` is a `CourseProgressView`; the certificate part
is `{ issued, needs, uncountedBlocks }`, and an uncounted block is
`{ blockId, reason }` with a reason of `not_present`,
`check_in_overturned`, `mark_voided`, `mark_open` or `mark_disputed`. The
entries below name these parts as Phase 2 exports them from `@elevate/core`:
`LearnerClassSet`, `LearnerClassLesson` and `LearnerClassFile` for a set, a
set's lesson and a set's file; `ClassClosedReason` for a set's `reason`;
`ClassCertificateNeed` for a value of `needs`; `ClassUncountedReason` for
an uncounted block's reason.

#### 7.1 `packages/i18n/src/messages/zh.ts` (Modify)

- **Change:** In the header's list of terms, extend the "Scheduled classes"
  bullet with: class materials 班级资料 · file 文件 · open (a lesson or
  file) 开放 · joining details 加入方式 · class certificate 班级证书 ·
  counted as attended 计为出席. No import and no area changes.
- **Why:** ADR 008: the header holds the Chinese terms every area uses. The
  new strings of this phase follow it.

#### 7.2 `packages/i18n/src/messages/areas/learnerClass.en.ts` (Modify)

- **Change:** Three things. No existing key changes.
  1. Header comment: the class screen is `class/[enrollmentId]/index` and
     shows materials, joining details and the certificate
     (`docs/designs/scheduled-classes-materials.md`).
  2. Add a comment line above `learnerClass.checkIn.done`: "Also the
     banner on the class screen after a check-in".
  3. Add the keys below, grouped under comments that name their
     placeholders. The suffix of a `closed.*` key is a value of core's
     `CLASS_CLOSED_REASONS`. The suffix of a `certificate.needs.*` key is a
     value of `CLASS_CERTIFICATE_NEEDS`, and of a `certificate.uncounted.*`
     key a value of `CLASS_UNCOUNTED_REASONS`. `{number}` counts sessions
     from 1. `{date}` is a day, as `formatClassDay` words it. `{completed}`
     and `{total}` are whole numbers.

  | Key                                                      | English                                                                                                               |
  | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
  | `learnerClass.class.instructor`                          | Taught by {name}                                                                                                      |
  | `learnerClass.class.instructorUnnamed`                   | Taught by your instructor                                                                                             |
  | `learnerClass.joining.title`                             | Joining details                                                                                                       |
  | `learnerClass.joining.open`                              | Open the joining link                                                                                                 |
  | `learnerClass.joining.notProvided`                       | Joining details have not been provided yet.                                                                           |
  | `learnerClass.joining.notProvidedBody`                   | We email you when the teacher adds them.                                                                              |
  | `learnerClass.materials.title`                           | Class materials                                                                                                       |
  | `learnerClass.materials.before`                          | Before the class                                                                                                      |
  | `learnerClass.materials.session`                         | Materials for this session                                                                                            |
  | `learnerClass.materials.files`                           | Files                                                                                                                 |
  | `learnerClass.materials.download`                        | Download                                                                                                              |
  | `learnerClass.materials.empty`                           | Your teacher has not added lessons or files to this class yet.                                                        |
  | `learnerClass.materials.cancelled`                       | This class was cancelled. You keep what was open to you. Nothing new will open.                                       |
  | `learnerClass.closed.seat_inactive`                      | You no longer have a seat in this class, so its materials are closed to you.                                          |
  | `learnerClass.closed.class_cancelled`                    | This class was cancelled, so nothing new opens.                                                                       |
  | `learnerClass.closed.not_started`                        | Opens when this session starts.                                                                                       |
  | `learnerClass.certificate.title`                         | Class certificate                                                                                                     |
  | `learnerClass.certificate.rule`                          | You earn it when the class has ended, you are counted as attending every session, and you have finished every lesson. |
  | `learnerClass.certificate.ready`                         | Your certificate is ready to download and share.                                                                      |
  | `learnerClass.certificate.preparing`                     | You have earned the certificate. It is being prepared and will appear here.                                           |
  | `learnerClass.certificate.needs.seat_inactive`           | You no longer have a seat in this class, so you cannot earn the certificate.                                          |
  | `learnerClass.certificate.needs.class_cancelled`         | This class was cancelled, so no certificate can be earned.                                                            |
  | `learnerClass.certificate.needs.class_not_ended`         | The class has not ended yet.                                                                                          |
  | `learnerClass.certificate.needs.attendance`              | You are not counted as attending every session.                                                                       |
  | `learnerClass.certificate.needs.lessons.none`            | This class has no lessons yet. You can earn the certificate only once it has lessons and you have finished them.      |
  | `learnerClass.certificate.needs.lessons.one`             | Finish every lesson: {completed} of {total} lesson done.                                                              |
  | `learnerClass.certificate.needs.lessons.other`           | Finish every lesson: {completed} of {total} lessons done.                                                             |
  | `learnerClass.certificate.uncounted.not_present`         | You were not marked present at session {number}, so you cannot earn the certificate.                                  |
  | `learnerClass.certificate.uncounted.check_in_overturned` | Your check-in at session {number} was overturned, so you cannot earn the certificate.                                 |
  | `learnerClass.certificate.uncounted.mark_voided`         | The mark that you were present at session {number} was voided, so you cannot earn the certificate.                    |
  | `learnerClass.certificate.uncounted.mark_open`           | Your instructor marked you present at session {number} by hand. It counts after {date}, unless you dispute it.        |
  | `learnerClass.certificate.uncounted.mark_disputed`       | You disputed the mark for session {number}, so that session does not count and you cannot earn the certificate.       |
  | `learnerClass.dispute.certificate`                       | If you dispute this mark, the session does not count towards your class certificate, whatever is decided.             |

- **Why:** The learner app has no English literals (AGENTS, ADR 008). The
  app words a value the API sends with a typed template, so a missing key
  fails the typecheck. S35 (instructor), S10 and CUJ 9 (joining), D1, D5
  and S48 (the three reasons a thing is closed), D3 and CUJ 3
  (certificate), S13 (dispute line). D8 and S44: a class sold before this
  release has an empty plan, so the page needs a sentence for "nothing
  here yet" and one for a certificate that has no lesson to count.

#### 7.3 `packages/i18n/src/messages/areas/learnerClass.zh.ts` (Modify)

- **Change:** The same keys, in two groups. The file's header comment
  stays as it is.

  First group, after the existing keys, under the comment line
  `// Class materials (Part 3): drafted by Claude; signed off by the author
  on 2026-11-27.` (one line in the file):

  | Key                                                      | Chinese                                                                                  |
  | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
  | `learnerClass.class.instructor`                          | 讲师：{name}                                                                             |
  | `learnerClass.class.instructorUnnamed`                   | 由您的讲师授课                                                                           |
  | `learnerClass.joining.title`                             | 加入方式                                                                                 |
  | `learnerClass.joining.open`                              | 打开加入链接                                                                             |
  | `learnerClass.joining.notProvided`                       | 加入方式尚未提供。                                                                       |
  | `learnerClass.joining.notProvidedBody`                   | 教师添加后，我们会通过电子邮件通知您。                                                   |
  | `learnerClass.materials.title`                           | 班级资料                                                                                 |
  | `learnerClass.materials.before`                          | 开课前                                                                                   |
  | `learnerClass.materials.session`                         | 这节课的资料                                                                             |
  | `learnerClass.materials.files`                           | 文件                                                                                     |
  | `learnerClass.materials.download`                        | 下载                                                                                     |
  | `learnerClass.materials.cancelled`                       | 这个班级已取消。已向您开放的内容仍可使用，不会再有新的内容开放。                         |
  | `learnerClass.closed.seat_inactive`                      | 您已不再拥有这个班级的名额，因此班级资料不再向您开放。                                   |
  | `learnerClass.closed.class_cancelled`                    | 这个班级已取消，不会再有新的内容开放。                                                   |
  | `learnerClass.closed.not_started`                        | 这节课开始时即会开放。                                                                   |
  | `learnerClass.certificate.title`                         | 班级证书                                                                                 |
  | `learnerClass.certificate.rule`                          | 班级结束后，如果您被计为出席了全部课节，并完成了所有课时，即可获得证书。                 |
  | `learnerClass.certificate.ready`                         | 您的证书已可下载和分享。                                                                 |
  | `learnerClass.certificate.preparing`                     | 您已获得证书。证书正在准备中，稍后会显示在这里。                                         |
  | `learnerClass.certificate.needs.seat_inactive`           | 您已不再拥有这个班级的名额，因此无法获得证书。                                           |
  | `learnerClass.certificate.needs.class_cancelled`         | 这个班级已取消，因此无法获得证书。                                                       |
  | `learnerClass.certificate.needs.class_not_ended`         | 班级尚未结束。                                                                           |
  | `learnerClass.certificate.needs.attendance`              | 您尚未被计为出席全部课节。                                                               |
  | `learnerClass.certificate.needs.lessons.one`             | 完成所有课时：已完成 {completed}/{total} 个课时。                                        |
  | `learnerClass.certificate.needs.lessons.other`           | 完成所有课时：已完成 {completed}/{total} 个课时。                                        |
  | `learnerClass.certificate.uncounted.not_present`         | 您在第 {number} 节课未被标记为出席，因此无法获得证书。                                   |
  | `learnerClass.certificate.uncounted.check_in_overturned` | 您第 {number} 节课的签到已被撤销，因此无法获得证书。                                     |
  | `learnerClass.certificate.uncounted.mark_voided`         | 您第 {number} 节课的出席标记已作废，因此无法获得证书。                                   |
  | `learnerClass.certificate.uncounted.mark_open`           | 讲师已手动将您标记为出席第 {number} 节课。如果您不提出申诉，该标记将在 {date} 之后计入。 |
  | `learnerClass.certificate.uncounted.mark_disputed`       | 您对第 {number} 节课的标记提出了申诉，因此这节课不计入，您无法获得证书。                 |
  | `learnerClass.dispute.certificate`                       | 如果您对该标记提出申诉，无论结果如何，这节课都不会计入您的班级证书。                     |

  Second group, last in the object, under the comment line
  `// Class materials (Part 3), new sentences: drafted by Claude; signed off by the author on 2026-11-28.` (one line in the file):

  | Key                                           | Chinese (new)                                                      |
  | --------------------------------------------- | ------------------------------------------------------------------ |
  | `learnerClass.materials.empty`                | 教师尚未为这个班级添加课时或文件。 (new)                           |
  | `learnerClass.certificate.needs.lessons.none` | 这个班级尚无课时。班级有了课时且您全部完成后，才能获得证书。 (new) |

- **Why:** The file's `satisfies Record<keyof typeof learnerClassEn,
  string>` fails until every key is present. The first group was signed
  off on 2026-11-27 as written here; the second was written after that
  (shared definitions, the Chinese text). The words 申诉 and 课节 are the
  glossary's.

#### 7.4 `packages/i18n/src/messages/areas/learnerLearn.en.ts` (Modify)

- **Change:** Add four keys. `backToClass` goes beside
  `learnerLearn.backToCourse`; the other three beside the
  `learnerLearn.lesson.locked.*` keys, under a comment that `{title}` is
  the next lesson's title. No existing key changes.

  | Key                                   | English                           |
  | ------------------------------------- | --------------------------------- |
  | `learnerLearn.backToClass`            | Back to your class                |
  | `learnerLearn.lesson.notOpen.eyebrow` | Not open                          |
  | `learnerLearn.lesson.notOpen.title`   | This lesson is not open to you    |
  | `learnerLearn.lesson.nextNotOpen`     | “{title}” is not open to you yet. |

- **Why:** The shared lesson component words the class path's back link, a
  lesson that answers 403 `lesson_not_open`, and a closed next lesson. S2:
  prerequisites lock nothing on a seat, so "Complete this lesson to
  unlock" would be false there.

#### 7.5 `packages/i18n/src/messages/areas/learnerLearn.zh.ts` (Modify)

- **Change:** The same four keys, after the existing keys, under the
  comment line `// Class materials (Part 3): drafted by Claude; signed off
  by the author on 2026-11-27.` (one line in the file). The file's header
  comment stays.

  | Key                                   | Chinese                 |
  | ------------------------------------- | ----------------------- |
  | `learnerLearn.backToClass`            | 返回班级                |
  | `learnerLearn.lesson.notOpen.eyebrow` | 未开放                  |
  | `learnerLearn.lesson.notOpen.title`   | 此课时尚未向您开放      |
  | `learnerLearn.lesson.nextNotOpen`     | “{title}”尚未向您开放。 |

- **Why:** The en and zh files change together; `satisfies` enforces it.
  All four sentences are carried over as signed off.

#### 7.6 `packages/i18n/src/messages/areas/learnerCertificate.en.ts` (Modify)

- **Change:** Add seven keys and name the class certificate screen
  (`class/[enrollmentId]/certificate`) in the header comment. `{start}`,
  `{end}` and `{date}` are days in the class's time zone; `{count}` is the
  number of sessions the certificate records. No existing key changes.

  | Key                                        | English                                                                                                                                                |
  | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `learnerCertificate.card.class`            | Class: {name}, {start} – {end}                                                                                                                         |
  | `learnerCertificate.card.classOneDay`      | Class: {name}, {date}                                                                                                                                  |
  | `learnerCertificate.card.sessions.one`     | {count} session                                                                                                                                        |
  | `learnerCertificate.card.sessions.other`   | {count} sessions                                                                                                                                       |
  | `learnerCertificate.ownClass.back`         | Back to your class                                                                                                                                     |
  | `learnerCertificate.ownClass.notYet.title` | You have not earned this certificate yet                                                                                                               |
  | `learnerCertificate.ownClass.notYet.body`  | A class certificate needs the class to have ended, attendance at every session and every lesson finished. Your class page shows what is still missing. |

- **Why:** The card and the verify page show the class line: the name, the
  dates (S28) and the number of sessions (D13, CUJ 5). The class
  certificate screen has its own back link and its own "not yet" text,
  because D3 adds attendance.

#### 7.7 `packages/i18n/src/messages/areas/learnerCertificate.zh.ts` (Modify)

- **Change:** The same seven keys, in two groups. The file's header
  comment stays true for the existing keys.

  First group, after the existing keys, under the comment line
  `// Class certificate (Part 3): drafted by Claude; signed off by the
  author on 2026-11-27.` (one line in the file):

  | Key                                        | Chinese                                                                                |
  | ------------------------------------------ | -------------------------------------------------------------------------------------- |
  | `learnerCertificate.card.class`            | 班级：{name}（{start} 至 {end}）                                                       |
  | `learnerCertificate.card.classOneDay`      | 班级：{name}（{date}）                                                                 |
  | `learnerCertificate.ownClass.back`         | 返回班级                                                                               |
  | `learnerCertificate.ownClass.notYet.title` | 您尚未获得这份证书                                                                     |
  | `learnerCertificate.ownClass.notYet.body`  | 获得班级证书需要班级已结束、出席全部课节并完成所有课时。您的班级页面会显示尚缺的条件。 |

  Second group, last in the object, under the comment line
  `// Class certificate (Part 3), new sentences: drafted by Claude; signed off by the author on 2026-11-28.` (one line in the file):

  | Key                                      | Chinese (new)         |
  | ---------------------------------------- | --------------------- |
  | `learnerCertificate.card.sessions.one`   | 共 {count} 节课 (new) |
  | `learnerCertificate.card.sessions.other` | 共 {count} 节课 (new) |

- **Why:** The en and zh files change together. The session count is new
  with D13, so its two sentences were not among those signed off on 2026-11-27;
  the author signed them off on 2026-11-28.

#### 7.8 `packages/i18n/src/messages/areas/learnerCourse.en.ts` (Modify)

- **Change:** Two things.
  1. Reword `learnerCourse.class.intro` to: "A class is this course taught
     live by an instructor on the dates shown. A seat is bought on its own.
     It includes the lessons the class covers, on your class page, and not
     the self-paced course." The comment above `learnerCourse.class.title`
     gains: "a seat opens the lessons its class plans, and nothing of the
     self-paced course".
  2. Add two keys after `learnerCourse.class.remote`, under the comment
     "{planned} is the number of lessons in the class's plan, {course} the
     number of lessons in the course; the plural follows {course}":

  | Key                                | English                              |
  | ---------------------------------- | ------------------------------------ |
  | `learnerCourse.class.covers.one`   | Covers {planned} of {course} lesson  |
  | `learnerCourse.class.covers.other` | Covers {planned} of {course} lessons |

- **Why:** "does not include the self-paced lessons" becomes wrong once a
  seat opens lessons (Words). D19 and S47: the buyer is shown how many of
  the course's lessons the class covers. ADR 008: a plural is two keys.

#### 7.9 `packages/i18n/src/messages/areas/learnerCourse.zh.ts` (Modify)

- **Change:** Take `learnerCourse.class.intro` out of the group headed
  "Classes: drafted by Claude; signed off by the author on 2026-11-27." and
  put it, with the two new keys, last in the object under the comment line
  `// Classes (Part 3), new sentences: drafted by Claude; signed off by the author on 2026-11-28.` (one line in the file). No other key moves
  or changes.

  | Key                                | Chinese (new)                                                                                                                      |
  | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
  | `learnerCourse.class.intro`        | 班级是由讲师在所示日期现场讲授的本课程。班级名额需单独购买。名额包含班级所涵盖的课时，您可以在班级页面学习；不包含自学课程。 (new) |
  | `learnerCourse.class.covers.one`   | 涵盖本课程 {course} 个课时中的 {planned} 个 (new)                                                                                  |
  | `learnerCourse.class.covers.other` | 涵盖本课程 {course} 个课时中的 {planned} 个 (new)                                                                                  |

- **Why:** The en and zh files change together. All three sentences are
  new in this revision: the intro was reworded after the sign-off of
  2026-11-27, and the coverage line did not exist. The author signed all
  three off on 2026-11-28.

#### 7.10 `packages/i18n/src/messages/areas/learnerCheckout.en.ts` (Modify)

- **Change:** Two things. No other key changes.
  1. Reword `learnerCheckout.classSuccess.remote` to: "Remote class: the
     joining details are on your class page once your instructor has added
     them. Your instructor may also send them." After "Remote class:" the
     words are those of `email.classReceipt.online`, which the Phase 3
     entry for `packages/i18n/src/messages/areas/email.en.ts` rewrites, so
     the receipt and this page say the same. `checkout/success.tsx` reads
     the key and needs no edit.
  2. Add two keys after `learnerCheckout.class.remote`, under the same
     comment as in `learnerCourse.en.ts`:

  | Key                                  | English                              |
  | ------------------------------------ | ------------------------------------ |
  | `learnerCheckout.class.covers.one`   | Covers {planned} of {course} lesson  |
  | `learnerCheckout.class.covers.other` | Covers {planned} of {course} lessons |

- **Why:** S10 and S11: "your instructor will email you how to join" is
  wrong once details live on the class page. D19: the checkout page shows
  the coverage line too. The checkout page reads only keys of its own area
  (AGENTS: a new string is a key in that page's area), so the line has a
  key in each of the two areas, with the same words.

#### 7.11 `packages/i18n/src/messages/areas/learnerCheckout.zh.ts` (Modify)

- **Change:** Take `learnerCheckout.classSuccess.remote` out of its place
  and put it, with the two new keys, last in the object under the comment
  line `// Classes (Part 3), new sentences: drafted by Claude; signed off by the author on 2026-11-28.` (one line in the file). The two
  comment lines above `learnerCheckout.class.title` ("Classes and the
  refund terms: drafted by Claude; signed off by the author on
  2026-11-27." and the line about a lawyer's reading) stay as they are; no
  other key moves or changes.

  | Key                                   | Chinese (new)                                                                    |
  | ------------------------------------- | -------------------------------------------------------------------------------- |
  | `learnerCheckout.classSuccess.remote` | 线上班级：讲师添加加入方式后，您可以在班级页面查看。讲师也可能直接发给您。 (new) |
  | `learnerCheckout.class.covers.one`    | 涵盖本课程 {course} 个课时中的 {planned} 个 (new)                                |
  | `learnerCheckout.class.covers.other`  | 涵盖本课程 {course} 个课时中的 {planned} 个 (new)                                |

- **Why:** The en and zh files change together. All three sentences are
  new in this revision; the author signed them off on 2026-11-28.
  After 线上班级： the reworded sentence is the Chinese of
  `email.classReceipt.online` in the Phase 3 entry for
  `packages/i18n/src/messages/areas/email.zh.ts`, word for word.

#### 7.12 `apps/learner/jest.setup.ts` (Modify)

- **Change:** Extend the mocked `api` object with a `jest.fn` for every
  route the new code and the new tests call.
  - Under `me.classes[':enrollmentId']`, beside `withdraw.$post`, which
    stays: `$get`, `lessons[':lessonId'].$get`,
    `artefacts[':artefactId'].progress.$post`,
    `quizzes[':quizId'].attempts.$post`,
    `quizzes[':quizId'].attempts[':attemptId'].submit.$post`,
    `files[':fileId'].$get` and `certificate.$get`.
  - Add `me.enrollments[':id']` with `$get`, `lessons[':lessonId'].$get`,
    `artefacts[':artefactId'].progress.$post`,
    `quizzes[':quizId'].attempts.$post`,
    `quizzes[':quizId'].attempts[':attemptId'].submit.$post` and
    `certificate.$get`.
  - Add `certificates.verify[':token'].$get`.
- **Why:** Every API call a test makes is a `jest.fn` in this file, and a
  call nobody set up answers `undefined`. The mock has no `me.enrollments`
  and no `certificates` today. The class page, both lesson routes and the
  certificate screens are now under test.

#### 7.13 `apps/learner/src/lib/classes.ts` (Modify)

- **Change:** Additions only. `useMyClasses`, `useCheckInContext`,
  `checkIn`, `disputeMark`, `withdraw`, `seatState` and the formatters do
  not change.
  - `classKeys` gains four keys: `page(enrollmentId) = ['me', 'classes',
    'page', enrollmentId]`; `lessons(enrollmentId) = ['me', 'classes',
    'lesson', enrollmentId]`; `lesson(enrollmentId, lessonId) =
    [...lessons(enrollmentId), lessonId]`; `certificate(enrollmentId) =
    ['me', 'classes', 'certificate', enrollmentId]`. A comment says
    `classKeys.mine` is a prefix of all four, so invalidating it refetches
    them.
  - `useClassPage(enrollmentId: string):
    UseQueryResult<LearnerClassPage>`: key `classKeys.page(enrollmentId)`,
    `enabled: !!enrollmentId`, `retry: false`. It reads `GET
    /me/classes/:enrollmentId` (`api.me.classes[':enrollmentId'].$get`
    with `param: { enrollmentId }`) through `unwrap` and returns the
    body's `class`. Model: `useCheckInContext` in this file.
  - `fetchClassFile(enrollmentId: string, fileId: string):
    Promise<ClassFileDownload>`: reads `GET
    /me/classes/:enrollmentId/files/:fileId` through `unwrap` and returns
    the body's `download` (`{ url, filename, expiresAt }`). A plain call,
    never cached: the link lasts 5 minutes (`CLASS_FILE_LINK_SECONDS`).
  - `seatInactive(page: LearnerClassPage): boolean`: true when
    `page.materials.certificate.needs` includes `'seat_inactive'`, or any
    set of `page.materials.sets` has the reason `'seat_inactive'`. It is
    the one place the app decides that a seat opens nothing.
  - `applyClassUpdate(queryClient: QueryClient, updated: LearnerClass):
    void`, in three steps. Write `updated` into the `classKeys.mine` list,
    as the inline `setQueryData` calls of `ClassSeat.tsx` and the class
    screen do today. Merge it into the cached
    `classKeys.page(updated.enrollmentId)` entry, when there is one, as
    `{ ...old, ...updated }`. Then invalidate that page key.
  - Header comment: the class page and a seat's materials also live on
    `/me/classes` (`docs/designs/scheduled-classes-materials.md`).
- **Why:** The class page reads its own route (Routes, Learner). Withdraw
  and dispute still answer a `LearnerClass`, so the page cache must follow
  them: after a withdrawal nothing is open (D5). `LearnerClass` carries no
  seat status, so `seatInactive` reads the two places the page states it.

#### 7.14 `apps/learner/src/lib/class-learning.ts` (Create)

- **Change:** One function per seat route, each returning what its sibling
  in `src/lib/learning.ts` returns, read through `unwrap` in the same way.
  The route parameter is `enrollmentId`.
  - `useClassLesson(enrollmentId: string, lessonId: string)`: key
    `classKeys.lesson(enrollmentId, lessonId)`, `enabled: !!enrollmentId
    && !!lessonId`, `retry: false`; `GET .../lessons/:lessonId`; returns
    the body's `lesson` (`LessonContentView`).
  - `saveClassProgress(enrollmentId, artefactId, input: ProgressUpdate):
    Promise<ProgressUpdateResult>`: `POST
    .../artefacts/:artefactId/progress` with `json: input`; returns the
    body.
  - `startClassQuiz(enrollmentId, quizId): Promise<QuizAttemptStart>`:
    `POST .../quizzes/:quizId/attempts`; returns the body.
  - `submitClassQuiz(enrollmentId, quizId, attemptId, answers:
    QuizAnswers): Promise<QuizSubmitResult>`: `POST
    .../quizzes/:quizId/attempts/:attemptId/submit` with `json: { answers
    }`; returns the body.
  - `useClassCertificate(enrollmentId: string)`: key
    `classKeys.certificate(enrollmentId)`, `enabled: !!enrollmentId`,
    `retry: false`; `GET .../certificate`; returns the body's
    `certificate` (`CertificateView`).
  - Header comment: a class enrollment is never sent to
    `/me/enrollments`, which answers 404 for it.
- **Why:** A seat learns through its own routes (Learning through a seat);
  the self-paced functions stay as they are.

#### 7.15 `apps/learner/src/lib/download.ts` (Create)

- **Change:** `openDownload(link: () => Promise<string>): Promise<void>`.
  - Installed app: `url = await link()`, then
    `WebBrowser.openBrowserAsync(url)` from `expo-web-browser`, as
    `CertificateActions.openPdf` does.
  - Web (`Platform.OS === 'web'` and `typeof window !== 'undefined'`, the
    test `src/lib/web-url.ts` uses): open a new tab first,
    `window.open('about:blank', '_blank')`, before any `await`, and set
    its `opener` to null. Then `url = await link()` and
    `tab.location.replace(url)`. When the browser gave no tab, fall back
    to `window.location.assign(url)`: on AWS S3 the link answers as an
    attachment, so the page stays. When `link()` rejects, close the tab
    and rethrow.
- **Why:** S9: the in-app browser on native and a new tab on the web. The
  tab is opened before the request because a browser can refuse a tab
  opened after an `await`. One place holds the platform split, so it can
  be unit tested.

#### 7.16 `apps/learner/src/lib/api-error.ts` (Modify)

- **Change:** Above `errorMessage`, add a constant table `NOT_OPEN`, typed
  as a record from each of the two codes to a partial record from a closed
  reason (`ClassClosedReason`, from `@elevate/core`) to a `MessageKey`
  (from `@elevate/i18n`). Its content:

  | Code              | Reason            | Message key                                |
  | ----------------- | ----------------- | ------------------------------------------ |
  | `lesson_not_open` | `not_started`     | `apiError.lesson_not_open.not_started`     |
  | `lesson_not_open` | `class_cancelled` | `apiError.lesson_not_open.class_cancelled` |
  | `file_not_open`   | `not_started`     | `apiError.file_not_open.not_started`       |
  | `file_not_open`   | `class_cancelled` | `apiError.file_not_open.class_cancelled`   |

  In `errorMessage`, after the `lesson_locked` branch, add one branch for
  `error.code` `lesson_not_open` or `file_not_open`: when
  `isClassClosedReason(details.reason)` holds and `NOT_OPEN[code]` has a
  key for that reason, return `t(key)`; otherwise return
  ``t(`apiError.${error.code}`)``. `details.blockId` is not read. The
  reason `seat_inactive` has no row: a seat that is not active answers 403
  `enrollment_inactive`, which the last line of `errorMessage` already
  words. The API's English message is still never shown.
- **Why:** ADR 010: variable parts arrive in `details` and the app words
  them. Both codes carry `{ reason, blockId }` (shared definitions). A
  fixed table of literal keys is checked by the compiler: a key that the
  `apiError` area lacks fails the typecheck.

#### 7.17 `apps/learner/src/lib/sign-in-redirect.ts` (Modify)

- **Change:** Replace the class pattern in `SIGNED_IN_ONLY`,
  `/^\/class\/[^/]+\/?$/`, with
  `/^\/class\/(?!check-in(\/|$))[^/]+(\/(lesson\/[^/]+|certificate))?\/?$/`.
  It matches `/class/<id>`, `/class/<id>/lesson/<lessonId>` and
  `/class/<id>/certificate`, and never the check-in screen. Update the
  comment above it to name the three class screens.
- **Why:** The list must stay in step with the Protected group in
  `_layout.tsx`: a signed-out visitor who opens a class lesson link is
  sent to sign-in and back.

#### 7.18 `apps/learner/src/components/Trail.tsx` (Modify)

- **Change:** `TrailItem` gains two optional fields. `number?: number` is
  shown in an `available` node in place of `index + 1`. `disabled?:
  boolean` makes the item not pressable, whatever its status. The test
  that returns the plain `View` becomes `!onPress || status === 'locked'
  || item.disabled`. With neither field set nothing changes.
- **Why:** A set lists some of the course's lessons, so the node shows the
  lesson's number in the course. A completed lesson in a closed set shows
  as completed and must not open (a moved seat: CUJ 11, S26).

#### 7.19 `apps/learner/src/components/QuizRunner.tsx` (Modify)

- **Change:** Props: remove `enrollmentId`; add `start: (quizId: string)
  => Promise<QuizAttemptStart>` and `submit: (quizId: string, attemptId:
  string, answers: QuizAnswers) => Promise<QuizSubmitResult>`. The call
  `startQuiz(enrollmentId, quizId)` becomes `start(quizId)`, and
  `submitQuiz(enrollmentId, quizId, phase.attemptId, answers)` becomes
  `submit(quizId, phase.attemptId, answers)`. The component's own handler
  `submit` is renamed `send`, so that it does not shadow the prop; the
  `submitRef` that holds it and the submit button's `onPress` follow. The
  import from `@/lib/learning` is removed. The phases, the countdown,
  auto-submit and every string are unchanged; an error is still worded by
  `useErrorMessage`, so a closed lesson shows its reason.
- **Why:** Screens: `QuizRunner` takes its data functions as inputs, so a
  seat's quiz goes through the class routes, where the open check runs.

#### 7.20 `apps/learner/src/components/LessonPlayer.tsx` (Create)

- **Change:** The body of today's self-paced lesson screen (the default
  export of `learn/[enrollmentId]/lesson/[lessonId].tsx`, which is itself
  named `LessonPlayer` today), moved with the same behaviour, layout and
  hook order, with its data as props:

  ```text
  LessonPlayer(props: {
    lesson: UseQueryResult<LessonContentView>
    lessonKey: QueryKey
    artefactParam?: string
    lessonTitle: (lessonId: string) => string | undefined
    saveProgress: (artefactId: string, input: ProgressUpdate)
      => Promise<ProgressUpdateResult>
    startQuiz: (quizId: string) => Promise<QuizAttemptStart>
    submitQuiz: (quizId: string, attemptId: string, answers: QuizAnswers)
      => Promise<QuizSubmitResult>
    onCourseProgress: (progress: CourseProgressView) => void
    back: { href: Href; label: string; title?: string }
    openLesson: (lessonId: string) => void
    nextLocked: (next: { title: string }, allDone: boolean)
      => string | null
  })
  ```

  Replacements against the moved code:
  - `useLocalSearchParams`, `useLesson` and `useEnrollment` are not
    called: `lesson` and `artefactParam` come from the props.
  - In `applyProgress`, the key `learningKeys.lesson(enrollmentId,
    lessonId)` becomes `props.lessonKey`, and the two enrollment-cache
    calls inside `if (progress)` become `props.onCourseProgress(progress)`.
  - In `persist`, `saveProgress(enrollmentId, artefactId, input)` becomes
    `props.saveProgress(artefactId, input)`.
  - `QuizRunner` loses `enrollmentId` and gets `start={props.startQuiz}`
    and `submit={props.submitQuiz}`; its two invalidations use
    `props.lessonKey`.
  - `lessonTitleById.get(id)` becomes `props.lessonTitle(id)`; the
    `useMemo` that builds the map is not moved.
  - The link at the top goes to `props.back.href` and shows
    `props.back.title ?? l.course.title`.
  - The error state's action and the last button (shown when there is no
    next lesson) use `props.back.label` and
    `router.replace(props.back.href)`.
  - The next-lesson button calls `props.openLesson(l.next.lessonId)`.
    When `l.next.status` is `locked`, `props.nextLocked(l.next, allDone)`
    decides: a string is shown in the text element that shows
    `learnerLearn.lesson.unlockNext` today; null shows the next-lesson
    button.
  - Load error: `lesson_locked` keeps today's neutral state.
    `lesson_not_open` shows the same neutral state, with the same `Lock`
    icon, the eyebrow `learnerLearn.lesson.notOpen.eyebrow` and the title
    `learnerLearn.lesson.notOpen.title`. Both show `errorMessage(error)`
    as the body. Any other error is today's danger state.

  The component reads no route params and imports nothing from
  `src/lib/learning.ts` or `src/lib/class-learning.ts`.
- **Why:** Screens: the lesson body moves out of `src/app` and takes its
  data functions as inputs, so both paths show the same component. A
  class learner goes back to a class, so the top link can carry the
  class's name.

#### 7.21 `apps/learner/src/app/learn/[enrollmentId]/lesson/[lessonId].tsx` (Modify)

- **Change:** Becomes a thin route; its default export is renamed
  `LessonScreen`. It reads the same three params, calls `useLesson` and
  `useEnrollment` at the top, and renders `LessonPlayer` with:
  - `lesson` = the `useLesson` result; `artefactParam` = the `artefact`
    param;
  - `lessonKey = learningKeys.lesson(enrollmentId, lessonId)`;
  - `lessonTitle` = a lookup in the `useMemo` map of the enrollment's
    lessons, which stays in this file;
  - `saveProgress`, `startQuiz` and `submitQuiz` = the functions of
    `src/lib/learning.ts` with `enrollmentId` bound;
  - `onCourseProgress` = the two enrollment-cache calls the screen makes
    today: write `progress` into `learningKeys.enrollment(enrollmentId)`,
    then invalidate that key;
  - `back = { href: '/learn/<enrollmentId>', label:
    t('learnerLearn.backToCourse') }`, with no `title`;
  - `openLesson` = the push to `/learn/[enrollmentId]/lesson/[lessonId]`
    the screen makes today;
  - `nextLocked = (next, allDone) => allDone ? null :
    t('learnerLearn.lesson.unlockNext', { title: next.title })`.

  Each function passed is wrapped in `useCallback`, keyed on
  `enrollmentId` and `lessonId`, so the player's own callbacks keep their
  identity between renders as they do today.
- **Why:** A self-paced learner must see the same screen and send the same
  requests as today.

#### 7.22 `apps/learner/src/components/CertificateCard.tsx` (Modify)

- **Change:** `CertificateCardData` adds `class` to its `Pick` of
  `CertificateView`. Between the statement lines and the issue date, when
  `c.class` is not null and `c.class.sessions` is not empty, render two
  small, secondary, centred `Text` lines.
  - The first, testID `certificate-class`. `start` is the earliest
    `startsAt` of `c.class.sessions` and `end` the latest `endsAt`. Each
    is formatted as a day with `toLocaleDateString(intlLocale(locale), {
    timeZone: c.class.timeZone, day: 'numeric', month: 'short', year:
    'numeric' })`. When the two formatted days are equal the line is
    `learnerCertificate.card.classOneDay { name, date }`; otherwise
    `learnerCertificate.card.class { name, start, end }`.
  - The second, testID `certificate-class-sessions`:
    `learnerCertificate.card.sessions.one` when `sessions.length === 1`,
    else `.other`, with `{ count: sessions.length }`.

  With `class` null the card renders as today. `CertificateActions` does
  not change. `c/[token].tsx` and `learn/[enrollmentId]/certificate.tsx`
  already pass the whole certificate to the card and need no edit.
- **Why:** D13, S28 and CUJ 5: the card is the on-screen twin of the PDF,
  whose class line gives the name, the dates in the class's time zone and
  the number of sessions (shared definitions).

#### 7.23 `apps/learner/src/components/ClassSeat.tsx` (Modify)

- **Change:** In `Withdraw.confirm`, the inline `setQueryData` on
  `classKeys.mine` becomes `applyClassUpdate(queryClient, updated)`; the
  invalidation of `['catalog', 'course']` stays. The component still takes
  `item: LearnerClass`, which a `LearnerClassPage` satisfies. No sentence
  and no rule changes.
- **Why:** After a withdrawal the seat opens nothing (D5), so the class
  page's own cache entry must be refreshed, not only the list.

#### 7.24 `apps/learner/src/components/ClassChoice.tsx` (Modify)

- **Change:** In `ClassRow`, between the row that shows the venue or
  "Remote class" and the row that shows the seats left, add one row in the
  same style: the `BookOpen` icon from `lucide-react-native` (size 14,
  `theme.colors.inkTertiary`) and a `Text variant="small"
  tone="secondary"`, testID `class-covers-<item.id>`, with
  `learnerCourse.class.covers.one` when `item.courseLessons === 1`, else
  `learnerCourse.class.covers.other`, and `{ planned:
  item.plannedLessons, course: item.courseLessons }`. The row is shown for
  every listed class, also one the learner has a seat in. Nothing else
  changes; the intro still reads `learnerCourse.class.intro`.
- **Why:** D19, S47 and CUJ 2: the course page lists each class with
  "Covers 13 of 16 lessons". The two counts arrive on `ClassForSale`
  (shared definitions).

#### 7.25 `apps/learner/src/components/ClassJoining.tsx` (Create)

- **Change:** `ClassJoining({ page }: { page: LearnerClassPage })`. It
  renders one of three things.
  - `page.joining` is not null: a `Card`, testID `class-joining`, with the
    heading `learnerClass.joining.title` (`Text variant="h3"`); the note
    as plain text when it is not null; the url as small, secondary,
    selectable text; and a `Button`, label `learnerClass.joining.open`,
    variant `secondary`, testID `class-joining-open`, calling
    `Linking.openURL(page.joining.url).catch(() => {})` from
    `react-native`.
  - `page.joining` is null and all three hold: `page.class.delivery ===
    'remote'`, `page.classStatus !== 'cancelled'`, and
    `!seatInactive(page)` (`src/lib/classes.ts`): the same card and
    heading, with `learnerClass.joining.notProvided` and, in secondary
    tone, `learnerClass.joining.notProvidedBody`. No button.
  - Otherwise nothing.
- **Why:** S10 and CUJ 9: a remote class with no details shows "not
  provided yet". `joining` is `{ url, note }` or null, and null also means
  "no row", so the app tells "not provided yet" from the three facts the
  API uses to decide who may see the link. The API still decides who gets
  the link (Joining details and change emails).

#### 7.26 `apps/learner/src/components/ClassMaterials.tsx` (Create)

- **Change:** Three exports. `Set`, `SetLesson` and `SetFile` below stand
  for core's `LearnerClassSet`, `LearnerClassLesson` and
  `LearnerClassFile`.
  - `ClassMaterialsSummary({ page }: { page: LearnerClassPage })`: a
    `Card`, testID `class-materials`, with the heading
    `learnerClass.materials.title` (`Text variant="h2"`), then, in this
    order:
    1. At most one notice, `Text variant="small" tone="secondary"`, testID
       `class-materials-notice`: `learnerClass.closed.seat_inactive` when
       `seatInactive(page)`; else `learnerClass.materials.cancelled` when
       `page.classStatus === 'cancelled'`; else none.
    2. When the seat is not inactive and
       `page.materials.progress.totalLessons > 0`: a `ProgressBar` with
       `progress.percent`, and under it, testID `class-progress`, the
       existing sentence `learnerLearn.overview.progress.one` (when
       `totalLessons === 1`) or `.other`, with `{ percent, completed:
       progress.completedLessons, total: progress.totalLessons }`.
    3. When the seat is not inactive and no set of `page.materials.sets`
       has a lesson or a file: `learnerClass.materials.empty`, secondary
       tone, testID `class-materials-empty`.
  - `ClassSet({ enrollmentId, set, heading }: { enrollmentId: string; set:
    Set; heading: string })`. It renders nothing when the set has no
    lessons and no files. Otherwise a `View`, testID `class-set-before`
    when `set.blockId` is null, else `class-set-<blockId>`, holding:
    1. The heading, `Text variant="h3"`.
    2. When `set.open` is false and `set.reason` is not null: one line,
       `Text variant="small" tone="secondary"`, testID
       `class-set-closed-<blockId or 'before'>`, with
       ``t(`learnerClass.closed.${set.reason}`)``.
    3. When the set has lessons: a `Trail` whose `onPress` pushes
       `{ pathname: '/class/[enrollmentId]/lesson/[lessonId]', params: {
       enrollmentId, lessonId: item.id } }`. One item per lesson, in the
       order given, with these fields and no others:

       | `TrailItem` field | Value                                                                                          |
       | ----------------- | ---------------------------------------------------------------------------------------------- |
       | `id`              | `lesson.id`                                                                                    |
       | `title`           | `lesson.title`                                                                                 |
       | `summary`         | `lesson.summary`                                                                               |
       | `number`          | `lesson.position + 1`, the number the lesson screen shows                                      |
       | `status`          | `lesson.status`, as the API answers it: a closed lesson that is not completed arrives `locked` |
       | `disabled`        | `!lesson.open`                                                                                 |
       | `meta`            | the join the self-paced overview builds, described below                                       |

       `meta` is built as `learn/[enrollmentId]/index.tsx` builds it: the
       item count (`learnerLearn.overview.items.one` or `.other` by
       `lesson.artefacts.length`), then `formatMinutes` of the summed
       `durationSeconds`, then `learnerLearn.percent` when the status is
       `in_progress`; empty parts dropped; joined with
       `learnerLearn.meta.separator`. A closed lesson gets the same
       `meta`; its reason is not added, because the set's line says it
       once. `requires` is never set (S2).
    4. When the set has files: the caption `learnerClass.materials.files`
       (`Text variant="smallStrong" tone="secondary"`), then one
       `ClassFileRow` per file, in the order given.
  - `ClassFileRow({ enrollmentId, file }: { enrollmentId: string; file:
    SetFile })`, a component of its own so that each row holds its own
    state. A row with the file's title and a `Button`, label
    `learnerClass.materials.download`, variant `secondary`, size `sm`,
    testID `class-file-<file.id>`, `disabled` when `!file.open`, `loading`
    while a request runs. On press: clear the error; call
    `openDownload(() => fetchClassFile(enrollmentId, file.id).then((d) =>
    d.url))`; keep a rejection as the error object. The error is worded at
    render by `useErrorMessage` in a `Text variant="small" tone="danger"`,
    testID `class-file-error-<file.id>`.

  No component in this file reads attendance: a block's set is closed
  until its session starts, whether or not the learner checked in.
- **Why:** The class page shows every set with what is open and why a
  closed one is closed, files with a download, and progress over the
  planned lessons (D1, D2, D4, D5, S9, S48). A lesson with no plan row is
  not in any set, so it is not listed (rule 5 of "The rule for open"). The
  item fields are listed one by one because the self-paced overview also
  passes `requires`, which a seat must not show.

#### 7.27 `apps/learner/src/components/ClassCertificateCard.tsx` (Create)

- **Change:** `ClassCertificateCard({ page }: { page: LearnerClassPage
  })`. It reads `page.materials.certificate` (`issued`, `needs`,
  `uncountedBlocks`), `page.materials.progress`, `page.blocks`,
  `page.seat.openMarks` and `page.class.timeZone`. A `Card`, testID
  `class-certificate`, with the heading `learnerClass.certificate.title`
  (`Text variant="h2"`).
  - `issued` is not null: `learnerClass.certificate.ready` and a `Button`,
    label `learnerLearn.overview.viewCertificate`, testID
    `class-certificate-view`, pushing `/class/<enrollmentId>/certificate`.
    Nothing else, whatever `needs` holds.
  - Otherwise `learnerClass.certificate.rule`, then the first of these
    that applies:
    1. `needs` includes `class_cancelled`: only the line
       `learnerClass.certificate.needs.class_cancelled`.
    2. `needs` includes `seat_inactive`: only the line
       `learnerClass.certificate.needs.seat_inactive`.
    3. `needs` is empty: `learnerClass.certificate.preparing`, testID
       `class-certificate-preparing`.
    4. Otherwise one line for each of these that `needs` includes, in
       this order: `class_not_ended`; `attendance`, followed by one line
       per entry of `uncountedBlocks`, in the order given; `lessons`.
  - The `lessons` line: `learnerClass.certificate.needs.lessons.none` when
    `progress.totalLessons === 0`; `.one` when it is 1; else `.other`;
    with `{ completed: progress.completedLessons, total:
    progress.totalLessons }`.
  - An uncounted line is
    ``t(`learnerClass.certificate.uncounted.${reason}`, ...)``. `{number}`
    is the index of `blockId` in `page.blocks` plus 1. `{date}`, used only
    by `mark_open`, is `formatClassDay(until, zoned)`, where `until` is
    the `disputeUntil` of the entry of `page.seat.openMarks` with that
    `blockId`, or else of that block's `manualMark`, and `zoned` is
    `{ timeZone: page.class.timeZone, locale }`. A line whose `blockId` is
    not in `page.blocks`, or a `mark_open` line for which neither source
    gives a date, is left out; the `attendance` line above it still
    shows.
  - testIDs: `class-certificate-need-<need>` on each need line and
    `class-certificate-uncounted-<blockId>` on each block line.
  - The need lines other than `lessons` are looked up in a record keyed by
    `Exclude<ClassCertificateNeed, 'lessons'>`, and an uncounted line's key
    is built from a `ClassUncountedReason` (both types from
    `@elevate/core`), so a new value fails the typecheck.
- **Why:** D3, S13, S27 and CUJ 3: the page shows the certificate and what
  it still needs, and names each session the learner is not counted in.
  The session's number and an open mark's date come from the page's own
  blocks and open marks; no field carries them. `manualMark` can be null,
  so the date has a second source and a stated fallback. S44: a class with
  no planned lesson cannot be completed, so "0 of 0 lessons done" would
  mislead. The component is named `...Card` so that its name cannot
  collide with a type of `packages/core`.

#### 7.28 `apps/learner/src/app/class/[enrollmentId]/index.tsx` (Rename)

- **Change:** Renamed from `apps/learner/src/app/class/[enrollmentId].tsx`
  with `git mv`; the address `/class/<id>` is unchanged. Then, in
  `ClassScreen`:
  - Read the params `enrollmentId` and `checkedIn` (optional, a block id).
    Load with `useClassPage(enrollmentId)` in place of `useMyClasses` and
    `find`. Pending: today's skeleton. Error: the same `EmptyState`, title
    and back action as today; its body is `learnerClass.class.notFound`
    when the error is an `ApiError` with status 404, else
    `errorMessage(error)`.
  - `page` is the loaded data. `inactive = seatInactive(page)`. The set of
    a block is the entry of `page.materials.sets` whose `blockId` is the
    block's id; the "before the class" set is the entry whose `blockId`
    is null.
  - Render, top to bottom:
    1. The back link, unchanged.
    2. The header, unchanged, plus one line under the place line, `Text
       variant="small" tone="secondary"`, testID `class-instructor`:
       `learnerClass.class.instructor { name: page.instructorName }` when
       `page.instructorName` is not null, else
       `learnerClass.class.instructorUnnamed`.
    3. The check-in banner, only when `checkedIn` is the id of a block of
       `page.blocks` whose state is `present` or `present_flagged`: a
       `Card`, testID `class-checked-in`, holding a row with the
       `CheckCircle2` icon (size 20, `theme.colors.success`) and
       `learnerClass.checkIn.done` in `Text variant="bodyStrong"`, and
       under it, when the state is `present_flagged` and `flagReason` is
       set, ``t(`learnerClass.flag.${flagReason}`)`` in `Text
       variant="small" tone="secondary"`.
    4. `<ClassJoining page={page} />`.
    5. `<ClassSeat item={page} />`, where it is today.
    6. `<ClassMaterialsSummary page={page} />`, then, unless `inactive`,
       `ClassSet` for the "before the class" set with the heading
       `t('learnerClass.materials.before')`.
    7. The sessions: the heading and a `BlockCard` per block as today,
       each given its set unless `inactive`.
    8. `<ClassCertificateCard page={page} />`.
  - `BlockCard`: new optional prop `set`. When it is given, the card
    renders `ClassSet` with `enrollmentId = item.enrollmentId` and the
    heading `t('learnerClass.materials.session')`, under the attendance
    and mark lines and above the check-in button.
  - `MarkDetails`: inside the open dispute form, between the note field
    and the two buttons, it shows `learnerClass.dispute.certificate` in
    `Text variant="small" tone="secondary"`, testID
    `class-dispute-certificate`. After `disputeMark` succeeds it calls
    `applyClassUpdate(queryClient, updated)` in place of the inline
    `setQueryData`.
  - `BlockCard`, `MarkDetails` and `ClassSeat` keep their `item:
    LearnerClass` prop and are passed `page`.
  - Update the component's doc comment: the page now shows the materials,
    joining details and the certificate, and a check-in lands here.
- **Why:** Goals and Screens: one page with the blocks, what is open and
  what opens when, progress and the certificate; a check-in lands on it
  (CUJ 2). S35 (the instructor line), S13 (the dispute line), D5 (a seat
  that is not active shows the notice and the certificate card, and no
  set). An issued certificate still shows for such a seat (S27).

#### 7.29 `apps/learner/src/app/class/[enrollmentId]/lesson/[lessonId].tsx` (Create)

- **Change:** Default export `ClassLessonScreen`, a thin route. It reads
  `enrollmentId`, `lessonId` and the optional `artefact` param, calls
  `useClassLesson(enrollmentId, lessonId)` and
  `useClassPage(enrollmentId)` at the top, and renders `LessonPlayer`
  with:
  - `lesson` = the `useClassLesson` result; `artefactParam` = the
    `artefact` param;
  - `lessonKey = classKeys.lesson(enrollmentId, lessonId)`;
  - `lessonTitle` = the title of the lesson with that id among the
    lessons of every set of the page's `materials.sets`, or `undefined`
    when the page has not loaded or has no such lesson;
  - `saveProgress`, `startQuiz` and `submitQuiz` = `saveClassProgress`,
    `startClassQuiz` and `submitClassQuiz` of `src/lib/class-learning.ts`
    with `enrollmentId` bound;
  - `onCourseProgress` = invalidate `classKeys.page(enrollmentId)` and
    `classKeys.certificate(enrollmentId)`;
  - `back = { href: '/class/<enrollmentId>', label:
    t('learnerLearn.backToClass'), title: the page's `class.name` once
    loaded }`;
  - `openLesson` = push `{ pathname:
    '/class/[enrollmentId]/lesson/[lessonId]', params: { enrollmentId,
    lessonId } }`;
  - `nextLocked = (next) => t('learnerLearn.lesson.nextNotOpen', { title:
    next.title })`, whatever `allDone` is.

  Each function passed is wrapped in `useCallback`, as in the self-paced
  route. The file never imports `src/lib/learning.ts`.
- **Why:** A class learner reads a lesson and takes a quiz as a self-paced
  learner does, through the seat. A write can complete the seat and issue
  the certificate (S23), so both caches are refreshed. A locked next
  lesson on a seat is one whose session has not started, and finishing
  this lesson does not open it (S2). Routes hold no body (AGENTS).

#### 7.30 `apps/learner/src/app/class/[enrollmentId]/certificate.tsx` (Create)

- **Change:** Default export `ClassCertificate`, on the structure of
  `learn/[enrollmentId]/certificate.tsx`, which does not change. Query:
  `useClassCertificate(enrollmentId)`.
  - Pending: the same skeleton.
  - Error that is an `ApiError` with status 404: a neutral `EmptyState`,
    icon `Award`, title `learnerCertificate.ownClass.notYet.title`, body
    `learnerCertificate.ownClass.notYet.body`, action label
    `learnerCertificate.ownClass.back`, doing
    `router.replace('/class/<enrollmentId>')`.
  - Any other error: the sibling's danger state, with
    `learnerCertificate.own.loadFailed.title`, `errorMessage(error)` and
    the retry action.
  - Success: the sibling's blocks, reusing `learnerCertificate.own.eyebrow`,
    `.title` and `.intro`, the no-name card, `CertificateCard`,
    `CertificateActions` and the verify-link card. The back link goes to
    `/class/<enrollmentId>` with `learnerCertificate.ownClass.back`.
- **Why:** Screens: a certificate screen beside the class page. The route
  issues the certificate when it is now earned and answers 404 when there
  is none (D3). An issued one is shown whatever the seat's state (D13,
  S27).

#### 7.31 `apps/learner/src/app/_layout.tsx` (Modify)

- **Change:** In the `Stack.Protected guard={isSignedIn}` group, replace
  the screen `class/[enrollmentId]` with three:
  `class/[enrollmentId]/index`, `class/[enrollmentId]/lesson/[lessonId]`
  and `class/[enrollmentId]/certificate`. The screen
  `class/check-in/[blockId]` stays where it is, before the two Protected
  groups.
- **Why:** The class page moved into a folder with two screens beside it;
  all three need a signed-in learner.

#### 7.32 `apps/learner/src/app/class/check-in/[blockId].tsx` (Modify)

- **Change:** In this file only `CheckInScreen`, `SignedOut` and
  `SignedIn` call `useRouter` today; `CheckInForm` gets a `leave` prop and
  has no router. So:
  - Add `const router = useRouter()` at the top of `CheckInForm`, beside
    its other hooks. `useRouter` is already imported.
  - In `submit`, after `await checkIn(...)`, keep the two invalidations
    and then call `router.replace({ pathname: '/class/[enrollmentId]',
    params: { enrollmentId: context.enrollmentId, checkedIn:
    context.blockId } })`.
  - Remove the `done` state, `setDone(true)` and the
    `learnerClass.checkIn.done` branch of `outcome`, which becomes:
    `learnerClass.checkIn.already` when `PRESENT` includes the state, else
    null.
  - The "already checked in" card, the overturned card, the form, the
    error wording and the signed-out paths are unchanged. Update the doc
    comment of `CheckInScreen`: a successful check-in goes to the class
    screen.
- **Why:** Goals and CUJ 2: after a check-in the learner lands on the
  class page, which shows the result from the block's own state. The
  invalidation of `classKeys.mine` also refetches the class page, whose
  key it prefixes.

#### 7.33 `apps/learner/src/app/checkout/class/[classId].tsx` (Modify)

- **Change:** In `ClassSummary`, between `ClassFacts` and the row that
  shows the seats left, add one row in the style of the seats row: the
  `BookOpen` icon from `lucide-react-native` (size 14,
  `theme.colors.inkTertiary`) and a `Text variant="small"
  tone="secondary"`, testID `class-checkout-covers`, with
  `learnerCheckout.class.covers.one` when `c.courseLessons === 1`, else
  `learnerCheckout.class.covers.other`, and `{ planned: c.plannedLessons,
  course: c.courseLessons }`. The doc comment of `ClassSummary` gains "and
  how many of the course's lessons it covers". Nothing else in the file
  changes.
- **Why:** D19, S47 and CUJ 2: the checkout page says the same as the
  course page, before the pay button.

#### 7.34 `apps/learner/src/test-utils/class-fixtures.ts` (Create)

- **Change:** Typed builders for the tests of this phase. Each takes an
  optional object of overrides that is spread over the defaults (a shallow
  merge). No test framework call is made in this file.
  - `ENROLLMENT_ID = '7a1f2c3e-0000-4000-8000-0000000000e1'` and `user`:
    the signed-in user object that `class-seat.test.tsx` defines today
    (id, email, name `'Ada Learner'`, `avatarUrl: null`, `roles: []`,
    `profiles: []`, `locale: 'en'`, `localeChosen: true`, `createdAt`).
  - `block(overrides)`: one entry of `LearnerClass['blocks']`: id `'b1'`,
    19 Dec 2026 01:00 to 04:00 UTC, `checkInOpen: false`, state
    `'not_arrived'`, `flagReason`, `manualMark` and `overturn` null.
  - `seat(overrides)`: a `LearnerSeat` with every field null, false or
    empty.
  - `setLesson(overrides)`: a set's lesson: id `'l1'`, title
    `'Centering'`, `summary: null`, `position: 0`, `prerequisiteIds: []`,
    `status: 'available'`, `percent: 0`, `blockedBy: []`, one text
    artefact (`{ id: 'a1', type: 'text', title: 'Read me',
    durationSeconds: null, progress: { status: 'not_started',
    positionSeconds: 0, completedAt: null } }`), `open: true`, `reason:
    null`.
  - `setFile(overrides)`: `{ id: 'f1', title: 'Worksheet', open: true,
    reason: null }`.
  - `classSet(overrides)`: `{ blockId: null, open: true, reason: null,
    lessons: [], files: [] }`.
  - `progress(completed, total)`: a `CourseProgressView` with `percent`
    the rounded share (0 when `total` is 0), `isComplete` true when
    `total > 0` and the two are equal, `resume: null`.
  - `classPage(overrides)`: a `LearnerClassPage`: `enrollmentId:
    ENROLLMENT_ID`; `class` `{ id: 'c1', name: 'Saturday mornings',
    courseTitle: 'Wheel throwing', delivery: 'in_person', venueAddress:
    '1 Fixture Road', timeZone: 'Asia/Singapore' }`; `blocks: [block()]`;
    `seat: seat()`; `course` `{ id: 'course-1', slug: 'wheel-throwing',
    title: 'Wheel throwing' }`; `classStatus: 'published'`;
    `instructorName: 'Mei Tan'`; `joining: null`; `materials:
    materials()`.
  - `materials(overrides)`: `{ sets: [classSet(), classSet({ blockId:
    'b1', open: false, reason: 'not_started' })], progress: progress(0,
    0), certificate: { issued: null, needs: ['class_not_ended',
    'lessons'], uncountedBlocks: [] } }`.
  - `certificateView(overrides)`: a `CertificateView` with `learnerName:
    'Ada Learner'`, `courseTitle: 'Wheel throwing'`, `teacherName: 'Clay
    Studio'`, `token: 'tok123'`, an `issuedAt`, `revokedAt: null`, a
    `verifyUrl`, a `pdfUrl` and `class: null`.
  - `certificateClass`: `{ name: 'Saturday mornings', timeZone:
    'Asia/Singapore', sessions: [{ startsAt: '2026-12-19T01:00:00.000Z',
    endsAt: '2026-12-19T04:00:00.000Z' }, { startsAt:
    '2026-12-26T01:00:00.000Z', endsAt: '2026-12-26T04:00:00.000Z' }] }`.
  - `lessonContent(overrides)`: a `LessonContentView`: `lesson` `{ id:
    'l1', title: 'Centering', summary: null, position: 0 }`; the course
    above; two artefacts, the text artefact `'a1'` with `content:
    emptyDoc()` (from `@elevate/core`) and a quiz artefact `'a2'` with
    `quizId: 'quiz-1'`, the one-question quiz that `QuizRunner.test.tsx`
    defines, with `timeLimitMinutes: null`, and `attempts: { used: 0,
    max: 3, bestScore: null, passed: false, open: null }`; `previous:
    null`; `next: { lessonId: 'l2', title: 'Pulling walls', status:
    'available' }`.
  - `errorResponse(status, code, details?)`: `jsonResponse({ error: { code,
    message: 'English from the API', details } }, status)`, with
    `jsonResponse` from `src/test-utils/api.ts`.
- **Why:** Six new test files and one changed file need the same page,
  lesson and certificate objects. The existing tests build theirs inline
  and do not export them; a file under `src/test-utils` is where shared
  test helpers live (`api.ts`, `providers.tsx`). Jest collects tests only
  from `__tests__` folders (AGENTS), so this file is not run as a test.

#### 7.35 `apps/learner/src/lib/__tests__/api-error.test.ts` (Modify)

- **Change:** Add cases to `describe('errorMessage')`. Each builds `new
  ApiError(403, code, 'English from the API', details)` and words it with
  `createTranslator`, as the existing cases do. Expected sentences are
  read with `translate` from `@elevate/i18n`, since Phase 2 owns them.
  - `lesson_not_open` with `{ reason: 'not_started', blockId: 'b1' }`
    gives `apiError.lesson_not_open.not_started`, in English and in
    Chinese.
  - `lesson_not_open` with `{ reason: 'class_cancelled', blockId: 'b1' }`
    gives `apiError.lesson_not_open.class_cancelled`.
  - `file_not_open` with `{ reason: 'class_cancelled', blockId: null }`
    gives `apiError.file_not_open.class_cancelled`; with `not_started`,
    `apiError.file_not_open.not_started`.
  - Either code with no details, with `reason: 'seat_inactive'`, or with a
    reason that is not a closed reason, gives `apiError.<code>`.
  - No case returns the text `'English from the API'`.
- **Why:** ADR 010: the app words both codes from `details.reason`.

#### 7.36 `apps/learner/src/lib/__tests__/download.test.ts` (Create)

- **Change:** Cases for `openDownload`. `expo-web-browser` is mocked with
  `jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn()
  }))`. Jest runs as iOS (`jest.setup.ts`). The web cases switch the
  platform with `jest.replaceProperty(Platform, 'OS', 'web')` in
  `beforeEach` and restore it in `afterEach`, as `check-in.test.tsx` does.
  They define `window.open` and `window.location` with
  `Object.defineProperty(window, name, { configurable: true, value })` and
  remove them with `Reflect.deleteProperty` in `afterEach`, as
  `location-web.test.ts` does for `navigator.geolocation`. The fake tab is
  `{ opener: {}, location: { replace: jest.fn() }, close: jest.fn() }`.
  This mechanism has not been run; if the Jest environment does not let
  `window.location` be redefined, the test stubs its `assign` with a
  `jest.fn` instead, and the cases stay the same.
  - As iOS it awaits the link and calls `openBrowserAsync(url)`.
  - As web it calls `window.open('about:blank', '_blank')` before the link
    resolves, sets the tab's `opener` to null, then calls
    `tab.location.replace(url)`, and does not call `openBrowserAsync`.
  - As web with `window.open` answering null it calls
    `window.location.assign(url)`.
  - As web, when the link rejects, `tab.close` is called and the error
    reaches the caller.
- **Why:** S9. The platform split is in one function so that these four
  paths can be checked without a device.

#### 7.37 `apps/learner/src/components/__tests__/QuizRunner.test.tsx` (Modify)

- **Change:** Remove `jest.mock('@/lib/learning')` and the import of
  `startQuiz` and `submitQuiz`. `start` and `submit` become plain
  `jest.fn()`s passed as props; the render drops `enrollmentId`. The one
  existing case keeps its assertions and also asserts that `start` was
  called with `'quiz-1'` and `submit` with `('quiz-1', 'att-1', {})`.
- **Why:** `QuizRunner` runs on the functions it is given.

#### 7.38 `apps/learner/src/components/__tests__/LessonPlayer.test.tsx` (Create)

- **Change:** The component is rendered through `renderRouter` (from
  `expo-router/testing-library`, wrapper `TestProviders`) with one route,
  `index`, whose component calls `useQuery` with the key `['test',
  'lesson']` and a `jest.fn` query function and passes the result as
  `lesson`. The other props are `jest.fn`s; `back` is `{ href: '/', label:
  'Back label' }`. The lesson is `lessonContent()` from
  `class-fixtures.ts`; an error is the query function rejecting with `new
  ApiError(403, code, '', details)`. Cases:
  - The first item that is not completed is active; `artefactParam: 'a2'`
    makes the quiz active instead.
  - "Mark as read" calls `saveProgress('a1', { status: 'completed' })`,
    writes the answered artefact progress into the cache under
    `lessonKey`, and calls `onCourseProgress` with the answered progress.
  - With the quiz active, pressing the start button calls
    `startQuiz('quiz-1')`.
  - With `next.status` `locked`, `nextLocked` returning a string shows
    that string and no next-lesson button; returning null shows the
    button, and pressing it calls `openLesson('l2')`.
  - With `next: null` the last button shows `Back label`.
  - The top link shows the course title; with `back.title: 'Saturday
    mornings'` it shows that.
  - A query that has not answered shows no lesson title.
  - `lesson_locked` shows "Locked"; `lesson_not_open` shows "Not open" and
    "This lesson is not open to you"; `not_found` (404) shows "Could not
    load this lesson".
- **Why:** The shared body calls only what it is given, on both paths.

#### 7.39 `apps/learner/src/components/__tests__/CertificateCard.test.tsx` (Create)

- **Change:** The card is rendered inside `PreferencesProvider` and
  `ThemeProvider`, as `QuizRunner.test.tsx` renders its component, with
  `certificateView()` and `certificateClass` from `class-fixtures.ts`.
  Cases:
  - With `class: certificateClass`, `certificate-class` holds the name,
    `19 Dec 2026` and `26 Dec 2026`, and `certificate-class-sessions`
    reads "2 sessions".
  - The days are those of the class's time zone: one session from
    `2026-12-18T17:00:00.000Z` to `2026-12-18T20:00:00.000Z` in
    `Asia/Singapore` shows `19 Dec 2026` once (the one-day sentence) and
    "1 session".
  - Sessions given out of order still show the earliest start and the
    latest end.
  - With `class: null`, and with a class whose `sessions` is empty,
    neither testID is rendered.
- **Why:** D13 and S28: the dates are the first session's start and the
  last session's end, in the class's time zone, with the session count.

#### 7.40 `apps/learner/src/__tests__/lesson.test.tsx` (Create)

- **Change:** The route `learn/[enrollmentId]/lesson/[lessonId]`, rendered
  with `renderRouter` (wrapper `TestProviders`, route map: the lesson
  route and a stub for `learn/[enrollmentId]/index`), signed in as
  `class-seat.test.tsx` signs in (`tokenStorage.set` and the `auth.me`
  mock answering `user`). The mock
  `api.me.enrollments[':id'].lessons[':lessonId'].$get` answers
  `jsonResponse({ lesson: lessonContent() })`. The mock
  `api.me.enrollments[':id'].$get` answers `{ enrollment: { lessons: [{
  id: 'l1', title: 'Centering' }, { id: 'l2', title: 'Pulling walls' }]
  } }`, cast to the route's type, because the screen reads only the ids
  and titles. The enrollment id in the address is `e1`. Cases:
  - It calls both routes with `param: { id: 'e1', ... }` and shows the
    lesson's title.
  - "Mark as read" posts to
    `api.me.enrollments[':id'].artefacts[':artefactId'].progress.$post`
    with `param: { id: 'e1', artefactId: 'a1' }` and `json: { status:
    'completed' }`.
  - With `?artefact=a2`, the start button posts to
    `api.me.enrollments[':id'].quizzes[':quizId'].attempts.$post`.
  - No `api.me.classes[':enrollmentId']` mock is called in any case.
  - A 403 `lesson_locked` with `blockedByTitles: ['Mixing', 'Shaping']`
    shows "Locked" and the sentence `apiError.lesson_locked.after` gives
    for those titles.
  - With `next.status` `locked`, "Complete this lesson to unlock “Pulling
    walls”" shows while an item is not completed.
  - The action of the locked state goes to `/learn/e1`.
- **Why:** A self-paced learner must see no change after the body moved.

#### 7.41 `apps/learner/src/__tests__/class-lesson.test.tsx` (Create)

- **Change:** The route `class/[enrollmentId]/lesson/[lessonId]`,
  rendered with `renderRouter` (wrapper `TestProviders`; route map: the
  class lesson route and a stub for `class/[enrollmentId]/index`), signed
  in as above. `api.me.classes[':enrollmentId'].lessons[':lessonId'].$get`
  answers `{ lesson: lessonContent() }` and
  `api.me.classes[':enrollmentId'].$get` answers `{ class: classPage() }`.
  A refusal is `errorResponse(403, 'lesson_not_open', { reason, blockId })`.
  Cases:
  - It calls the class lesson route with `param: { enrollmentId:
    ENROLLMENT_ID, lessonId: 'l1' }` and shows the lesson.
  - "Mark as read" posts to the class progress route with `param: {
    enrollmentId, artefactId: 'a1' }` and `json: { status: 'completed' }`.
  - With `?artefact=a2`, the start button posts to the class attempts
    route with `param: { enrollmentId, quizId: 'quiz-1' }`.
  - With the start route answering an attempt and the submit route
    answering `errorResponse(409, 'attempt_expired')`, pressing submit
    posts to the class submit route with `param: { enrollmentId, quizId,
    attemptId }` and `json: { answers: {} }`.
  - No `api.me.enrollments[':id']` mock is called in any case.
  - A 403 `lesson_not_open` with `reason: 'not_started'` shows "Not
    open", "This lesson is not open to you" and the sentence of
    `apiError.lesson_not_open.not_started`; its action "Back to your
    class" goes to `/class/<ENROLLMENT_ID>`.
  - `lesson_not_open` with no details shows the sentence of
    `apiError.lesson_not_open`.
  - A quiz start refused with `lesson_not_open` and `reason:
    'class_cancelled'` shows that reason's sentence inside the quiz card.
  - A next lesson with status `locked` shows "“Pulling walls” is not open
    to you yet.", also when every item is completed.
  - An available next lesson's button goes to
    `/class/<ENROLLMENT_ID>/lesson/l2`.
  - The top link shows "Saturday mornings" once the page has loaded and
    goes to `/class/<ENROLLMENT_ID>`.
- **Why:** The class lesson route uses only the class routes, and a closed
  lesson says why (CUJ 2).

#### 7.42 `apps/learner/src/__tests__/class-seat.test.tsx` (Modify)

- **Change:** Import `ClassScreen` from `@/app/class/[enrollmentId]/index`
  and key it as `'class/[enrollmentId]/index'` in the route map. The
  file's own `block`, `noSeat`, `refund`, `classWith` and `canWithdraw`
  stay. `renderClass(item)` now mocks
  `api.me.classes[':enrollmentId'].$get` with `jsonResponse({ class:
  classPage({ ...item }) })`, where `classPage` is from
  `class-fixtures.ts` and `item` is the `LearnerClass` the case built. The
  mock of `api.me.classes.$get` is removed. Changed cases:
  - In the withdraw case, before the confirm press the page mock is set
    to answer the withdrawn class, because `applyClassUpdate` refetches
    the page. The case also asserts the page route was called twice.
  - Every other case is expected to keep its assertions unedited. The
    default page of `classPage` has `classStatus: 'published'`,
    `delivery: 'in_person'` and empty sets, so the new parts add only the
    instructor line, the "no lessons or files yet" line and the
    certificate card. If a `getByText` of an existing case then matches
    two elements, that case looks inside testID `class-seat` instead; no
    expected sentence changes.
- **Why:** The seat card must still work on the moved page, which now
  loads its own route.

#### 7.43 `apps/learner/src/__tests__/class-page.test.tsx` (Create)

- **Change:** The class page's new parts. `renderPage(page, query = '')`
  signs in as above, sets `api.me.classes[':enrollmentId'].$get` to answer
  `jsonResponse({ class: page })`, renders with `renderRouter` (wrapper
  `TestProviders`; route map: `'class/[enrollmentId]/index': ClassScreen`
  and text stubs for `class/[enrollmentId]/lesson/[lessonId]`,
  `class/[enrollmentId]/certificate`, `learning` and `index`) at
  `/class/<ENROLLMENT_ID><query>`, and waits for testID `class-seat`.
  Pages are built with `classPage`, `materials`, `classSet`, `setLesson`,
  `setFile`, `block`, `seat`, `progress` and `certificateView` from
  `class-fixtures.ts`. `@/lib/download` is mocked with an `openDownload`
  that awaits the link it is given and records the url. `Linking.openURL`
  is replaced with `jest.spyOn(Linking, 'openURL')` and that one spy is
  restored after each test (never `restoreAllMocks`, which would wipe the
  AsyncStorage mock). Cases:
  - The header shows "Taught by Mei Tan"; with `instructorName: null`,
    "Taught by your instructor".
  - The "before the class" set shows its lessons under "Before the
    class"; pressing one goes to `/class/<id>/lesson/<lessonId>`; an
    available lesson at `position: 4` shows the number 5.
  - A block's set closed with `not_started` shows "Opens when this session
    starts." inside that block's card, with the block's state
    `not_arrived` and with `present`.
  - A block's set that is open shows its lessons inside the block's card
    under "Materials for this session", also when the block's state is
    `overturned` (CUJ 4).
  - A completed lesson in a closed set is shown, and pressing it does not
    leave the page (CUJ 11, S26).
  - A set with no lessons and no files renders no `class-set-` element.
  - Progress reads "31% · 4 of 13 lessons complete" for `progress(4, 13)`
    (CUJ 2).
  - With every set empty: "Your teacher has not added lessons or files to
    this class yet." shows, `class-progress` does not, and the certificate
    card shows "This class has no lessons yet. You can earn the
    certificate only once it has lessons and you have finished them."
  - Files: pressing Download calls the file route with `param: {
    enrollmentId, fileId: 'f1' }` and `openDownload` records the answered
    `download.url`.
  - A file with `open: false` has a disabled button.
  - A file route answering `errorResponse(403, 'file_not_open', { reason:
    'not_started', blockId: 'b1' })` shows the sentence of
    `apiError.file_not_open.not_started` at `class-file-error-f1`, and
    never `'English from the API'`.
  - A cancelled class with an active seat (`classStatus: 'cancelled'`)
    shows "This class was cancelled. You keep what was open to you.
    Nothing new will open.", and a set closed with `class_cancelled` shows
    "This class was cancelled, so nothing new opens." (CUJ 7).
  - A seat that is not active (every set closed with `seat_inactive`,
    `needs: ['seat_inactive']`) shows "You no longer have a seat in this
    class, so its materials are closed to you.", no `class-set-` element
    and no `class-progress`, and the certificate card shows only "You no
    longer have a seat in this class, so you cannot earn the certificate."
    (CUJ 7, D5).
  - The same seat with `issued: certificateView()` still shows "View
    certificate" (S27).
  - Certificate, `not_present` on the second of two blocks: "You were not
    marked present at session 2, so you cannot earn the certificate." (CUJ
    3).
  - Certificate, `mark_open`: the day comes from `seat.openMarks`; with no
    entry there, from the block's `manualMark.disputeUntil`; with neither,
    the block's line is absent and the attendance line stays.
  - Certificate, `mark_disputed`, `check_in_overturned` and `mark_voided`:
    each shows its sentence with the session's number.
  - Certificate, an uncounted `blockId` that is not among the blocks: no
    line for it.
  - Certificate, `needs: ['class_not_ended', 'attendance', 'lessons']`:
    the three need lines appear in that order, the block lines directly
    after the attendance line, and the last reads "Finish every lesson: 4
    of 13 lessons done."
  - Certificate, `needs` including `class_cancelled`: only "This class was
    cancelled, so no certificate can be earned."
  - Certificate, `issued` set: "Your certificate is ready to download and
    share."; "View certificate" goes to `/class/<id>/certificate`.
  - Certificate, `needs: []` and `issued: null`: "You have earned the
    certificate. It is being prepared and will appear here."
  - Joining, `{ url, note }`: the note and the url show, and the button
    calls `Linking.openURL` with the url.
  - Joining null on a remote, published class with an active seat:
    "Joining details have not been provided yet." and "We email you when
    the teacher adds them."
  - Joining null: no `class-joining` for an in-person class, for a
    cancelled class, or for a seat that is not active.
  - `?checkedIn=b1` with block `b1` `present` shows "You are checked in";
    with `present_flagged` and `flagReason: 'denied'` also "You did not
    share your location."; with `not_arrived`, or a block id the page does
    not have, no `class-checked-in`.
  - The open dispute form shows "If you dispute this mark, the session
    does not count towards your class certificate, whatever is decided.";
    after a dispute succeeds the page route is called again.
  - A page route answering 404 shows "This class is not in your classes.";
    answering `errorResponse(500, 'internal')`, a code that is not in
    `USER_ERROR_CODES`, shows "Something went wrong. Try again."
    (`learnerCommon.error.generic`). No case has the page route answer 403
    `enrollment_inactive`: for a seat that is not active the page answers
    200 with every set closed, which an earlier case covers.
- **Why:** The class page is where a learner sees every rule of the
  design; each case checks one of them.

#### 7.44 `apps/learner/src/__tests__/class-certificate.test.tsx` (Create)

- **Change:** Two routes, rendered with `renderRouter` (wrapper
  `TestProviders`), signed in as above, with `certificateView` and
  `certificateClass` from `class-fixtures.ts`. Cases:
  - `class/[enrollmentId]/certificate` calls
    `api.me.classes[':enrollmentId'].certificate.$get` with `param: {
    enrollmentId: ENROLLMENT_ID }` and, for `{ certificate:
    certificateView({ class: certificateClass }) }`, shows the card with
    `certificate-class` (the name, `19 Dec 2026`, `26 Dec 2026`), "2
    sessions", "Download PDF" and "Share verify link".
  - A 404 shows "You have not earned this certificate yet"; its action
    goes to `/class/<ENROLLMENT_ID>` (a stub route).
  - `errorResponse(500, 'internal')` shows "Could not load your certificate"
    and the retry action, and pressing retry calls the route again.
  - The back link reads "Back to your class" and goes to
    `/class/<ENROLLMENT_ID>`.
  - `c/[token]`, with `api.certificates.verify[':token'].$get` answering
    `{ valid: true, certificate: certificateView({ class:
    certificateClass }), courseSlug: 'wheel-throwing' }`: the class line
    and "2 sessions" show.
  - `c/[token]` with `class: null`: neither `certificate-class` nor
    `certificate-class-sessions` is rendered.
- **Why:** D3, D13, S27, S28 and CUJ 5; a self-paced certificate is
  unchanged.

#### 7.45 `apps/learner/src/__tests__/check-in.test.tsx` (Modify)

- **Change:** `renderCheckIn`'s route map gains `'class/[enrollmentId]'`,
  a stub that reads `useLocalSearchParams` and renders, in one `Text`, the
  words `Class screen` followed by a space and its `checkedIn` param.
  - In the first case, the wait for "You are checked in" becomes: the text
    `Class screen <BLOCK_ID>` is found, and
    `expect(routerScreen).toHavePathname('/class/<context.enrollmentId>')`
    holds. Only the `checkedIn` search param is asserted, through the
    stub; the route's own `enrollmentId` param is not compared.
  - Any other case that waits for "You are checked in" after a successful
    submit waits for the stub's text instead.
  - New case: after a refused check-in (one of the existing refusal
    answers) the pathname is still `/class/check-in/<BLOCK_ID>`.
  - The "already checked in" case, the refusal cases and the signed-out
    cases keep their assertions.
- **Why:** A successful check-in lands on the class page; a refusal stays
  on the check-in screen.

#### 7.46 `apps/learner/src/__tests__/class-checkout.test.tsx` (Modify)

- **Change:** The `forSale` fixture gains `plannedLessons: 13` and
  `courseLessons: 16`. New assertions and cases; every existing case is
  expected to keep its assertions.
  - Class checkout, first case: `class-checkout-covers` reads "Covers 13
    of 16 lessons".
  - Class checkout, new case: `view({ plannedLessons: 1, courseLessons: 1
    })` reads "Covers 1 of 1 lesson".
  - The class choice, first case: `class-covers-<CLASS_ID>` reads "Covers
    13 of 16 lessons", and the intro reads "A class is this course taught
    live by an instructor on the dates shown. A seat is bought on its own.
    It includes the lessons the class covers, on your class page, and not
    the self-paced course."
  - The class choice, "links a class the learner has a seat in": the
    coverage line still shows.
  - The confirmation page for a seat, new case: with the `learnerClass`
    fixture changed to `delivery: 'remote'` and `venueAddress: null`, the
    page shows "Remote class: the joining details are on your class page
    once your instructor has added them. Your instructor may also send
    them."
- **Why:** D19 and CUJ 2 (the coverage line in both places), Words (the
  two reworded sentences).

#### 7.47 `apps/learner/src/__tests__/sign-in-redirect.test.tsx` (Modify)

- **Change:** In "matches the routes the layouts guard", add
  `/class/e1/lesson/l1`, `/class/e1/lesson/l1?artefact=a1`,
  `/class/e1/certificate` and `/class/e1/certificate/` to the addresses
  `needsSignIn` must accept. Add `/class/check-in` and `/class/check-in/`
  to the addresses it must refuse; the two check-in addresses already
  there stay.
- **Why:** `needsSignIn` must match the three protected class screens and
  must never match the check-in screen, which opens signed out.

### Phase 8: Infrastructure and deploy

**Built on 2026-11-29**, in the working tree, as a commit of its own, apart
from the application code. Through Docker, with Terraform 1.17.1:
`fmt -recursive` changed nothing and `fmt -check -recursive -diff` showed
no diff; `init -backend=false -input=false` and `validate` reported the
configuration valid for `envs/staging` and for `envs/production`;
`actionlint` found nothing. Neither `.terraform.lock.hcl` changed. A check
of every entry against the code found nothing. Nothing was planned or
applied in AWS: each environment's apply, the two new GitHub Environment
variables and the deploy wait for the author's go-ahead.

**As built.** No entry differed.

This phase gives each environment the certificates task: a task definition,
an hourly schedule that is off by default, one alarm, the deploy role's
permissions, two GitHub Environment variables, and the workflow steps that
register the task and point its schedule at each new version. It needs Phase
5 for the program `dist/class-certificates.js` (the entries for
`apps/api/src/class-certificates.ts` and `apps/api/tsup.config.ts`) and for
the log event `class_certificates_run_finished` (shared definitions). It ends
with Terraform and the workflow checked through Docker, with the commands
below; nothing is planned or applied in AWS, and an apply needs the author's
go-ahead.

```bash
# from infra/terraform: align the "=" signs, then check
docker run --rm -v "$PWD":/w -w /w hashicorp/terraform:latest \
  fmt -recursive
docker run --rm -v "$PWD":/w -w /w hashicorp/terraform:latest \
  fmt -check -recursive -diff
# for envs/staging, then again for envs/production
docker run --rm -v "$PWD":/w -w /w/envs/staging \
  hashicorp/terraform:latest init -backend=false -input=false
docker run --rm -v "$PWD":/w -w /w/envs/staging \
  hashicorp/terraform:latest validate
# from the repository root
docker run --rm -v "$PWD":/repo -w /repo rhysd/actionlint:latest
```

`init` must leave each `.terraform.lock.hcl` as it is: the file is tracked
and is part of the Terraform fingerprint. If `init` changed it, restore it
before committing. On a pull request that touches `infra/**`, the `Infra`
workflow (`.github/workflows/infra.yml`) runs the same `fmt -check` and
`validate`. No workflow in `.github/workflows` runs `actionlint`.

**How Part 2's release task is wired today.** Each entry below copies one of
these places.

- `modules/environment/api.tf` holds `aws_ecs_task_definition.release`: the
  API's image, roles, sizing, environment (`local.api_environment`), secrets
  (`local.api_secrets`), container name and log group, no port, and the
  command `["node", "dist/release.js"]`.
- `scheduler.tf` holds the schedule `aws_scheduler_schedule.release`, its
  role `aws_iam_role.release_scheduler` with the policy document
  `release_scheduler`, the shared assume-role document `scheduler_assume`,
  and a dead-letter queue. The schedule ignores changes to its target's
  task definition, because only the Deploy workflow changes it after the
  first apply.
- `alarms.tf` holds one SNS topic, `aws_sns_topic.release_alarms`, with an
  email subscription to `var.alarm_email`; three log metric filters in the
  namespace `local.release_metric_namespace`; and four alarms. The alarm
  `release_not_finished` exists only while `var.release_schedule_enabled` is
  true.
- `iam.tf`, in `data.aws_iam_policy_document.deploy`, lets the deploy role
  run the release family (`EcsRunMigration`), read and write the schedule
  (`ReleaseSchedule`) and pass the scheduler's role (`PassSchedulerRole`).
- `outputs.tf`, in `github_environment_variables`, gives
  `ECS_RELEASE_TASK_FAMILY` and `RELEASE_SCHEDULE_NAME`.
- `.github/workflows/deploy.yml`, job `api`, registers a new revision of the
  release family in the step "Register the task definition" and points the
  schedule at it in "Point the release schedule at the new version", after
  the migrations and the roll.

**Rules for the whole phase.** Each is stated here once and holds for every
entry.

- **Names.** The task family and the schedule have one name,
  `elevate-<environment>-class-certificates`, written in Terraform as
  `"${local.prefix}-class-certificates"`. Every Terraform resource and data
  source this phase adds has the label `class_certificates`, alone or as a
  prefix. The two new GitHub Environment variables are
  `ECS_CLASS_CERTIFICATES_TASK_FAMILY` and
  `CLASS_CERTIFICATES_SCHEDULE_NAME`. The one new Terraform variable is
  `class_certificates_schedule_enabled`.
- **What is the task's own, and what it shares.** Its own in Terraform: the
  task definition, the schedule, the scheduler role and its policy, one
  metric filter and one alarm. Its lock and its log events are its own too;
  they are in Phase 5's entries for
  `apps/api/src/services/class-certificates.service.ts` and
  `apps/api/src/class-certificates.ts`. Shared with the release job: the
  image, the API's execution and task roles, `local.api_environment` and
  `local.api_secrets` (so the restricted database user), the API's log
  group, the SNS topic and its address, the metric namespace, and the
  assume-role document `scheduler_assume`. A stopped certificates task does
  not stop a release run, and a stopped release job does not stop a
  certificates run.
- **No API setting.** `local.api_environment` does not change. Part 3 is on
  wherever `CLASSES` is on (D20). The only switch this phase adds is for the
  schedule.
- **No dead-letter queue.** A start that still fails after the schedule's
  retries is dropped. The one alarm reports a schedule that starts nothing,
  because no run then finishes.
- **One alarm.** There is no metric filter and no alarm for
  `class_certificates_run_failed`, for `class_certificates_run_locked`, or
  for seats that failed inside a run. A run that fails or finds the lock
  held writes no finished line, so the one alarm reports either when it
  lasts 2 hours. Seats that failed inside a run are counted in the finished
  line's `failed` field, which a person reads in the log.
- **Formatting.** After editing a `.tf` file, run `terraform fmt` (the first
  command above). An added line can change the alignment of the lines next
  to it. Comments in `.tf` files, in the example files and in the workflow
  wrap at 100 columns, as the existing ones do. A `description` stays on
  one line.
- **A commit of its own.** This phase is one commit, apart from the
  application code, so that the application can be reverted without
  reverting the Terraform and the workflow (the plan's rules across
  phases). After such a revert the deploy registers the certificates task
  with an image that has no `dist/class-certificates.js`, so the schedule
  is turned off first; the entry for `infra/README.md` (Phase 9) gives
  that step.
- **What each environment needs after this phase is merged**, in this order,
  because a changed `.tf` file changes the Terraform fingerprint and the
  workflow stops without the two new variables: an apply from the commit
  being deployed; `terraform output github_environment_variables` copied
  into the GitHub Environment again; a deploy, which registers the task with
  the built image and points the schedule, still disabled, at it; later,
  `class_certificates_schedule_enabled = true` and a second apply (rollout
  step 8). `infra/README.md` and `docs/runbooks/class-certificates.md` carry
  these steps for an operator; both are Phase 9 entries.

#### 8.1 `infra/terraform/modules/environment/variables.tf` (Modify)

- **Change:**
  - Directly after `variable "release_schedule_enabled"`, add `variable
    "class_certificates_schedule_enabled"`: type `bool`, default `false`.
    Description: "Whether the schedule starts the certificates task every
    hour, and the alarm on runs that did not finish exists. Off: a class
    certificate that no request issued waits for the learner's next visit
    to the class page. Nothing else waits on it. Turn it on after the first
    deploy that registers the task."
  - The description of `alarm_email` becomes "Email address the release
    job's and the certificates task's alarms are sent to. AWS sends it a
    confirmation link first." Its `validation` block does not change.
- **Why:** D16 and S29: an hourly task that is off by default, with an alarm
  to the address the release job's alarms use. "Switching it on" in the
  specification: the schedule is turned on per environment.

#### 8.2 `infra/terraform/modules/environment/api.tf` (Modify)

- **Change:**
  - After `aws_ecs_task_definition.release` and before
    `aws_ecs_service.api`, add `resource "aws_ecs_task_definition"
    "class_certificates"`. It is a copy of `aws_ecs_task_definition.release`
    with two differences: `family = "${local.prefix}-class-certificates"`,
    and `command = ["node", "dist/class-certificates.js"]`. Everything else
    is the same: `requires_compatibilities = ["FARGATE"]`, `network_mode =
    "awsvpc"`, `var.api_cpu`, `var.api_memory`, `aws_iam_role.api_execution`
    and `aws_iam_role.api_task`, the `runtime_platform` block, and one
    container with `name = local.api_container`, `image =
    local.bootstrap_image`, `essential = true`, the two `for` expressions
    over `local.api_environment` and `local.api_secrets`, no `portMappings`,
    and the `logConfiguration` of the API's log group with the stream prefix
    `api`. No new log group.
  - The comment above the new resource reads: "The certificates task. Built
    as the release job is: the API's image, roles, sizing, environment,
    secrets and container name (class-certificates.js loads the API's whole
    environment and connects as the API's database user), no port, and its
    command built in."
  - The file's header comment gains a last paragraph: "A fourth,
    `class-certificates`, runs the certificates task
    (`class-certificates.js`) once an hour (scheduler.tf). It is built as
    `release` is, and the deploy registers a new revision of it and points
    its schedule at that revision."
  - `local.api_environment` and `local.api_secrets` are not edited.
- **Why:** D16: a program of its own, run on a schedule from the API's
  image, as the restricted database user. The header comment of this file
  already gives the reason the command is part of the task definition: a
  schedule cannot change the command of the task it starts.

#### 8.3 `infra/terraform/modules/environment/scheduler.tf` (Modify)

- **Change:** At the end of the file, after `aws_scheduler_schedule.release`,
  add four blocks, each modelled on the release one of the same kind. Three
  things in the release blocks have no copy, under the phase's rule on the
  dead-letter queue: the `aws_sqs_queue`, the policy statement
  `DeadLetterQueue`, and the `dead_letter_config` block.
  - `resource "aws_iam_role" "class_certificates_scheduler"`: `name =
    "${local.prefix}-class-certificates-scheduler"`. Its
    `assume_role_policy` is the existing
    `data.aws_iam_policy_document.scheduler_assume.json`.
  - `data "aws_iam_policy_document" "class_certificates_scheduler"`, with
    two statements. Sid `RunClassCertificatesTask`: `ecs:RunTask` on the
    task-definition ARN written as the release statement writes its own,
    with `aws_ecs_task_definition.class_certificates.family` as the family
    and `:*` as the revision, and the same `ArnEquals` condition on
    `ecs:cluster`. Sid `PassTaskRoles`: `iam:PassRole` on
    `aws_iam_role.api_execution.arn` and `aws_iam_role.api_task.arn`, with
    the same `iam:PassedToService` condition for `ecs-tasks.amazonaws.com`.
  - `resource "aws_iam_role_policy" "class_certificates_scheduler"`: `name =
    "run-class-certificates-task"`, on the new role, with the new document.
  - `resource "aws_scheduler_schedule" "class_certificates"`:
    - `name = "${local.prefix}-class-certificates"`.
    - `description = "Starts the certificates task (node
      dist/class-certificates.js) every hour."`, on one line.
    - `schedule_expression = "rate(1 hour)"`.
    - `state` is `"ENABLED"` when `var.class_certificates_schedule_enabled`
      is true, else `"DISABLED"`.
    - `flexible_time_window` with `mode = "OFF"`.
    - `target`: `arn = aws_ecs_cluster.main.arn`, `role_arn` the new role's
      ARN, and `ecs_parameters` with `task_definition_arn =
      aws_ecs_task_definition.class_certificates.arn`, `launch_type =
      "FARGATE"`, `task_count = 1`, and the release schedule's
      `network_configuration` unchanged (the public subnets,
      `aws_security_group.api`, `assign_public_ip = true`).
    - `retry_policy`: `maximum_retry_attempts = 2`,
      `maximum_event_age_in_seconds = 3600`.
    - `lifecycle` with `ignore_changes =
      [target[0].ecs_parameters[0].task_definition_arn]`.
    - `depends_on = [aws_iam_role_policy.class_certificates_scheduler]`.
  - The comment above the new `retry_policy` reads: "A start more than an
    hour late would overlap the next run, so it is dropped. There is no
    dead-letter queue: the alarm on runs that did not finish (alarms.tf)
    reports a schedule that starts nothing."
  - The file's header comment gains a last paragraph: "The certificates
    task's schedule is the second one here: EventBridge Scheduler starts the
    `class-certificates` task (api.tf) every hour. It has its own role, is
    disabled until class_certificates_schedule_enabled is set, and its
    task definition is ignored here for the same reason. It has no
    dead-letter queue."
- **Why:** D16: the schedule and the scheduler role are the task's own, so
  a fault in one schedule or role leaves the other running. S29: hourly and
  off by default. The retry numbers follow the release schedule's rule: two
  retries, and a start older than one interval is dropped.

#### 8.4 `infra/terraform/modules/environment/alarms.tf` (Modify)

- **Change:**
  - Under the heading comment "What the job logs", after
    `release_runs_failed`, add `resource "aws_cloudwatch_log_metric_filter"
    "class_certificates_runs_finished"`: `name =
    "${local.prefix}-class-certificates-runs-finished"`; `log_group_name =
    aws_cloudwatch_log_group.api.name`; `pattern` is `{ $.event =
    "class_certificates_run_finished" }`, with its quotes escaped as the
    release filters escape theirs; and a `metric_transformation` with the
    namespace `local.release_metric_namespace`, `name =
    "ClassCertificatesRunsFinished"`, `value = "1"`, `unit = "Count"`. The
    filter is not behind the variable, so a run started by hand is counted
    while the schedule is off.
  - At the end of the file, add `resource "aws_cloudwatch_metric_alarm"
    "class_certificates_not_finished"`, modelled on `release_not_finished`:
    `count` is 1 when `var.class_certificates_schedule_enabled` is true,
    else 0; `alarm_name` is
    `"${local.prefix}-class-certificates-not-finished"`; `namespace =
    local.release_metric_namespace`; `metric_name` read from the new
    filter's `metric_transformation[0].name`; `statistic = "Sum"`; `period =
    7200`; `evaluation_periods = 1`; `threshold = 1`; `comparison_operator =
    "LessThanThreshold"`; `treat_missing_data = "breaching"`; `alarm_actions
    = [aws_sns_topic.release_alarms.arn]`.
  - Its `alarm_description`, on one line: "No certificates run finished in 2
    hours. A class certificate is then issued at the learner's next visit to
    the class page; money is not affected. See
    docs/runbooks/class-certificates.md."
  - The comment above the alarm reads: "No certificates run finished in 2
    hours: the schedule stopped starting the task, or every run failed or
    found the lock held (a run that finds the lock held logs
    class_certificates_run_locked and no finished line). No data counts as
    breaching. Only while the schedule is on. The apply that turns the
    schedule on creates this alarm, so it may email once before the first
    hourly run has finished."
  - The file's header comment gains a last paragraph: "The certificates
    task (scheduler.tf) has one alarm here, on the same topic. A run of it
    that gets the lock and completes ends with one line whose `event` is
    `class_certificates_run_finished`."
  - No new topic and no new subscription. `aws_sns_topic.release_alarms` and
    `local.release_metric_namespace` keep their names: renaming the topic
    would replace it and its confirmed subscription.
- **Why:** S29: one alarm, to the address the release job's alarms use,
  when no run has finished in 2 hours while the schedule is on. It answers
  the risk "the certificates task stops" in the specification's risk table.
  Two hours is two intervals of the schedule, as the release alarm's 30
  minutes is two of its 15-minute intervals. The sentence about one email at
  the start answers the review's finding on the alarm's first state; whether
  that email is sent was not tested.

#### 8.5 `infra/terraform/modules/environment/iam.tf` (Modify)

- **Change:** In `data.aws_iam_policy_document.deploy`, three statements
  change. Their sids stay as they are.
  - `EcsRunMigration`: add a fourth line to `resources`, written as the
    release family's line above it is, with
    `aws_ecs_task_definition.class_certificates.family` as the family. The
    comment above the statement becomes: "The migrate family runs
    migrations; the API family runs check-api-role, the seed and previews;
    the release and class-certificates families are started by hand when
    their schedule cannot run them."
  - `ReleaseSchedule`: `resources` becomes
    `[aws_scheduler_schedule.release.arn,
    aws_scheduler_schedule.class_certificates.arn]`. The comment above it
    becomes: "The deploy points each of the two schedules at the revision
    it registered (scheduler.tf). Writing a schedule back passes its role
    again."
  - `PassSchedulerRole`: `resources` becomes
    `[aws_iam_role.release_scheduler.arn,
    aws_iam_role.class_certificates_scheduler.arn]`.
  - No other statement changes. `EcsTaskDefinitions` already covers every
    family, and `PassTaskRoles` already passes the API's execution and task
    roles, which the new task uses.
- **Why:** D16. The deploy points each schedule at the revision it
  registered. Rollout step 7 starts one certificates run by hand on
  staging. `infra/README.md` starts a release run by hand from the deploy
  role with two calls, reading the schedule's revision and `ecs run-task`;
  the changed statements allow the same two calls for the certificates
  task. A sid is not renamed, to keep the policy's change to the three
  resource lists.

#### 8.6 `infra/terraform/modules/environment/outputs.tf` (Modify)

- **Change:** In `github_environment_variables`, after the release pair, add
  a blank line, the comment "The certificates task, and the schedule the
  deploy points at each new revision of it.", and two entries:
  `ECS_CLASS_CERTIFICATES_TASK_FAMILY =
  aws_ecs_task_definition.class_certificates.family` and
  `CLASS_CERTIFICATES_SCHEDULE_NAME =
  aws_scheduler_schedule.class_certificates.name`.
- **Why:** The Deploy workflow reads both as `vars.*` (D16). The output is
  what an operator copies into the GitHub Environment.

#### 8.7 `infra/terraform/envs/staging/main.tf` (Modify)

- **Change:** Three edits.
  - Declare `variable "class_certificates_schedule_enabled"` directly after
    `variable "release_schedule_enabled"`: type `bool`, default `false`,
    description "The schedule starts the certificates task every hour. Off,
    a class certificate waits for the learner's next visit."
  - The description of `alarm_email` becomes "Email address the release
    job's and the certificates task's alarms are sent to."
  - In `module "environment"`, add `class_certificates_schedule_enabled =
    var.class_certificates_schedule_enabled` on the line after
    `release_schedule_enabled`, in the same group as `alarm_email`.
- **Why:** Each environment turns its own schedule on (S29, rollout step 8).

#### 8.8 `infra/terraform/envs/production/main.tf` (Modify)

- **Change:** The same three edits as in
  `infra/terraform/envs/staging/main.tf`, with the same words: the variable
  declaration, the `alarm_email` description, and the module argument. The
  two files hold the same blocks at these places.
- **Why:** As for staging.

#### 8.9 `infra/terraform/envs/staging/terraform.tfvars.example` (Modify)

- **Change:** Two edits.
  - Between the `release_schedule_enabled` block and the `alarm_email`
    block, with one blank line on each side, add a block of its own: a
    comment, each line starting with `# `, and under it the line
    `# class_certificates_schedule_enabled = false`. The comment reads: "The
    certificates task's schedule (every hour). Set true after the first
    deploy that registers the certificates task and after one run started
    by hand has finished (docs/runbooks/class-certificates.md), then apply.
    Off, a class certificate waits for the learner's next visit. The apply
    also creates the alarm on runs that did not finish; one email from it
    before the first hourly run has finished is possible."
  - The comment above `alarm_email` becomes: "Required: the person the
    release job's and the certificates task's alarms email. Confirm the link
    AWS sends after the apply."
- **Why:** The example file is where an operator learns each switch.
  Rollout steps 5, 7 and 8: deploy with the schedule off, one run by hand on
  staging, then the schedule on. This file is not part of the Terraform
  fingerprint, which covers `*.tf` and the lock file only.

#### 8.10 `infra/terraform/envs/production/terraform.tfvars.example` (Modify)

- **Change:** Two edits, at the same two places and in the same form as in
  the staging example.
  - The added comment reads: "The certificates task's schedule (every
    hour). Set true after the staging walkthrough, after the first
    production deploy that registers the certificates task and after one
    run started by hand has finished (docs/runbooks/class-certificates.md),
    then apply. Off, a class certificate waits for the learner's next
    visit. The apply also creates the alarm on runs that did not finish;
    one email from it before the first hourly run has finished is
    possible." Under it, the line
    `# class_certificates_schedule_enabled = false`.
  - The comment above `alarm_email` becomes the staging example's new one,
    word for word.
- **Why:** As for staging. Production turns the schedule on after staging
  has walked the journeys (rollout steps 7 and 8), and after one run
  started by hand on production too: the run gives the new alarm a
  finished run to count, and `infra/README.md` and
  `docs/runbooks/class-certificates.md` (Phase 9 entries) ask for it in
  every environment.

#### 8.11 `.github/workflows/deploy.yml` (Modify)

- **Change:** In job `api` only.
  - `env`: after `RELEASE_SCHEDULE_NAME`, add
    `ECS_CLASS_CERTIFICATES_TASK_FAMILY: ${{
    vars.ECS_CLASS_CERTIFICATES_TASK_FAMILY }}` and
    `CLASS_CERTIFICATES_SCHEDULE_NAME: ${{
    vars.CLASS_CERTIFICATES_SCHEDULE_NAME }}`.
  - Step "Register the task definition":
    - Add both names to the end of the `for name in ...` list, so a missing
      one stops the run with the existing error message. The message is not
      edited.
    - After the release block, add a fourth block of the same three
      commands for `$ECS_CLASS_CERTIFICATES_TASK_FAMILY`: describe into
      `class-certificates-current.json`; the same `jq` filter into
      `class-certificates-next.json`; register, with the ARN in the shell
      variable `class_certificates_arn`; then write
      `class_certificates_arn=<that ARN>` to `$GITHUB_OUTPUT`.
    - The comment above the step becomes: "Terraform owns the task
      definitions' configuration; a deploy copies the latest revision of
      each of the four and swaps in the new image. The API's task, the
      release task and the certificates task connect as the restricted
      database user; the migration task holds the owner's connection string
      (ADR 012)."
  - Add a step named "Point the certificates schedule at the new version",
    directly after "Point the release schedule at the new version" and
    before "Check the API's database user". Its `env` is `TASK_DEFINITION:
    ${{ steps.taskdef.outputs.class_certificates_arn }}`. Its script is the
    release step's script with four differences:
    1. it reads the schedule named `$CLASS_CERTIFICATES_SCHEDULE_NAME`;
    2. it writes what it read to `class-certificates-schedule-current.json`;
    3. it writes the `jq` result to `class-certificates-schedule-next.json`,
       and `update-schedule` and the `state=` line read that file;
    4. its last line prints "The certificates schedule ($state) now starts
       $TASK_DEFINITION."
       The `jq` filter is copied unchanged.
  - The comment above the new step reads: "The same for the certificates
    task's schedule (scheduler.tf): after the migrations and the roll, with
    everything but the task definition written back as read, so a disabled
    schedule stays disabled."
  - The step "Point the release schedule at the new version", its comment
    and the `web` job do not change. The `web` job's "Publish" step already
    publishes Teach, then Support, then the learner web app, which is the
    order of rollout step 6.
- **Why:** D16: the service, the migration task, the release task and the
  certificates task run one image, and a schedule must start the version
  just built, after the migrations and the roll. The four file names are
  given so that the new commands do not overwrite the files the release
  commands wrote in the same workspace.

### Phase 9: Documents

**Built on 2026-11-29**, in the working tree. The documents of entries 9.1
to 9.12 were written. `npm run lint` passes: Biome checked 705 files and
reported one warning, an unused variable in `apps/api/test/checkout.test.ts`
from before Part 3, and one notice that the Biome configuration can be
migrated; neither comes from this phase. The open question on whether
production holds a published class at the release stays: the release has
not happened.

**As built.** Where the build found an entry wrong or silent:

- **9.1, the Chinese comment:** No entry of this phase names
  `packages/i18n/src/messages/areas/learnerCertificate.zh.ts`, but the
  comment above `learnerCertificate.verify.classBody` there was reworded to
  "Class certificate (Part 3), verify page: drafted by Claude; needs the
  author's sign-off before the release." With the earlier wording, the
  search in the checklist item of `docs/runbooks/deploy.md` would not find
  it. The bullet "7.7, the Chinese text" under Phase 7 relies on these
  words.
- **9.1, 9.7, 9.8, 9.9:** The links that these entries show inside code
  spans, such as the one to ADR 014, are written as Markdown links, not as
  code spans.
- **9.5:** The joining rule in `AGENTS.md` names `classJoiningDetails`, the
  `class_joining_details` table, as the guard in
  `apps/api/test/class-materials-guards.test.ts` matches the Drizzle name
  `classJoiningDetails` and not the table name that the entry gives.

This phase writes down what later work must not undo, and what an operator
runs the certificates task from: the design's own "as built" notes, ADR 014,
the notes on ADR 012 and ADR 013, the rules in `AGENTS.md`, the product
spec, the infrastructure notes and the runbooks. It needs every earlier
phase built, so that file names and as-built facts are final. It ends with
`npm run lint`, which also checks Markdown.

**Rules for the whole phase.** Each is stated here once and holds for every
entry.

- **The build date.** "(build date)" stands for the day the last phase was
  built, written as the file writes its dates (`2026-11-25` in the ADRs).
- **Each document keeps its own form.** The ADRs, `infra/README.md` and the
  runbooks wrap at 100 columns. `docs/spec.md` keeps one line for each
  paragraph. `AGENTS.md` wraps as its other rules do. A sentence given in an
  entry is the text to write; only its line breaks change.
- **Names.** Every code name in these documents is the one in the shared
  definitions. If the build changed a name, the document takes the built
  name, and the difference goes in the phase's "As built" note.
- **Facts stated once.** What the certificates task does, what is its own
  and what it shares are written in full in the entry for `infra/README.md`.
  The entry for the certificates runbook says which of those sentences it
  repeats, and the other entries give the facts in one sentence each.
- **The Chinese text.** No document in this phase holds a Chinese sentence.
  The one gate on the Chinese text is an item in the checklist that the
  entry for `docs/runbooks/deploy.md` adds; no other entry restates it.

#### 9.1 `docs/designs/scheduled-classes-materials.md` (Modify)

- **Change:** The design is already saved at this path and tracked. What
  the build adds:
  - In the header list, the Status line becomes "**Status:** Built on
    (build date). The decisions are in
    `[ADR 014](../adr/014-class-materials-and-certificates.md)`."
  - In the Overview's table of parts, row 3's Status cell becomes "Built.
    ADR 014."
  - Directly under each phase's heading in the Detailed Implementation
    Plan, above everything else in the phase's section, when the phase is
    built, add two paragraphs. That is where the designs of Parts 1 and 2
    put theirs, and the introduction to this plan says the notes follow
    Parts 1 and 2; the wording of the two paragraphs is the one Part 2's
    design uses. The first begins "**Built on (date)**" and says what was
    run and what it reported. The second begins "**As built.** Where the
    build found an entry wrong or silent:" and has one bullet for each
    such entry, led by the entry's number. A phase with no such entry gets
    the one line "**As built.** No entry differed."
  - In "Open Questions", a row is deleted when it is answered, and the
    answer goes in an "As built" bullet: the PDF upload on AWS S3 under
    Phase 0; whether production held a published class at the release
    under Phase 9. The rows about the refund
    terms and about the Part 2 change stay.
  - A Chinese sentence that the build adds or changes takes the comment
    "drafted by Claude; needs the author's sign-off before the release".
    Each one is listed in an "As built" bullet under its phase, with the
    date of its sign-off once the author has given it.
  - The heading "Routes" under the Technical Plan is not renamed:
    `AGENTS.md` names it as a Teach route table (the entry for `AGENTS.md`).
  - Later review reports of this design go to
    `docs/designs/reviews/scheduled-classes-materials/`, where the first
    review's reports are.
- **Why:** Parts 1 and 2 are saved beside this file, and each is the status
  record of its own build. The introduction to this plan says that a
  difference between an entry and the code goes in the phase's "As built"
  note.

#### 9.2 `docs/adr/014-class-materials-and-certificates.md` (Create)

- **Change:** A record in ADR 013's form: a title line, a status line, an
  opening paragraph, then "## Context", "## Decision" and "##
  Consequences". Each item under "Decision" and "Consequences" is one
  bullet; a "Decision" bullet starts with the bold words given here.
  - **Title line:** `# ADR 014`, the separator ADR 013's title has, then "A
    class seat opens what its class plans, by the class's schedule, worked
    out on each read, and attendance decides only its certificate".
  - **Status line:** "**Status:** accepted", ADR 013's separator, then the
    build date.
  - **Opening paragraph:** "The design, its alternatives and the
    step-by-step plan are in
    [`docs/designs/scheduled-classes-materials.md`](../designs/scheduled-classes-materials.md)
    (Part 3 of scheduled classes). The author's decisions are D1 to D21
    there (D7, D15 and D18 were withdrawn), and the questions behind them
    are in
    [`author_decisions.md`](../designs/reviews/scheduled-classes-materials/author_decisions.md).
    The smaller choices are rows S1 to S50 of the design. This record keeps
    the decisions later work must not undo. It extends
    [ADR 012](012-class-records-and-attendance.md) and
    [ADR 013](013-class-sales-and-held-payouts.md)."
  - **Context:** "After Parts 1 and 2 a learner could buy a seat, check in
    and be refunded, and could open none of the course through the seat:
    every learning route loads the enrollment through the self-paced view
    (ADR 012). A teacher had no way to give a class a lesson or a file, a
    remote class had no place for its link, and a changed venue or
    instructor reached no learner. Part 3 settles the RFC's open decisions
    3, 6 and 9. Its specification was revised on 2026-11-27 after a review;
    this record states the decisions as they stood after that revision."
  - **Decision**, in this order:
    1. "**A class covers its plan and nothing more.** `class_plan_lessons`
       puts a live lesson of the class's course in one set at most: a
       block's, or "before the class" (a null `block_id`). A lesson with no
       row is not part of the class: the class page does not list it, a
       request for it through a seat answers 404, and it is not counted. A
       row whose lesson is not live is ignored. A class that existed before
       this release has an empty plan; nothing is recorded per class (D1,
       D2, D8)."
    2. "**"Open" is never stored.** `classAccess()` in
       `packages/core/src/domain/class-access.ts` works it out on each
       request from what `ClassAccessService.forSeat` loads: the seat's
       status, the class's status and `cancelled_at`, the blocks, the plan
       and the live lesson ids. Nothing is open unless the seat is `active`.
       "Before the class" is open to an active seat. A block's set opens
       when the block starts, for every active seat. In a cancelled class a
       block's set is open only if the block had started by `cancelled_at`.
       Nobody opens a set by hand, and no rule ends access by a date. A
       closed thing has one of three reasons: `seat_inactive`,
       `not_started`, `class_cancelled` (D1, D4, D9, S1, S48)."
    3. "**A seat that has been refunded opens nothing**, whoever cancelled.
       An active seat is the only way in (D5)."
    4. "**Attendance decides only the certificate.** It is not an input to
       `classAccess()`. `countedInBlock` in
       `packages/core/src/domain/attendance.ts` is the one test of whether a
       learner is counted in a block, for money and for the certificate, and
       `moneyAttendance` calls it. An overturned check-in or a voided mark
       closes nothing; it changes which blocks the certificate counts. A
       manual mark the learner disputed and lost never counts (D3, S13)."
    5. "**Prerequisites lock nothing on a seat.** The plan and the schedule
       are the only locks (S2)."
    6. "**How a seat is read.** `class-access.service.ts`,
       `class-learning.service.ts` and `class-certificates.service.ts` read
       the seat, with its progress, attempts and certificate, through the
       full client, filtered by a class id that is not null and, for a
       learner's request, by the user. They read lessons, artefacts, quizzes
       and prerequisites through the learner client.
       `apps/api/test/class-materials-guards.test.ts` holds every other file
       out. `ClassLearningService` extends nothing: it and `LearningService`
       both call the functions in `apps/api/src/services/learning-core.ts`,
       and a change there must leave `apps/api/test/learning.test.ts`
       passing unedited (D17)."
    7. "**A seat is served only under `/me/classes/:enrollmentId`.** The
       self-paced routes answer 404 for a seat, and the class routes answer
       404 for a self-paced enrollment. The lesson-open check runs on the
       server in four places: a lesson read, a progress write, a quiz
       attempt started and one submitted. A seat that is not active answers
       403 `enrollment_inactive` on the lesson, progress, quiz and file
       routes; its class page still answers, with every set closed. For an
       active seat a closed lesson answers 403 `lesson_not_open` and a
       closed class file 403 `file_not_open`, each with its reason,
       `not_started` or `class_cancelled`. The app's locked state is a
       display."
    8. "**Progress and completion.** A seat's progress is its own rows and
       counts the live lessons in its class's plan. `enrollments.completed_at`
       is set once, by the first caller that finds that the class plans at
       least one live lesson and that every planned lesson is complete: a
       progress write, a read of the class page, or the certificates task.
       It is never cleared, so a lesson planned afterwards does not take it
       away (D2, D11, S19, S23, S44)."
    9. "**A class's end is read, not stored.** A class has ended when it is
       published or cancelled, has a block, and its last block's end time
       has passed. `classEnded(blocks, now)` reads the live blocks, and the
       caller tests the status. Part 2's release reads the end the same
       way. A class has one end, for the certificate and for money (D12)."
    10. "**Schedule edits.** After Part 1's own refusals,
        `ClassesService.update` refuses three edits inside its transaction:
        re-dating a block whose start has passed while its set holds a
        lesson or a file and the class has an active seat (409
        `block_set_open`); adding or re-dating a block of a published class
        after it has ended (409 `schedule_locked`); removing a block from a
        published class with no reason (422 `removal_reason_required`). A
        removed block's plan rows and files move to "before the class" in
        the same transaction, the audit entry `class.block_removed` holds
        the reason and the counts moved, and Part 2's changed-times email
        carries the reason. Removing a block is allowed after the end, and
        it changes who attended every block; the reason, the audit entry
        and the email are the checks on it (D12, S41, S42, S46)."
    11. "**The minimum.** A class can be published, and is on sale, only
        while at least one block's set holds a live lesson
        (`planMeetsMinimum`). "Before the class" alone does not count, and
        nor does a file. Publishing below it is refused, a plan save that
        would leave a published class below it answers 409
        `plan_below_minimum`, and a published class that falls below it
        stays published and goes off sale: `classOnSale` gives the reason
        `plan_below_minimum`. Removing a block and deleting a lesson from
        the course are never refused for it. Seats already sold are not
        affected. The demo seed plans one lesson in each block of its
        class, so the demo class stays on sale (D19, S44, S49, S50)."
    12. "**A buyer is shown what a class covers.** A class shown for sale
        carries `plannedLessons` and `courseLessons`, both counted when the
        page is read, and the course page and the class checkout page show
        them (D19, S47)."
    13. "**The class certificate.** It needs an active seat, a class that is
        not cancelled and has ended, the learner counted in every block of
        the class as it stands, and `completed_at`
        (`classCertificateEarned`). `ClassCertificatesService.tryIssue` is
        its only issuer. It locks the class, then the enrollment (ADR 013's
        order), reads the blocks and events again, and inserts the row with
        the class's name, its time zone and the start and end of each block,
        so a later change to the schedule does not alter the certificate.
        The PDF and the one email come after the commit. The email is
        claimed by setting `emailed_at` and the claim is released if the
        send fails; a failure in either is logged, tried again at the next
        read, completion or task run, and does not stop the certificate
        being answered. Nothing in the product revokes a class certificate,
        and it is read whatever the seat's state. `issueForEnrollment` stays
        for self-paced enrollments only (D3, D13, S15, S27, S28, S32, S43,
        S45)."
    14. "**Plan edits.** In the API, `ClassPlanService` is the only writer
        of `class_plan_lessons` and `class_files`; `ClassesService.update`
        moves a removed block's rows to "before the class" with
        `ClassPlanService.moveBlockRows` before it deletes the block, and
        the foreign key sets `block_id` to null for any row left. The demo
        seed, in `packages/db`, writes the plan of its own class. The
        service's lookups start with `ClassesService.load` and its writes
        lock the class row first. For
        these rules a set is open when it is a block's and the block's start
        has passed, or when it is "before the class" and the class has an
        active seat. A lesson or a file in an open set can be moved only to
        another open set; such a lesson cannot leave the plan. A lesson or a
        file can be added to any set while the class is not cancelled. A
        file can be removed at any time, also after a cancellation, and
        that is the one way an open file closes (S3, S4, S40)."
    15. "**Class files** are profile-owned `document` media found with
        `MediaService.getProfileAsset`: PDF only, up to 25 MiB, at most 50 a
        class, checked for the PDF marker and the size when attached. A
        learner gets a signed link that lasts 5 minutes; on AWS S3 it
        downloads under the title the teacher gave. The download route
        finds the file by its id and the seat's class in one query. Removing
        a file leaves the stored PDF in the profile's media (S4, S8, S9)."
    16. "**Joining details** live in `class_joining_details`, a table of
        their own that only `class-joining.service.ts` names, so no reader
        of a class row holds the link. The link is `https` only, for remote
        classes only, and is replaced, never cleared. It is read by a
        learner with an active seat in a class that is not cancelled, by the
        assigned instructor and by the owner and managers; never by staff,
        Support, the catalog, an email or an audit entry. A remote class can
        be published without it (S10, S11, S34)."
    17. "**Change emails** are sent at once, after the commit, to every
        active seat of a published class that is not cancelled, when a
        venue, an instructor or the joining details change. An audit entry
        records which fields changed and how many seats were told; nothing
        is stored per learner. The notice in the app is a later part. A time
        and a venue changed in one save send two emails (D6, S14, S36)."
    18. "**Moves.** Part 2's move rule is as built and `canMove` gains
        nothing. Access is worked out from the seat's current class, so a
        moved seat has the new class's sets and not the old class's. Its
        progress and `completed_at` move with it (D14, S26)."
    19. "**A deleted lesson** takes its plan row and all progress on it. The
        two paths that delete a live lesson, `CoursesService.removeLesson`
        and the approval of a change set, each write one
        `class.plan_lesson_deleted` audit entry for every class that planned
        it, in the deleting transaction (D10)."
    20. "**The certificates task** is its own program,
        `dist/class-certificates.js`, started every hour from the API's
        image. Its lock, its schedule, its scheduler role and its log events
        are its own. It shares the image, the database user, the log group
        and the alarm address with the release job, and a stopped
        certificates task does not stop a release run. A run looks at the
        seats of classes whose last block ended in the last 8 days, at the
        seats that themselves got a manual mark in the last 8 days, and at
        any class certificate left without a PDF or an email, at most 200
        seats a run. One alarm fires when no run has finished in 2 hours
        while the schedule is on (D16, S22, S29)."
    21. "**No setting of its own, and one release.** Part 3 is on wherever
        `CLASSES` is on. Going back is a redeploy of the previous release;
        the migration only adds tables and nullable columns. On the
        previous release a removed block's lessons and files still move to
        "before the class", through the foreign key, but no reason is asked
        for (D20, D21)."
  - **Consequences**, one bullet each, in this order:
    - "A learner who attends nothing can read every planned lesson once
      its block has started. Only the certificate needs every block."
    - "A class may cover part of its course for the course's price, and
      one lesson in one block is enough to sell it. The buyer sees the
      count before paying, and the count can go down afterwards."
    - "A session that was not held still opens its set at the scheduled
      time. While it stays in the schedule nobody in the class can earn the
      certificate; Teach warns, and the teacher removes it with a reason."
    - "A teacher can remove a session that was held and that nobody
      checked in to, and a learner who missed it then earns the
      certificate. The reason, the audit entry and the email to every
      learner are the only checks."
    - "Removing a block that has not started opens its set at once."
    - "A wrong assignment to an open set is permanent: the lesson cannot
      be taken out of the plan or moved to a block that has not started."
    - "A refunded learner loses everything at once, also when the profile
      or Elevate cancelled the class."
    - "A moved learner loses the old class's materials. A learner moved
      out of a class that has started has read its sets and, under Part 2,
      can still withdraw in full until the new class starts."
    - "An issued certificate can outlive what it rests on: a check-in
      overturned later, or a class cancelled with every seat refunded. An
      operator can set `revoked_at`; no screen does."
    - "A lesson added to the plan after a learner finished leaves progress
      under 100% beside an issued certificate."
    - "A class published before this release has an empty plan, so it goes
      off sale at the release until its teacher plans a lesson in a block."
    - "Nothing records that a learner was told of a change. An email that
      fails part-way leaves some learners untold."
    - "A changed venue sends an email and changes no refund rule. A
      learner who cannot reach the new venue relies on Part 2's
      discretionary refund."
    - "Part 3 cannot be turned off on its own. A fault found after the
      release stays until a redeploy."
    - "The certificates task looks back 8 days. An older case is issued at
      the learner's next visit to the class page."
    - "An app installed before this release shows a class page with no
      materials, and the old sentences, until it updates."
- **Why:** ADRs keep the decisions later work must not undo, as ADR 012 and
  ADR 013 do. `AGENTS.md`, `docs/spec.md`, `infra/README.md` and the
  certificates runbook all cite this record.

#### 9.3 `docs/adr/012-class-records-and-attendance.md` (Modify)

- **Change:** Append a section at the end of the file. Its heading is "##
  Update", then the separator and the build date, as the two updates at the
  end of ADR 003 are headed. Its text: "A class seat now has content. Three
  services, `class-access.service.ts`, `class-learning.service.ts` and
  `class-certificates.service.ts`, read a seat through the full client and
  its lessons through the learner client; see
  [ADR 014](014-class-materials-and-certificates.md). `deps.learnerDb` still
  never returns a class enrollment, and every self-paced learner route
  still answers 404 for one. Attendance is read by the class certificate
  and written by nothing new."
- **Why:** A reader of the older record must find the newer one. D17 adds
  an exception to what ADR 012 states about learner reads. The sentence
  names the self-paced routes only, because Parts 1 and 2 already serve a
  class enrollment under `/me/classes`.

#### 9.4 `docs/adr/013-class-sales-and-held-payouts.md` (Modify)

- **Change:** Append a section at the end of the file, with the heading
  the entry for ADR 012 gives. Its text is the paragraph in the first
  bullet below, then a list whose items are the other four bullets:
  - "Part 3 ([ADR 014](014-class-materials-and-certificates.md)) changed
    these things recorded here. No money rule changed: refunds, withdrawal,
    moves, held money and payouts work as built."
  - "**When a class is on sale.** `classOnSale` has one more reason,
    `plan_below_minimum`: a published class is off sale while no block's set
    holds a live lesson, and publishing is refused for the same reason. A
    class shown for sale carries two counts, the lessons it covers and the
    lessons of its course."
  - "**Editing a published class's blocks.** Three more refusals:
    `block_set_open`, `schedule_locked` and `removal_reason_required`. A
    removal needs a reason, and the changed-times email carries it."
  - "**A move.** The rule is unchanged. A moved seat has the new class's
    materials, not the old class's, and keeps its progress; the moved-seat
    email says so."
  - "**"Counted as attended".** `moneyAttendance` now tests one block with
    `countedInBlock`, and its answers are the same. The class certificate
    uses that test, and reads the class's end from the live blocks, as the
    release does."
- **Why:** "Changes to Parts 1 and 2" in the specification lists what Part
  3 changes in what ADR 013 records: when a class is on sale, the block
  edits, the emails and the helper under `moneyAttendance`.

#### 9.5 `AGENTS.md` (Modify)

- **Change:** In "Rules", four rules are reworded and eleven are added.
  The eleven go after the "Attended" rule and before "Run `npm run lint`",
  in the order given. "Repo map" and the other sections do not change. The
  seat rule, the plan-table rule and the joining rule say what
  `apps/api/test/class-materials-guards.test.ts` enforces (shared
  definitions, the guard rule for reading a seat); if the built guard
  differs, the rule here takes the built guard's file lists.
  - Reworded, the Teach route-table rule. After
    "`docs/designs/scheduled-classes-attendance.md`" it gains "and in
    "Routes" of `docs/designs/scheduled-classes-materials.md`". The rest of
    the rule stays.
  - Reworded, the learner-email rule. Its first sentence becomes: "Learner
    emails: the receipt, certificate, refund and second-payment refund
    emails, the class details-changed email and the class certificate email
    use `users.locale ?? 'en'`; the sign-in code email uses the request's
    `locale`." The rest of the rule stays.
  - Reworded, the `deps.learnerDb` rule, whole:
    > A learner-facing read of an enrollment goes through `deps.learnerDb`,
    > whose `enrollments` is the `self_paced_enrollments` view, so a class
    > enrollment is never found there. The one exception is learning
    > through a class seat: `class-access.service.ts`,
    > `class-learning.service.ts` and `class-certificates.service.ts` read
    > the seat, with its progress, attempts and certificate, through
    > `deps.db`, filtered by a `classId` that is not null and, for a
    > learner's request, by the user. They still read lessons, artefacts,
    > quizzes and prerequisites through `deps.learnerDb`. Outside those
    > three files nothing reads an enrollment with its `progress`,
    > `attempts` or `certificate` through the full client. Only those three
    > files, `learning.service.ts` and `learning-core.ts` name
    > `s.artefactProgress` or `s.quizAttempts`, and only
    > `certificates.service.ts` and `class-certificates.service.ts` insert
    > into `certificates` (`apps/api/test/class-materials-guards.test.ts`,
    > ADR 014). A full-client lookup by learner and course adds
    > `classId: { isNull: true }`.
  - Reworded, the "Attended" rule, whole:
    > "Attended", in a money rule, means counted as attended by
    > `moneyAttendance` in `packages/core`, not any check-in or mark.
    > `moneyAttendance` tests one block with `countedInBlock`, and the
    > class certificate (`classCertificateEarned`) uses the same test over
    > every block of the class as it stands. Attendance decides nothing
    > else: what is open to a class seat never depends on it.
  - New, what is open:
    > Whether a lesson or a class file is open to a class seat is never
    > stored. `classAccess()` in
    > `packages/core/src/domain/class-access.ts` works it out on each
    > request from what `ClassAccessService.forSeat` loads. Nothing is open
    > unless the seat is `active`; "before the class" is open; a block's set
    > opens when the block starts, and in a cancelled class only if the
    > block had started by `cancelled_at`. Nobody opens a set by hand and
    > no rule ends access by a date. A lesson with no `class_plan_lessons`
    > row is not part of the class: not listed, not counted, 404 through a
    > seat. Course prerequisites lock nothing on a seat (ADR 014).
  - New, the seat's routes and service:
    > A class seat is served only under `/me/classes/:enrollmentId`; the
    > self-paced routes answer 404 for it, and the class routes answer 404
    > for a self-paced enrollment
    > (`apps/api/test/class-entitlement.test.ts`).
    > `ClassLearningService.assertOpen` runs on the server before a lesson
    > is read, progress is written, a quiz attempt is started and one is
    > submitted, and answers 403 `lesson_not_open`; the file route answers
    > 403 `file_not_open`. A seat that is not active answers 403
    > `enrollment_inactive` on those routes before either check, so the two
    > codes carry only `not_started` or `class_cancelled` as their reason;
    > its class page still answers, with every set closed
    > (`seat_inactive`). `ClassLearningService` extends nothing: what it
    > shares with `LearningService` is the functions in
    > `apps/api/src/services/learning-core.ts`, and a change there must
    > leave `apps/api/test/learning.test.ts` passing unedited.
  - New, progress and completion:
    > A seat's progress counts the live lessons in its class's plan. On a
    > seat, `enrollments.completed_at` is set once, by the first caller
    > that finds that the class plans at least one live lesson and that
    > every planned lesson is complete, and is never cleared.
  - New, the plan tables:
    > In the API, only `class-plan.service.ts` inserts into, updates or
    > deletes from `class_plan_lessons` and `class_files`
    > (`apps/api/test/class-materials-guards.test.ts`);
    > `ClassesService.update` moves a removed block's rows to "before the
    > class" with `ClassPlanService.moveBlockRows` before it deletes the
    > block, and the foreign key sets `block_id` to null for any row left.
    > The demo seed (`packages/db/src/seed/index.ts`) plans its own class,
    > one lesson in each block, so that the class stays on sale. The
    > service's lookups start with `ClassesService.load` and its writes
    > lock the class row first. A class file is profile media found with
    > `MediaService.getProfileAsset`, and a learner's download finds the
    > file by its id and the seat's class in one query.
  - New, the minimum:
    > A class can be published, and is on sale, only while at least one
    > block's set holds a live lesson. `planMeetsMinimum()` in
    > `packages/core/src/domain/class-access.ts` is the one test, and
    > `classOnSale` takes its answer as `planMeetsMinimum`. Removing a
    > block and deleting a lesson are never refused for it: the class
    > stays published and goes off sale (`plan_below_minimum`).
  - New, a class's end and its blocks:
    > Nothing stores that a class has ended. `classEnded(blocks, now)` in
    > `packages/core/src/domain/class-access.ts` reads the live blocks, for
    > the certificate as for money. After a published class has ended,
    > `ClassesService.update` refuses to add or re-date a block (409
    > `schedule_locked`); a draft is not held to this. A block removed
    > from a published class needs a `removalReason`, and its plan rows
    > and files move to "before the class" in the same transaction.
  - New, joining details:
    > Only `class-joining.service.ts` names `class_joining_details`
    > (`apps/api/test/class-materials-guards.test.ts`). The joining link
    > goes to a learner whose seat is active in a class that is not
    > cancelled, to the assigned instructor and to an actor with
    > `class.manage`; never to staff, Support, the catalog, an email or an
    > audit row. Details are replaced, never cleared.
  - New, the class certificate:
    > Only `ClassCertificatesService.tryIssue` inserts a certificate with a
    > `class_id`. It locks the class, then the enrollment, and writes the
    > class's name, time zone and sessions on the row, so a later change to
    > the schedule does not alter the certificate. Its PDF and its one
    > email come after the commit; a failure there is logged and the
    > certificate is still answered. Nothing in the product revokes a class
    > certificate, and it is read whatever the seat's state.
    > `issueForEnrollment` is for self-paced enrollments only.
  - New, a deleted lesson:
    > A path that deletes a live lesson (`CoursesService.removeLesson`, the
    > approval of a change set) first writes one
    > `class.plan_lesson_deleted` audit entry for each class that plans the
    > lesson, in the deleting transaction. The database removes the plan
    > rows.
  - New, the certificates task:
    > The certificates task (`apps/api/src/class-certificates.ts`) has its
    > own lock, schedule, scheduler role and log events
    > (`class_certificates_run_finished`, `class_certificates_run_failed`,
    > `class_certificates_run_locked`). It shares the image, the database
    > user, the log group and the alarm address with the release job, and
    > neither stops the other. Operating it is in
    > `docs/runbooks/class-certificates.md`.
  - New, no setting:
    > Scheduled classes Part 3 (plans, class files, joining details, class
    > certificates) has no setting of its own: it is on wherever `CLASSES`
    > is on.
- **Why:** The specification asks for the reworded `deps.learnerDb` rule
  by name ("Learning through a seat") and names the guard file. Each new
  rule is a decision that a later change could undo without a test
  failing: what is open (D1, D2, D4, D5), the service of its own (D17),
  completion (D11), the minimum and the seed that meets it (D19, S50), the
  refusal for a seat that is not active (403 `enrollment_inactive`, never a
  reason of the two new codes), the end that is not stored (D12), the
  joining link's readers, the one issuer (D3, D13), the audit entry on
  a deleted lesson (D10), the task apart from the release job (D16) and no
  setting (D20). The learner-email rule is reworded because the two new
  learner emails follow ADR 010 as the listed ones do.

#### 9.6 `docs/spec.md` (Modify)

- **Change:**
  - After the product decision dated 2026-11-25 (classes are sold), add a
    paragraph of its own: "**Product decision (2026-11-27):** a class seat
    has content (Part 3). A teacher plans which lessons and class files
    each session of a class covers. A session's set opens for every learner
    with an active seat when the session starts, and stays open while the
    seat is active; a refunded seat opens nothing. A class covers its plan
    and nothing more: a seat's progress counts the planned lessons, and a
    buyer is shown how many of the course's lessons a class covers. A class
    is published and sold only while at least one session's set holds a
    lesson. A learner who is counted as attended in every session and
    finishes every planned lesson earns a class certificate; attendance
    decides only the certificate. A remote class has joining details on
    the class page. Learners are emailed when a class's venue, instructor
    or joining details change, and when a session is removed, with the
    teacher's reason. The design is
    `docs/designs/scheduled-classes-materials.md`; its decisions are in
    ADR 014." The design's path is a link to
    `designs/scheduled-classes-materials.md`, as the two decisions above
    link theirs.
  - In "Data Model", after the "Payout adjustment" entry, add four
    entries. Each has the form of the entries above it: the bold name, the
    separator those entries use, then the text.
    - **Class plan**: "which live lessons of the course a class covers, and
      in which set: a block's, or "before the class"
      (`class_plan_lessons`). A lesson with no row is not part of the
      class. Whether a lesson is open to a learner is worked out on each
      request and never stored."
    - **Class file**: "a profile-owned PDF attached to one class and one
      set (`class_files`). It is not part of the course."
    - **Joining details**: "a remote class's link and note, in a table of
      their own (`class_joining_details`), shown only to learners with an
      active seat, the instructor, and the profile's owner and managers."
    - **Class certificate**: "a `certificates` row on the seat's
      enrollment that records the class's name and the sessions it was
      earned on. It is separate from a self-paced certificate, and nothing
      in the product revokes it."
  - In the **Class** entry, add at its end: "A published or cancelled
    class has ended when its last block's end time has passed; that is
    read from the blocks and not stored."
- **Why:** The spec is the product's summary, and Parts 1 and 2 each added
  their decision and their records to it. The date is the day the
  specification was revised, since the decisions as built are that day's.

#### 9.7 `infra/README.md` (Modify)

- **Change:** Seven places change and one section is added. The names of
  the Terraform resources, variables and workflow steps are the ones the
  Phase 8 entries give.
  - **"What gets created", the table.** Add a row after "Release job".
    Piece: "Certificates task". AWS: "EventBridge Scheduler starts a
    Fargate task every hour; one email alarm". Hostname: the dash the row
    above has.
  - **Setup step 6, the list under "A deploy".** Item 3 becomes "registers
    a new revision of each of the four task definitions, the API's, the
    migration task's, the release task's and the certificates task's, with
    that image;". Item 6 does not change. A new item 7 follows it, for the
    workflow step "Point the certificates schedule at the new version":
    "points the certificates task's schedule at the certificates revision
    it registered, in the same way (see "The certificates task");". The
    two items after it, the check of the API's database user and the web
    apps, become items 8 and 9 with their text unchanged.
  - **"Day to day", the "Roll back" item.** Add at its end: "The release
    that carries class materials (scheduled classes Part 3) goes back as
    any other does: revert its application commits and push. Its migration
    only adds tables and nullable columns, so the previous version runs
    against it. On the previous release a removed block's lessons and
    files still move to "before the class", through the foreign key, but
    no reason is asked for. Plans, class files, joining details, seat
    progress and issued certificates stay in the database, and
    certificates still verify. Before that deploy, set
    `class_certificates_schedule_enabled = false` and apply, because the
    previous image has no `dist/class-certificates.js`. Leave that
    release's Terraform and workflow commit in place, so the deploy does
    not stop at its Terraform check ("The certificates task", "Ways back
    from class materials")."
  - **"Three task definitions".** The heading becomes "Four task
    definitions" and "All three run" becomes "All four run". In "The
    release job", the table cell that says see "Three task definitions"
    follows. Add a table row after "Release". Task definition:
    "Certificates". GitHub variable: `ECS_CLASS_CERTIFICATES_TASK_FAMILY`.
    Database user: "`elevate_api`, as `DATABASE_URL`". What runs from it:
    "`class-certificates.js`, its built-in command; see "The certificates
    task"". The paragraph under the table becomes: "The release task and
    the certificates task each have the API's whole environment and secrets
    and no port. Each one's command is part of its task definition because
    a schedule cannot change the command of the task it starts."
  - **"Settings".** Three edits.
    - The `classes` item gains, before "A change takes effect": "Class
      plans, class files, joining details and class certificates
      (scheduled classes Part 3) have no setting of their own: they are on
      wherever `classes` is on."
    - Add an item after `release_schedule_enabled`:
      "**`class_certificates_schedule_enabled`** (default `false`) turns
      the certificates task's hourly schedule on, and with it the alarm on
      runs that did not finish. Off, a class certificate that no request
      issued waits for the learner's next visit to the class page; nothing
      else waits on it. Turn it on after the first deploy that registers
      the task (see "The certificates task"). A change takes effect on
      `terraform apply`."
    - The `alarm_email` item's first sentence becomes "**`alarm_email`**
      (required) is the one address the release job's alarms and the
      certificates task's alarm email."
  - **"Seeding", the paragraph on the demo class.** Add after its last
    sentence: "The seed also plans the demo class when it has no plan, one
    lesson in each block: block n gets the nth live lesson of the course,
    in course order, as far as the lessons reach. So the class stays on
    sale
    (`[ADR 014](../docs/adr/014-class-materials-and-certificates.md)`). A
    later run plans a demo class that an earlier run made, and changes no
    plan that exists. The class has no class files."
  - **"Known gaps".** Add an item at the end: "**Stored media is never
    deleted**: a class file that a teacher removes leaves its PDF in the
    uploads bucket, where the profile's members and Support can still open
    it. Nothing in the API deletes a media file."
  - **A new section, "## The certificates task",** after "The release
    job" (whose last part is "The first deploy with the release job") and
    before "Resetting an environment". Its subsections are level three, and
    no heading repeats one of the release job's. Parts, in order:
    1. An opening paragraph: "The certificates task issues the class
       certificates that no request issued
       (`[ADR 014](../docs/adr/014-class-materials-and-certificates.md)`). A
       learner's own visit to the class page issues a certificate that is
       due; the task covers the learner who finished and does not come
       back, and the manual mark that settles after the class. A run
       records completion and issues certificates for the seats of classes
       whose last block ended in the last 8 days and for the seats that
       themselves got a manual mark in the last 8 days, and finishes any
       class certificate left without a PDF or an email. It looks at 200
       seats a run at most. It is `node dist/class-certificates.js`, the
       built-in command of the certificates task definition, started every
       hour by an EventBridge Scheduler schedule. It connects as
       `elevate_api` and logs to the API's log group. A run takes a
       database lock of its own, so two runs never overlap. Its lock, its
       schedule, its scheduler role and its log events are its own; it
       shares the image, the database user, the log group and the alarm
       address with the release job. A stopped certificates task does not
       stop a release run, so money is not affected. What to do when its
       alarm emails is in
       ``[`docs/runbooks/class-certificates.md`](../docs/runbooks/class-certificates.md)``."
    2. A table with the columns of the release job's table (Piece, Name,
       Notes) and four rows.
       - Task definition; `elevate-<environment>-class-certificates`;
         "`ECS_CLASS_CERTIFICATES_TASK_FAMILY`; see "Four task
         definitions"".
       - Schedule; `elevate-<environment>-class-certificates`;
         "`CLASS_CERTIFICATES_SCHEDULE_NAME`; `rate(1 hour)`, no flexible
         window. A start that fails is retried for up to 3600 seconds,
         then dropped. There is no dead-letter queue: the alarm reports a
         schedule that starts nothing".
       - Scheduler role;
         `elevate-<environment>-class-certificates-scheduler`; "May run the
         certificates family in this cluster and pass the API's two roles;
         trusts this account only".
       - Alarm; `elevate-<environment>-class-certificates-not-finished`;
         "Sends to the release job's topic,
         `elevate-<environment>-release-alarms`, which emails
         `alarm_email`. It exists only while the schedule is on".
    3. One paragraph: "Terraform creates the schedule once, pointing at
       its own revision of the task definition (the placeholder image) and
       disabled until `class_certificates_schedule_enabled` is set. After
       that Terraform ignores which revision the schedule starts. Only the
       deploy changes it, after the migrations and the roll."
    4. "### Reading a certificates run": "Each run that gets the lock and
       completes ends with one JSON line whose `event` is
       `class_certificates_run_finished`, with `completionsRecorded`,
       `certificatesIssued`, `certificatesFinished`, `failed` and `capped`.
       The line is written also when the run found no seat to look at.
       `failed` counts the seats whose attempt threw or whose PDF or email
       step failed in the run; the run carries on past them, and one seat
       can count in both `certificatesIssued` and `failed`. `capped` is
       true when the run left out at least one candidate seat, over its
       cap of 200. A run that could not proceed logs
       `class_certificates_run_failed` and exits with a failure. A run that
       finds the lock held logs `class_certificates_run_locked` and writes
       no finished line, so a task stuck holding the lock raises the
       alarm." Then the `aws logs tail` code block of "Reading a run", with
       the filter pattern `{ $.event = "class_certificates_run_finished"
       }`.
    5. "### Starting a certificates run by hand": "Start the revision the
       schedule points at, as a one-off task. The command is part of the
       task definition, so there is no override. This also works while the
       schedule is disabled, and the alarm's metric counts the run." Then
       the code block of "Starting a run by hand", with
       `$CLASS_CERTIFICATES_SCHEDULE_NAME` in place of
       `$RELEASE_SCHEDULE_NAME`. Then: "The deploy role may run both calls.
       A run started while another holds the lock does nothing."
    6. "### Pointing the certificates schedule back": "For a fault in the
       task's code, point the schedule at an earlier revision, or fix
       forward. The API service can stay on the new version." Then the code
       block of "Pointing the schedule back", with
       `$ECS_CLASS_CERTIFICATES_TASK_FAMILY` and
       `$CLASS_CERTIFICATES_SCHEDULE_NAME`, and the file names
       `class-certificates-schedule-current.json` and
       `class-certificates-schedule-next.json`. Then: "The next deploy
       points it at the revision it registers."
    7. "### The certificates alarm": "One alarm,
       `elevate-<environment>-class-certificates-not-finished`, emails
       `alarm_email` when no run has finished in 2 hours. It exists only
       while the schedule is on. It emails once when it goes into alarm and
       sends nothing when it clears. While it is in alarm a certificate
       that is due is still issued at the learner's next visit to the class
       page. The steps are in
       ``[`docs/runbooks/class-certificates.md`](../docs/runbooks/class-certificates.md)``.
       The apply that turns the schedule on creates the alarm, and the
       first hourly run can be an hour away, so one email soon after that
       apply is possible. A run started by hand shortly before the apply
       gives the alarm a finished run to count."
    8. "### Ways back from class materials", four items:
       - "**The whole release**: revert its application commits and
         deploy, with the schedule turned off first ("Day to day", "Roll
         back")."
       - "**The task's code**: point the certificates schedule back
         (above), or fix forward."
       - "**The task**: set `class_certificates_schedule_enabled = false`
         and apply. That also deletes the alarm. Certificates are then
         issued only at a learner's visit to the class page."
       - "**Class materials on their own cannot be switched off.** They
         have no setting apart from `classes`, and `classes = false` takes
         every class route away, check-in included."
    9. "### Published classes at the release": "A published class is on
       sale only while at least one of its blocks has a lesson planned.
       Every class published before the release that carries class
       materials has an empty plan, so it goes off sale when that release
       is deployed, until its profile's owner or a manager plans a lesson
       in one of its blocks. Seats already sold are not affected. Before
       the deploy, list the published classes:" then a `sql` code block
       with the query `select c.id, c.name, p.display_name from classes c
       join profiles p on p.id = c.profile_id where c.status =
       'published'`, then: "No row: nothing to do. Otherwise tell each
       profile beforehand; the release still goes. On staging the demo
       class is one of them: run the demo seed after the deploy, which
       plans the demo class it reuses or makes (see "Seeding")."
    10. "### The first deploy with the certificates task", a numbered
        list under the sentence "Do staging first, and production only
        after staging has been checked."
        1. "Work through "Checklist before the release that carries class
           materials" in
           ``[`docs/runbooks/deploy.md`](../docs/runbooks/deploy.md)`` as far
           as the item on published classes."
        2. "From a clean checkout of the commit being deployed, `terraform
           plan` and `terraform apply` in `envs/<environment>`, with
           `class_certificates_schedule_enabled` left off. Expect the
           certificates task definition, its scheduler role and policy, a
           disabled schedule, one metric filter and the deploy role's
           changed policy. Expect no alarm yet, and no new revision of the
           API's or the release task definition."
        3. "Copy `github_environment_variables` into the GitHub Environment
           again (step 3 of Setup), so
           `ECS_CLASS_CERTIFICATES_TASK_FAMILY` and
           `CLASS_CERTIFICATES_SCHEDULE_NAME` exist. Without them the
           deploy stops at "Register the task definition"."
        4. "Deploy. The migration adds three tables and five nullable
           columns. The deploy registers the certificates task with the
           real image and points the schedule, still disabled, at it.
           Class materials are live from this deploy wherever `classes` is
           on. Build and submit the native app afterwards; an app
           installed before it shows a class page with no materials until
           it updates."
        5. "On staging, run the demo seed (see "Seeding"), walk the
           journeys the checklist names, start one certificates run by
           hand and read its `class_certificates_run_finished` line."
        6. "Start one certificates run by hand (on production too) and,
           soon after it has finished, set
           `class_certificates_schedule_enabled = true` and apply. This
           second apply creates the alarm. Expect a
           `class_certificates_run_finished` line within the hour. One
           email from the alarm before the first hourly run has finished
           is possible ("The certificates alarm")."
        7. "On staging, rehearse the alarm: disable the schedule outside
           Terraform (the `update-schedule` call under "Pointing the
           certificates schedule back", with `.State = "DISABLED"` in
           place of the new ARN), wait for the email, write down how long
           it took, and enable the schedule again the same way."

        Under the list: "Do not enable the schedule before step 4: until
        then it points at the placeholder image."
- **Why:** Operators set up, run and repair the task from these notes.
  "Switching it on" and "Rollout and rollback" in the specification; S29
  for the alarm; S49 and rollout step 1 for the published classes; S50
  and the introduction's rule that the demo seed plans one lesson in each
  block of its class (Phase 1's entry for `packages/db/src/seed/index.ts`).
  The new item in the deploy's list is the workflow step of Phase 8's
  entry for `.github/workflows/deploy.yml`. The sentence on an email soon
  after the apply answers the review's finding on the alarm's first state;
  whether that email is sent was not tested. Step 6 of the first deploy
  asks for a run by hand in every environment, production too, as the
  certificates runbook and Phase 8's production example file do: the run
  gives the new alarm a finished run to count. The list of what is the
  task's own and what it shares is the specification's ("Progress,
  completion and the certificate"). The rollback sentence on a removed
  block holds because the foreign keys on `block_id` of
  `class_plan_lessons` and `class_files` set it to null when the block is
  deleted (Phase 1's entry for the schema): the previous release deletes a
  removed block with no move, and the key then puts the rows in "before
  the class".

#### 9.8 `docs/runbooks/class-certificates.md` (Create)

- **Change:** A runbook in the shape of
  `docs/runbooks/erase-coordinates.md`: a title, an opening paragraph, then
  level-two sections. Title: "# The certificates task and its alarm".
  - Opening paragraph: "The certificates task issues the class
    certificates that no request issued
    (`[ADR 014](../adr/014-class-materials-and-certificates.md)`). This page
    is for the person its alarm emails, and for Support when a learner asks
    about a certificate. The pieces, the settings and the commands are in
    [`infra/README.md`](../../infra/README.md), "The certificates task"."
  - "## What the task does": the two sentences of the README's opening
    paragraph that say what a run does, how far it looks back and its cap
    (from "A run records completion" to "200 seats a run at most"), then:
    "It is started every hour. It has its own lock and its own schedule,
    so when it stops, refunds and payouts carry on."
  - "## What learners see while it is stopped": "A certificate that is
    due is still issued when the learner opens the class page or the
    certificate. A learner who finished and does not come back gets no
    certificate and no email until the task runs again. A run picks up the
    seats whose class ended, or whose manual mark was made, in the 8 days
    before it; an older case waits for the learner's next visit. A manual
    mark settles 7 days after it is made, so a seat that waits on a mark is
    inside those 8 days for one day after the mark settles."
  - "## Starting a run by hand": "Start the revision the schedule points
    at, as a one-off task. This also works while the schedule is off, and
    the alarm's metric counts the run." Then a `bash` code block: the two
    calls of the block under "Starting a run by hand" in `infra/README.md`
    (`aws scheduler get-schedule` into `TASK_DEFINITION`, then `aws ecs
    run-task` with that revision and no override), with
    `$CLASS_CERTIFICATES_SCHEDULE_NAME` in place of
    `$RELEASE_SCHEDULE_NAME`. It is the block the README's "Starting a
    certificates run by hand" holds. Then: "The values come from
    `terraform output github_environment_variables` in
    `envs/<environment>`. The run ends with a
    `class_certificates_run_finished` line in the API's log group
    (`infra/README.md`, "Reading a certificates run"). A run started while
    another holds the lock logs `class_certificates_run_locked` and does
    nothing."
  - "## Turning the schedule on", numbered steps:
    1. "The release that carries the task has been deployed, so the
       schedule points at the built image (`infra/README.md`, "The first
       deploy with the certificates task")."
    2. "Start one run by hand (above) and confirm a
       `class_certificates_run_finished` line."
    3. "Soon after, set `class_certificates_schedule_enabled = true` and
       `terraform apply`. The apply creates the alarm."
    4. "One email from the alarm before the first hourly run has finished
       is possible. If it arrives, confirm that a finished line follows
       within the hour, and do nothing else."
  - "## When the alarm emails you": "The alarm is
    `elevate-<environment>-class-certificates-not-finished`. It means no
    run finished in 2 hours. It exists only while the schedule is on. It
    emails once and sends nothing when it clears." Steps:
    1. "Read the schedule's state and revision: `aws scheduler
       get-schedule --name "$CLASS_CERTIFICATES_SCHEDULE_NAME"`. A disabled
       schedule, or a revision that does not exist, is the cause."
    2. "Tail the API's log group for `class_certificates_run_failed` and
       `class_certificates_run_finished`. Read the error on a failed line
       and fix it."
    3. "Neither line in 2 hours: look for a task that is still running and
       holds the lock, with `aws ecs list-tasks --cluster "$ECS_CLUSTER"
       --family "$ECS_CLASS_CERTIFICATES_TASK_FAMILY"`, and stop it with
       `aws ecs stop-task`. A `class_certificates_run_locked` line each
       hour is the sign of one."
    4. "No task and no line: the schedule could not start the task (a
       missing permission, no Fargate capacity). Start a run by hand
       ("Starting a run by hand") and read why it does not start."
    5. "Confirm a `class_certificates_run_finished` line. The alarm clears
       at its next evaluation."
  - "## Failures inside a run": "A run counts in `failed`, on its finished
    line, each seat whose attempt (`tryIssue`) threw or whose PDF or email
    step failed in that run. No alarm fires for them. One seat can count
    in both `certificatesIssued` and `failed`: its certificate was
    written, and its PDF or its email was not. Each such seat also has one
    line at warn level, with the seat's enrollment id and the error and
    with no `event` field:" then a list of three items, each the message
    in code form and what it means.
    - `class certificate PDF not stored`: "the PDF could not be made or
      stored; the email waits for it."
    - `class certificate email not sent`: "the email could not be sent,
      and any claim on it was released."
    - `class certificate not issued in a run`: "the attempt for that seat
      threw an error, which the line carries."

    Then: "The PDF and the email are also made and sent in a learner's
    request, which writes the same two lines when a step fails. Three
    more lines name a seat by its enrollment id, with the error:" then a
    list of three items in the same form.
    - `class certificate email claim not released`, at error level, in a
      run or a request: "after an email that could not be sent, the claim
      on it could not be released either. The row then reads as emailed
      although no email went, and no run or read sends it again until an
      operator sets `certificates.emailed_at` back to null on that row."
    - `class certificate not reprinted`, at warn level, from a read of
      the certificate: "the PDF could not be made again under the
      learner's changed name; the certificate was answered as it stood."
    - `class certificate hook failed`, at warn level, from a read of the
      class page or a progress write: "the attempt to issue or finish the
      certificate in that request threw; the request itself was answered.
      No run counts it."

    Then: "`capped: true` means the run left out at least one candidate
    seat, over its cap of 200 seats. A seat that failed or was left out is
    looked at again by the next run: a certificate without a PDF or an
    email at every run, another seat while it is inside the 8 days. It is
    also tried again at the learner's next visit."
  - "## A learner says a certificate is missing": "The learner's class
    page says what the certificate still needs. All five must hold:" then a
    numbered list.
    1. "The seat is active. A refunded seat earns nothing."
    2. "The class is not cancelled."
    3. "The class has ended: the end time of its last block has passed."
    4. "The learner is counted as attended in every session of the class
       as it stands: by their own check-in that stands, or by a manual mark
       that has settled, 7 days after it was made. A check-in that was
       overturned does not count. A mark the learner disputed and lost
       never counts."
    5. "Every lesson in the class's plan is complete."

    Then three paragraphs. "A session that was not held and is still in
    the schedule counts against every learner. Teach shows a warning for
    it on the class page. The profile's owner or a manager removes the
    block and gives a reason; the certificate is then issued at the
    learner's next visit or the task's next run." "If all five hold and
    there is no certificate, look for errors from the certificates task or
    the class page in the API's log ("Failures inside a run" names the
    lines)." "A certificate that is issued but has no PDF or no email is
    finished by the next run, or by the learner's next read of the class
    page or of the certificate. No screen withdraws a class certificate;
    an operator can set `certificates.revoked_at`, which the verify page
    honours."
  - "## Turning the task off": "Set `class_certificates_schedule_enabled =
    false` and `terraform apply`. That also deletes the alarm. Certificates
    are then issued only at a learner's visit to the class page."
- **Why:** The risk table's row "The certificates task stops": one alarm
  emails a person, and a visit to the class page issues the certificate in
  any case. The alarm's description and the example settings files (Phase 8
  entries) name this file, and the staging example sends the operator here
  for the run by hand, so this page repeats that one block of
  `infra/README.md`. What `failed` counts and five of the six messages
  are those of Phase 5's entry for
  `apps/api/src/services/class-certificates.service.ts`, word for word;
  "class certificate hook failed" is the one in Phase 4's entry for
  `apps/api/src/services/class-learning.service.ts`. A person reads them
  in the log, since no alarm reports them. The step for a claim that was
  not released follows from Phase 5's email step, which runs only while
  `emailedAt` is null. The section on a missing
  certificate gives Support the five conditions of
  `classCertificateEarned` and the repair for a session that was not held
  (D3, D12, S13, S43, S45).

#### 9.9 `docs/runbooks/deploy.md` (Modify)

- **Change:**
  - "API", item 1: after the words on `dist/release.js` and before "with
    the workspace packages bundled in", add "and
    `dist/class-certificates.js`, the certificates task, which a schedule
    runs every hour (`infra/README.md`, "The certificates task"),".
  - Item 2: add at its end "Class plans, class files, joining details and
    class certificates have no setting of their own: they are on wherever
    `CLASSES` is on."
  - Item 3, after the sentence on what the two seeds need: add "With
    `CLASSES` on, the demo seed plans one lesson in each block of its demo
    class, so the class stays on sale (`infra/README.md`, "Seeding")."
  - Item 5, on certificates: add "A class certificate also prints the
    class's name, which a teacher typed, so the same fonts are needed for
    it."
  - "Checklist before the first class is sold" does not change. The page
    lists neither the steps of a deploy nor the GitHub Environment
    variables, so the certificates task's deploy step and its two
    variables are written in `infra/README.md` only.
  - Add a section at the end, "## Checklist before the release that
    carries class materials". Under the heading: "Scheduled classes Part 3
    (`[ADR 014](../adr/014-class-materials-and-certificates.md)`). Do each
    item on staging first; the order of the deploy steps is in
    `infra/README.md`, "The first deploy with the certificates task"." Then
    unchecked items, in this order:
    - "The uploader fix was deployed on its own before this release, and
      on staging a PDF uploaded in Teach reaches "ready" on S3."
    - "The author has signed off every Chinese sentence that the build
      added or changed after the sign-off of 2026-11-28: no comment that reads
      "needs the author's sign-off before the release" is left under
      `packages/i18n/src/messages`."
    - "The published classes in the environment are listed, and each
      one's profile has been told that its class goes off sale at the
      release until a lesson is planned in one of its blocks
      (`infra/README.md`, "Published classes at the release")."
    - "The release is deployed with `class_certificates_schedule_enabled`
      off."
    - "On staging, journeys CUJ 1 to 12 of
      `docs/designs/scheduled-classes-materials.md` are walked. Staging
      has no dev route: for CUJ 6, make the manual mark, wait its 7 days,
      then start a certificates run by hand or let the schedule run. Give
      the staging classes short blocks, so that the journeys that wait for
      a block to start or end fit in a day."
    - "A class file's link opens and saves on an iOS and an Android
      development build, under the title the teacher gave it."
    - "On staging, one certificates run started by hand has finished, and
      its `class_certificates_run_finished` line has been read."
    - "The certificates schedule is on, turned on soon after a run started
      by hand had finished (on production too), and on staging the alarm
      has been rehearsed and the time it took to email written down."
    - "Production only: the lawyer who reads the Part 2 terms has been
      asked whether the refund terms need a sentence saying that a
      refunded seat opens nothing, and one saying that a class may cover
      part of its course. Staging does not wait for this."
- **Why:** This page keeps the application-level facts and the checklists
  before a launch. The items are the specification's rollout steps 1 to 8
  and its open questions. The item on the Chinese text asks only for the
  sentences the build wrote or changed after the sign-off of 2026-11-28, and it is
  the one place in these documents that states that gate. The lawyer's
  question is the one in "Open Questions"; it waits on production only, as
  that table says. The staging note for CUJ 6 is written here once, and
  `infra/README.md` points at this checklist.

#### 9.10 `docs/runbooks/analytics.md` (Modify)

- **Change:**
  - Under the events table, add one paragraph: "Every event written
    through a class seat (`lesson_started`, `quiz_submitted`,
    `course_completed`, `certificate_issued`) also carries `classId` in
    its properties. The drop-off metric leaves those events out, and the
    completion rate counts self-paced enrollments only."
  - In the SQL block, the completion-rate query's last line becomes `from
    enrollments where status = 'active' and class_id is null;`, and its
    comment becomes "course completion rate (active self-paced enrolments
    that reached completion)".
  - The drop-off query gains, after `where e.name = 'lesson_started'`, the
    line `and e.properties->>'classId' is null`, and its comment gains at
    its end "; events written through a class seat are left out".
- **Why:** "Learning through a seat" in the specification: every event a
  seat writes carries `classId`, and the drop-off query leaves those events
  out. The page says its SQL is the same logic as the service.
  `AnalyticsService` already counts completion over enrollments whose
  `classId` is null, which the page's query left out.

#### 9.11 `docs/designs/scheduled-classes-selling.md` (Modify)

- **Change:** Two edits in the Overview.
  - In the table of parts, row 3's Status cell changes from "Not drafted."
    to "Designed in
    [scheduled-classes-materials.md](./scheduled-classes-materials.md).",
    the form row 1's cell has.
  - Directly under the table, add a paragraph: "Where this document says
    what Part 3 will build, Part 3's design decides: read
    [scheduled-classes-materials.md](./scheduled-classes-materials.md)."
  - Nothing else in the file changes. What Part 3 changed in Part 2's
    rules is recorded in ADR 013's update.
- **Why:** The table is how a reader of Part 2 finds Part 3. Part 2's
  non-goals and its table of departures from the RFC describe Part 3 as it
  was expected then, and Part 3 decided some of those points differently
  (D5, D6).

#### 9.12 `docs/designs/teacher-profiles.md` (Modify)

- **Change:** In item 1.15, in the paragraph under the route table that
  begins "The last seven rows are selling a class", add one sentence at its
  end: "Part 3's seven class routes (the plan, class files and joining
  details) are listed under "Routes" in
  `docs/designs/scheduled-classes-materials.md`; they add no capability."
  No row is added to the table, and the capability list does not change.
- **Why:** Part 3's design keeps its own route table and adds no
  capability. This paragraph already says where Part 1's class routes are
  listed, and `AGENTS.md` sends a reader of a Teach route to these tables.

### Verification Plan

Nothing in this plan has been run. The commands and steps below are what
checks the build.

- **Compilation/Build**: `npx turbo run typecheck build`.
- **Unit Tests**: `npx turbo run test`. The API's tests run as the
  restricted database user `elevate_api`.
- **Static Analysis & Linting**: `npm run lint` and `npm run check:dupes` at
  the root; `npx expo-doctor` inside `apps/learner`.
- **Terraform**: from `infra/terraform`, `fmt -check` and `validate` for
  `envs/staging` and `envs/production` through the `hashicorp/terraform`
  Docker image, with `init -backend=false`. Nothing is applied.
- **Workflow**: `actionlint` through the `rhysd/actionlint` Docker image.
- **Migration**: applied to a throwaway Postgres on port 55432; then the
  grants; then a check that `elevate_api` can read and write the three new
  tables and is still refused an update of `attendance_events`.

**Goals and what checks them.** Test files are in `apps/api/test/` unless
marked core (`packages/core/test/`), db (`packages/db/test/`), learner
(`apps/learner/src/`) or teach. A step is a step of the walkthrough below.

| Goal                                                         | Checked by                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A teacher can plan what each block covers                    | `class-plan.test.ts`; `role-routes.test.ts`; core `class-materials.test.ts`; db `class-materials.test.ts`; teach `class-plan.test.ts`; step 1                                                                                 |
| A block's set opens for every active seat at the block start | core `class-access.test.ts` (one millisecond before the start; a learner with no check-in); `class-learning.test.ts`; `class-page.test.ts`; steps 2 and 3                                                                     |
| What is open stays open; attendance closes nothing           | core `class-access.test.ts` (the same answers with the clock years later); `class-learning.test.ts` (an overturn closes nothing); step 4                                                                                      |
| A lesson outside the plan is not part of the class           | core `class-access.test.ts`; `class-learning.test.ts` (404 for an unplanned lesson); `class-page.test.ts` (not listed, not counted); step 10                                                                                  |
| A teacher can add files; only an open set downloads them     | `class-files.test.ts`; `class-file-download.test.ts`; `storage-s3.test.ts`; learner `download.test.ts`; steps 1 and 3                                                                                                         |
| A class is published and sold only with a lesson in a block  | core `class-access.test.ts` (`planMeetsMinimum`); core `class-sales.test.ts`; `classes.test.ts` (the publish problem); `class-plan.test.ts`; `class-checkout.test.ts`; step 1                                                 |
| A buyer is shown how much of the course a class covers       | `class-checkout.test.ts` (the two counts); learner `class-checkout.test.tsx` and the course page's test; step 2                                                                                                               |
| A seat has its own progress over the planned lessons         | core `lesson-state.test.ts`; `class-learning.test.ts`; `class-page.test.ts`; steps 2 and 10                                                                                                                                   |
| The class certificate needs the end, attendance and lessons  | core `class-access.test.ts` (`classCertificateEarned`); `class-certificates.test.ts`; `class-certificates-run.test.ts`; `certificate-pdf.test.ts`; steps 5 and 6                                                              |
| An issued certificate does not change                        | `class-certificates.test.ts` (the class renamed and a block re-dated after the issue; the name and the sessions as recorded)                                                                                                  |
| The class page shows the seat in one place                   | `class-page.test.ts`; learner `class-page.test.tsx`, `check-in.test.tsx`; step 2                                                                                                                                              |
| A lesson and a quiz work through a seat                      | `class-learning.test.ts`; learner `class-lesson.test.tsx`, `LessonPlayer.test.tsx`, `QuizRunner.test.tsx`; step 2                                                                                                             |
| Joining details, and who can read them                       | `class-joining.test.ts`; `class-page.test.ts`; `support-classes.test.ts`; `staff-acting.test.ts`; `class-materials-guards.test.ts`; step 9                                                                                    |
| Learners are emailed when a class changes                    | `classes.test.ts` (venue, instructor); `class-joining.test.ts`; `emails.test.ts`; steps 8 and 9                                                                                                                               |
| A block is removed from a published class only with a reason | `class-schedule.test.ts` (no reason; the email; rows moved to "before the class" and still open); `class-certificates.test.ts` (a block removed, then the certificate with the remaining sessions); `emails.test.ts`; step 12 |
| Once a class has ended, its schedule cannot grow or move     | `class-schedule.test.ts` (add and re-date after the end); step 12                                                                                                                                                             |
| A self-paced learner gets the same answers                   | `learning.test.ts`, `money-loop.test.ts` and `schema-guard.test.ts` must pass unedited; `certificates-earnings.test.ts`; learner `lesson.test.tsx`                                                                            |
| A seat opens nothing through the self-paced routes           | `class-entitlement.test.ts` (both directions); `class-learning.test.ts` (a refunded seat); `class-materials-guards.test.ts`                                                                                                   |
| Part 2's money rules are untouched                           | core `attendance.test.ts` (`moneyAttendance` unchanged); Part 2's seat, refund and payout tests must pass with no edit but the shared fixture; step 11                                                                        |

**Local walkthrough.** After Phase 7, against a throwaway Postgres on port
55432 with the fake payments provider and `CLASSES` on, on a fresh demo seed. Each step is the
journey of the same number.

1. As the profile's owner, plan a five-block, in-person class on a
   16-lesson course: three lessons before the class, two on each block, a
   PDF on block 2. See "This class covers 13 of the course's 16 lessons"
   and the note on the "before the class" set. First try to publish with no
   lesson on any block and see the publish problem. Publish.
2. As a learner, see "Covers 13 of 16 lessons" on the course page and on
   the checkout page. Buy a seat. See "before the class" open and each
   block's set as "Opens when this session starts". Finish the three
   lessons. Once block 1 has started, see its set open without checking
   in; then check in, land on the class page, complete one lesson and its
   quiz. See 4 of 13.
3. As the same learner, miss block 2. See its set open after its start,
   download the PDF, and see the certificate line about session 2.
4. Overturn a second learner's flagged check-in. See every set still open
   and the certificate line now naming that session.
5. Let block 5 end. As a learner who checked in to all five and finished
   the 13 lessons, open the class page; see the certificate, its email, the
   five sessions on it and the same on the verify page. As the learner who
   missed block 2, finish the lessons; see 13 of 13 and no certificate.
6. For a learner marked by hand in block 5 who has finished every planned
   lesson, call `POST /dev/class-certificates-run` with a time 7 days and
   one hour after the mark. See the certificate issued. The dev route
   exists only locally. On staging, make the mark, wait its 7 days, then
   start a certificates run by hand or let the schedule run.
7. Cancel a class after block 2. See the learner who checked in to both
   keep "before the class" and both sets, and blocks 3 to 5 closed. See the
   fully refunded learner's class page with nothing open.
8. Change the address of a published in-person class. See one email with
   both addresses and the new address on the class page. See no withdraw
   button appear because of it.
9. Publish a remote class with no link. See the warning in Teach and
   "Joining details have not been provided yet" on the class page. Add a
   link. See the email with no link in it and the link on the class page.
10. Add a lesson to the live course. See "This class covers 13 of the
    course's 17 lessons" and each seat's total unchanged. Delete a planned
    lesson. See it leave the plan, the class cover 12, and one audit entry
    for the class.
11. Move a learner who missed block 1 to a later class. See the line in the
    move dialog, the new class's sets on their class page, a lesson they
    completed still completed, and the sentences in the email.
12. In a class that has ended, with one block that has no attendance:
    see the warning for that block on the class page in Teach. Remove the
    block with no reason (refused); with a reason (allowed).
    See the email with the reason, the block's lessons in "before the
    class" and still open, and the certificate of a learner who attended
    the other blocks issued with four sessions. Then try to add a block and
    to re-date one (both refused). In a class that has not ended, re-date a
    started block that holds lessons (refused).

**Checks on staging, before the certificates schedule goes on.**

- A PDF upload reaches "ready" on S3. This check is made as soon as the
  Phase 0 pull request is on staging, before Phase 6's class files page is
  built, and is step 2 of the rollout. The Phase 0 entry gives the screen
  and what stands in for the check if staging cannot be used.
- A class file's link opens and saves on an iOS and an Android development
  build, under the teacher's title.
- The certificates task is run once by hand with its schedule off, and its
  finished line is read.
- The alarm fires when the schedule is on and no run finishes, and how long
  it takes to email is noted.

**Not verified by this plan.**

- The Teach screens have no rendered tests; steps 1, 8, 9, 11 and 12 are
  their only check. No step covers these Teach behaviours: editing, moving,
  reordering and removing a class file, and the line at 50 files; the
  sentence beside a lesson that cannot move, and the read-only plan page of
  an instructor, of staff and of a cancelled class; the hint under the
  course select of a draft with planned lessons; and the refusal of an
  empty address on the class form. The helper tests of
  `apps/teach/src/lib/class-plan.test.ts` cover the rules behind them, not
  the screens.
- The names of the migration's indexes and constraints are expected, not
  observed.
- No test covers a class file saving from the in-app browser on a phone;
  the staging check on an iOS and an Android build is its only check.
- The download name is set on S3 only. Locally a file downloads under its
  stored name, so the name is checked in the API's tests through the fake
  driver and on staging by hand.
- That the self-paced path gives the same answers is checked by its tests
  passing unedited, not statement by statement.
- The Chinese text is signed off as this plan writes it. Nothing checks
  that the build keeps those sentences unchanged.

---

_Drafted with EGM_
