import type { CourseView } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import { canFollow, inSequence, opensWhen, pathMode, sequenceAgain } from './paths'

/** `course('a', 'b<a')`: two lessons, and b waits for a. */
const lessons = (...of: string[]) =>
  of.map((x) => {
    const [id = '', before = ''] = x.split('<')
    return { id, prerequisiteIds: before ? before.split(',') : [] }
  })
const course = (...of: string[]) => ({ lessons: lessons(...of) }) as unknown as CourseView

describe('the order of a course', () => {
  it('is read from its prerequisites', () => {
    expect(pathMode(lessons('a', 'b', 'c'))).toBe('any')
    expect(pathMode(lessons('a', 'b<a', 'c<b'))).toBe('sequence')
    for (const own of [
      ['a', 'b<a', 'c'],
      ['a', 'b<a', 'c<a,b'],
      ['a<b', 'b'],
    ])
      expect(pathMode(lessons(...own)), own.join(' ')).toBe('own')
  })

  it('stays one after another when a lesson is added, moved or deleted, and only then', () => {
    const before = course('a', 'b<a', 'c<b')
    const links = (...of: string[]) =>
      sequenceAgain(before, course(...of))?.map((l) => `${l.lessonId}<${l.prerequisiteId}`)
    expect(links('a', 'b<a', 'c<b', 'd')).toEqual(['b<a', 'c<b', 'd<c'])
    expect(links('b<a', 'a', 'c<b')).toEqual(['a<b', 'c<a'])
    expect(links('a', 'c')).toEqual(['c<a'])
    expect(links('a', 'b<a', 'c<b')).toBeUndefined()
    expect(sequenceAgain(course('a', 'b'), course('a', 'b', 'c'))).toBeNull()
  })

  it('never goes round in a circle', () => {
    const chain = lessons('a', 'b<a', 'c<b')
    expect(canFollow(chain, 'a', 'c')).toBe(false)
    expect(canFollow(chain, 'c', 'a')).toBe(true)
    expect(inSequence(chain)).toHaveLength(2)
  })

  it('is said with the numbers of the lessons', () => {
    const own = lessons('a', 'b', 'c<b,a', 'd<a,b,c')
    expect(own.map((l) => opensWhen(own, l))).toEqual([
      'Opens straight away',
      'Opens straight away',
      'After 1 and 2',
      'After 1, 2 and 3',
    ])
  })
})
