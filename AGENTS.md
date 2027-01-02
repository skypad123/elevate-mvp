# Elevate — agent notes

## Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any Expo code.
This repo is on **SDK 58** (React Native 0.88, React 19.3): inside `apps/learner`, add packages only
with `npx expo install <pkg>` so versions come from SDK 58's bundled module list.

## Repo map

- `apps/learner` — Expo (expo-router) learner app: web + iOS + Android.
- `apps/teach` — Vite + React teacher portal. `apps/support` — Vite + React internal portal.
- `apps/api` — Hono API (Drizzle, Stripe, Mux, pdf-lib). Exports `@elevate/api/client` for typed RPC.
- `packages/core` — zod contracts + pure domain logic (DAG, money, grading, lesson states, permissions).
- `packages/db` — Drizzle schema, migrations, seed. `packages/tokens` — design tokens → CSS, plus
  a whole palette per portal (`portal-teach.css`, `portal-support.css`).
- `packages/web-ui` — Radix + Tailwind components for the two web portals; `./preferences` holds the
  shared PreferencesProvider/PreferencesCard. `packages/i18n` — typed message catalogs (`en`, `zh`).
- `infra/terraform` — AWS staging and production (see `infra/README.md`). Branches `staging` and
  `production` deploy on push via `.github/workflows/deploy.yml`; `main` is local-only dev.
- `docs/spec.md` is the product spec; `docs/adr/` records the architecture decisions.

## Rules

- One copy of `react`, `react-dom`, `react-native`, `react-native-svg`, `react-native-worklets`, `hono`, `zod`,
  `drizzle-orm`: pinned via root `overrides` (React versions follow the Expo SDK); `npm run check:dupes` and
  `expo-doctor` verify.
- `react-router` stays on 7.x (8.x needs a newer React than Expo ships). `typescript` stays `~6.0.3`.
- Every API handler returns `c.json(body, 200)` with an explicit status so RPC response types narrow.
- Money is integer cents; the only fee computation lives in `packages/core/src/domain/money.ts`.
- Nobody at Elevate vets a teaching profile or a course (ADR 017). Sending the form opens the profile
  (`approved`), and a course reaches `live` only through Teach's publish route (`course.publish`,
  `CoursesService.publish`), which needs the readiness checklist to pass.
- A course is `draft` (never published), `live`, `on_hold`, `archived` or `replaced`, and only a draft is
  edited, whoever edits it (ADR 021, ADR 023, ADR 025): every edit goes through `CoursesService.editing`, `editingLesson` or
  `editingArtefact`, which lock the course. A live, `on_hold` or `replaced` course is edited in the draft copy
  beside it, which `startDraft` opens, and without one they answer 409 `course_live`; an archived one
  answers 409 `course_archived`. So `live` never means "has no draft": ask `findDraft`, or `showing`
  on a `CourseView`. On hold means published and taking no new learners: it is off the course site,
  only `hold` and `resume` move a course between it and `live`, and publishing never does. Learners
  keep the version published last, so nothing they have may depend on `courses.status` being `live`: that decides only
  what is listed, shown to visitors and sold.
- Publishing a draft copy makes the next minor version, and a minor version deletes nothing that is
  published (409 `needs_major_version`, in the edit and again in `applyDraft`). Each publication
  adds a `course_releases` row with what it changed, and only `CoursesService.publish` writes one.
- In Teach `/courses/:id` is a course's versions, one page for all its major versions. What is in a
  version is at `/draft` (the builder, for a draft only) and `/inside` (published, to read). The moves
  and their dialogs are `useCourseMoves`, for the list and the page; a course's state is
  `CourseStatusBadge`.
- Each major version is a course row of its own with the same `version_group_id`, so a course ID means
  one major version. What belongs to the whole course (its address, its number of learners, its promo
  codes, "already enrolled") goes through `course-versions.ts` or `CatalogService.versionFor`. Only
  `CoursesService.publish` sets `replaced` or moves an address, in the transaction that locks every
  version (`lockVersions`, in order of `major`). A replaced version never goes back on sale.
