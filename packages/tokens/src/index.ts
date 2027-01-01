/**
 * Elevate design tokens: direction "Lift". Square-cut, plain-spoken and warm, with one thing raised
 * on every screen. One token set feeds three surfaces: the React Native learner app (imports this
 * module directly) and the two Vite portals (consume the generated CSS in dist/). See ADR 015.
 */

export const colorScales = {
  light: {
    canvas: '#F6FAF8',
    surface: '#FFFFFF',
    surfaceMuted: '#EAF2EE',
    surfaceSunken: '#DCE8E2',
    border: '#CDDBD4',
    borderStrong: '#6F867B',
    ink: '#10261F',
    inkSecondary: '#41574D',
    inkTertiary: '#526A5F',
    inkInverse: '#EFF7F3',
    brand: '#0F6B52',
    brandHover: '#0B5742',
    brandTint: '#DBF0E7',
    brandInk: '#FFFFFF',
    brandFg: '#0F6B52',
    accent: '#FF6A3D',
    accentHover: '#FF8660',
    accentTint: '#FFE8DF',
    accentInk: '#10261F',
    accentFg: '#A8350F',
    accentLine: '#DE4B1D',
    success: '#40670F',
    successTint: '#E8F3D2',
    warning: '#7D4E00',
    warningTint: '#FBEBCB',
    danger: '#AE1030',
    dangerHover: '#8E0A25',
    dangerTint: '#FCE2E6',
    dangerInk: '#FFFFFF',
    info: '#1D5AA8',
    infoTint: '#E0ECFB',
    field: '#0B4D3B',
    fieldMuted: '#0F6B52',
    fieldInk: '#F3FAF6',
    overlay: 'rgba(16, 38, 31, 0.52)',
    focus: '#0B5742',
    logoBody: '#0F6B52',
    logoLift: '#FF6A3D',
  },
  dark: {
    canvas: '#0C1612',
    surface: '#14221C',
    surfaceMuted: '#1C2E26',
    surfaceSunken: '#070E0B',
    border: '#2F463C',
    borderStrong: '#728C80',
    ink: '#EFF7F3',
    inkSecondary: '#B6C9C0',
    inkTertiary: '#8FA59A',
    inkInverse: '#10261F',
    brand: '#4CB58F',
    brandHover: '#63C49F',
    brandTint: '#17392E',
    brandInk: '#0A1C16',
    brandFg: '#63C49F',
    accent: '#FF7A50',
    accentHover: '#FF9675',
    accentTint: '#46231A',
    accentInk: '#10261F',
    accentFg: '#FF9A7A',
    accentLine: '#FF7A50',
    success: '#A9D46C',
    successTint: '#2A3A14',
    warning: '#E9B34E',
    warningTint: '#3D2A0E',
    danger: '#FF8C9B',
    dangerHover: '#FFA9B4',
    dangerTint: '#48141F',
    dangerInk: '#10261F',
    info: '#8DBDF7',
    infoTint: '#172C49',
    field: '#0B4D3B',
    fieldMuted: '#0F6B52',
    fieldInk: '#F3FAF6',
    overlay: 'rgba(2, 8, 6, 0.68)',
    focus: '#63C49F',
    logoBody: '#63C49F',
    logoLift: '#FF7A50',
  },
} as const

export type ColorScheme = keyof typeof colorScales
export type ColorToken = keyof (typeof colorScales)['light']
/** A full set of colour tokens (any hex/rgba strings, not the learner literals). */
export type ColorScale = Record<ColorToken, string>

/**
 * Colour roles, for reference when adding tokens or palettes:
 * - `brand` / `brandHover` / `brandInk`: filled controls and the text on them. The Elevate green for
 *   learners; a portal has its own hue.
 * - `brandFg`: brand used as a foreground: text, icons, links. Lighter than `brand` in
 *   dark mode. Use `text-brand-fg`, never `text-brand`, for text.
 * - `accent` / `accentHover` / `accentInk`: the one coloured fill per screen, the go-forward action.
 *   The text on it is `accentInk`, never white. Persimmon for learners, and a brighter step of the
 *   portal's own hue in Teach and Support.
 * - `accentFg`: accent as text or a small icon. `accentLine`: accent as a thin line that carries
 *   meaning (the active tab's bar, progress); 3:1 on `surface`.
 * - `border` is decoration. The outline of a control is `borderStrong`, 3:1 on `surface`.
 * - `field` / `fieldMuted` / `fieldInk`: the deep green ground of big brand moments, such as a
 *   certificate. It does not flip in dark mode.
 * - `focus`: focus rings; must reach 3:1 against `canvas`.
 * - `logoBody` / `logoLift`: the two parts of the logo's mark.
 */

