# Elevate — MVP Build Spec

**Product:** learning platform connecting learners with teachers. Teachers author courses; the platform handles commerce and (later) SkillsFuture / SG Culture Pass compliance. A teacher sells through an **organisation** (`profile` in the code), which is on a **subscription plan**.

**MVP goal:** prove the money loop end-to-end on real Stripe test-mode money:

> Teacher onboards → builds course → Support approves → course live → learner pays (Stripe) → consumes lessons → passes quiz → gets certificate with public verify URL → teacher sees payout.

**Strategy:** Stripe-first wedge. No scheme integrations in MVP, but scheme-capable schema from day one.

**Product decision (2026-11-11):** corporate profiles are in the MVP because they are a market requirement, beside the pilot of freelance teachers. The design is `docs/designs/teacher-profiles.md`; the decisions are in ADR 006 and ADR 007.

**Product decision (2026-11-24):** class scheduling and attendance are in scope, in three parts: class and attendance records with check-in (Part 1), selling a class (Part 2), and the class page, class materials and change notices (Part 3). A class is one run of a course at fixed dates, with one instructor and a limited number of seats, at a venue or remote. Part 1's design is [`docs/designs/scheduled-classes-attendance.md`](designs/scheduled-classes-attendance.md); its decisions are in ADR 012.

**Product decision (2027-01-01):** organisations are told apart by their subscription plan, not by being a person's or a company's. Support manages the plans; during the alpha everyone is on the founder plan, and nobody is charged for a plan. The decisions are in [ADR 018](adr/018-organisations-and-plans.md), which replaces the corporate profiles above.

**Product decision (2026-11-25):** classes are sold (Part 2). A learner buys a seat in a class from the course page, as a purchase separate from the self-paced course; it is the only way into a class. A profile sells classes only after its owner opts in, and its class money is held in its own Stripe account until 7 days after the class, then paid by a scheduled job. Withdrawal, cancellation and refunds follow fixed rules. The design is [`docs/designs/scheduled-classes-selling.md`](designs/scheduled-classes-selling.md); its decisions are in ADR 013.

**Product decision (2026-11-27):** a class seat has content (Part 3). A teacher plans which lessons and class files each session of a class covers. A session's set opens for every learner with an active seat when the session starts, and stays open while the seat is active; a refunded seat opens nothing. A class covers its plan and nothing more: a seat's progress counts the planned lessons, and a buyer is shown how many of the course's lessons a class covers. A class is published and sold only while at least one session's set holds a lesson. A learner who is counted as attended in every session and finishes every planned lesson earns a class certificate; attendance decides only the certificate. A remote class has joining details on the class page. Learners are emailed when a class's venue, instructor or joining details change, and when a session is removed, with the teacher's reason. The design is [`docs/designs/scheduled-classes-materials.md`](designs/scheduled-classes-materials.md); its decisions are in ADR 014.

**Product decision (2027-01-02):** a class stands on its own. It has its own name, page, price and seats, and is linked to no course, one or several; a link lets its sessions use the course's lessons and shows the class on the course's page. Nothing about a course stops a class from being sold. Its sessions are planned first, and each is then given its own date and time. A class that is run again and again can be kept as a template: everything is set up once, and a class made from it only needs its dates and what is different this time. This changes the three decisions above wherever they make a class the run of one course. The decisions are in [ADR 027](adr/027-standalone-classes.md) and [ADR 028](adr/028-class-templates.md).

---

## Portal Depth

| Portal                         | Platform                                        | MVP depth                                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Elevate** (Learner)          | Web (responsive)                                | Full depth — flagship surface                                                                                                                                                |
| **Elevate** (Learner)          | Cross-platform mobile (React Native or Flutter) | Consumption only: login → explore → detail → player → certificate. **No checkout on mobile** (deep-link to web payment — also avoids app-store commission on digital goods). |
| **Elevate Teach** (Teacher)    | Web                                             | Enough depth to author a real course end-to-end                                                                                                                              |
| **Elevate Support** (Internal) | Web, separate app                               | Thin: 2 roles (`Support Agent`, `Super Admin`), 3 pages                                                                                                                      |

---

## Data Model (get this right first)

