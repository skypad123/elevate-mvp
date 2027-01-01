# Elevate

A learning platform that connects learners with freelance teachers. Teachers author courses in
**Elevate Teach** and publish them on their own, learners buy and take them on the teacher's own course
site, `<address>.<learner domain>`, which the learner app serves
([ADR 016](docs/adr/016-course-sites.md)), and the internal team looks after both in **Elevate Support**. Payments run on Stripe Connect; completion earns a
certificate with a public verification URL.

The product spec is in [`docs/spec.md`](docs/spec.md); architecture decisions are in
[`docs/adr/`](docs/adr/).

## Repository

```
apps/learner    Elevate — Expo SDK 58 (expo-router) · web + iOS + Android
apps/teach      Elevate Teach — Vite + React 19 + React Router 7 + Tailwind v4
apps/support    Elevate Support — Vite + React 19 (organisations · people · transactions)
apps/api        Hono API — Drizzle ORM · Postgres · Stripe Connect · Mux · certificates
packages/core   zod contracts + pure domain logic (course DAG, fee math, grading, lesson states)
packages/db     Drizzle schema · migrations · seed
packages/tokens design tokens → CSS (Tailwind v4 theme) and TS (React Native)
packages/web-ui Radix + Tailwind component library for the web portals
```

## Quick start

```bash
cp .env.example .env
docker compose up -d        # Postgres + Mailpit
npm install
npm run db:migrate && npm run db:seed
npm run dev
```

| App           | URL                                                              |
| ------------- | ---------------------------------------------------------------- |
| Learner       | http://mei-lin-tan.localhost:8081 (a demo teacher's course site) |
| Teach         | http://localhost:5173                                            |
| Support       | http://localhost:5174                                            |
| API           | http://localhost:4400/api/health                                 |
| Mailpit inbox | http://localhost:8025                                            |

Everything runs locally without third-party accounts (`VIDEO_DRIVER=local`, `STORAGE_DRIVER=local`,
Mailpit for email), except hover previews on course cards, which need Mux. Stripe test keys are needed for the real money loop — see
[`docs/runbooks/`](docs/runbooks/). To develop inside a container, or remotely against an always-on
machine, see [`docs/runbooks/dev-container.md`](docs/runbooks/dev-container.md).

## Environments

| Environment | Branch       | Where                                  |
| ----------- | ------------ | -------------------------------------- |
| dev         | `main`       | local, as in Quick start               |
| staging     | `staging`    | AWS; every push deploys                |
| production  | `production` | AWS; every push deploys after approval |

The AWS environments are defined in Terraform. [`infra/README.md`](infra/README.md) covers setup
and day-to-day use.

## Scripts

| Command                                                       | What it does                                          |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| `npm run dev`                                                 | all apps + API via Turborepo                          |
| `npm run lint` / `npm run lint:fix`                           | Biome                                                 |
| `npx turbo run typecheck test build`                          | what CI runs                                          |
| `npm run check:dupes`                                         | fails if more than one React / hono copy is installed |
| `npm run db:generate` / `db:migrate` / `db:seed` / `db:reset` | Drizzle migrations and seed                           |

## Status

Rebuild on `rebuild/elevate-mvp`, all nine phases of the plan landed: schema, magic-link auth,
media pipeline, Stripe Connect scaffold, teacher onboarding, course builder,
explore/checkout, lesson player + quiz runtime, certificates, earnings, Support transactions,
insights, and hardening (rate limits, security headers, error boundaries, native bundle exports in
CI). Runbooks: `docs/runbooks/money-loop.md` (manual acceptance on Stripe test money),
`docs/runbooks/deploy.md`, `docs/runbooks/analytics.md`.

### Certificates

Finishing every lesson and passing every quiz issues a certificate automatically: an A4 PDF
(pdf-lib, Fraunces/Inter embedded, QR code) stored through the storage provider, a public verify
page at `/c/{token}` on the learner app, and `GET /api/certificates/verify/:token` /
`GET /api/certificates/:token/pdf` that need no session. The learner's profile name is printed;
fixing the name later reprints the PDF under the same token. Names in scripts the bundled fonts
lack (Chinese, Tamil) need a fallback font, see `apps/api/assets/fonts/fallback/README.md` and
`CERTIFICATE_FALLBACK_FONTS`.

### Money views

- Teach `/earnings` and `/earnings/:courseId`: gross, discounts, Stripe fee (estimate until the
  balance transaction reports the actual), commission, net and refunds per course, all derived from
  stored Stripe events; "Check now" reconciles the ledger net against `transfers.list` on the
  connected account.
- Support `/transactions` (+ detail with every Stripe id), payout ledger tab, `/audit`. Super
  admins can refund in full: `refunds.create` with `reverse_transfer` and `refund_application_fee`,
  the enrolment becomes `refunded`, and a `charge.refunded` webhook (dashboard refunds) applies the
  same ledger change idempotently.
- `apps/api/test/money-loop.test.ts` scripts the whole loop on the fake providers, from teacher
  application to a reconciled payout.