export type PortalId = 'teach' | 'support'

/**
 * The whole palette of each portal, layered on top of `colorScales` by the generated
 * `dist/portal-<id>.css` files. A portal is one hue from its page ground to its logo, and nothing
 * in it is green: Teach is blue, Support is yellow-orange. Red, for errors and deletions, is the
 * one colour from outside the hue.
 *
 * With one hue, status is told by depth and words: `success` is the portal's colour on its light
 * tint, `warning` a much deeper ink on a much stronger tint, `info` a quiet near-neutral.
 */
export const portalPalettes = {
  /** Blue. */
  teach: {
    light: {
      canvas: '#F7FAFF',
      surface: '#FFFFFF',
      surfaceMuted: '#EAF2FC',
      surfaceSunken: '#D9E5F6',
      border: '#C7D6EA',
      borderStrong: '#667E9C',
      ink: '#102239',
      inkSecondary: '#3E536D',
      inkTertiary: '#516682',
      inkInverse: '#F2F7FE',
      brand: '#115FC6',
      brandHover: '#094BA7',
      brandTint: '#CCE2FF',
      brandInk: '#FFFFFF',
      brandFg: '#0E57B6',
      accent: '#58A6F5',
      accentHover: '#7DBAF8',
      accentTint: '#DDECFF',
      accentInk: '#102239',
      accentFg: '#125CA1',
      accentLine: '#2981D7',
      success: '#0E57B6',
      successTint: '#DFEDFE',
      warning: '#082F6C',
      warningTint: '#B6D7FD',
      danger: '#AE1030',
      dangerHover: '#8E0A25',
      dangerTint: '#FCE2E6',
      dangerInk: '#FFFFFF',
      info: '#325178',
      infoTint: '#E5EEF9',
      field: '#08326F',
      fieldMuted: '#114BA0',
      fieldInk: '#F2F7FE',
      overlay: 'rgba(14, 30, 52, 0.52)',
      focus: '#094BA7',
      logoBody: '#115FC6',
      logoLift: '#58A6F5',
    },
    dark: {
      canvas: '#09121C',
      surface: '#121D2B',
      surfaceMuted: '#1B293C',
      surfaceSunken: '#050911',
      border: '#32455D',
      borderStrong: '#718AA9',
      ink: '#F0F5FB',
      inkSecondary: '#BBC9DC',
      inkTertiary: '#95A6BD',
      inkInverse: '#102239',
      brand: '#4E99F0',
      brandHover: '#69ADF8',
      brandTint: '#1C4171',
      brandInk: '#051427',
      brandFg: '#7DB9FC',
      accent: '#6DB3F7',
      accentHover: '#93C7FA',
      accentTint: '#152F4F',
      accentInk: '#051427',
      accentFg: '#93C7FA',
      accentLine: '#6DB3F7',
      success: '#8CC3FC',
      successTint: '#143055',
      warning: '#C6E1FF',
      warningTint: '#1E5196',
      danger: '#FF8C9B',
      dangerHover: '#FFA9B4',
      dangerTint: '#48141F',
      dangerInk: '#051427',
      info: '#ABC0DB',
      infoTint: '#222F3F',
      field: '#08326F',
      fieldMuted: '#114BA0',
      fieldInk: '#F2F7FE',
      overlay: 'rgba(3, 7, 14, 0.68)',
      focus: '#7DB9FC',
      logoBody: '#4E99F0',
      logoLift: '#A3CFFD',
    },
  },
  /** Yellow-orange. White text does not read on it, so its fills carry a dark brown ink. */
  support: {
    light: {
      canvas: '#FDFAF3',
      surface: '#FFFFFF',
      surfaceMuted: '#F8F0E2',
      surfaceSunken: '#F2E2CA',
      border: '#E6D3B8',
      borderStrong: '#917658',
      ink: '#311D03',
      inkSecondary: '#634C32',
      inkTertiary: '#786044',
      inkInverse: '#FBF6F0',
      brand: '#FFA924',
      brandHover: '#F69601',
      brandTint: '#FEDBA5',
      brandInk: '#341A02',
      brandFg: '#924D04',
      accent: '#FEC551',
      accentHover: '#FFD57E',
      accentTint: '#FFE9C3',
      accentInk: '#341A02',
      accentFg: '#924D04',
      accentLine: '#D17705',
      success: '#8E5002',
      successTint: '#FFEAC8',
      warning: '#632B00',
      warningTint: '#FCCD8F',
      danger: '#AE1030',
      dangerHover: '#8E0A25',
      dangerTint: '#FCE2E6',
      dangerInk: '#FFFFFF',
      info: '#67492B',
      infoTint: '#F4ECDE',
      field: '#5F2E01',
      fieldMuted: '#844503',
      fieldInk: '#FEF8EE',
      overlay: 'rgba(42, 24, 6, 0.52)',
      focus: '#864302',
      logoBody: '#CB6A00',
      logoLift: '#FFB843',
    },
    dark: {
      canvas: '#180F08',
      surface: '#25190F',
      surfaceMuted: '#352417',
      surfaceSunken: '#0E0804',
      border: '#543F2D',
      borderStrong: '#9D816C',
      ink: '#F9F3EF',
      inkSecondary: '#D5C4B8',
      inkTertiary: '#B4A091',
      inkInverse: '#301C0B',
      brand: '#FCAA2B',
      brandHover: '#FEC25D',
      brandTint: '#633805',
      brandInk: '#231103',
      brandFg: '#FBBA52',
      accent: '#FFCC5F',
      accentHover: '#FFD985',
      accentTint: '#462803',
      accentInk: '#231103',
      accentFg: '#FECC69',
      accentLine: '#FCAA2B',
      success: '#F4C170',
      successTint: '#4C2C03',
      warning: '#F9DCA3',
      warningTint: '#844602',
      danger: '#FF8C9B',
      dangerHover: '#FFA9B4',
      dangerTint: '#48141F',
      dangerInk: '#231103',
      info: '#D2BDA1',
      infoTint: '#382B1D',
      field: '#5F2E01',
      fieldMuted: '#844503',
      fieldInk: '#FEF8EE',
      overlay: 'rgba(12, 7, 2, 0.68)',
      focus: '#FBBA52',
      logoBody: '#F38F17',
      logoLift: '#FED16D',
    },
  },
} as const satisfies Record<PortalId, Record<ColorScheme, ColorScale>>