- A quiz attempt is graded on the quiz it started with (`quizOfAttempt` in `learning-core.ts`), never on
  the quiz as it is now.
- One browser tab edits a draft at a time (ADR 022). Those same three functions check the lock's token
  (`X-Elevate-Draft-Lock`) and answer 409 `draft_locked`; only `draft-lock.service.ts` names
  `courseDraftLocks` (`apps/api/test/draft-lock.test.ts`). In Teach the token is only ever in memory, in
  `EditSession`, and so is everything typed and not saved yet: a field of the builder keeps its value
  with `useUnsaved`, never in state of its own, since it can be closed before its save arrives. It is
  read-only while `locked` and takes its key from `useEditorKey`. A file is uploaded with the builder's
  `uploads` and never by a component that can close: it is put on the course as soon as it has arrived,
  before it is processed (ADR 026). Nothing in the builder has a Save button, and a delete waits in
  the session so that it can be undone (`useCurriculum`). Where someone is, is in the address (`go`).
- An item can move to another lesson of its draft, a published one too, and keeps its row
  (`moveArtefact`). The order of lessons (any, one after another, own paths) is read from the
  prerequisites with `pathMode` and never stored; whatever adds, moves or deletes a lesson goes through
  `useCurriculum`, which keeps them one after another.
- A draft may hold an unfinished quiz (`draftQuizSchema`). Only the publish checklist asks for a
  finished one (`quizDefinitionSchema`).
- What people read is "organisation"; the code, database and routes say `profile`, and both mean the
  same (ADR 018). No text says "profile" for it. An organisation is not a person's or a company's:
  nothing reads `profiles.type`. Who is paid is asked once, when payments are set up
  (`payeeSchema`), and only then is there a `legal_entities` row. A person may own several.
- Roles in an organisation are owner, superadmin, admin and member (ADR 029), on screen "Standard
  member". A request passes two checks: `can` (what the role may do) and the actor's `access` (which
  courses and classes). Every Teach lookup of a course, class, payment or file takes its filter from
  `apps/api/src/lib/access.ts` in the same query, and what was not given answers 404. Nothing else in the
  API compares a role to decide what someone sees. `runClasses` is for running a class, `openClasses` adds
  the ones the actor teaches; in Teach a move on a class also asks `viewerRuns`.
- Only `member-access.service.ts` writes `member_courses` and `member_classes`, by `version_group_id`
  and class ID. What creates a course or class gives it to its creator (`giveMadeCourse`,
  `giveMadeClass`) in the same transaction. Money of the whole organisation (payouts, held money, the
  commission rate) needs `payouts.read`; `earnings.read` is for the sales of what someone runs.
- Teach's dashboard is one answer (ADR 030): `DashboardService.view` leaves out what the actor does not
  see and the page shows what is there, so a new part of it is cut in the service, never in the page.
  What waits for someone is a `DashboardNeed`, sent only to who can settle it. A course's
  `draft_edited_at` and `draft_edited_by` are written only by `CoursesService`, where it checks the
  draft's lock and where it opens a draft.
- An organisation's owner accepts the organisation terms before anyone uses it in Teach (ADR 024):
  `requireProfile` answers 403 `terms_required` until there is a `terms_acceptances` row for
  `ORGANISATION_TERMS_VERSION`. A route takes `{ beforeTerms: true }` only if the terms leave it
  open, and a new way to change an organisation outside `requireProfile` calls
  `TermsService.assertAccepted`, as uploads do. Only `TermsService` inserts a row, and nothing
  changes or deletes one. A published text in `packages/i18n/src/terms` is never edited: a change
  of meaning is a new version.
- Only `PlansService` writes `plans` and `subscriptions`, and only its `changeTo` moves an
  organisation from one plan to another. A plan's status is never stored: it is `planStatus()` in
  `packages/core/src/domain/plans.ts`. A limit refuses a new invitation (`assertSeat`, in the
  transaction that adds it) or a new upload (`assertStorage`) and never takes anything away. Nobody
  is charged for a plan. A new organisation gets its plan in the transaction that creates it
  (`start`). `FilesService` lists an organisation's files and deletes one that nothing uses: a new
  column or text that points at a media asset goes into `inUse` and `openFiles` in
  `media-use.ts` (courses: `usedInCourses`).
