// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { coursesLine, dateRange } from './classes'

test('a class on its own says so, and one with courses names them all', () => {
  expect(coursesLine([])).toBe('No course')
  expect(coursesLine([{ title: 'Wheel' }, { title: 'Glazing' }])).toBe('Wheel, Glazing')
})

test('a draft whose sessions have no date yet has no dates to show', () => {
  const timeZone = 'Asia/Singapore'
  expect(dateRange({ firstBlockStartsAt: null, lastBlockEndsAt: null, timeZone })).toBe(
    'No dates yet',
  )
})