/** 4px-based spacing scale. Keys are multiples of 4 (so `space[4]` is 16px). */
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
} as const

export const radii = {
  /** Badges, checkboxes, tab segments. */
  sm: 4,
  /** Buttons, inputs, chips, icon buttons, nav items. */
  control: 8,
  card: 12,
  lg: 16,
  /** Avatars and spinners only. */
  pill: 999,
} as const

/**
 * One set of component sizes for the learner app and the two portals. The portals read them as
 * Tailwind spacing names (`h-control-md`, `size-avatar-lg`).
 */
export const sizes = {
  controlSm: 36,
  controlMd: 44,
  controlLg: 52,
  avatarSm: 28,
  avatarMd: 40,
  avatarLg: 56,
  /** Height of the logo's mark. `logoXs` is for a portal's sidebar, beside the portal's name. */
  logoXs: 20,
  logoSm: 24,
  logoMd: 32,
  logoLg: 40,
  badge: 24,
  /** Thickness of the lift line: active tab, progress, open lesson. */
  lift: 4,
  cardPad: 20,
} as const

/**
 * One family sets everything. On web it comes from Google Fonts (portals) or the bundled files
 * (learner app); on native the learner app registers the files under the names in `fontFaces`.
 * Its figures share one width by default, so prices and tables line up without a mono.
 */
export const fontFamily = 'Familjen Grotesk'

