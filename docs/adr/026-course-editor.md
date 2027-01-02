# ADR 026 — The course editor: one wide page, files that arrive by themselves, and no Save buttons

**Status:** proposed · 2027-01-02

Builds on [ADR 022](022-course-edit-lock.md) (one tab edits a draft, and keeps what is not saved) and
[ADR 025](025-course-on-hold-and-versions-page.md) (the builder opens with a draft).

## Context

The builder had three columns, of which the widest was empty until an item was picked. A new course opened
on three empty boxes. A video was put on the course only when it had been processed, by the uploader of
the item it was chosen in, so leaving that item in the meantime lost the video without a word. "Fix"
on the Publish tab opened the first lesson, whichever one had the problem. Titles saved by themselves
and quizzes, details and the preview had Save buttons, under a line that said that everything saves by
itself.

## Decision

- **Two parts:** every lesson with its items on the left, and one wide page for a lesson or an item. A
  phone has room for one, so it shows the list, then the lesson, then the item.
- **The place is the page's address** (`?tab=&lesson=&item=&at=`), by `stableId`. It survives a reload
  and the other tabs. `at` is a question, a field of the details or a lesson on the map, so every
  problem on the Publish tab leads to the exact spot (`toFinish` in `lib/to-finish.ts`).
- **Files belong to the builder and not to the item** (`Uploads`), two at a time. A file is put on the
  course **as soon as it has arrived**, before it is processed: what happens to the page after that
  cannot lose it, and the checklist refuses to publish while it is being processed. Done editing waits
  for the files that are on their way, and leaving the page asks first.
- **Everything saves by itself.** The one exception in the builder is the note for a publication, which
  is part of pressing Publish.
- **A delete waits eight seconds** before it is sent, and can be undone until then. It is a change of the
  session like any other, but a `patient` one: the save of every minute leaves it alone, and finishing,
  or opening Publish, sends it. Nothing in the API can bring a row back, so nothing is sent early.
- **An item can go to another lesson** (`PUT /artefacts/:id/lesson`), a published one too: it keeps its row,
  so learners keep their progress on it. It counts as a change of order. A new lesson that holds
  a published item cannot be deleted (409 `needs_major_version`), since the item would go with it.
- **The order of lessons is one of three answers:** any order, one after another, or paths of their own. The
  answer is read from the prerequisites (`pathMode`) and not stored. While it is "one after another", the
  page sets the prerequisites again when a lesson is added, moved or deleted. They are all
  set in one request (`PUT /courses/:id/prerequisites`), which refuses a loop as a whole.
- **A new quiz question has no right answer** until one is picked. It used to be the first one, which was easy
  to publish by mistake.
- **The preview is a likeness**, drawn by Teach from the draft and in the learner app's colours. It is the one
  place in a portal that is green. The learner app itself only knows published courses, and a way to
  open a draft in it would be a way in for anyone who has the link.

## Consequences

- No migration.
- An item whose video has been replaced shows no length until the new one is known.
- A file that fails to be processed takes the place of the one before it in the draft. Learners keep the
  published one.
- Someone who works offline sees a deleted item again when the delete cannot be sent.
- `apps/teach` uses `@mux/upchunk` itself, in the version that Mux's uploader already brings.