- Inside `db.transaction` use only `tx`. A query on `deps.db` there waits for a second connection
  and hangs the API tests.
- Support's own staff are managed in its
  Settings, by a `super_admin`; People lists everyone else.
- Brand colour as text/icon is `text-brand-fg`; as a fill it is `bg-brand` + `text-brand-ink`.
  Never `text-brand`. The green is the learner app's. Teach is all blue and Support all
  yellow-orange (`portalPalettes`): nothing in a portal is green, and red is only for errors and
  deletions. There a warning differs from a success by depth and an icon, not by hue. The one place
  in a portal that is green is `CoursePreview`, a likeness of the learner app (ADR 026).
- The accent fills one control per screen, with `accent-ink` text. As text it is `text-accent-fg`; as
  a thin line (active tab, progress) `accent-line`. Never `text-accent`.
- One typeface: no `font-display`, no capitals for labels, `font-mono` for code and machine ids only.
  Figures line up with `tabular-nums`. Component sizes come from `sizes` in `packages/tokens`
  (`h-control-md`, `size-avatar-lg`). See `docs/adr/015-*`.
- No page has a maximum width (ADR 015). A portal page is built from `WithAside`, `StatGrid`,
  `CardGrid`, `Columns`, `FormSection`, `FieldGrid`, `Toolbar` and `DescriptionList spread` in
  `packages/web-ui`; a learner page from `Split` and `Grid` with `columnsFor`. Running text takes
  `max-w-reading` (`readingMaxWidth`). A grid starts with `grid-cols-1`, so that a long word or a
  wide field cannot push it past a phone's edge. `maxWidth` on `Screen` is for one short form or message.
- New user preference = a field in `packages/core/src/contracts/preferences.ts` (with a `.default()`, and
  nullable for a role) plus a row in `PreferenceRows` (web) and the learner app's settings
  (`(tabs)/profile.tsx`). No migration.
- A person's own settings are one page in every portal, reached only through their name (or, in the
  learner app on a phone, their picture), never through a menu item (ADR 019). On a course site and in
  Teach its tabs are Global, the portal's own role and the other one (`accountTabs` in
  `packages/core`), and each tab has a menu of sections (`SectionNav`, `?tab=&section=`): a setting
  goes on the tab of its role, in the portal that holds it, and a tab never stands in for a check in
  the API. Support's page stands alone: no tabs, `?section=` only, and no other portal names Support.
- The page behind a name holds only what is the person's. The menu item Settings is the organisation's
  in Teach (`/p/:profileId/settings`) and Support's own in Support (`/settings`, the staff list); the
  person's are at `/p/:profileId/account` and `/account`.
- A name and preferences are Global's unless the role has its own; null is "same as Global" (ADR 020).
  Support's name, picture and preferences follow nothing: no name there means the email shows.
  Never show `users.name` for a role: in the API a learner is `studentName()` and someone in an
  organisation `teachingName()`, and a learner email's language is `learnerLocale()`
  (`apps/api/src/lib/account-settings.ts`); in a client it is `name` of the session. Only
  `AccountService.update` writes them.
- Support is in English only and offers no language (`onlyLocale` in its `App.tsx`, ADR 010). The texts of
  its pages stay keys with a Chinese message, as below, so the choice can come back.
- Translated pages (the whole learner app, navigation, a person's settings, the Teach
  dashboard and start page, the organisation and plan screens of Teach and Support, and their sign-in and
  verify pages) have no English literals: a new string there is a key in that page's area (a learner screen's in a `learner*` area),
  `packages/i18n/src/messages/areas/<area>.en.ts` and `<area>.zh.ts`. A message is a whole sentence;
  enum labels, plurals, sentences with links, dates, lists and error text (`useErrorMessage()`)
  follow the patterns in `docs/adr/008-*`. A page may map an `error.code` it knows to a message
  key; the server's message is the fallback. Other pages are English until one is translated whole.
