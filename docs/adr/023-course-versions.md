# ADR 023 — A published course changes by versions: small ones in place, large ones as a copy

**Status:** proposed · 2027-01-02

Amends [ADR 021](021-course-states.md): a live course can have a draft beside it, and there is a fourth
state. The second part of [Course Versions](../designs/course-versions.md), on top of the lock of
[ADR 022](022-course-edit-lock.md).

> **Since [ADR 025](025-course-on-hold-and-versions-page.md):** a published course off sale is `on_hold`, a
> course opens on its versions with one "New draft" button, and `course_releases` keeps what changed.

## Context

A published course could be changed only by taking it off sale. And whatever changed reached everyone
who was halfway through it, with their progress deleted in each lesson that was taken out.

## Decision

- **A version has two numbers.** The first publication is v1.0. A minor version (v1.1) updates the course in
  place. A major version (v2.0) is a full copy of it. Nothing published can be taken back.
- **A minor version is written beside the published course.** "Edit" opens the draft copy that ADR 021
  already had, and the course stays on sale. Publishing applies it to the published rows, whose IDs
  stay, so its learners keep their progress.
- **A minor version takes nothing away.** A published lesson, item or quiz cannot be deleted in it: the API
  answers 409 `needs_major_version`, in the builder and again on publishing. Its text, file or
  questions can change.
- **Each major version is a course record of its own**, with the same `version_group_id`. Enrolments,
  payments, classes, progress and certificates already point at a course record, so those of v1 stay as
  they are without a word about versions in them. v2 has new lessons and items, and the same files.
- **Publishing v2 replaces v1, in one transaction** that locks every version in order of its number. v2
  takes over the address and the sale. v1 is `replaced`: there for its learners, open to minor
  versions, and never on sale, archived or given a new class again. Unique indexes allow one `live` and
  one unpublished version for each course.
- **An address opens the version a learner has**, and the one on sale for everyone else, whichever version
  the link named. So old links and certificates lead somewhere.
- **A learner buys a course once**, whichever version. Someone who was at Stripe's page for v1 when v2 came
  out gets v1. If they start again for v2, the payment page for v1 is closed first,
  and if Stripe does not confirm that, they are asked to try again.
- **The number of learners and a promo code are the course's**, and cover all its versions. Earnings keep one
  line for each version.
- **An attempt keeps the quiz it was given** (`quiz_attempts.quiz_json`), and is graded on it, so a new minor
  version does not change the questions under someone who is answering them.
- **Each publication is a row in `course_releases`**, with who published it and an optional note. Learners
  do not see it. It holds none of the content.

## Consequences

- A lookup by course ID means one major version. What belongs to the whole course goes through
  `course-versions.ts`.
- When v2 is published, a class linked to v1 stays on v1 and goes on selling
  ([ADR 027](027-standalone-classes.md)). A class template moves to v2
  ([ADR 028](028-class-templates.md)).
- A change published on v1 after v2 was copied is not in v2. Teach says so and carries nothing over.
- A published version cannot be deleted once the course has another one.
- A learner cannot move from v1 to v2, and cannot buy v2 while they have v1.
- Taking a course off sale and putting it back unchanged makes no new version.
- Drafts that were open when this was deployed and had already deleted something published can only be
  discarded or put right. There is no production yet.
- An attempt from before this has no copy of its quiz and uses the current one.
- Support lists each major version by itself.
