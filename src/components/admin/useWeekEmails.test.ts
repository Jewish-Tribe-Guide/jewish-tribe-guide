import { describe, expect, it } from 'vitest'
import type { CategoryField } from '@/lib/categories'
import { takesWeekEmails } from './useWeekEmails'

const field = (type: CategoryField['type']): CategoryField => ({ key: type, label: type, type }) as CategoryField
const page = (...types: CategoryField['type'][]) => ({ detailFields: types.map(field) })

// Tracker 111: a page's places take emails by its fields, whatever the page
// is called or was copied from.
describe('takesWeekEmails', () => {
  it('is on for a page with minyan times, made from scratch or not', () => {
    expect(takesWeekEmails(page('text', 'minyanim'))).toBe(true)
  })
  it('is on for a page with a Status field', () => {
    expect(takesWeekEmails(page('eruvStatus'))).toBe(true)
  })
  it('is off for a page with neither', () => {
    expect(takesWeekEmails(page('text', 'hours', 'url'))).toBe(false)
    expect(takesWeekEmails({ detailFields: undefined as unknown as CategoryField[] })).toBe(false)
  })
})
