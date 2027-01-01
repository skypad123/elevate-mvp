# Deploying

Elevate is four deployables plus Postgres. Everything is configured by environment variables listed
in `.env.example`; nothing reads a config file at runtime.

Staging and production run on AWS and are created with Terraform. **Setup, the deploy pipeline and
day-to-day operations are in [`infra/README.md`](../../infra/README.md)**; the reasoning is in
[ADR 005](../adr/005-aws-hosting-and-environments.md). This page keeps the application-level facts
that hold on any host.

| Piece                        | What it is                                                           | Where it runs             |
| ---------------------------- | -------------------------------------------------------------------- | ------------------------- |
| `apps/api`                   | Node 24 Hono server, image built from `apps/api/Dockerfile`          | ECS Fargate behind an ALB |
| Postgres 17                  | `citext` + `pg_trgm` extensions, migrations in `packages/db/drizzle` | RDS                       |
| `apps/teach`, `apps/support` | Static Vite builds (`dist/`)                                         | S3 + CloudFront           |
| `apps/learner` (web)         | Static Expo export (`npm run build:web`, `web.output: single`)       | S3 + CloudFront           |
| `apps/learner` (iOS/Android) | EAS Build (`eas build`), EAS Update for JS                           | Expo Application Services |

Branches: `main` is development (local only); `staging` and `production` deploy on push.

## API

1. Image: `docker build -f apps/api/Dockerfile -t elevate-api .` from the repo root. It contains
   `dist/server.js` (the default command), `dist/migrate.js`, and three commands run by hand as
   one-off tasks, `dist/seed.js`, `dist/reset-schema.js` and `dist/previews.js` (hover-preview
   clips: `backfill`, `count`, `check`; see `infra/README.md`, "Hover previews"), and
   `dist/release.js`, the release job, which a schedule runs every 15 minutes (`infra/README.md`,
   "The release job"), and `dist/class-certificates.js`, the certificates task, which a schedule
   runs every hour (`infra/README.md`, "The certificates task"), with the workspace packages
   bundled in. Outside Docker: `npm run build -w @elevate/api`, then `npm run start:prod`.
2. Required env: `DATABASE_URL`, `SESSION_SECRET` (32+ random chars), `API_URL`, `LEARNER_URL`,
   `TEACH_URL`, `SUPPORT_URL` (these three, and the course sites one level under
   `LEARNER_URL`, are also the CORS allow-list in production),
   `NODE_ENV=production`, and `STORAGE_DRIVER=s3` + `S3_BUCKET` + `S3_REGION`. On AWS leave the S3
   keys unset so the task role is used; for R2 or MinIO set `S3_ENDPOINT` and the two keys.
   Optional integrations: `MAIL_DRIVER=resend` + `RESEND_API_KEY` + `MAIL_FROM`,
   `VIDEO_DRIVER=mux` + `MUX_*`, `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` +
   `STRIPE_CONNECT_WEBHOOK_SECRET`. `COURSE_PREVIEWS` (default `true`) pauses hover-preview clips
   on course cards when `false`; they need `VIDEO_DRIVER=mux`. `CLASS_SALES` (default `false`)
   puts classes on sale; off, no class is on sale and everything already sold keeps working.
   Class plans, class files, joining details and class certificates have no setting of their
   own: they are on wherever `CLASSES` is on.
3. Migrations: `node dist/migrate.js` (in the image) against the target `DATABASE_URL` before the
   new API version takes traffic; the Deploy workflow does this. `MIGRATIONS_DIR` points the
   bundle at the migration folders. Migrations are additive, with one exception: the teacher
   profiles change squashed the earlier migrations into one and needs each environment emptied
   once (`infra/README.md`, "Resetting an environment").
   Seeding: `node dist/seed.js --demo` (staging: the super admin plus demo teachers, courses and
   a learner) or `node dist/seed.js --admin-only` (production: the super admin and nothing else).
   Both need `SEED_SUPER_ADMIN_EMAIL` and write thumbnails through the configured storage. With
   `CLASSES` on, the demo seed plans one lesson in each block of its demo class, so the class
   stays on sale (`infra/README.md`, "Seeding").
4. Webhooks: a Stripe endpoint for `checkout.session.completed`, `checkout.session.async_payment_*`,
   `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed` on the account, and a
   **Connect** endpoint for `account.updated`, `payout.paid` and `payout.failed`, both pointing at
   `https://<api>/api/webhooks/stripe`; a Mux endpoint for `video.*` at `/api/webhooks/mux`. Payout
   events belong to the profile's connected account, so they arrive on the Connect endpoint. A
   handler for an event an endpoint is not subscribed to is never called.
5. Certificates: copy Noto Sans SC / Noto Sans Tamil into `apps/api/assets/fonts/fallback/` before
   building the image (or set `CERTIFICATE_FALLBACK_FONTS`) so non-Latin names render. A class
   certificate also prints the class's name, which a teacher typed, so the same fonts are needed
   for it.
6. The rate limiter is per instance and in memory; run one instance, or put a shared limiter at the
   edge before scaling out.

## Web portals and learner web

- Serve each `dist/` as a static site with a rewrite of every path to `index.html` (React Router
  and expo-router are client-side routers; the public certificate URL `/c/{token}` depends on it).
  CloudFront does this through its error responses.