- The learner app words API errors from their codes, never from the API's English `message`: an
  error a learner can reach has a code in `USER_ERROR_CODES` (`packages/core/src/contracts/errors.ts`)
  and a message `apiError.<code>`, one code per meaning, with variable parts in `details` (ADR 010).
- No inline `<script>` in a portal's `index.html`: the deployed sites send `script-src 'self'`.
  The pre-paint theme script is `public/preferences-init.js`.
- Learner unit tests use jest-expo (`npm -w @elevate/learner test`, files under `src/**/__tests__`); the
  AsyncStorage jest mock is wired in `apps/learner/jest.setup.ts`. Device flows live in `.maestro/` (manual).
- Teaching is not a platform role. A teacher is whoever owns (or belongs to) a teaching profile;
  `user_roles` holds staff roles only. Courses, payments and course media belong to a profile.
- Every Teach API route lives under `/teach/profiles/:profileId` and uses `requireProfile` with a
  capability from the route table in `docs/designs/teacher-profiles.md` (item 1.15), or, for the
  class routes, in `docs/designs/scheduled-classes-attendance.md` and in "Routes" of
  `docs/designs/scheduled-classes-materials.md` (a class template's are in ADR 028); the Teach portal mirrors it under
  `/p/:profileId`. The role table is `packages/core/src/domain/permissions.ts`;
  a new route also needs a row in `apps/api/test/role-routes.test.ts`.
- A lookup of a course, lesson or artefact for Teach filters by the actor's profile in the same
  query and answers 404 when it is not there. Money queries select payments by `payout_account_id`.
- `lessons`, `artefacts`, `quizzes` and `lesson_prerequisites` hold a published course's draft rows
  beside the published ones (a row with a `change_set_id` is a draft), and its changed details and price are in
  `course_change_sets.details`. Only `courses.service.ts` and `course-drafts.service.ts` touch those
  tables. Everything a learner is shown or sold reads the live
  views through `deps.learnerDb`, whose relation keys are `liveLessons`, `liveArtefacts`,
  `liveQuiz` and `livePrerequisites`; `apps/api/test/schema-guard.test.ts` fails on anything else.
- Course media belongs to a profile. A file put on a course is looked up with
  `MediaService.getProfileAsset(profileId, id)`, so one profile's media cannot go on another's
  course; uploads for a course send `profileId`.
- A payout account's status is decided only by `ConnectService.applyAccountState` (via
  `payoutStatus`): it is active when Stripe allows charges, unless Support has recorded that a
  company's legal name does not match (`name_mismatch_at`). A profile's owner changes only through `RecoveryService` (Support, `super_admin`).
- Text that a person typed (names, titles, notes) goes into an email only through `simpleEmail`,
  which escapes it. Invitations reach addresses that are not Elevate users yet.
- There is no shared student site: each approved profile has its own course site at
  `<site_slug>.<learner domain>` (ADR 016). The learner app sends `X-Elevate-Site` (`SITE_HEADER`)
  with every request, and `c.var.site` is the approved profile it names. A learner route takes
  `requireSite` and filters by that profile in the same query, or passes what it loaded through
  `onSite`; another profile's thing answers 404 `not_found`, and no site 404 `site_not_found`.
  Learner sessions and sign-in links carry the site's `profile_id`. A new learner route needs a
  case in `apps/api/test/course-sites.test.ts`.
- A link that a learner gets is built with `profileSiteUrl(deps, profileId)`, never from
  `LEARNER_URL`. The one exception is a certificate's verify link, which is printed.
- `profiles.site_slug` is written only when a profile opens and by Support's change of address, both in `ProfilesService`. Whether a name is allowed is `siteSlugProblem` in
  `packages/core/src/domain/site.ts`; a new hostname under the learner domain also goes in
  `RESERVED_SITE_SLUGS` there.
