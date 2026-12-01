import { describe, expect, it } from 'vitest'
import { hechsherFieldOf, type CategoryField } from './categories'
import { isKosherJobCategory } from './kosherJob'
import { fieldRules } from './fieldAbout'
import { partnerRule } from './fieldPartners'
import { normalizeField } from '@/components/admin/categoryEditorLogic'
import { CATEGORY_TEMPLATES } from './categoryTemplates'

// A page's Hechsher field drives the kosher watch and the field's own rules,
// by the field, whatever the page or the field is called (tracker 111).

const hechsher = (over: Partial<CategoryField> = {}): CategoryField => ({
  key: 'supervision',
  type: 'select',
  label: 'Supervision',
  options: ['OU', 'Star-K'].map((v) => ({ label: v, value: v })),
  holds: 'hechsher',
  ...over,
})

describe('the Hechsher field', () => {
  it('puts any page that has one under the kosher watch, whatever it is called', () => {
    expect(isKosherJobCategory({ detailFields: [hechsher()] })).toBe(true)
    expect(hechsherFieldOf({ detailFields: [{ key: 'x', type: 'text', label: 'X' }, hechsher()] })?.key).toBe('supervision')
  })

  it('leaves out a page without one: a grocery says Kosher Store, not a hechsher', () => {
    expect(isKosherJobCategory({ detailFields: [{ key: 'isKosher', type: 'select', label: 'Kosher', options: [{ label: 'Kosher Store', value: 'Kosher Store' }] }] })).toBe(false)
    expect(isKosherJobCategory({ detailFields: [{ key: 'isKosher', type: 'boolean', label: 'Kosher' }] })).toBe(false)
    expect(isKosherJobCategory({ detailFields: [] })).toBe(false)
  })

  it('knows Philly’s Kosher Certification by its key until migration 127 has run', () => {
    expect(isKosherJobCategory({ detailFields: [{ key: 'kosherCert', type: 'select', label: 'Kosher Certification' }] })).toBe(true)
  })

  it('keeps its rules and its certificate link when renamed', () => {
    const renamed = hechsher({ label: 'Who supervises' })
    expect(fieldRules(renamed)).toEqual({ choicesEditable: true, asksEverythingKosher: true })
    expect(partnerRule(renamed)?.label).toBe('Kosher Certification URL')
  })

  it('comes with the ready-made Kosher Certification field', () => {
    const fields = CATEGORY_TEMPLATES.flatMap((t) => t.fields ?? [])
    expect(fields.find((f) => f.key === 'kosherCert')?.holds).toBe('hechsher')
  })

  it('is a mark on a Choice field only', () => {
    expect(normalizeField(hechsher()).holds).toBe('hechsher')
    expect(normalizeField(hechsher({ type: 'text' })).holds).toBeUndefined()
  })
})
