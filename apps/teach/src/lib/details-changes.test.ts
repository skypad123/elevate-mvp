import type { CourseView } from '@elevate/core'
import { describe, expect, it } from 'vitest'
import { detailsChanges, detailsOf } from './details-changes'

const course = {
  title: 'Sourdough',
  summary: null,
  category: 'food-drink',
  descriptionJson: null,
  priceCents: 8900,
} as CourseView

describe('what the details form saves', () => {
  it('sends nothing that was not changed', () => {
    expect(detailsChanges(course, detailsOf(course))).toEqual({
      patch: {},
      priceCents: null,
      invalid: false,
    })
  })
  it('sends only the fields that changed', () => {
    const form = { ...detailsOf(course), summary: ' Bake a loaf ', price: '90' }
    expect(detailsChanges(course, form)).toEqual({
      patch: { summary: 'Bake a loaf' },
      priceCents: 9000,
      invalid: false,
    })
  })
  it('holds back a title or a price that cannot be saved, and saves the rest', () => {
    const form = { ...detailsOf(course), title: 'So', price: 'x', summary: 'Bake' }
    expect(detailsChanges(course, form)).toEqual({
      patch: { summary: 'Bake' },
      priceCents: null,
      invalid: true,
    })
  })
  it('does not take the order of keys, which the database changes, for a change', () => {
    const typed = { type: 'doc', content: [{ type: 'paragraph', attrs: { a: 1, b: 2 } }] }
    const stored = { content: [{ attrs: { b: 2, a: 1 }, type: 'paragraph' }], type: 'doc' }
    const saved = { ...course, descriptionJson: stored } as unknown as CourseView
    const form = {
      ...detailsOf(saved),
      description: typed as unknown as CourseView['descriptionJson'],
    }
    expect(detailsChanges(saved, form).patch).toEqual({})
  })
})
