import { describe, expect, it } from 'vitest'
import { type ColorScale, type ColorToken, colorScales, portalPalettes } from '../src/index'

/** WCAG 2.x relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`expected #rrggbb, got ${hex}`)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(m[1]!.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (l1 + 0.05) / (l2 + 0.05)
}

const tokenNames = Object.keys(colorScales.light) as ColorToken[]

/** Every scheme a surface can end up with: the learner palette plus each portal layered on top. */
const resolved: Record<string, ColorScale> = {
  'learner/light': colorScales.light,
  'learner/dark': colorScales.dark,
}
for (const [id, palette] of Object.entries(portalPalettes)) {
  resolved[`${id}/light`] = { ...colorScales.light, ...palette.light }
  resolved[`${id}/dark`] = { ...colorScales.dark, ...palette.dark }
}

describe('portalPalettes', () => {
  it('only override known colour tokens', () => {
    for (const palette of Object.values(portalPalettes)) {
      for (const scheme of [palette.light, palette.dark]) {
        for (const key of Object.keys(scheme)) expect(tokenNames).toContain(key)
      }
    }
  })

  it('override the same tokens in light and dark so forced themes stay consistent', () => {
    for (const [id, palette] of Object.entries(portalPalettes)) {
      expect(Object.keys(palette.light).sort(), id).toEqual(Object.keys(palette.dark).sort())
    }
  })

  it('light and dark scales expose the same tokens', () => {
    expect(Object.keys(colorScales.dark).sort()).toEqual([...tokenNames].sort())
  })
})

/** Hue in degrees, or null for a colour too close to grey to have one. */
function hue(value: string): number | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1]
  const [r, g, b] = (
    hex
      ? [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
      : value.match(/\d+/g)!.slice(0, 3).map(Number)
  ) as [number, number, number]
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range < 3) return null
  const h = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range
  return (h * 60 + 360) % 360
}

describe('a portal is one hue', () => {
  const range = { teach: [203, 222], support: [22, 46] } as const
  for (const [id, palette] of Object.entries(portalPalettes)) {
    const [from, to] = range[id as keyof typeof range]
    it(`${id}: every colour but red stays in it, so nothing is green`, () => {
      for (const [scheme, scale] of Object.entries<ColorScale>(palette))
        for (const [token, value] of Object.entries(scale)) {
          if (/^danger(Hover|Tint)?$/.test(token)) continue
          const h = hue(value)
          if (h === null) continue
          expect(h, `${scheme} ${token} ${value}`).toBeGreaterThanOrEqual(from)
          expect(h, `${scheme} ${token} ${value}`).toBeLessThanOrEqual(to)
        }
    })
  }

  it('a warning is told from a success by depth, since both share the hue', () => {
    for (const palette of Object.values(portalPalettes))
      for (const c of [palette.light, palette.dark])
        expect(contrast(c.warningTint, c.successTint)).toBeGreaterThanOrEqual(1.2)
  })
})

describe('contrast', () => {
  for (const [name, c] of Object.entries(resolved)) {
    describe(name, () => {
      it('text on a brand fill (brandInk on brand) is AA', () => {
        expect(contrast(c.brandInk, c.brand)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.brandInk, c.brandHover)).toBeGreaterThanOrEqual(4.5)
      })
      it('brand foreground on surface and canvas is AA', () => {
        expect(contrast(c.brandFg, c.surface)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.brandFg, c.canvas)).toBeGreaterThanOrEqual(4.5)
      })
      it('brand foreground on its tint is AA', () => {
        expect(contrast(c.brandFg, c.brandTint)).toBeGreaterThanOrEqual(4.5)
      })
      it('text on an accent fill (accentInk on accent and accentHover) is AA', () => {
        expect(contrast(c.accentInk, c.accent)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.accentInk, c.accentHover)).toBeGreaterThanOrEqual(4.5)
      })
      it('accent foreground on surface, canvas and its tint is AA', () => {
        expect(contrast(c.accentFg, c.surface)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.accentFg, c.canvas)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.accentFg, c.accentTint)).toBeGreaterThanOrEqual(4.5)
      })
      it('every ink on canvas, surface and surfaceMuted is AA', () => {
        for (const ink of [c.ink, c.inkSecondary, c.inkTertiary])
          for (const ground of [c.canvas, c.surface, c.surfaceMuted])
            expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5)
      })
      it('the sidebar (ink and inkSecondary on accentTint) is AA', () => {
        expect(contrast(c.ink, c.accentTint)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.inkSecondary, c.accentTint)).toBeGreaterThanOrEqual(4.5)
      })
      it('status text on its tint and on surface is AA', () => {
        for (const [fg, tint] of [
          [c.success, c.successTint],
          [c.warning, c.warningTint],
          [c.danger, c.dangerTint],
          [c.info, c.infoTint],
        ] as const) {
          expect(contrast(fg, tint)).toBeGreaterThanOrEqual(4.5)
          expect(contrast(fg, c.surface)).toBeGreaterThanOrEqual(4.5)
        }
      })
      it('text on a danger fill (dangerInk on danger and dangerHover) is AA', () => {
        expect(contrast(c.dangerInk, c.danger)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.dangerInk, c.dangerHover)).toBeGreaterThanOrEqual(4.5)
      })
      it('text on a field (fieldInk on field and fieldMuted) is AA', () => {
        expect(contrast(c.fieldInk, c.field)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.fieldInk, c.fieldMuted)).toBeGreaterThanOrEqual(4.5)
      })
      it('control outlines and accent lines are visible on surface (3:1)', () => {
        expect(contrast(c.borderStrong, c.surface)).toBeGreaterThanOrEqual(3)
        expect(contrast(c.accentLine, c.surface)).toBeGreaterThanOrEqual(3)
      })
      it('the logo is visible on the canvas and in the sidebar (3:1)', () => {
        expect(contrast(c.logoBody, c.canvas)).toBeGreaterThanOrEqual(3)
        expect(contrast(c.logoBody, c.accentTint)).toBeGreaterThanOrEqual(3)
      })
      it('focus ring is visible against the canvas (3:1)', () => {
        expect(contrast(c.focus, c.canvas)).toBeGreaterThanOrEqual(3)
      })
    })
  }
})