export const fontFaces = {
  400: 'FamiljenGrotesk-Regular',
  500: 'FamiljenGrotesk-Medium',
  600: 'FamiljenGrotesk-SemiBold',
  700: 'FamiljenGrotesk-Bold',
} as const

export const fontStacks = {
  sans: '"Familjen Grotesk", system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
  /** For code and machine ids only. */
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as const

export type TypeStyle = {
  size: number
  lineHeight: number
  weight: keyof typeof fontFaces
  /** In em. Not applied to Chinese text, which needs no tightening. */
  letterSpacing?: number
}

export const typeScale = {
  display: { size: 52, lineHeight: 54, weight: 700, letterSpacing: -0.03 },
  h1: { size: 34, lineHeight: 38, weight: 700, letterSpacing: -0.025 },
  h2: { size: 25, lineHeight: 30, weight: 700, letterSpacing: -0.02 },
  h3: { size: 19, lineHeight: 26, weight: 600, letterSpacing: -0.01 },
  bodyLg: { size: 19, lineHeight: 30, weight: 400 },
  body: { size: 17, lineHeight: 26, weight: 400 },
  bodyStrong: { size: 17, lineHeight: 26, weight: 600 },
  small: { size: 15, lineHeight: 22, weight: 400 },
  smallStrong: { size: 15, lineHeight: 22, weight: 600 },
  /** Short labels: badges, tab names. */
  caption: { size: 13, lineHeight: 18, weight: 600 },
  /** A quiet second line: an address under a name, a file's size, a time. */
  note: { size: 13, lineHeight: 18, weight: 400 },
  /** A quiet label above a title or a figure. Sentence case, in `inkSecondary`. */
  eyebrow: { size: 14, lineHeight: 20, weight: 600 },
  price: { size: 21, lineHeight: 26, weight: 600, letterSpacing: -0.01 },
} as const satisfies Record<string, TypeStyle>

export type TypeScaleKey = keyof typeof typeScale

export const shadows = {
  /** The single soft shadow, for things that truly float: menus, dialogs, toasts. */
  float: {
    light: {
      css: '0 10px 28px rgba(16, 38, 31, 0.14)',
      native: {
        shadowColor: '#10261F',
        shadowOpacity: 0.14,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 10 },
        elevation: 6,
      },
    },
    dark: {
      css: '0 10px 28px rgba(0, 0, 0, 0.5)',
      native: {
        shadowColor: '#000000',
        shadowOpacity: 0.5,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 10 },
        elevation: 6,
      },
    },
  },
} as const

/** The same shadow in each portal's own ink; in dark mode it is the shared black one. */
export const portalShadows = {
  teach: '0 10px 28px rgba(16, 34, 57, 0.14)',
  support: '0 10px 28px rgba(49, 29, 3, 0.14)',
} as const satisfies Record<PortalId, string>

/**
 * The logo's mark on its 14 by 16 grid: an E whose top bar has been lifted clear by one bar.
 * `body` takes `logoBody` (or `fieldInk` on a field), `lift` takes `logoLift`.
 */
export const logoMark = {
  width: 14,
  height: 16,
  body: 'M3 3H6V7H11V10H6V13H14V16H0V13H3Z',
  lift: 'M7 0H14V3H7Z',
} as const

/**
 * The name set in outlines (Familjen Grotesk Bold; a portal's own name in Regular), so the logo is
 * the same on every device and before the font has loaded. Drawn at the mark scaled by 4: the mark
 * is 56 by 64 at the left, and every word stands on the baseline at y = 64.
 */
