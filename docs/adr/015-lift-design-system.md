# ADR 015 — One look, "Lift": one hue per portal, one typeface, one set of sizes

**Status:** proposed · 2026-12-31

It replaces the "Atelier" look of [ADR 008](008-theming-preferences-i18n.md). How palettes,
preferences and languages work there is unchanged.

## Context

The learner app and the portals had drifted apart. Buttons, inputs, avatars and the logo had different
heights in the app and in the portals. Three typefaces were loaded, and the mono was used for
prices, labels and email addresses. The logo was a stock chevron in a tile.

## Decision

- **One hue per portal.** The learner app is Elevate's green with a persimmon accent. Teach is all
  blue and Support all yellow-orange, from the page ground and the inks to the buttons, the logo and
  the tab icon. `portalPalettes` therefore holds every colour token for each portal, in light and
  dark, and `portalShadows` its shadow. Nothing in a portal is green; a test in
  `packages/tokens/test/palettes.test.ts` checks the hue of every token. The one colour from outside
  the hue is red, for errors and deletions. (The first version of this ADR shared the green and gave
  each portal only an accent; with the portals running, the two hues competed.)
- **In a portal, status is told by depth and words.** `success` is the portal's colour on its light
  tint. `warning` is a much deeper ink on a stronger tint, and its badge carries an icon. White text
  does not read on yellow-orange, so Support's fills carry a dark brown ink.
- **The accent is spent once.** One accent-filled control per screen, the go-forward action. The
  text on it is `accentInk`, never white. Accent as text is `accentFg`; accent as a thin line that
  carries meaning is `accentLine`, which reaches 3:1.
- **One thing is lifted.** The logo is an E whose top bar has been lifted clear, and the same bar
  marks where a person is: on top of the open tab, above the certificate, along progress. An active
  tab carries its bar on top, never underneath.
- **One typeface**, Familjen Grotesk (SIL Open Font License). Its figures share one width, so prices
  and tables line up without a mono. A mono is for code and machine ids only and is the device's
  own. Labels are in sentence case; nothing is set in capitals. At 13 px, `caption` (semibold) is for
  badges and tab names and `note` (regular) for the quiet second line under a name. The portals load the font from
  Google Fonts. The learner app bundles the four files in `apps/learner/assets/fonts`, with the
  licence beside them, and registers each weight under its own name.
- **Chinese keeps its own setting.** Headings get no negative tracking and a line height of at least
  1.3 times their size, in the learner's theme and in the portals' generated CSS.
- **One set of sizes**, `sizes` in `packages/tokens`: controls 36, 44 and 52, avatars 28, 40 and 56,
  the logo's mark 20, 24, 32 and 40. The portals read them as Tailwind names (`h-control-md`).
  Corners are 4, 8, 12 and 16; full rounding is for avatars and spinners.
- **Flat on the page.** A card is a hairline and no shadow. The one shadow is for menus, dialogs and
  toasts.
- **A disabled button turns grey, not faint**, so its label still reads.
- **A page uses the whole window.** No page has a maximum width, in the portals or on a course
  site. What changes with the window is how many columns a page has (`breakpoints` up to `3xl`,
  1920), never how long a line or a lone field gets: running text stops at `readingMaxWidth`. A list
  is one table across the page. A record is its main content beside a side column of set width, so
  each extra pixel goes to the main content, and its widest table has a row to itself. A long form
  has its section titles on the left and its fields in columns. The pieces are in
  `packages/web-ui/src/components/Layout.tsx` for the portals, and `Split`, `Grid` and
  `columnsFor` in the learner app.
- **A page that is one short form or message stays narrow**, because width would only stretch it:
  signing in, a sign-in link that failed, an invitation, checking in to a class, a finished
  payment, a page that is not there, and every dialog. Signing in and an invitation fill the other half of a
  wide window with the portal's colour (`SplitPage`, `SignInFrame`).
- **The logo is outlines, not text.** `logoMark` and `logoWords` in `packages/tokens` hold the paths
  that both `Logo` components draw.

## Consequences

- `--font-display`, the `family` and `uppercase` fields of `typeScale`, and the `tone` of the
  learner's `ProgressBar` are gone.
- The emails and the certificate PDF keep the Atelier look, so a certificate looks
  different on screen and in the file until they follow.
- The learner's icons and splash are part of the native build: installed apps show them only after a
  new build.
- On a device with no bold Chinese fallback for a custom font, Chinese headings show in regular
  weight, as before.