- **Artefact** — atomic learning unit: `video | audio | text | quiz`. Timeline-ordered within a lesson.
- **Lesson** — ordered collection of artefacts; prerequisites = other lesson IDs (a course is a **flowchart/DAG**, not a list).
- **Organisation** (`profile`) — what learners buy from; its own record, separate from the users who run it. Exactly one owner. Members are superadmins, who run everything with the owner, admins, who run the courses and classes they were given, and standard members, who edit the drafts of the courses they were given ([ADR 029](adr/029-roles-and-access.md)).
- **Plan** — monthly price, yearly price, seats and storage; draft, scheduled, published, ending or discontinued, by its two times. For everyone, or for one organisation.
- **Subscription** — the plan an organisation is on, and those it has been on.
- **Payout account** — the Stripe account a profile is paid through. Every payment records the account it paid.
- **Course** — collection of lessons; belongs to a profile; price, status (`draft`, `live`, `on_hold`, `archived`, `replaced`; only a draft is edited, and enrolled learners keep the version published last, [ADR 021](adr/021-course-states.md), [ADR 025](adr/025-course-on-hold-and-versions-page.md)), version (a minor one updates the course in place, a major one is a full copy that new learners get, [ADR 023](adr/023-course-versions.md)), scheme fields **present but null**: `scheme_status`, `scheme_type`.
- **Enrollment** — learner↔course. `class_id` null is a self-paced enrollment; a value is a class enrollment, a separate row from a self-paced enrollment of the same course. The `mode` column and the `attendance_records[]` field are superseded and unused.
- **Class** — something taught at set times: sessions (`class_blocks`), an instructor, seats, a price, a venue or remote. Belongs to a profile, and is linked to no course, one or several (`class_courses`, [ADR 027](adr/027-standalone-classes.md)). A published or cancelled class has ended when its last block's end time has passed; that is read from the blocks and not stored.
- **Attendance** — lives in `attendance_events`, one row per refused attempt, check-in, overturn, manual mark, dispute or dispute decision. The API never changes or deletes a row; a correction is a new row that points at the row it corrects. A location reading's coordinates sit beside the event in `attendance_event_locations`.
- **Class payment** — a payment with a `class_id`: one seat in one class. A seat is an active class enrollment; an unpaid one reserves the seat for 35 minutes. Self-paced payments have no `class_id`.
- **Held payout** — a profile that starts selling classes is on manual payouts in Stripe. Its class payments are held until the class is released, and a scheduled job pays it at most once a day; each payout lists the payments and adjustments it pays (`payouts`, run by run in `payout_runs`).
- **Seat refund** — one row in `seat_refunds` for each refund of a seat that the system starts (withdrawal, cancellation, a discretionary refund, a lost seat or a lost bank dispute). Only the scheduled job sends it to Stripe, and the existing `refunds` ledger records it once Stripe reports the refund succeeded (a lost bank dispute has no ledger row).
- **Payout adjustment** — an amount owed to or by a profile that is not a payment: the balance read when it opted in, a refund or a lost bank dispute after it was paid, or a Support correction. A debt is negative and comes off the next payout.
- **Class template** — a class planned once, without dates, that classes are started from (`class_templates`, [ADR 028](adr/028-class-templates.md)). Only those who set classes up see it.
- **Class plan** — which live lessons of its linked courses a class covers, and in which set: a block's, or "before the class" (`class_plan_lessons`). A lesson with no row is not part of the class. Whether a lesson is open to a learner is worked out on each request and never stored.
- **Class file** — a profile-owned PDF attached to one class and one set (`class_files`). It is not part of the course.
- **Joining details** — a remote class's link and note, in a table of their own (`class_joining_details`), shown only to learners with an active seat, the instructor, and whoever runs the class.
- **Class certificate** — a `certificates` row on the seat's enrollment that records the class's name and the sessions it was earned on. It is separate from a self-paced certificate, and nothing in the product revokes it.
- **Commission** — per-profile rate field (15–20% default), **not a constant**.
- **Auth** — email magic link. Design user identity so an external provider (Singpass) can be linked later; do not build it now.

---

## Core Build Steps (dependency order)

