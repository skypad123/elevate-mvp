import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  certificateFooter,
  classDatesLabel,
  fitClassLine,
  listFallbackFonts,
  renderCertificatePdf,
} from '../src/lib/certificate-pdf'

const base = {
  courseTitle: 'Sourdough from Scratch',
  teacherName: 'Daniel Goh',
  issuedAt: new Date('2026-11-08T04:00:00Z'),
  verifyUrl: 'http://learner.test/c/0123456789ABCDEFGHJK',
  token: '0123456789ABCDEFGHJK',
}
const isPdf = (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'

// A CJK + Tamil capable font that happens to ship with macOS; CI has none, so that case is skipped.
const unicodeFont = '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'

describe('certificate PDF', () => {
  it('renders an A4 landscape certificate with the bundled fonts', async () => {
    const bytes = await renderCertificatePdf({ ...base, learnerName: 'Grace Lim' })
    expect(isPdf(bytes)).toBe(true)
    expect(bytes.length).toBeGreaterThan(5_000)
    expect(bytes.length).toBeLessThan(400_000)
  })

  it('never fails on names the bundled fonts cannot draw', async () => {
    for (const learnerName of ['陈美玲', 'கவிதா ராஜன்', 'Nguyễn Thị Hoa', 'Zoë Ødegård']) {
      const bytes = await renderCertificatePdf(
        { ...base, learnerName, courseTitle: '手绘蜡染：上蜡、染色、收尾' },
        { fallbackFonts: ['/definitely/missing.ttf'] },
      )
      expect(isPdf(bytes)).toBe(true)
    }
  })

  it.skipIf(!existsSync(unicodeFont))(
    'embeds a configured fallback font for Chinese and Tamil names',
    async () => {
      const bytes = await renderCertificatePdf(
        { ...base, learnerName: 'கவிதா ராஜன் · 陈美玲' },
        { fallbackFonts: [unicodeFont] },
      )
      expect(isPdf(bytes)).toBe(true)
      // subset embedding keeps a 22 MB font down to the handful of glyphs used
      expect(bytes.length).toBeLessThan(600_000)
    },
  )

  it('collects fallback fonts from the env var and the bundled folder', async () => {
    const list = await listFallbackFonts(' /a/one.ttf, /b/two.otf ,,')
    expect(list.slice(0, 2)).toEqual(['/a/one.ttf', '/b/two.otf'])
    expect(await listFallbackFonts(undefined)).toEqual([])
  })
})

/** The class line's rule (docs/designs/scheduled-classes-materials.md, S28, S32). */
describe('class certificate line', () => {
  const session = (startsAt: string, endsAt: string) => ({ startsAt, endsAt })
  const SG = 'Asia/Singapore'

  it('labels four sessions with the first and last dates', () => {
    const sessions = [
      session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z'),
      session('2027-03-10T02:00:00.000Z', '2027-03-10T04:00:00.000Z'),
      session('2027-03-17T02:00:00.000Z', '2027-03-17T04:00:00.000Z'),
      session('2027-03-24T02:00:00.000Z', '2027-03-24T04:00:00.000Z'),
    ]
    expect(classDatesLabel({ timeZone: SG, sessions })).toBe(
      '3 March 2027 to 24 March 2027, 4 sessions',
    )
  })

  it('labels one session with one date', () => {
    const sessions = [session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z')]
    expect(classDatesLabel({ timeZone: SG, sessions })).toBe('3 March 2027, 1 session')
  })

  it('labels two sessions on one day with one date', () => {
    const sessions = [
      session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z'),
      session('2027-03-03T06:00:00.000Z', '2027-03-03T08:00:00.000Z'),
    ]
    expect(classDatesLabel({ timeZone: SG, sessions })).toBe('3 March 2027, 2 sessions')
  })

  it('reads the dates in the class’s time zone', () => {
    const sessions = [session('2027-03-02T17:00:00.000Z', '2027-03-02T19:00:00.000Z')]
    expect(classDatesLabel({ timeZone: SG, sessions })).toBe('3 March 2027, 1 session')
    expect(classDatesLabel({ timeZone: 'UTC', sessions })).toBe('2 March 2027, 1 session')
  })

  it('uses the earliest start and the latest end of a list out of order', () => {
    const sessions = [
      session('2027-03-17T02:00:00.000Z', '2027-03-17T04:00:00.000Z'),
      session('2027-03-24T02:00:00.000Z', '2027-03-24T04:00:00.000Z'),
      session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z'),
      session('2027-03-10T02:00:00.000Z', '2027-03-10T04:00:00.000Z'),
    ]
    expect(classDatesLabel({ timeZone: SG, sessions })).toBe(
      '3 March 2027 to 24 March 2027, 4 sessions',
    )
  })

  it('answers an empty string for no session', () => {
    expect(classDatesLabel({ timeZone: SG, sessions: [] })).toBe('')
  })

  /** One unit of width per UTF-16 unit and point of size. */
  const widthAt = (text: string, size: number) => text.length * size
  const TAIL = '3 March 2027, 2 sessions'

  it('keeps a line that fits at size 12 whole, at 12', () => {
    const line = `Saturday wheel (${TAIL})`
    expect(fitClassLine('Saturday wheel', TAIL, widthAt, line.length * 12)).toEqual({
      text: line,
      size: 12,
    })
  })

  it('keeps a line too wide at 12 and not at 10 whole, at 10', () => {
    const line = `Saturday wheel (${TAIL})`
    expect(fitClassLine('Saturday wheel', TAIL, widthAt, line.length * 11)).toEqual({
      text: line,
      size: 10,
    })
  })

  it('cuts the name from the end, keeps the tail whole, and fits as much of the name as it can', () => {
    const name = 'Saturdaywheelthrowingforbeginners'
    const maxWidth = 10 * (`${name} (${TAIL})`.length - 7)
    const fit = fitClassLine(name, TAIL, widthAt, maxWidth)
    expect(fit.size).toBe(10)
    expect(fit.text.endsWith(`... (${TAIL})`)).toBe(true)
    expect(widthAt(fit.text, 10)).toBeLessThanOrEqual(maxWidth)
    const kept = fit.text.slice(0, fit.text.indexOf('...'))
    expect(kept.length).toBeGreaterThan(0)
    expect(name.startsWith(kept)).toBe(true)
    const oneMore = `${name.slice(0, kept.length + 1)}... (${TAIL})`
    expect(widthAt(oneMore, 10)).toBeGreaterThan(maxWidth)
  })

  it('leaves no space before the dots when the cut lands after a space', () => {
    // "Saturday wheel (x)" is 18 wide; "Saturday w... (x)" is 17; "Saturday... (x)" is 15.
    const fit = fitClassLine('Saturday wheel', 'x', widthAt, 10 * 16)
    expect(fit).toEqual({ text: 'Saturday... (x)', size: 10 })
    expect(fit.text).not.toContain(' ...')
  })

  it('cuts a name outside the basic plane at whole code points', () => {
    const name = '𝒜𝒷𝒸𝒹𝑒𝒻𝑔𝒽𝒾𝒿'
    const fit = fitClassLine(name, 'x', widthAt, 10 * 16)
    expect(fit.size).toBe(10)
    expect(fit.text).toBe(`${[...name].slice(0, 4).join('')}... (x)`)
    expect(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(fit.text),
    ).toBe(false)
  })

  it('answers the tail alone for an empty name, and the name alone for an empty tail', () => {
    expect(fitClassLine('', TAIL, widthAt, 1000).text).toBe(TAIL)
    expect(fitClassLine('Saturday wheel', '', widthAt, 1000).text).toBe('Saturday wheel')
  })

  it('has S32’s footer for a class certificate and today’s for a self-paced one', () => {
    expect(certificateFooter(true)).toBe(
      'Recorded as present at every session of this class, and completed the lessons it covers. Single tier, no scheme claim attached.',
    )
    expect(certificateFooter(false)).toBe(
      'Elevate verifies completion of self-directed online courses. Single tier, no scheme claim attached.',
    )
  })

  const cls = {
    name: 'Saturday wheel',
    timeZone: SG,
    sessions: [
      session('2027-03-03T02:00:00.000Z', '2027-03-03T04:00:00.000Z'),
      session('2027-03-10T02:00:00.000Z', '2027-03-10T04:00:00.000Z'),
    ],
  }

  it('renders a class certificate', async () => {
    const bytes = await renderCertificatePdf({ ...base, learnerName: 'Grace Lim', class: cls })
    expect(isPdf(bytes)).toBe(true)
  })

  it('does not throw on a Chinese class name with a missing fallback font', async () => {
    const bytes = await renderCertificatePdf(
      { ...base, learnerName: 'Grace Lim', class: { ...cls, name: '周六拉坯班' } },
      { fallbackFonts: ['/definitely/missing.ttf'] },
    )
    expect(isPdf(bytes)).toBe(true)
  })

  it('does not throw on a class name of 300 characters', async () => {
    const bytes = await renderCertificatePdf({
      ...base,
      learnerName: 'Grace Lim',
      class: { ...cls, name: 'Wheel '.repeat(50) },
    })
    expect(isPdf(bytes)).toBe(true)
  })

  it.skipIf(!existsSync(unicodeFont))(
    'embeds the fallback font for a Chinese learner name and a Chinese class name',
    async () => {
      const bytes = await renderCertificatePdf(
        { ...base, learnerName: '陈美玲', class: { ...cls, name: '周六拉坯班' } },
        { fallbackFonts: [unicodeFont] },
      )
      expect(isPdf(bytes)).toBe(true)
    },
  )
})
