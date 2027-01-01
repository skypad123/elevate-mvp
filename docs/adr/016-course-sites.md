# ADR 016 — Each teaching profile has its own course site

**Status:** proposed · 2026-12-31

> **Since [ADR 017](017-open-teaching.md):** a profile and its address open when the form is sent. Support can still change the address.

## Context

The learner app was one marketplace: one address, one catalog with every teacher's courses, one My
Learning. Teachers want a place of their own to send students to, and Elevate is to be the system
behind it rather than a site that students browse. Courses, payments and course media already
belonged to a teaching profile ([ADR 006](006-teacher-profiles.md)); nothing gave a profile an
address.

## Decision

- **There is no shared student site.** Every approved profile has a course site at
  `<address>.<learner domain>`: `fern-tan.staging.elevatelearn.app` on staging. It is the same
  learner app and the same build for every profile. An address with no approved profile behind it,
  the learner domain itself included, shows one plain "no course site here" page.
- **The address is `profiles.site_slug`.** 3 to 40 lower-case letters, numbers and single hyphens,
  unique, never one of `RESERVED_SITE_SLUGS`. The database refuses an approved profile without
  one. A teacher may ask for an address when applying; Support settles it when approving. After
  that only Support changes it (`PATCH /support/profiles/:id/site-address`, audited), because the
  old address stops working at once and nothing redirects from it.
- **The app says which site it is; the API decides what that site may see.** The learner app sends
  `X-Elevate-Site: <address>` with every request. The API looks the address up among approved
  profiles, and the catalog, My Learning, enrolling and checkout answer only for that profile.
  Something of another profile answers 404, like something that does not exist. A learner route
  with no valid site answers 404 `site_not_found`: a missing header never means "everything".
- **A learner session belongs to one site.** Sign-in links and learner sessions carry the profile's
  id. A session used on another site is no session there. The person is still one row in `users`,
  so the same email on two sites is one account that signs in on each.
- **A link in anything a learner gets is on the site it is about.** Sign-in emails, receipts,
  refunds, class emails, checkout returns and check-in codes build it with `profileSiteUrl`. The one
  exception is a certificate's verify link, which stays on the learner domain itself: it is printed
  on paper and has to outlive a change of address. `/c/{token}` is therefore the one page that the
  learner domain serves.
- **A signed-in learner has a side menu, like Teach and Support.** On a wide screen it stands at the
  left of every page but the certificate check, with the branding at its top left and who is signed
  in at its foot (`SideNav`). On a phone the branding runs across the top (`SiteHeader`) and the
  pages are in the tab bar at the bottom. `SiteBrand` is the one place that draws the branding.
- **A signed-out visitor has no menu and no tabs.** Every page but signing in and the certificate
  check has one line across its top on any screen (`VisitorHeader`): the branding, which leads to
  the teacher's courses, and "Sign in" at the right, which comes back to the page it was pressed on.
- **The branding is Elevate's until the teacher swaps it.** With Elevate's logo the site says the
  teacher's name under it. In Teach, Settings, "Course site branding", whoever may edit the profile
  uploads a logo (`profiles.logo_media_id`, the profile's own media, a public image), and removing it
  brings Elevate's back. Colours stay Elevate's, "Powered by Elevate" stays at the foot of the page,
  and emails and certificates keep Elevate's logo. In dark mode a teacher's logo keeps a light
  ground, because most logos are drawn for a white page.
- **One wildcard serves every site.** The learner CloudFront distribution answers for
  `*.<learner domain>` with one wildcard certificate, so approving a profile changes nothing in AWS
  or DNS. `api.`, `teach.` and `support.` are more specific names and win.

## Consequences

- Learners who were signed in before this release sign in once more: their session has no site.
- Existing approved profiles got an address from their name in the migration, or `site-` and a piece
  of their id where the name gives no address of its own. Support can change it.
- A browser keeps a separate sign-in for each address. Nothing carries a person from one site to
  another, and nothing on a site says that others exist.
- Knowing a site's address is not a secret and the header is not a credential: anyone can send any
  address. It only narrows what a request sees. What a person may open is still decided by their
  enrolment.
- The native app has no address bar. A build shows the site named by `EXPO_PUBLIC_SITE`, so there
  is no app-store app for all teachers until that is designed.
- A profile's own domain, its own colours, and an API for a teacher's own app are not part of this.
  An own domain would add rows that map a hostname to a profile, next to `site_slug`.
