import { describe, expect, it } from 'vitest'
import { accessChange, chosenFrom, forRole, NO_ACCESS, nothingChosen } from './member-access'

const courses = [
  { id: 'a', name: 'Glazing' },
  { id: 'b', name: 'Porcelain' },
]
const classes = [{ id: 'x', name: 'Raku' }]
const some = { ...NO_ACCESS, courseGroupIds: ['a'], classIds: ['x'] }

describe('what a role takes of a choice', () => {
  it('gives a superadmin nothing of their own, and a standard member no classes', () => {
    expect(forRole('superadmin', { ...some, allCourses: true })).toEqual(NO_ACCESS)
    expect(forRole('member', { ...some, allClasses: true })).toEqual({
      ...NO_ACCESS,
      courseGroupIds: ['a'],
    })
    expect(forRole('admin', some)).toEqual(some)
  })
  it('names nothing beside "every"', () => {
    expect(forRole('admin', { ...some, allCourses: true, allClasses: true })).toEqual({
      ...NO_ACCESS,
      allCourses: true,
      allClasses: true,
    })
  })
})

describe('what saving changes', () => {
  it('names what is added and what is taken away', () => {
    expect(accessChange(some, { ...NO_ACCESS, courseGroupIds: ['b'] }, courses, classes)).toEqual({
      added: ['Porcelain'],
      removed: ['Glazing', 'Raku'],
      everyCourse: null,
      everyClass: null,
      count: 3,
    })
  })
  it('takes nothing away from someone who gets every course', () => {
    const after = { ...some, allCourses: true, courseGroupIds: [] }
    expect(accessChange(some, after, courses, classes)).toMatchObject({
      removed: [],
      everyCourse: 'added',
      count: 1,
    })
    expect(accessChange(after, some, courses, classes)).toMatchObject({
      added: ['Glazing'],
      everyCourse: 'removed',
    })
  })
  it('is nothing when a box is ticked and cleared again', () => {
    expect(accessChange(some, { ...some }, courses, classes).count).toBe(0)
  })
})

it('knows who was given nothing', () => {
  const none = { allCourses: false, allClasses: false, courses: [], classes: [] }
  expect(nothingChosen('admin', none)).toBe(true)
  expect(nothingChosen('superadmin', none)).toBe(false)
  expect(nothingChosen('member', { ...none, allCourses: true })).toBe(false)
  expect(
    chosenFrom({ ...none, courses: [{ versionGroupId: 'a', title: 'Glazing' }] }).courseGroupIds,
  ).toEqual(['a'])
})
