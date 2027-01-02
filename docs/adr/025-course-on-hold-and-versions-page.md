# ADR 025 — A course can be on hold, and its page in Teach is its versions

**Status:** proposed · 2027-01-02

Amends [ADR 021](021-course-states.md) (an unpublished course was a draft again) and
[ADR 023](023-course-versions.md) (the builder was the course's page, with its versions on a tab).

## Context

"Off sale" was a draft with a publication date. That one word covered a course nobody had seen and one
with 34 learners, and the only way back on sale was to publish it. In Teach a course opened
straight into its builder, so a live course showed fields that could not be typed in, and the versions
were on the last tab.

## Decision

- **A fifth state, `on_hold`:** published, and taking no new learners for now. `draft` now means never
  published, and nothing else. The moves are hold (live to on hold), resume (on hold to live), archive
  (draft, live or on hold to archived) and restore (archived to on hold, or to draft when it was never
  published). `CoursesService` makes them, each needs `course.publish` and each is in the audit log.
- **A course on hold is off its course site**, as one off sale was: not listed, 404 for a visitor, not
  sold, and still open to its learners. Scheduled classes go ahead, and
  since [ADR 027](027-standalone-classes.md) they go on selling.
- **On hold is for a pause, archived is for a course no longer offered.** To learners they are the same.
  To the organisation an archived course is out of its list and cannot be edited, and its preview
  clip is deleted.
- **Holding has nothing to do with drafts.** It opens none and touches none. A draft is edited and
  published while the course is on hold, and **publishing does not end the hold**. A v2 published
  over a v1 on hold starts on hold, and sends no "is live" email.
- **Reopening needs the checklist** to pass for what is published (422 `not_ready`), since a payout
  account may have closed in between. It makes no new version.
- **A course opens on its versions.** `/courses/:id` has the drafts, what learners have, and the history.
  `/courses/:id/draft` is the builder, with Curriculum, Map, Details and Publish, and is only for a
  draft. `/courses/:id/inside` shows a published version to read. Every major version leads to the one
  page, of the version that is published and not replaced.
- **"New draft" is one button** that asks which: an update (v1.3) or a new edition (v2.0).
- **A publication keeps what it changed**, in `course_releases.changes`: the titles of what was added and
  changed, which details, and the price from and to. Publishing works it out, so the history says
  something when nobody writes a note. It holds none of the content, and learners do not see it.

## Consequences

- The migration turns every published `draft` into `on_hold`. It makes the `course_status` type again,
  because Postgres cannot use a new value in the transaction that adds it.
- One index, `courses_one_current_per_group`, allows each course one version that is published and not
  replaced, whether it is live, on hold or archived.
- The API has `/hold` and `/resume` where it had `/unpublish`.
- Versions published before this have no list of changes, and show their note alone.
- A visitor who follows a link to a course on hold gets "not found", not "back soon". Keeping the page up
  with enrolment closed was considered, and can be added without another state.
- A published version cannot be put back. The history is a record, not a way to return.
