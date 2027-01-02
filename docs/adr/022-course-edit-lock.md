# ADR 022 — One browser tab edits a course's draft at a time

**Status:** proposed · 2027-01-02

Adds to [ADR 021](021-course-states.md). The first part of
[Course Versions](../designs/course-versions.md).

## Context

An organisation's owner, managers and writers share one draft of a course. Two people who edited it at
the same time overwrote each other's work without either of them being told.

## Decision

- **A lock covers the whole draft** and belongs to one browser tab. Opening a draft shows it to read.
  "Start editing" takes the lock, and the page of everyone else says who is editing and when they last
  saved, and follows the draft every 10 seconds.
- **The server enforces it.** Taking the lock answers a new random token, which the tab keeps in memory
  only and sends as `X-Elevate-Draft-Lock`. `CoursesService.editing` checks it on the locked course row,
  and answers 409 `draft_locked` with the holder's name. A late save from someone who was taken over
  can therefore never land.
- **Saving.** Titles and texts save as they are typed, as before. Quizzes and the details save every minute
  while they have changes. Everything saves on moving to another item or tab, on "Done editing" and on
  signing out.
- **Nothing typed is forgotten before it is saved.** What is not saved yet belongs to the editing
  session and not to the field, so opening an item again shows it. "Done editing" and publishing name
  what did not save and go no further, and the browser asks before it closes the page on it.
- **Unfinished work saves.** A draft holds a quiz with missing questions or answers, and the publish
  checklist refuses it instead (`incomplete_quiz`).
- **Giving it up.** The page renews the lock every minute. A lock that was not renewed for 3 minutes is
  free for anyone, which is decided on reading it, so there is no job. Until someone takes it, its
  holder can go on. After 10 minutes without a change or a running upload, the page saves and gives the
  lock up. The times are in `DRAFT_LOCK` in `packages/core`.
- **Taking over** from someone needs `course.publish`, so an owner or a manager can and a writer or
  Elevate's staff cannot. It costs the other person what they had not saved, and their page keeps
  that on screen to copy. It is in the audit log as `course.lock_taken_over`. Anyone can move their own
  lock to another of their tabs. The request names the person the page showed, so a page that is behind
  cannot take the lock from someone it never mentioned.
- **Publishing, archiving and deleting** a course are refused while someone else holds its lock, and end
  the holder's own.

## Consequences

- Two people cannot work on different lessons of one draft at once. A lock for each lesson was
  considered and left out as harder to understand.
- A page that was open during the deploy has no token. Its edits are refused until it is reloaded.
- Staff who act in Teach take the lock like anyone else and are shown as "Elevate Support".
- The API tests take a lock for each edit by themselves (`test/helpers/test-app.ts`); a test about the
  lock passes its own.
