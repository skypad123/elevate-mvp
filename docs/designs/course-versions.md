# Course Versions

- **Status:** Built. The edit lock is [ADR 022](../adr/022-course-edit-lock.md), and versions are
  [ADR 023](../adr/023-course-versions.md). [ADR 025](../adr/025-course-on-hold-and-versions-page.md) came
  after: it replaces "In Teach" below and everything here about unpublishing, which is now putting a
  course on hold.
- **Date:** 2027-01-02
- **Builds on:** [ADR 021](../adr/021-course-states.md) (PR #60), and changes two of its decisions.

## Why

ADR 021 gives a course one published version and one draft. Two things are missing:

- A small fix takes the course off sale until it is published again.
- A rewrite lands on the learners who are halfway through, and deletes their progress in every lesson
  that the rewrite drops.

## What was decided

Decided with the product owner:

1. A **major version** is for large changes and is a full copy of the course.
2. A **minor version** is for small changes and patches, and updates its major version in place.
3. Nothing published can be reverted.
4. **Learners on v1 stay on v1** when v2 comes out.
5. There is **one draft per major version**. A published major version has at most one open minor
   draft, and a course has at most one unpublished major version, so a fix to v1 can be made while v2
   is being written.
6. **One person edits a draft at a time.** A lock covers the whole draft. Changes save every minute while
   someone edits, and an owner or manager can take the lock over, at the cost of unsaved changes.

Everything marked **(call)** below is a proposal made while writing this, open to correction.

### Not included

- History, comparison or restore of a published version.
- Moving a learner from one major version to another.
- Carrying changes from one major version to another.
- Telling learners about a new version.

## How it behaves

|                                             | Minor (v1.0 to v1.1)                   | Major (v1.x to v2.0)                             |
| ------------------------------------------- | -------------------------------------- | ------------------------------------------------ |
| Starts as                                   | A draft copy of v1                     | A new course record, copied from v1 as published |
| While it is edited                          | v1 stays on sale **(call)**            | v1 stays on sale **(call)**                      |
| On publishing                               | The draft is applied to v1's rows      | v2 goes on sale and v1 is replaced               |
| Learners on v1                              | Get the change and keep their progress | Stay on v1                                       |
| New learners                                | Get the latest v1                      | Get v2                                           |
| May remove a published lesson, item or quiz | No                                     | Yes                                              |

The first publication is v1.0. There is no third number: a patch is a minor version.

### Minor versions

- "Edit" on a live course opens the draft copy. Learners and visitors keep seeing the published rows.
- Publishing asks for an optional note and shows what will change: lessons and items added or edited,
  and any change to the details or price. It says that publishing cannot be undone.
- Deleting a published lesson, item or quiz from the draft is refused with 409
  `needs_major_version`, and Teach offers to start a major version. Something added in the same
  draft can be deleted. The rule holds even when nobody has enrolled **(call)**: it is simpler, and it
  cannot race with an enrolment. Publishing checks it again.
- A draft that has not been published can be discarded **(call)**. Off sale, a fresh copy of what was
  published takes its place. This reverts nothing published.
- v1 can still get minor versions after v2 is out **(call)**, because people are still learning on it.

### Major versions

- "New major version" copies the lessons, items, quizzes, prerequisites, details and price of the
  published course. Files are shared, not copied, so plan storage does not double. Classes and class
  plans are not copied.
- A course has at most one unpublished major version. It can be deleted like any other draft.
- A minor change published on v1 after the copy was made is not in v2. Teach says so on the v2 draft.
- Publishing v2 needs the readiness checklist, like any course. In one transaction v2 becomes `live`,
  takes over the public address, and v1 becomes `replaced`.
- `replaced` is a fourth state: not for sale, still there for its learners, open to minor versions,
  and never put back on sale.
- If v1 is archived, it must be restored before v2 can be published.

### Working together: the edit lock

Members share one draft, and one of them edits it at a time. Each draft has its own lock, so one
person can fix v1 while another writes v2.

- **Start.** Opening a draft shows it read-only. "Start editing" takes the lock if it is free. Everyone
  else can read, and sees who is editing and when the draft was last saved.
- **Save.** Titles and texts save as they are typed. Quizzes and details save every minute while there
  are changes. Everything saves on moving to another lesson or tab, on
  "Save" and on "Done editing". Saving changes the draft only, never what learners have.
- **Release.** "Done editing" saves and releases. A closed or disconnected browser loses the lock after
  3 minutes **(call)**. After 10 minutes with no change, the page saves and releases **(call)**.
- **Take over.** An owner or a manager can take the lock from anyone, a manager from the owner
  included **(call)**, after a warning that names the person and the time of their last save. Writers
  and Elevate staff wait. Each takeover is in the audit log.
- **The person who lost it** sees who took over. Their page becomes read-only and keeps the unsaved
  text on screen to copy **(call)**.
- **The lock belongs to one browser tab.** The same person can move it to another of their tabs, whatever
  their role.
- **Publishing, discarding, unpublishing, archiving and deleting** are refused while someone else holds
  the lock. An owner or manager takes over first.

### Classes

- A class stays on the major version it was made for, with its lessons, seats and certificates.
- When v2 is published, a class linked to v1 goes on selling. A class sells on its own terms and not
  on those of a course ([ADR 027](../adr/027-standalone-classes.md)).
- New classes are linked to the live version, and class templates move to it
  ([ADR 028](../adr/028-class-templates.md)).

### What learners see

- There is one public address per course. A visitor gets the live version. A learner with an active
  self-paced enrolment gets the version they have, with the live version's classes.
- A learner who has one major version cannot buy another self-paced **(call)**; checkout answers the
  existing `already_enrolled`. This avoids paying twice by accident and can be relaxed later.
- The public number of enrolled learners counts every major version, so v2 does not start from zero.
- A promo code for a course works for all its major versions.

### In Teach

```
Complete Watercolour                          [Edit]  [New major version]
 v2.0  Draft      copied from v1.2
 v1.2  Live       34 enrolled · draft of v1.3 in progress
        1.2  2 Jan   "New quiz in lesson 4"
        1.1  12 Dec  "Fixed audio"
        1.0  1 Dec   First published
```

- The course list shows one card per course. The builder has a version switcher and the log above.
- Earnings keep one line per major version, labelled v1 and v2 **(call)**.
- Unpublish stays, and now only means "take this course off sale". It keeps an open draft.

| Action                                                | Capability         |
| ----------------------------------------------------- | ------------------ |
| Open and edit a minor draft                           | `course.editDraft` |
| Start a major version, publish, discard a minor draft | `course.publish`   |
| Take the edit lock when it is free                    | `course.editDraft` |
| Take the edit lock from someone else                  | `course.publish`   |

## Approaches considered

1. **A linked course record for each major version (chosen).** Enrolments, payments, classes, progress
   and certificates already point at a course ID, and ADR 021 already keeps learners' access
   independent of the course being live. v1 therefore keeps working untouched. The cost is that
   public address, counts, promo codes and lists must treat the linked records as one course.
2. **One course record with a version number on every lesson.** Looks tidier, but every learner, class
   and certificate read would have to filter by version, and one missed filter mixes two versions.
3. **For working together: a lock for each lesson, or a check for conflicts on saving.** Both let two
   people edit one draft at once. The whole-draft lock was chosen as the simplest to understand.
4. **A stored snapshot of every published version.** Needed for history and restore, which were ruled
   out.

## How it is built

### Data

- `courses`: `version_group_id` (uuid, not null, default `gen_random_uuid()`), `major` (default 1) and
  `minor` (default 0). The default gives each existing course its own group. Unique on
  `(version_group_id, major)`, with partial unique indexes for one `live` course and one course with
  no `published_at` per group.
- `course_status` gains `replaced`.
- `course_releases`: `course_id`, `major`, `minor`, `note`, `published_by`, `published_at`. One row for
  each publication. This is a log, not a copy of content. The migration writes a 1.0 row for each
  course that has a `published_at`.
- `quiz_attempts` gains the quiz definition as it was when the attempt started. Grading and review use
  it, so a minor version cannot change the questions under a learner who is answering them. Attempts
  from before this have none and use the current quiz.

- `course_draft_locks`: `course_id` (primary key, since each major version is its own course record and
  has one draft), `user_id`, `token`, `acquired_at`, `renewed_at`, `last_saved_at`.

### API

- **The server enforces the lock.** Taking it returns a new random `token`, which every edit sends.
  `CoursesService.editing` already locks the course's row; it checks the token there and answers 409
  `draft_locked` when it is not the current one. A late save from someone who was taken over can
  therefore never land. Taking, renewing and releasing lock the same row first.
- The page renews the lock every minute, with or without a change to save. A lock not renewed for 3
  minutes counts as free, which is decided on reading, so no job is needed.
- Autosave accepts unfinished work: the draft stores an incomplete quiz, and the publish checklist
  refuses it instead.

- `CoursesService.editing` stops refusing a live course and edits its open draft copy; a `replaced`
  course works the same way. Without an open copy it answers 409. An archived course is still
  refused.
- `loadCourseView` and `listSummaries` currently take "live" to mean "has no draft copy". Both need to
  look for a copy in every state, and Teach needs to ask for either the published or the draft view.
- `publish` raises `minor`, writes the `course_releases` row and, for a major version, replaces the
  old one. It locks the group's courses in `major` order. A `replaced` course stays `replaced`.
- `unpublish` must stop calling `openDraft` when a copy is open, because that throws the copy away.
- The full copy sits beside `openDraft` in `course-drafts.service.ts` and shares its ID mapping.
- The address moves by renaming v1's slug first (`<slug>-v1`), then giving v2 the old one. The
  catalog finds a course by address, then picks the version from its group.
- Links in old emails and on certificates must lead to the live version, not to `<slug>-v1`, which
  a visitor cannot open.
- v2 does not copy `preview_key` or the preview source columns, or two courses would own one clip.
  Publishing v2 makes its clip and deletes v1's.
- New routes under `/teach/profiles/:profileId/courses/:id`: `POST draft`, `DELETE draft`,
  `POST major-version`, and `POST`, `PUT` and `DELETE lock` (take, renew, release). Each needs a row in `role-routes.test.ts`.

### Tests that matter most

- Publishing v2 leaves a v1 learner's lessons, progress, quiz attempts, class seat and certificate
  exactly as they were.
- A live course with an open draft shows and sells only its published rows and price.
- A minor version cannot remove a published lesson, item or quiz, in the builder or on publishing.
- An attempt started before a minor version is graded on the questions it started with.
- After a takeover, the previous holder's save is refused and the new holder's work is untouched.
- Two people taking a free lock at once: one gets it. An expired lock can be taken by a writer.
- Two people publishing v2 at once leave one live version.
- A learner already at Stripe's page for v1 when v2 is published gets v1.

### Order of work

Two pull requests, both on top of PR #60, since they build on its draft copy:

1. The edit lock and unfinished quizzes, with ADR 022.
2. Versions, with ADR 023, which amends ADR 021: a live course may have a draft beside it, and there is
   a fourth state.

`AGENTS.md` and `docs/spec.md` change with each.
