# ADR 027 — A class stands on its own, and is linked to no course, one or several

**Status:** proposed · 2027-01-02

Changes [ADR 012](012-class-records-and-attendance.md), [ADR 013](013-class-sales-and-held-payouts.md) and
[ADR 014](014-class-materials-and-certificates.md), which made a class a run of one course. Settles
what [ADR 021](021-course-states.md), [ADR 023](023-course-versions.md) and
[ADR 025](025-course-on-hold-and-versions-page.md) left to the class of a course.

## Context

A class took its name, price, page, sale and certificate from its course. A teacher who only teaches
in a room had to write a course first. A class that used two courses could have the lessons of one.
And a class lost its sale when its course went on hold, though nobody had touched the class.

## Decision

- **A class has all that it needs.** Its name, description, category, picture, price and seats are its own. It
  has a page of its own on the course site (`/classes/:id`), and its organisation's classes are a list there.
- **Courses are links** (`class_courses`): none, one or several, each to one major version, and never two
  versions of one course. A link does two things. The lessons of the course can go into the class's sessions,
  and the class shows on the course's page. A course that is on hold, archived or replaced changes
  nothing for a class that is linked to it already; only a published course on sale or on hold can be
  linked anew. A course cannot be unlinked while a seat is held and the class uses its lessons.
- **Sales do not ask about a course or about material.** A class is on sale when it is published, is not
  on hold, has not started and ends within 75 days, and its organisation can be paid. The rule that a class needs
  a lesson in a session is gone, so `planMeetsMinimum` is too. Publishing asks for a price, sessions that all have
  a date and have not ended, an instructor who is in the organisation, and an address when it is in person.
- **On hold** is a class's own pause (`on_hold_at`): no new bookings, and nothing changes for those who have a seat.
- **A session is planned first and dated after.** It has a name and a length, and a draft can hold it with no date.
  Nothing fills in the dates: each session gets its own date and time, and only its end follows from its
  length. Saving puts the sessions in the order of their dates; those with none keep their places.
- **A certificate is the class's.** It names the class and its sessions, and is earned by attending each
  session and finishing the lessons that are planned, when there are any.
- **A course's promo code does not work on a class.** It was made for the price of the course.
- Teach says "session" for what the code, the database and the routes call a block. Both mean the same.

## Consequences

- The migration gives each class the name, description, category, picture and price that it took from its course,
  links it to that course, and leaves every seat, payment and certificate as it is.
- A seat's enrollment and payment have no course. What looks for a class's organisation goes through the
  class, not through a course: a filter on `course` drops every seat.
- Publishing a major version or putting a course on hold no longer stops the sale of a class.
- A class with no lessons has nothing to open before it starts but its files.