export const logoWords = {
  height: 64,
  markScale: 4,
  elevate: {
    x: 76,
    /** Width of the whole logo, mark included. */
    width: 329,
    d: 'M5.07 0V-52H40.53V-43.2H16.13V-31.73H34.93V-23.6H16.13V-8.8H40.93V0ZM50.44 0Q48.57 -2.13 47.81 -4.83Q47.04 -7.53 47.04 -11.93V-53.33H57.84V-13.07Q57.84 -8 58.97 -5.17Q60.11 -2.33 61.97 -0.4V0ZM83.08 1Q73.61 1 68.65 -4.67Q63.68 -10.33 63.68 -20.07Q63.68 -26.6 65.91 -31.27Q68.15 -35.93 72.45 -38.47Q76.75 -41 82.95 -41Q91.88 -41 96.65 -35.6Q101.41 -30.2 101.41 -19.73V-17.47H74.21Q74.55 -12.4 76.85 -9.5Q79.15 -6.6 83.08 -6.6Q86.21 -6.6 88.11 -8.47Q90.01 -10.33 90.61 -12.8H100.88Q100.28 -9.13 98.21 -6Q96.15 -2.87 92.41 -0.93Q88.68 1 83.08 1ZM74.21 -24.27H90.88Q90.61 -28.8 88.61 -31.3Q86.61 -33.8 82.88 -33.8Q79.21 -33.8 76.98 -31.43Q74.75 -29.07 74.21 -24.27ZM113.32 0 101.79 -39.6V-40H112.72L121.32 -8.8H122.92L131.59 -40H141.52V-39.6L129.99 0ZM159.09 0.8Q153.49 0.8 149.89 -1.9Q146.29 -4.6 144.56 -9.33Q142.83 -14.07 142.83 -20.07Q142.83 -26.27 144.59 -30.93Q146.36 -35.6 149.96 -38.2Q153.56 -40.8 159.03 -40.8Q163.23 -40.8 165.93 -39.17Q168.63 -37.53 170.03 -34.8H171.63V-40H181.63V0H171.63V-5.2H170.03Q168.63 -2.67 165.96 -0.93Q163.29 0.8 159.09 0.8ZM161.89 -6.8Q165.96 -6.8 168.39 -10.37Q170.83 -13.93 170.83 -20Q170.83 -26.13 168.39 -29.67Q165.96 -33.2 161.89 -33.2Q158.23 -33.2 156.13 -29.9Q154.03 -26.6 154.03 -20Q154.03 -13.4 156.13 -10.1Q158.23 -6.8 161.89 -6.8ZM195.6 0Q194.07 -1.8 193.17 -4.33Q192.27 -6.87 192.27 -11.93V-32.4H186.8V-40H192.4V-50H203V-40H209.47V-32.4H203V-13.07Q203 -7.8 204.2 -5Q205.4 -2.2 207.07 -0.4V0ZM231.37 1Q221.91 1 216.94 -4.67Q211.97 -10.33 211.97 -20.07Q211.97 -26.6 214.21 -31.27Q216.44 -35.93 220.74 -38.47Q225.04 -41 231.24 -41Q240.17 -41 244.94 -35.6Q249.71 -30.2 249.71 -19.73V-17.47H222.51Q222.84 -12.4 225.14 -9.5Q227.44 -6.6 231.37 -6.6Q234.51 -6.6 236.41 -8.47Q238.31 -10.33 238.91 -12.8H249.17Q248.57 -9.13 246.51 -6Q244.44 -2.87 240.71 -0.93Q236.97 1 231.37 1ZM222.51 -24.27H239.17Q238.91 -28.8 236.91 -31.3Q234.91 -33.8 231.17 -33.8Q227.51 -33.8 225.27 -31.43Q223.04 -29.07 222.51 -24.27Z',
  },
  suffixes: {
    Teach: {
      x: 345.71,
      width: 549,
      d: 'M19.27 0V-45.73H2V-52H44V-45.73H26.73V0ZM61.17 1Q52.37 1 47.81 -4.77Q43.24 -10.53 43.24 -20Q43.24 -26.27 45.27 -30.97Q47.31 -35.67 51.27 -38.33Q55.24 -41 61.11 -41Q69.31 -41 73.61 -35.67Q77.91 -30.33 77.91 -20.2V-18.13H50.24Q50.57 -12.27 53.27 -8.5Q55.97 -4.73 61.24 -4.73Q65.04 -4.73 67.37 -6.87Q69.71 -9 70.71 -12.8H77.51Q76.64 -8.73 74.64 -5.63Q72.64 -2.53 69.31 -0.77Q65.97 1 61.17 1ZM50.31 -23.33H70.91Q70.71 -29.13 68.11 -32.2Q65.51 -35.27 61.04 -35.27Q56.31 -35.27 53.61 -32.13Q50.91 -29 50.31 -23.33ZM98.28 1Q93.15 1 89.55 -1.6Q85.95 -4.2 84.05 -8.9Q82.15 -13.6 82.15 -20Q82.15 -26.4 84.05 -31.1Q85.95 -35.8 89.58 -38.4Q93.21 -41 98.41 -41Q102.95 -41 105.65 -39.1Q108.35 -37.2 109.41 -34.8H111.01V-40H117.41V0H111.01V-5.2H109.41Q108.35 -2.8 105.61 -0.9Q102.88 1 98.28 1ZM99.55 -5Q104.55 -5 107.48 -9.13Q110.41 -13.27 110.41 -20Q110.41 -26.73 107.48 -30.87Q104.55 -35 99.55 -35Q94.68 -35 92.08 -31.07Q89.48 -27.13 89.48 -20Q89.48 -12.87 92.08 -8.93Q94.68 -5 99.55 -5ZM141.79 1Q133.12 1 128.75 -4.77Q124.39 -10.53 124.39 -20Q124.39 -29.6 128.82 -35.3Q133.25 -41 141.79 -41Q148.79 -41 153.09 -37.1Q157.39 -33.2 158.32 -26H151.32Q150.72 -30.27 148.39 -32.7Q146.05 -35.13 141.99 -35.13Q136.72 -35.13 134.22 -31.07Q131.72 -27 131.72 -20Q131.72 -13 134.22 -8.93Q136.72 -4.87 141.99 -4.87Q146.05 -4.87 148.39 -7.3Q150.72 -9.73 151.32 -14H158.32Q157.25 -6.73 152.99 -2.87Q148.72 1 141.79 1ZM164.69 0V-53.33H171.89V-34.8H173.49Q174.96 -37.8 177.49 -39.4Q180.03 -41 183.89 -41Q190.76 -41 193.93 -36.7Q197.09 -32.4 197.09 -25.67V0H189.89V-24.13Q189.89 -29.33 188.03 -32.1Q186.16 -34.87 182.23 -34.87Q177.36 -34.87 174.63 -31.03Q171.89 -27.2 171.89 -21.53V0Z',
    },
    Support: {
      x: 345.71,
      width: 606,
      d: 'M23.8 1Q18.73 1 14.9 -0.4Q11.07 -1.8 8.43 -4.3Q5.8 -6.8 4.37 -10.13Q2.93 -13.47 2.67 -17.33H9.87Q10.07 -14.27 11.67 -11.43Q13.27 -8.6 16.37 -6.8Q19.47 -5 24.13 -5Q29.2 -5 32.07 -7.23Q34.93 -9.47 34.93 -13.33Q34.93 -17.2 32.17 -19.27Q29.4 -21.33 25.2 -22.73L20.2 -24.4Q16.4 -25.67 12.93 -27.37Q9.47 -29.07 7.27 -31.87Q5.07 -34.67 5.07 -39.2Q5.07 -43.6 7.2 -46.67Q9.33 -49.73 13.13 -51.37Q16.93 -53 21.93 -53Q28 -53 31.93 -50.83Q35.87 -48.67 37.87 -45.13Q39.87 -41.6 40.13 -37.33H32.93Q32.73 -39.8 31.57 -42Q30.4 -44.2 28 -45.6Q25.6 -47 21.67 -47Q17.4 -47 14.83 -45.1Q12.27 -43.2 12.27 -39.87Q12.27 -36.13 15.23 -34.13Q18.2 -32.13 22.33 -30.8L27.4 -29.13Q31.2 -27.93 34.57 -26.2Q37.93 -24.47 40.03 -21.63Q42.13 -18.8 42.13 -14.07Q42.13 -6.87 37.13 -2.93Q32.13 1 23.8 1ZM62.11 1Q55.11 1 51.94 -3.33Q48.77 -7.67 48.77 -14.33V-40H55.97V-15.87Q55.97 -10.67 57.84 -7.9Q59.71 -5.13 63.64 -5.13Q68.57 -5.13 71.27 -8.97Q73.97 -12.8 73.97 -18.47V-40H81.17V0H74.77V-6H73.17Q72.11 -2.67 69.27 -0.83Q66.44 1 62.11 1ZM90.88 13.33V-40H97.28V-34.8H98.88Q99.95 -37.2 102.68 -39.1Q105.41 -41 110.01 -41Q115.15 -41 118.75 -38.43Q122.35 -35.87 124.25 -31.13Q126.15 -26.4 126.15 -20Q126.15 -13.67 124.25 -8.93Q122.35 -4.2 118.78 -1.6Q115.21 1 110.15 1Q106.08 1 103.55 -0.6Q101.01 -2.2 99.68 -4.8H98.08V13.33ZM108.75 -5Q113.61 -5 116.21 -8.93Q118.81 -12.87 118.81 -20Q118.81 -27.13 116.21 -31.07Q113.61 -35 108.75 -35Q103.75 -35 100.81 -30.87Q97.88 -26.73 97.88 -20Q97.88 -13.27 100.81 -9.13Q103.75 -5 108.75 -5ZM133.12 13.33V-40H139.52V-34.8H141.12Q142.19 -37.2 144.92 -39.1Q147.65 -41 152.25 -41Q157.39 -41 160.99 -38.43Q164.59 -35.87 166.49 -31.13Q168.39 -26.4 168.39 -20Q168.39 -13.67 166.49 -8.93Q164.59 -4.2 161.02 -1.6Q157.45 1 152.39 1Q148.32 1 145.79 -0.6Q143.25 -2.2 141.92 -4.8H140.32V13.33ZM150.99 -5Q155.85 -5 158.45 -8.93Q161.05 -12.87 161.05 -20Q161.05 -27.13 158.45 -31.07Q155.85 -35 150.99 -35Q145.99 -35 143.05 -30.87Q140.12 -26.73 140.12 -20Q140.12 -13.27 143.05 -9.13Q145.99 -5 150.99 -5ZM190.63 1Q181.49 1 177.06 -4.7Q172.63 -10.4 172.63 -20Q172.63 -29.6 177.06 -35.3Q181.49 -41 190.63 -41Q199.76 -41 204.19 -35.3Q208.63 -29.6 208.63 -20Q208.63 -10.4 204.19 -4.7Q199.76 1 190.63 1ZM190.63 -4.87Q196.16 -4.87 198.73 -8.93Q201.29 -13 201.29 -20Q201.29 -27 198.73 -31.07Q196.16 -35.13 190.63 -35.13Q185.09 -35.13 182.53 -31.07Q179.96 -27 179.96 -20Q179.96 -13 182.53 -8.93Q185.09 -4.87 190.63 -4.87ZM215.73 0V-40H222.13V-33.2H223.73Q224.13 -34.87 225.13 -36.53Q226.13 -38.2 228.33 -39.3Q230.53 -40.4 234.53 -40.4H235.87V-33.6H233.87Q227.87 -33.6 225.4 -30.5Q222.93 -27.4 222.93 -20.8V0ZM246.84 0Q245.37 -1.8 244.47 -4.33Q243.57 -6.87 243.57 -11.93V-34.4H238.11V-40H243.71V-50H250.64V-40H257.44V-34.4H250.77V-13.07Q250.77 -7.6 251.94 -4.9Q253.11 -2.2 254.77 -0.4V0Z',
    },
  },
} as const

export type LogoSuffix = keyof typeof logoWords.suffixes

export const breakpoints = {
  sm: 480,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
  '3xl': 1920,
} as const

export const motion = {
  duration: { fast: 160, base: 200, slow: 240 },
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
  /** Content enters by fading in while rising this many px. */
  rise: 8,
} as const

/**
 * Pages have no maximum width: a page fills the window beside the menu and gains columns as it
 * grows (ADR 015). Only running text and a lone form stop, at `readingMaxWidth`.
 */
export const layout = {
  /** The student site only, until its pages are laid out for the full width. */
  contentMaxWidth: 1200,
  readingMaxWidth: 680,
  sidebarWidth: 248,
} as const

export const tokens = {
  colorScales,
  space,
  radii,
  sizes,
  fontFamily,
  fontFaces,
  fontStacks,
  typeScale,
  shadows,
  logoMark,
  logoWords,
  breakpoints,
  motion,
  layout,
} as const

export type Tokens = typeof tokens
