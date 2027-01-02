# Local development

## Prerequisites

- Node 22.12+ (Node 24 is what CI uses; `.nvmrc` says 24)
- npm 11
- Docker Desktop (Postgres + Mailpit)
- Optional: Stripe CLI (`brew install stripe/stripe-cli/stripe`) for webhooks, Expo Go on a phone

## First run

```bash
cp .env.example .env            # edit SEED_SUPER_ADMIN_EMAIL at minimum
docker compose up -d            # Postgres on :5432, Mailpit UI on http://localhost:8025
npm install
npm run db:migrate
npm run db:seed
npm run dev                     # api :4400 · learner web :8081 · teach :5173 · support :5174
```

To run the toolchain in a Linux container instead, and to work on it from another machine, see
[dev-container.md](dev-container.md).

## Signing in

Magic links are delivered to Mailpit (http://localhost:8025). Each email carries a link (web) and a
6-digit code (mobile). The seeded super admin can sign in to Elevate Support.

The seed creates four demo teachers, each as an open personal profile, and their courses. The
profiles have no payout account, so checkout on this machine skips the payment and enrols at once:
the button reads "Enrol without paying (development)". That holds for any teacher who cannot be paid,
and for every teacher while `STRIPE_SECRET_KEY` is empty; it needs `DEV_ENDPOINTS_ENABLED=true` (as in
`.env.example`) and `NODE_ENV` left at `development`. Such an enrolment has no payment, so it shows in
no earnings and gets no receipt. To try a real test purchase, connect Stripe as a demo teacher in
Teach, or follow `docs/runbooks/money-loop.md` with a new teacher.

It also makes `writer@example.com` a standard member of the first demo organisation (Mei Lin Tan,
`meilin@example.com`). Only a draft can be edited: sign in to Teach as the
that member, who was given the first course, open it and press New draft, then publish it as the owner. An enrolled
learner sees the change only then. To add another member, invite an address from the Members page; the
invitation email lands in Mailpit like any other.

It also creates one company, Kiln & Co Studio (UEN `201912345K`), owned by
`founder@example.com` with `manager@example.com` as an admin of everything. It has no payout account and no
courses. To try the whole company journey, open an organisation in Teach with a new address,
press Connect Stripe and choose "A company". Support's legal-name check is in `docs/runbooks/stripe.md`, section 7.

Every demo organisation is on the founder plan. To try plans, sign in to Support as the super admin and
make one under Plans: once it is published, it shows in Teach under Settings, Plan, for each organisation.

## Ports

| Service            | URL                               |
| ------------------ | --------------------------------- |
| API                | http://localhost:4400/api/health  |
| Learner (Expo web) | http://mei-lin-tan.localhost:8081 |
| Teach              | http://localhost:5173             |
| Support            | http://localhost:5174             |
| Mailpit            | http://localhost:8025             |

Each teaching profile has its own course site ([ADR 016](../adr/016-course-sites.md)), so the learner
app needs a name in front of `localhost`: `http://<address>.localhost:8081`. Browsers send every
`*.localhost` name to this machine, so there is nothing to set up. The seed's addresses come from the
demo names, such as `mei-lin-tan` and `kiln-and-co-studio`; Support shows each profile's. Plain
`http://localhost:8081` shows the "no course site here" page.

Hover previews need Mux. With the default local video driver no clip is made.

## Mobile

Open the learner app in Expo Go from the Metro QR code. The app targets the API on the same host as
Metro (port 4400) by default, so a phone on the same Wi-Fi works without configuration. To override,
create `apps/learner/.env` with `EXPO_PUBLIC_API_URL=http://<lan-ip>:4400`.

A phone has no `<address>.localhost`, so name the course site it should open in the same file:
`EXPO_PUBLIC_SITE=mei-lin-tan`. The same setting covers a browser that opens the app by IP address.
Restart Metro after changing it.

## Useful commands

```bash
npm run lint                 # Biome
npx turbo run typecheck test # all packages
npm run check:dupes          # one React / hono copy
npm run db:reset             # drop everything (local only); then db:migrate and db:seed
npm run db:generate -- --name add_x   # new migration; never run drizzle-kit generate directly
```

## Verifying on a phone with Expo Go

The learner app is one codebase for web, iOS and Android. Expo Go (App Store / Play Store) runs it
without a native build as long as only Expo's bundled modules are used, which is the case here.

1. `npm -w apps/learner start` (or `npm run dev` at the root) and make sure the phone is on the same
   Wi-Fi as this machine. The API and Metro are reached through the machine's LAN address: the app
   rewrites `localhost` API URLs to the host that served the bundle, so nothing to configure.
2. Scan the QR code with Expo Go. Sign in with the 6-digit code from the email (Mailpit at
   http://localhost:8025, or the real inbox).
3. Courses → course → Enrol on a free course, or "Continue on web" for a paid one → My Learning →
   trail → lesson (video through `expo-video`, audio through `expo-audio`, text, quiz) → certificate
   (Download PDF opens the system browser; Share uses the native share sheet).
4. Dark mode follows the system setting; the tab bar respects the home-indicator inset.

`npx expo-doctor` in `apps/learner` checks the dependency set against SDK 58, and
`npm run build -w apps/learner` exports the iOS and Android bundles as well as web, so a
native-only bundling error fails CI even though CI has no simulator.