- `VITE_API_URL` and `VITE_LEARNER_URL` (portals) and `EXPO_PUBLIC_API_URL`
  and `EXPO_PUBLIC_WEB_URL` (learner) are compiled in at build time; the Deploy workflow sets them
  from the GitHub Environment.
- The learner build must answer for `LEARNER_URL` and for every name one level under it: each
  profile's course site is `<address>.<learner domain>` ([ADR 016](../adr/016-course-sites.md)). That
  takes a wildcard certificate, a wildcard name on the site and a wildcard DNS record
  (`infra/README.md`, "Course sites").
- Security headers (`X-Frame-Options: DENY`, `Referrer-Policy`, HSTS and a CSP allowing the API,
  the uploads bucket, Mux, Stripe and Google Fonts) are set by the CloudFront response headers
  policy in `infra/terraform/modules/static_site`.

## Native

- `eas build --platform all` from `apps/learner` (CNG: `ios/` and `android/` are generated from
  `app.json`; the `expo-video`, `expo-audio`, `expo-secure-store` plugins and the app icons are
  configured there). `eas.json` has `preview` (internal, staging API) and `production` (store)
  profiles; replace its `example.com` URLs with the real domain.
- JS-only changes ship with `eas update`; native module changes need a new build.
- Universal links for `elevate://verify?token=` are handled by `(auth)/verify.tsx`; associate the
  learner web domain with the app (AASA / assetlinks) once the domain is final.

## Checklist before the first real transaction

- [ ] Stripe Connect platform profile completed and the `losses.payments: 'application'`
  acknowledgement accepted (`docs/runbooks/stripe.md`).
- [ ] `DEFAULT_COMMISSION_BPS` set; per-profile rates are edited by a super admin in Support.
- [ ] `STRIPE_FEE_BPS` / `STRIPE_FEE_FIXED_CENTS` match the negotiated Stripe pricing.
- [ ] A `super_admin` exists (`node dist/seed.js --admin-only` with `SEED_SUPER_ADMIN_EMAIL`, or
  add via Support → Settings → Staff).
- [ ] Run the manual money loop (`docs/runbooks/money-loop.md`) against the production build in
  Stripe test mode before switching to live keys.
- [ ] The hover-preview server PR was deployed before any teacher applied:
  `select count(*) from profiles where applied_at < '<time of that deploy>'` returns 0
  (ADR 011).

## Checklist before the first class is sold

Do each Stripe step in the sandbox first, then again in live mode
([ADR 013](../adr/013-class-sales-and-held-payouts.md); the order of the deploy steps is in
`infra/README.md`, "The first deploy with the release job").

- [ ] In live mode, every teacher was emailed 30 days before the next step.
- [ ] In the platform's Connect settings for the Express dashboard, **Edit payout schedule** and
  **Manual payouts** are turned off. Without this a profile can pay its held money out itself.
- [ ] The account endpoint is subscribed to `charge.dispute.created` and `charge.dispute.closed`,
  and the Connect endpoint to `payout.paid` and `payout.failed` (step 4 above).
- [ ] With `CLASS_SALES` on and one profile opted in, a class payment page offers Card and PayNow
  and no other method. Apple Pay may show above them; Link does not.
- [ ] Stripe's support has answered how the 90 days of a manual payout are counted, a lawyer has
  read both sets of terms in `docs/terms/`, and the author has signed off the Chinese text.

## Checklist before the release that carries class materials

Scheduled classes Part 3 ([ADR 014](../adr/014-class-materials-and-certificates.md)). Do each
item on staging first; the order of the deploy steps is in `infra/README.md`, "The first deploy
with the certificates task".

- [ ] The uploader fix was deployed on its own before this release, and on staging a PDF uploaded
  in Teach reaches "ready" on S3.
- [ ] The author has signed off every Chinese sentence that the build added or changed after the
  sign-off of 2026-11-28: no comment that reads "needs the author's sign-off before the release"
  is left under `packages/i18n/src/messages`.
- [ ] The published classes in the environment are listed, and each one's profile has been told
  that its class goes off sale at the release until a lesson is planned in one of its blocks
  (`infra/README.md`, "Published classes at the release").
- [ ] The release is deployed with `class_certificates_schedule_enabled` off.
- [ ] On staging, journeys CUJ 1 to 12 of `docs/designs/scheduled-classes-materials.md` are
  walked. Staging has no dev route: for CUJ 6, make the manual mark, wait its 7 days, then start a
  certificates run by hand or let the schedule run. Give the staging classes short blocks, so that
  the journeys that wait for a block to start or end fit in a day.
- [ ] A class file's link opens and saves on an iOS and an Android development build, under the
  title the teacher gave it.
- [ ] On staging, one certificates run started by hand has finished, and its
  `class_certificates_run_finished` line has been read.
- [ ] The certificates schedule is on, turned on soon after a run started by hand had finished (on
  production too), and on staging the alarm has been rehearsed and the time it took to email
  written down.
- [ ] Production only: the lawyer who reads the Part 2 terms has been asked whether the refund
  terms need a sentence saying that a refunded seat opens nothing, and one saying that a class may
  cover part of its course. Staging does not wait for this.