- Learner emails: the receipt, certificate, refund and second-payment refund emails, the class
  details-changed email and the class certificate email use `learnerLocale(user) ?? 'en'`; the sign-in
  code email uses the request's `locale`. See ADR 010. A new string in a learner email is a key in
  the `email` area. Teacher and Support emails stay English.
- A course's hover-preview clip is made, replaced or cleared only by `CoursePreviewService`. A clip
  always gets a new `public/previews/` key, because public files are cached as immutable. Publishing makes or replaces it, and
  archiving or a newer major version deletes it; nothing checks it again when the catalog is read (ADR 011, ADR 021).
- Only `attendance.service.ts` inserts into `attendance_events` and `attendance_event_locations`,
  and nothing updates or deletes `attendance_events`; a correction is a new row
  (`apps/api/test/class-guards.test.ts`, ADR 012). The one delete is `eraseCoordinates`, which
  removes a learner's `attendance_event_locations` rows on request and records it.
- A learner-facing read of an enrollment goes through `deps.learnerDb`, whose `enrollments` is the
  `self_paced_enrollments` view, so a class enrollment is never found there. The one exception is
  learning through a class seat: `class-access.service.ts`, `class-learning.service.ts` and
  `class-certificates.service.ts` read the seat, with its progress, attempts and certificate,
  through `deps.db`, filtered by a `classId` that is not null and, for a learner's request, by the
  user. They still read lessons, artefacts, quizzes and prerequisites through `deps.learnerDb`.
  Outside those three files nothing reads an enrollment with its `progress`, `attempts` or
  `certificate` through the full client. Only those three files, `learning.service.ts` and
  `learning-core.ts` name `s.artefactProgress` or `s.quizAttempts`, and only
  `certificates.service.ts` and `class-certificates.service.ts` insert into `certificates`
  (`apps/api/test/class-materials-guards.test.ts`, ADR 014). A full-client lookup by learner and
  course adds `classId: { isNull: true }`.
- A lookup of a class for Teach goes through `ClassesService.load`, which filters by the actor's
  profile and the classes they run in the same query and answers 404 when no row matches.
  `loadOpen` also finds the ones they only teach: for the roster, the plan and joining details.
- The API runs as the database user `elevate_api`, which owns no table, cannot create one and
  cannot update or delete `attendance_events`; the API tests run as it too. Anything that needs
  the owner, such as a migration or `reset-schema.js`, runs from the migration task
  (`infra/README.md`).
- A refund of a class seat is a `seat_refunds` row written by `SeatRefundsService.request`. Its
  amounts come only from `seatRefund()`, and a profile's share of a payment after refunds only from
  `profileShareAfterRefunds()`, both in `money.ts` (ADR 013).
- No request handler calls Stripe to refund, reverse or pay out for a class seat: only the release
  job does, through `SeatRefundsService.send` and `PayoutsService`. Support's "Refund in full"
  (`TransactionsService.refund`) is the one exception and is refused while a seat refund is
  unfinished. Only `PayoutsService` creates a payout or sets `released_run_id` or `payout_id`.
- `skipsPayment` in `apps/api/src/lib/payout.ts` is the one test for enrolling without a payment. It
  needs `NODE_ENV=development` with the dev endpoints on, and a teacher Stripe cannot pay; no
  deployed server can reach it. The enrollment then has no `payments` row.
- `seatsTaken` in `class-checkout.service.ts` is the only count of a class's seats. Only
  `class-checkout.service.ts` and `seats.service.ts` set an enrollment's `class_id`
  (`class-guards.test.ts`). A transaction that locks a class and an enrollment locks the class
  first.
- "Attended", in a money rule, means counted as attended by `moneyAttendance` in `packages/core`,
  not any check-in or mark. `moneyAttendance` tests one block with `countedInBlock`, and the class
  certificate (`classCertificateEarned`) uses the same test over every block of the class as it
  stands. Attendance decides nothing else: what is open to a class seat never depends on it.
