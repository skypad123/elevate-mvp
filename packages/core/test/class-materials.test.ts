import { describe, expect, it } from 'vitest'
import {
  addClassFileSchema,
  setJoiningDetailsSchema,
  setPlanLessonsSchema,
  updateClassFileSchema,
  updateClassSchema,
} from '../src'

const LESSON_A = '11111111-1111-4111-8111-111111111111'
const LESSON_B = '22222222-2222-4222-8222-222222222222'
const BLOCK = '33333333-3333-4333-8333-333333333333'
const MEDIA = '44444444-4444-4444-8444-444444444444'

/** A distinct id per row: the row's index written into the last group. */
const rowId = (index: number) => `55555555-5555-4555-8555-${String(index).padStart(12, '0')}`

describe('setJoiningDetailsSchema', () => {
  it('accepts an https link in any case, trimmed', () => {
    expect(setJoiningDetailsSchema.safeParse({ url: 'https://example.com/room' }).success).toBe(
      true,
    )
    expect(setJoiningDetailsSchema.safeParse({ url: 'HTTPS://example.com/room' }).success).toBe(
      true,
    )
    const trimmed = setJoiningDetailsSchema.safeParse({ url: '  https://example.com/room  ' })
    expect(trimmed.success && trimmed.data.url).toBe('https://example.com/room')
  })

  it('refuses a link that is not https, with the issue on url', () => {
    const result = setJoiningDetailsSchema.safeParse({ url: 'http://example.com' })
    expect(result.success).toBe(false)
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: ['url'], message: 'The link must start with https://' }),
    )
  })

  it('refuses links that are not https URLs, an empty or missing link and one too long', () => {
    for (const url of ['javascript:alert(1)', '/room', 'example.com', '']) {
      expect(setJoiningDetailsSchema.safeParse({ url }).success, url).toBe(false)
    }
    expect(setJoiningDetailsSchema.safeParse({}).success).toBe(false)
    const long = `https://example.com/${'a'.repeat(2049 - 'https://example.com/'.length)}`
    expect(long).toHaveLength(2049)
    expect(setJoiningDetailsSchema.safeParse({ url: long }).success).toBe(false)
  })

  it('accepts a missing, empty or 1000-character note, and refuses 1001', () => {
    const url = 'https://example.com/room'
    expect(setJoiningDetailsSchema.safeParse({ url }).success).toBe(true)
    expect(setJoiningDetailsSchema.safeParse({ url, note: '' }).success).toBe(true)
    expect(setJoiningDetailsSchema.safeParse({ url, note: 'n'.repeat(1000) }).success).toBe(true)
    expect(setJoiningDetailsSchema.safeParse({ url, note: 'n'.repeat(1001) }).success).toBe(false)
  })
})

describe('setPlanLessonsSchema', () => {
  it('accepts an empty list and a blockId of null', () => {
    expect(setPlanLessonsSchema.safeParse({ lessons: [] }).success).toBe(true)
    expect(
      setPlanLessonsSchema.safeParse({
        lessons: [
          { lessonId: LESSON_A, blockId: null },
          { lessonId: LESSON_B, blockId: BLOCK },
        ],
      }).success,
    ).toBe(true)
  })

  it('refuses a lesson listed twice, with the issue on the second row', () => {
    const result = setPlanLessonsSchema.safeParse({
      lessons: [
        { lessonId: LESSON_A, blockId: null },
        { lessonId: LESSON_A, blockId: BLOCK },
      ],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ['lessons', 1, 'lessonId'],
        message: 'This lesson is listed twice',
      }),
    ])
  })

  it('refuses a row with no blockId key, and an id that is not a UUID', () => {
    expect(setPlanLessonsSchema.safeParse({ lessons: [{ lessonId: LESSON_A }] }).success).toBe(
      false,
    )
    expect(
      setPlanLessonsSchema.safeParse({ lessons: [{ lessonId: 'l1', blockId: null }] }).success,
    ).toBe(false)
  })

  it('accepts 500 rows and refuses 501', () => {
    const rows = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ lessonId: rowId(index), blockId: null }))
    expect(setPlanLessonsSchema.safeParse({ lessons: rows(500) }).success).toBe(true)
    expect(setPlanLessonsSchema.safeParse({ lessons: rows(501) }).success).toBe(false)
  })
})

describe('addClassFileSchema', () => {
  const file = (title: string) => ({ mediaAssetId: MEDIA, blockId: BLOCK, title })

  it('refuses an empty title, one of spaces only and one of 121 characters', () => {
    expect(addClassFileSchema.safeParse(file('')).success).toBe(false)
    expect(addClassFileSchema.safeParse(file('   ')).success).toBe(false)
    expect(addClassFileSchema.safeParse(file('t'.repeat(121))).success).toBe(false)
  })

  it('trims the title', () => {
    const result = addClassFileSchema.safeParse(file('  Slides  '))
    expect(result.success && result.data.title).toBe('Slides')
  })

  it('accepts a blockId of null', () => {
    expect(addClassFileSchema.safeParse({ ...file('Slides'), blockId: null }).success).toBe(true)
  })
})

describe('updateClassFileSchema', () => {
  it('refuses an empty change, with one issue at the root', () => {
    const result = updateClassFileSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: [],
        message: 'Send at least one of title, blockId or position',
      }),
    ])
  })

  it('accepts a blockId of null, a title alone and a position of 0', () => {
    expect(updateClassFileSchema.safeParse({ blockId: null }).success).toBe(true)
    expect(updateClassFileSchema.safeParse({ title: 'Slides' }).success).toBe(true)
    expect(updateClassFileSchema.safeParse({ position: 0 }).success).toBe(true)
  })

  it('refuses a negative position and one that is not an integer', () => {
    expect(updateClassFileSchema.safeParse({ position: -1 }).success).toBe(false)
    expect(updateClassFileSchema.safeParse({ position: 1.5 }).success).toBe(false)
  })
})

describe('updateClassSchema removalReason', () => {
  it('accepts no fields', () => {
    expect(updateClassSchema.safeParse({}).success).toBe(true)
  })

  it('trims a reason, and accepts one of 500 characters', () => {
    const result = updateClassSchema.safeParse({ removalReason: ' Venue closed ' })
    expect(result.success && result.data.removalReason).toBe('Venue closed')
    expect(updateClassSchema.safeParse({ removalReason: 'r'.repeat(500) }).success).toBe(true)
  })

  it('refuses an empty reason, one of spaces only and one of 501 characters', () => {
    expect(updateClassSchema.safeParse({ removalReason: '' }).success).toBe(false)
    expect(updateClassSchema.safeParse({ removalReason: '   ' }).success).toBe(false)
    expect(updateClassSchema.safeParse({ removalReason: 'r'.repeat(501) }).success).toBe(false)
  })
})
