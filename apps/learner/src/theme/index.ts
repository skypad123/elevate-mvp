import type { Locale } from '@elevate/core'
import {
  breakpoints,
  type ColorScheme,
  type ColorToken,
  colorScales,
  fontFaces,
  layout,
  motion,
  radii,
  sizes,
  space,
  type TypeScaleKey,
  type TypeStyle,
  typeScale,
} from '@elevate/tokens'
import { Platform, type TextStyle } from 'react-native'

export type ThemeColors = Record<ColorToken, string>

export type Theme = {
  scheme: ColorScheme
  colors: ThemeColors
  space: typeof space
  radii: typeof radii
  sizes: typeof sizes
  text: Record<TypeScaleKey, TextStyle>
  /** Family names by weight. A custom font on native has no bold of its own to fall back on. */
  fonts: typeof fontFaces
  /** The device's own mono, for code only. */
  codeFont: string
  breakpoints: typeof breakpoints
  layout: typeof layout
  motion: typeof motion
}

/** RN 0.87+ types style props as readonly; use this when building a style up field by field. */
export type MutableTextStyle = { -readonly [K in keyof TextStyle]: TextStyle[K] }

/** Chinese characters fill their box, so a heading needs more air than the Latin setting gives it. */
const CHINESE_HEADING_LINE = 1.3

function buildTextStyles(colors: ThemeColors, locale: Locale): Record<TypeScaleKey, TextStyle> {
  const entries = Object.entries<TypeStyle>(typeScale).map(([key, style]) => {
    const text: MutableTextStyle = {
      fontFamily: fontFaces[style.weight],
      fontSize: style.size,
      lineHeight:
        locale === 'zh'
          ? Math.max(style.lineHeight, Math.round(style.size * CHINESE_HEADING_LINE))
          : style.lineHeight,
      color: colors.ink,
    }
    if (style.letterSpacing && locale !== 'zh')
      text.letterSpacing = style.size * style.letterSpacing
    return [key, text]
  })
  return Object.fromEntries(entries) as Record<TypeScaleKey, TextStyle>
}

export function buildTheme(scheme: ColorScheme, locale: Locale = 'en'): Theme {
  const colors: ThemeColors = colorScales[scheme]
  return {
    scheme,
    colors,
    space,
    radii,
    sizes,
    text: buildTextStyles(colors, locale),
    fonts: fontFaces,
    codeFont: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    breakpoints,
    layout,
    motion,
  }
}

export { breakpoints, radii, space }