- Whether a lesson or a class file is open to a class seat is never stored. `classAccess()` in
  `packages/core/src/domain/class-access.ts` works it out on each request from what
  `ClassAccessService.forSeat` loads. Nothing is open unless the seat is `active`; "before the
  class" is open; a block's set opens when the block starts, and in a cancelled class only if the
  block had started by `cancelled_at`. Nobody opens a set by hand and no rule ends access by a
  date. A lesson with no `class_plan_lessons` row is not part of the class: not listed, not
  counted, 404 through a seat. Course prerequisites lock nothing on a seat (ADR 014).
- A class seat is served only under `/me/classes/:enrollmentId`; the self-paced routes answer 404
  for it, and the class routes answer 404 for a self-paced enrollment
  (`apps/api/test/class-entitlement.test.ts`). `ClassLearningService.assertOpen` runs on the
  server before a lesson is read, progress is written, a quiz attempt is started and one is
  submitted, and answers 403 `lesson_not_open`; the file route answers 403 `file_not_open`. A seat
  that is not active answers 403 `enrollment_inactive` on those routes before either check, so the
  two codes carry only `not_started` or `class_cancelled` as their reason; its class page still
  answers, with every set closed (`seat_inactive`). `ClassLearningService` extends nothing: what
  it shares with `LearningService` is the functions in `apps/api/src/services/learning-core.ts`,
  and a change there must leave `apps/api/test/learning.test.ts` passing unedited.
- A seat's progress counts the live lessons in its class's plan. On a seat,
  `enrollments.completed_at` is set once, by the first caller that finds that the class plans at
  least one live lesson and that every planned lesson is complete, and is never cleared.
- In the API, only `class-plan.service.ts` inserts into, updates or deletes from
  `class_plan_lessons` and `class_files` (`apps/api/test/class-materials-guards.test.ts`);
  `ClassesService.update` moves a removed block's rows to "before the class" with
  `ClassPlanService.moveBlockRows` before it deletes the block, and the foreign key sets
  `block_id` to null for any row left. The demo seed (`packages/db/src/seed/index.ts`) plans its
  own class, one lesson in each block. The service's lookups
  start with `ClassesService.load` and its writes lock the class row first. A class file is
  profile media found with `MediaService.getProfileAsset`, and a learner's download finds the file
  by its id and the seat's class in one query.
- A class stands on its own (ADR 027): its name, price, page, sale and certificate are its own, and it
  is linked to no course, one or several through `class_courses` (`class-courses.ts`), each to one
  major version. So a seat's enrollment and payment have no course: find a class's organisation
  through `class`, never through `course`. Nothing about a class may depend on a course's status, and
  neither publishing nor `classOnSale` asks for a lesson. What publishing asks for is
  `CLASS_PUBLISH_PROBLEMS`.
- A block is a "session" in every text that people read; the code, database and routes say block. A
  draft's session can have no date, so `startsAt` and `endsAt` can be null: `datedOnly`
  (`apps/api/src/lib/class-blocks.ts`) where a rule needs them. Nothing fills in a date for someone.
- A class template (ADR 028) is no class: nothing that reads classes may meet one. Only
  `class-templates.service.ts` writes the `class_template*` tables
  (`class-materials-guards.test.ts`), and its routes need `class.manage`, the reads too. A class made
  from one is a copy (`ClassesService.create` with `templateId`), so a template never changes a class.
  A new thing that a class holds is also given to templates: in `saveClass`, and in `material` or the
  form. Publishing a major version moves its templates along (`followToVersion`), by
  `lessons.origin_id`, which `copyAsMajorVersion` sets.
- Nothing stores that a class has ended. `classEnded(blocks, now)` in
  `packages/core/src/domain/class-access.ts` reads the live blocks, for the certificate as for
  money. After a published class has ended, `ClassesService.update` refuses to add or re-date a
  block (409 `schedule_locked`); a draft is not held to this. A block removed from a published
  class needs a `removalReason`, and its plan rows and files move to "before the class" in the
  same transaction.
- Only `class-joining.service.ts` names `classJoiningDetails`, the `class_joining_details` table
  (`apps/api/test/class-materials-guards.test.ts`). The joining link goes to a learner whose seat
  is active in a class that is not cancelled, to the assigned instructor and to an actor with
  `class.manage`; never to staff, Support, the catalog, an email or an audit row. Details are
  replaced, never cleared.
