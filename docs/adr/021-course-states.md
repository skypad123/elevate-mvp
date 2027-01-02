# ADR 021 — A course is a draft, live or archived, and only a draft is edited

**Status:** proposed · 2027-01-02

Amends [ADR 006](006-teacher-profiles.md) (a writer's edits to a live course),
[ADR 011](011-course-preview-clips.md) (when a clip is made and deleted),
[ADR 014](014-class-materials-and-certificates.md) (a deleted lesson) and
[ADR 017](017-open-teaching.md) (nothing took a live course down).

> **Since [ADR 023](023-course-versions.md):** a live course is changed from a draft beside it and stays on
> sale, a published lesson or item is never deleted, and there is a fourth state, `replaced`.
>
> **Since [ADR 025](025-course-on-hold-and-versions-page.md):** a published course that takes no new learners
> is `on_hold`, not a draft, and an archived one is restored to on hold.

## Context

An owner's edit to a live course reached its learners as it was typed, half-finished lessons
included. A writer's edit was held for approval, with a page of its own to compare the two versions.
And once a course was live, its teacher could not take it off the course site.

## Decision

- **Three states: `draft`, `live`, `archived`.** An unpublished course is a draft again, not a fourth
  state; `published_at` stays set, which is how the two kinds of draft are told apart. The moves are
  publish (draft to live), unpublish (live to draft), archive (live or draft to archived) and restore
  (archived to draft, never straight back on sale). `CoursesService` makes them, each needs
  `course.publish` and each is in the audit log.
- **Only a draft is edited**, by anyone: lessons, items, quizzes, prerequisites, details, preview and
  price. Otherwise the API answers 409 `course_live` or `course_archived`. Held edits, their
  approval, their emails and their page are gone: a writer edits a draft as the owner does, and the
  owner or a manager publishes it.
- **Enrolled learners keep the version published last.** Unpublishing copies the course into draft
  rows (`course-drafts.service.ts`), and the teacher edits the copy; the published rows do not change.
  Publishing writes the copy over them in one transaction. Rows keep their IDs, so progress,
  attempts and certificates stay. A lesson or item deleted from the copy is deleted for learners, with
  the progress in it, when the course is published, and not before.
- **Details and price wait too.** A copy's title, description, picture, preview and price are in
  `course_change_sets.details` until it is published, because the published ones are still shown to
  the learners who have the course.
- **A course that is not live is not for sale.** It is off the site's list, categories and search, and
  its page and checkout answer 404, except that the page still opens for its enrolled learners. Someone
  who is already at Stripe's page can finish paying and gets the course, at the price they were shown.
- **Scheduled classes go ahead.** Everyone with a seat keeps the class, with lessons from the published
  version. Since [ADR 027](027-standalone-classes.md) a class is sold and published whatever the
  state of a course it is linked to. Cancelling a class is still its own decision, with its refunds.
- **The clip goes when a course is archived** and stays while it is unpublished, so that unpublishing
  to fix a word does not use up one of the video's clips.
- **The "is live" email and the analytics event are for the first publication.** The first publication
  date and the address stay as they were.

## Consequences

- The migration throws away edits that were waiting for approval. There is no production yet, so
  only staging and development can have any.
- A small correction means that nobody can enrol until the course is published again.
- An archived course cannot be deleted while anyone is enrolled, as before.
- Files that only one of the two versions uses both count as used, and both count towards the plan's
  storage.
- Elevate staff acting in Teach fix drafts only, and cannot unpublish a course. Support still cannot
  take a course down; `CoursesService.unpublish` is what such a step would use.
- `course_change_sets` keeps the columns that approval used. Nothing reads them; they are there so that
  the version before this one can run during a deploy, and a later migration can drop them.