1. **Foundation** — repo + CI, Postgres schema above, design system, auth (magic link).
2. **Media pipeline** — direct-to-storage uploads, transcoding via Mux or Cloudflare Stream (no custom pipeline), signed URLs for playback.
3. **Stripe scaffold** — Stripe Connect (destination charges); application fee = per-profile commission field (~2.9% + S$0.50 netted from gross first). Test mode from the start.
4. **Teacher onboarding** — one form (name, headline, bio, site address) opens the organisation at once; in-app Stripe Connect onboarding link, which first asks whether a person or a company is paid. A company gives its UEN and legal name there.
5. **Course Builder** (Teach) — create course → lessons → artefacts; video upload, rich-text artefact, reorder, prerequisite config, quiz authoring (MCQ, single attempt window, teacher-set pass mark); publish. A live course is changed from a draft beside it while it stays on sale, and published as its next minor version; a large change is a new major version ([ADR 023](adr/023-course-versions.md)). A course opens on its versions, and the builder opens with a draft. The editor has every lesson beside one wide page, saves by itself, keeps uploading while the teacher works elsewhere, and shows the draft as a learner will see it ([ADR 026](adr/026-course-editor.md)). A course that takes no new learners for now is put on hold, and one no longer offered is archived ([ADR 025](adr/025-course-on-hold-and-versions-page.md)). One person edits a draft at a time, and whoever may publish it can take over ([ADR 022](adr/022-course-edit-lock.md)). The owner and superadmins invite people by email and choose the courses and classes each one opens; a standard member edits drafts but cannot price, publish, put on hold, archive or see earnings.
6. **Publishing** — the teacher publishes a course once its readiness checklist passes. Nobody at Elevate vets a profile or a course (ADR 017).
7. **Course site + Course detail** (Learner) — each profile's own site ([ADR 016](adr/016-course-sites.md)): the teacher's introduction, card grid of their courses only, search, category filters, newest/most-enrolled ranking (no recommendation engine); detail = syllabus tree, instructor bio, net-fee price, enrol CTA.
8. **Checkout** — Stripe Checkout / Payment Element, promo code field, receipt email. Web only.
9. **Lesson player + progress** (Web) — artefact timeline, per-artefact progress, prerequisite gating at lesson level, resume position. My Learning = continue-watching + enrolments.
10. **Quiz runtime** — take quiz, grade, pass/fail recorded on enrollment.
11. **Certification** — on completion (lessons done + quiz passed): generate PDF + **public verify URL** (`elevate.xx/c/{token}`, no auth). Single tier.
12. **Teach: Earnings** — gross / commission / net per course, derived from real Stripe events; may be computed rather than settled, but must reconcile to the Stripe dashboard. The page draws the steps from what learners paid to the net, and the net of each of the last 12 months, where a later refund lowers the month of its payment. The dashboard gives each role its own page: what waits, the last 30 days and what is next in classes and courses for who runs them, and a standard member's own draft and classes ([ADR 030](adr/030-teach-dashboard.md)).
13. **Support: Organisations, Plans, People + Transactions** — every organisation with its plan, site, courses and members; subscription plans; learner search; staff in Settings; payments list, manual refund trigger, payout ledger.
14. **Mobile app** — shared auth; Explore → course detail → **player with progress** (video + text) → certificate view. Read-only; no authoring, no payment.
15. **Hardening** — empty/error/loading states; audit log on publish/refund; analytics events: course completion rate, drop-off lesson index, checkout conversion, time-to-first-payout.

**Scope guard:** steps **1–12 are the fundable core — never thin them to save a later step.** If scope pressure hits, cut bottom-up: mobile (14) degrades to a responsive-web WebView shell; Support ledger (13) ships as a table with manual refund only.

---

## Out of Scope (Phase 2+)

SkillsFuture claims + SSG-registration-dependent flows · Culture Pass credits + ATP integration · Compliance Register · tiered certification · stats/streaks · Singpass · native iOS/Android · AI-assisted drafting · reviews/ratings/cohorts/discussions · offline download, DRM, auto-captions · multi-currency/GST/invoicing · ticketing/CRM, chargeback tooling, feature flags.

---

## Acceptance Criteria

1. A real teacher authors a real course in Elevate Teach unaided.
2. The teacher publishes it, and it is on their course site at once.
3. A new user pays via Stripe test mode and completes lessons + a quiz.
4. Certificate verify URL opens on a clean, logged-out device.
5. Teacher's earnings view reconciles to Stripe's dashboard.

---

_Non-code, in parallel: SSG training-provider registration; Culture Pass authorised-ticketing-partner conversation (NAC directory); recruit 3–5 pilot teachers to author real content (their courses are the demo); teacher agreement drafted with ownership clause — teacher owns content, Elevate holds non-exclusive hosting license while listed._