- Only `ClassCertificatesService.tryIssue` inserts a certificate with a `class_id`. It locks the
  class, then the enrollment, and writes the class's name, time zone and sessions on the row, so a
  later change to the schedule does not alter the certificate. Its PDF and its one email come
  after the commit; a failure there is logged and the certificate is still answered. Nothing in
  the product revokes a class certificate, and it is read whatever the seat's state.
  `issueForEnrollment` is for self-paced enrollments only.
- A published lesson is never deleted (ADR 023). Deleting a lesson of a course that was never published
  (`CoursesService.removeLesson`) first writes one `class.plan_lesson_deleted` audit entry for
  each class that plans the lesson, in the same transaction. The database removes the plan rows.
- The certificates task (`apps/api/src/class-certificates.ts`) has its own lock, schedule,
  scheduler role and log events (`class_certificates_run_finished`,
  `class_certificates_run_failed`, `class_certificates_run_locked`). It shares the image, the
  database user, the log group and the alarm address with the release job, and neither stops the
  other. Operating it is in `docs/runbooks/class-certificates.md`.
- Scheduled classes Part 3 (plans, class files, joining details, class certificates) has no
  setting of its own: it is on wherever `CLASSES` is on.
- Run `npm run lint` (Biome) and `npx turbo run typecheck test` before committing.

## Expo conventions (apps/learner)

- Routes live in `src/app/`; keep components, hooks and lib code outside it (`src/ui`, `src/lib`, `src/features`).
- Import `Link`, `router`, `useLocalSearchParams`, `ThemeProvider`, `Stack`, `Tabs` from `expo-router`; never from `@react-navigation/*`.
- `npx expo install <pkg>` for anything Expo/React Native; `npx expo install --fix` and `npx expo-doctor` to diagnose.
- `ios/` and `android/` are generated (CNG). Configure native behaviour in `app.json` and config plugins only.
- Expo Go only has its bundled native modules; a library with native code needs a dev build.
- React Native's strict TypeScript API is on: style types are readonly (build styles up with
  `MutableTextStyle` from `src/theme`), refs use instance types such as `TextInputInstance`, and
  `react-native/Libraries/*` deep imports are off-limits.

## Drizzle conventions (packages/db, apps/api)

The repo is on **Drizzle 1.0**: `drizzle-orm` and `drizzle-kit` are pinned to exactly `1.0.0-rc.5`. Code written
for 0.x does not compile here; see https://orm.drizzle.team/docs/relations-v1-v2 and
https://orm.drizzle.team/docs/rqb-v2.

- Move the pins only on purpose and together: root `overrides`, root `devDependencies` (the root entry is what
  keeps `drizzle-orm` to one copy), `packages/db` and `apps/api`.
- Tables are `snakeCase.table(...)` and views `snakeCase.view(...)` from `drizzle-orm/pg-core`; there is no
  global `casing` option. All relations live in the one `defineRelations` call in
  `packages/db/src/schema/relations.ts`.
- `db.query.*` takes object filters, such as `where: { id }`, `{ consumedAt: { isNull: true } }` and
  `{ OR: [...] }`, and `orderBy: { createdAt: 'desc' }`. Never pass `undefined` as a filter or a filter value:
  it compiles and then throws. Leave the key out, or return `EmptyFilter`.
- SQL expressions inside a filter go in `RAW: (table) => ...` and must use the callback's `table`, not the
  imported one, because the query aliases its table.
- Migrations are folders, `packages/db/drizzle/<timestamp>_<name>/` with `migration.sql` and `snapshot.json`.
  Generate them with `npm run db:generate -- --name <name>`, never `drizzle-kit generate` directly: the
  script also keeps the `CREATE EXTENSION` lines in the `init` migration. There are no numbered `.sql`
  files and no `meta/` folder.

<!-- BEGIN AWS Agent Toolkit rules -->

# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion

<!-- END AWS Agent Toolkit rules -->
