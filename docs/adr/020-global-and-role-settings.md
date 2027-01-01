# ADR 020 — Global settings, and a role's own

**Status:** proposed · 2027-01-01

Amends [ADR 010](010-locale-resolution-and-email-language.md) (the language rule) and
[ADR 019](019-settings-by-role.md) (the settings page).

## Context

A person had one name and one set of preferences. Someone who teaches under one name and studies
under another could not say so, and a certificate printed whatever name they taught with. The theme
was kept on each device and for each portal apart, so there was nothing that a role could follow.

## Decision

- **Global holds for Student and Teach, and each may have its own.** The settings are the
  display name and the preferences (theme and language). Each one on its own either follows Global or
  has a value. Following is stored as nothing (null, or an absent key), so a later change to Global
  reaches the role. "System" and "Follow device" are values, and not the same as following Global.
- **Support stands alone.** Its staff have a name, a picture and preferences there that follow nothing
  and that nothing follows. Where no name is set, the person's email address shows, never another name.
  Someone who is made staff starts with a copy of the name and picture they have; so did everyone who
  was staff when this came in. Only a session in Support changes them (`PATCH /me` answers 403 to any
  other).
- **They are on the account.** `users.name` is the global name; `users.student_name` and
  `users.teaching_name` are the roles' own. `users.preferences` is JSON that holds only what was set:
  `{ theme, student: { theme, locale }, teaching: { theme, locale }, support: { theme, locale } }`.
  Support's name and picture are `users.support_name` and `users.support_avatar_url`. The global language stays in
  `users.locale` and `locale_chosen`, which every email reads and which also hold a guess. A new
  preference needs no migration. `settingsOf` (`apps/api/src/lib/account-settings.ts`) is the one
  reader, and `AccountService.update` the one writer: it locks the row, because roles share the value.
- **Each name is used where its role is.** The student name (`studentName`) is on certificates, class
  lists, attendance and disputes. The teaching name (`teachingName`) is the instructor's, and what an
  organisation's team, its invitations and its history show. Support's People shows staff as they are in
  Support and everyone else by the global name, and finds a person by any of the four.
- **Each portal shows its own settings:** Student's in the learner app, Teach's in Teach and Support's
  in Support (`settingScopeOf`). A learner's emails are in their language as a student, else the global one
  (`learnerLocale`).
- **A device repeats the account.** It stores what is on screen, so the next page is right before the
  account is known, with `unsent`: the preferences chosen there that the account does not have yet,
  such as a language picked on the sign-in page. Once signed in, those are sent, and everything else
  follows the account. What a device stored before this counts as unsent, so nobody's look is lost.
- **A choice made outside the settings page goes where the value in force comes from**
  (`changeInForce`): to the role when it has its own, else to Global, and in Support to Support. This replaces "a language chosen
  on this device beats the account's" in ADR 010; the account always wins over what a device repeats.
- **A link's `?lang` is never a choice.** Teach and Support keep it under `elevate.preferences.lang`,
  as the guess it is, and drop it when someone chooses a language.
- **Each tab, and Support's page, has a menu down its side** (`SectionNav`), with one kind of setting open at a time and
  `&section=` in the address. Where there is no room beside the page, the same entries stand in one
  line above it. An organisation's own settings are under its name in the menu of Teach.

## Consequences

- The preferences of someone signed in follow them to another device. Those of a visitor do not.
- After signing out, the sign-in page keeps the look and language that were on screen.
- Two devices that held different themes before this agree on the one that was opened last, until the
  person gives a role its own.
- Changing the student name reprints a certificate the next time the learner opens it, as a change of
  name always has.
