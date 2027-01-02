# ADR 028 — A class template is a class planned once, and a class made from it is a copy

**Status:** proposed · 2027-01-02

Builds on [ADR 027](027-standalone-classes.md).

## Context

An organisation runs the same class again and again. Each time it had to type the sessions, put the
lessons and files into each and set the price, though only the dates were new.

## Decision

- **A template is a record of its own** (`class_templates`) and not a class with a flag. It has no dates, no state
  and no seats, so nothing that reads classes, for sale, attendance, money or the course site, can meet
  one by mistake. It holds what a class holds besides: the details, the sessions with their names and lengths, the
  linked courses, the lessons and files of each session and of "before the class", and, if wanted, who
  usually teaches it and where.
- **Using one copies it.** `POST /classes` takes `templateId`, and a `templateSessionId` on each session. The class is
  an ordinary draft. In the same transaction it is given the lessons and files of the sessions it
  keeps, as long as it is linked to the lesson's course. The form sends the rest, so each detail can be
  changed for that class alone. Dates are never filled in (ADR 027).
- **Nothing flows back or on.** Changing or deleting a template changes no class made from it.
  `classes.template_id` only says where a class came from, and is emptied when the template goes.
- **A class can be saved as a template** (`POST /classes/:id/template`), one that has ended too. Dates, the joining
  link, bookings and attendance are left out. The class is only read.
- **Files are shared, not copied.** A PDF or picture counts once towards the plan's storage, and is in
  use for as long as a class or a template has it.
- **A template follows its courses.** When a course's next major version is published, every template linked to
  it moves to that version in the same transaction, because no new class can be linked to the one
  before. `lessons.origin_id` says which lesson each was copied from. A lesson that the new version
  left out is taken off and named on the template (`missing_lessons`) until someone has seen it.
  A class stays on the version it was made with.
- **Everyone who sets classes up** (`class.manage`) sees and changes templates. A standard member does not, and learners
  never do.

## Consequences

- A course that a template is linked to cannot be deleted as a draft (409 `has_class_templates`). An archived course
  stays on the template, and a class that is started from it leaves that course out.
- A major version that was started before this decision has no `origin_id` on its lessons, so a template would
  lose all of them when it is published, and say so.
- A template's page saves each change as it is made. There is no lock: of two people who change the
  same session at once, the later one wins.
