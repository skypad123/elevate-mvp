# ADR 019 — One settings page per person, with a tab for each role, and one per organisation

**Status:** proposed · 2027-01-01. [ADR 020](020-global-and-role-settings.md) renames the tab You to
Global, gives each tab a menu of its own, gives Student and Teach a name and preferences, and takes
Support out of the tabs: its settings are a page of their own.

## Context

Settings was a menu item in Teach and in Support, and Profile was one in the learner app. Each held
something else: Teach's page was the organisation's, Support's was its staff, and only the learner
app let a person change their own name. One person can be a learner, work in several organisations
and be Support staff, and saw no one place for it.

## Decision

- **A person's name is the way to their settings, in every portal.** The block at the foot of the
  menu (`AccountFooter` in Teach and Support, `SideNav` in the learner app) is a link with the word
  Settings and its sign under the name. No menu item leads there. It had an outline and a ground of
  its own at first; they drew more attention than a name needs, and the word is enough. On a phone
  the portals' menu is a drawer with the same foot; in the learner app the menu is the tabs, so the learner's picture
  at the top right (`SiteHeader`) is the link. In Teach the block is the person, not the
  organisation: the switcher above it is that.
- **On a course site and in Teach the page is the same, and its tabs are Global and the person's
  roles:** the role of the portal they are in, then the other one. That is Global, Student, Teach on a
  course site, and Global, Teach, Student in Teach (`accountTabs` in `packages/core`). Teach
  always has all three, since anyone there can take a course and may set how they appear as a student
  first. A course site shows Teach only to someone who teaches. `?tab=` names the tab, and one that is
  not there opens Global.
- **Support's page stands alone.** It has no tabs and names no other role, and no other portal names
  Support. What a person sets there holds only there (ADR 020).
- **Each portal shows it, because each has its own sign-in.** A session is for one audience, and a
  learner's is for one course site (ADR 016), so there is no address that serves all. What a portal
  holds itself is on a page of its own, as the next point says.
- **The page is about the person and nothing else.** An organisation's settings (details, picture and
  logo, course site, plan, payments, and leaving it) are a page of their own in Teach, opened by Settings in
  the menu. They were under the person's Teach tab at first, where it was not plain whose they were.
  Support has the same split: Settings in its menu is Support's own, which is the staff list, and the
  person's are behind their name. In both, the word under the name is Your settings, to tell the two
  apart.
- **Tabs give no access.** Support's staff list is still served only to staff, and an organisation's
  settings only to its people. The page names no organisation and no course site, so a course site
  still says nothing about others.

## Consequences

- The organisation's settings are at `/p/:profileId/settings`, and emails link to
  `?section=payments` and `?section=plan` there. The person's are at `/p/:profileId/account`, or at `/account` with no
  open organisation. In Support they are at `/settings` and `/account`.
- A new setting of a role goes on that role's tab.
- The learner app shows the person's picture but has no way to upload one; Teach and Support do.
