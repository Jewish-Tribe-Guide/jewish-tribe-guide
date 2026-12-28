import { describe, expect, it } from 'vitest'
import { planFields } from './shop-certification.mjs'

// The user, Dec 24 ("Build both"): a page of shops gets a certification
// choice shown only for a kosher store, so a certifier's supermarkets can
// go there. Made-up fields in a Grocery page's shape.
describe('shop-certification', () => {
  const gate = { key: 'isKosher', type: 'select', label: 'Kosher Store', options: [{ value: 'Kosher Store', label: 'Kosher Store' }, { value: 'Kosher Items', label: 'Kosher Items' }] }
  const goods = { key: 'm', type: 'tags', label: 'Kosher items available', countLabel: 'kosher item', showCountInHeader: true, countReplacesKey: 'isKosher' }
  const hours = { key: 'hours', type: 'hours', label: 'Hours' }
  const choices = [{ value: 'Made-up Vaad', label: 'Made-up Vaad', extra: 'dropped' }]

  it('adds it right after the gate, for the answer that isn’t the goods’ one, with the guide’s own choices', () => {
    const plan = planFields([hours, gate, goods], choices)!
    expect(plan.fields.map((f: { key: string }) => f.key)).toEqual(['hours', 'isKosher', 'kosherCert', 'm'])
    expect(plan.fields[2]).toEqual({ key: 'kosherCert', type: 'select', holds: 'hechsher', label: 'Kosher Certification', renderAs: 'badge', allowOther: true, filterable: true, options: [{ value: 'Made-up Vaad', label: 'Made-up Vaad' }], showIf: { field: 'isKosher', equals: 'Kosher Store' } })
    expect([plan.gate, plan.when]).toEqual(['Kosher Store', 'Kosher Store'])
    // Whichever way round the two answers are written.
    const turned = { ...gate, options: [...gate.options].reverse() }
    expect(planFields([turned, goods])!.fields[1].showIf).toEqual({ field: 'isKosher', equals: 'Kosher Store' })
  })

  it('changes nothing on a page that has one, or isn’t a page of shops, or whose gate can’t be told', () => {
    expect(planFields(planFields([gate, goods], choices)!.fields, choices)).toBeNull()
    // A page of dishes; a page with no list of goods; a yes/no gate; three answers.
    expect(planFields([gate, { ...goods, countLabel: 'dish' }])).toBeNull()
    expect(planFields([hours, gate])).toBeNull()
    expect(planFields([{ key: 'isKosher', type: 'boolean', label: 'Kosher' }, goods])).toBeNull()
    expect(planFields([{ ...gate, options: [...gate.options, { value: 'Neither', label: 'Neither' }] }, goods])).toBeNull()
    // Two answers that say nothing of goods: not guessed.
    expect(planFields([{ ...gate, options: [{ value: 'A', label: 'Yes' }, { value: 'B', label: 'No' }] }, goods])).toBeNull()
  })

  it('takes a key that’s free', () => {
    const plan = planFields([gate, goods, { key: 'kosherCert', type: 'text', label: 'Old note' }])!
    expect(plan.key).toBe('kosherCert2')
  })
})
