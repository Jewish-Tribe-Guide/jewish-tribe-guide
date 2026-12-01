import { describe, expect, it } from 'vitest'
import { contactLine, contactSections, contactsAddedRemoved, contactsText, hasSections, readContact, sectionKey, sectionName } from './contacts'
import { compareRefuah, refuahFields, refuahHadNow, refuahKind, type RefuahHospital } from './refuahWatch'
import { BIKUR_CHOLIM_FIELD, isSectionedBikurCholim, sectionedBikurCholimOf } from './categories'
import { keptCurrent } from './fieldAbout'
import { changeAnswers } from '@/components/admin/changeView'

// ── The one bikur cholim field (Dec 1, tracker 111, boards K1-K3) ──────────
// Its sections are Refuah's kinds, so a kind Refuah adds shows up without
// anyone adding a field for it.

describe('sections', () => {
  it('names the kinds we have words for, tidies the rest, and calls other Also', () => {
    expect(sectionName('liaisons')).toBe('Who to call')
    expect(sectionName('transportations')).toBe('Rides')
    expect(sectionName('accommodations')).toBe('A place to stay')
    expect(sectionName('medical_equipment')).toBe('Medical Equipment')
    expect(sectionName('other')).toBe('Also')
    expect(sectionName(undefined)).toBe('Also')
  })

  it('keeps a typed name as the kind it is, so it meets Refuah’s', () => {
    expect(sectionKey('Rides')).toBe('transportation')
    expect(sectionKey('who to call')).toBe('liaisons')
    expect(sectionKey('Medical equipment')).toBe('medical_equipment')
    expect(sectionKey('Others')).toBe('miscellaneous')
    expect(sectionKey('  ')).toBe('miscellaneous')
  })

  it('orders Who to call first, the known kinds, new ones as they come, Also last; no empty section', () => {
    const list = [
      { name: 'Medical supplies gemach', section: 'miscellaneous' },
      { name: 'Wheelchair gemach', section: 'medical_equipment' },
      { name: 'Hatzolah rides', section: 'transportations' },
      { name: 'Bikur Cholim of Philadelphia', section: 'liaisons' },
      { name: 'Eighth floor', section: 'pantry' },
      { name: 'Oxygen', section: 'medical_equipment' },
    ]
    expect(contactSections(list).map((s) => [s.name, s.entries.map((e) => e.name)])).toEqual([
      ['Who to call', ['Bikur Cholim of Philadelphia']],
      ['Pantry', ['Eighth floor']],
      ['Rides', ['Hatzolah rides']],
      ['Medical Equipment', ['Wheelchair gemach', 'Oxygen']],
      ['Also', ['Medical supplies gemach']],
    ])
  })

  it('an entry keeps its section and where it came from, and its line and search say both', () => {
    const e = readContact({ name: 'Eighth floor', section: 'pantry', source: 'Refuah', phones: ['2158058668'] })!
    expect(e).toMatchObject({ section: 'pantry', source: 'Refuah' })
    expect(contactLine(e)).toBe('Pantry — Eighth floor · (215) 805-8668 · on Refuah')
    expect(contactsText([e])).toContain('Pantry')
    expect(hasSections([e])).toBe(true)
    expect(hasSections([{ name: 'A liaison' }])).toBe(false)
  })

  it('counts what a change puts on and takes off, by section and name; a moved phone is neither', () => {
    const was = [{ name: 'A', section: 'pantry', phones: ['1'] }, { name: 'B', section: 'pantry' }]
    expect(contactsAddedRemoved(was, [...was, { name: 'C', section: 'medical_equipment' }])).toEqual({ added: 1, removed: 0 })
    expect(contactsAddedRemoved(was, [was[0]])).toEqual({ added: 0, removed: 1 })
    expect(contactsAddedRemoved(was, [{ ...was[0], phones: ['2'] }, was[1]])).toEqual({ added: 0, removed: 0 })
  })
})

describe('the field', () => {
  it('is one contacts field holding the bikur cholim help, and only it is sectioned', () => {
    expect(isSectionedBikurCholim(BIKUR_CHOLIM_FIELD)).toBe(true)
    expect(isSectionedBikurCholim({ key: 'pantry', type: 'contacts', holds: 'bikurCholim' })).toBe(false)
    expect(sectionedBikurCholimOf({ detailFields: [{ key: 'w', label: 'Website', type: 'url' }, BIKUR_CHOLIM_FIELD] })?.key).toBe('bikur_cholim')
    expect(sectionedBikurCholimOf({ detailFields: [{ key: 'pantry', label: 'Pantry', type: 'contacts', holds: 'bikurCholim' }] })).toBeNull()
  })

  it('says on Fields that its sections are Refuah’s (K3)', () => {
    expect(keptCurrent(BIKUR_CHOLIM_FIELD, { google: false })).toBe('From Refuah, each night · its sections are Refuah’s')
    expect(keptCurrent({ key: 'pantry', label: 'Pantry', type: 'contacts', holds: 'bikurCholim' }, { google: false })).toBe('From Refuah, each night')
  })
})

// A hospital with a kind the six fields had nowhere for.
const RECORD: RefuahHospital = {
  name: 'Shriners',
  liaisons: [{ name: 'Bikur Cholim of Philadelphia', info: 'Mrs. Schwartz', phone1: '+1 215-805-8668' }],
  services: [
    { name: 'Eighth Floor', phone1: '+1 215-805-8668', type: 'pantry' },
    { name: 'Bikur Cholim of Philadelphia', phone1: '+1 215-805-8668', type: 'transportations', info: 'Servicing: Philadelphia' },
    { name: 'Wheelchair Gemach', phone1: '+1 845-000-0000', type: 'medical_equipment' },
    { name: 'Medical Supplies', phone1: '+1 845-111-1111', type: 'other' },
  ],
}
const ONE = new Set(['bikur_cholim'])
const read = () => refuahFields(RECORD, ONE, ONE, 'bikur_cholim')

describe('the watch, on the one field', () => {
  it('puts every entry in the one field, under Refuah’s kind, marked as Refuah’s', () => {
    expect(refuahKind('transportations')).toBe('transportation')
    expect(read().bikur_cholim.map((e) => [e.section, e.name, e.source])).toEqual([
      ['liaisons', 'Bikur Cholim of Philadelphia', 'Refuah'],
      ['pantry', 'Eighth Floor', 'Refuah'],
      ['transportation', 'Bikur Cholim of Philadelphia', 'Refuah'],
      ['medical_equipment', 'Wheelchair Gemach', 'Refuah'],
      ['miscellaneous', 'Medical Supplies', 'Refuah'],
    ])
    expect(read().bikur_cholim[2].from).toBe('Philadelphia')
  })

  it('a new kind is added as its own section, named on the card', () => {
    const ours = read().bikur_cholim.filter((e) => e.section !== 'medical_equipment')
    const [d] = compareRefuah({ bikur_cholim: ours }, read(), {}, [], 'bikur_cholim')
    expect(d.lines).toEqual(['+ Medical Equipment: Wheelchair Gemach · (845) 000-0000'])
    expect(contactSections(d.after).map((s) => s.name)).toContain('Medical Equipment')
  })

  it('the same name under two kinds is two entries, each paired with its own', () => {
    expect(compareRefuah({ bikur_cholim: read().bikur_cholim }, read(), {}, [], 'bikur_cholim')).toEqual([])
  })

  it('takes off what came from Refuah and is gone; keeps what was added by hand', () => {
    const hand = { name: 'Chai House', section: 'accommodations', phones: ['2150000000'] }
    const ours = [...read().bikur_cholim, { name: 'Old Pantry', section: 'pantry', source: 'Refuah' }, hand]
    const [d] = compareRefuah({ bikur_cholim: ours }, read(), {}, [], 'bikur_cholim')
    expect(d.gone).toEqual(['Old Pantry'])
    expect(d.notOnRefuah).toEqual(['Chai House'])
    expect(d.lines).toEqual(['− Pantry: Old Pantry (not on Refuah)'])
    expect(d.after.map((e) => e.name)).toContain('Chai House')
  })

  it('remembers entries from before the fields were folded by their old field’s key', () => {
    // Folded by migration 131: no `source`, but the watch had it as "pantry:oldpantry".
    const ours = [...read().bikur_cholim, { name: 'Old Pantry', section: 'pantry' }]
    const [d] = compareRefuah({ bikur_cholim: ours }, read(), {}, ['pantry:oldpantry'], 'bikur_cholim')
    expect(d.gone).toEqual(['Old Pantry'])
    expect(refuahHadNow({ bikur_cholim: read().bikur_cholim }, read(), [], 'bikur_cholim')).toContain('medical_equipment:wheelchairgemach')
  })

  it('an entry Refuah now lists under another kind moves there', () => {
    const ours = read().bikur_cholim.map((e) => (e.name === 'Wheelchair Gemach' ? { ...e, section: 'miscellaneous', source: undefined } : e))
    const [d] = compareRefuah({ bikur_cholim: ours }, read(), {}, [], 'bikur_cholim')
    expect(d.lines).toEqual(['Medical Equipment, Wheelchair Gemach: Also → Medical Equipment'])
    expect(d.after.find((e) => e.name === 'Wheelchair Gemach')).toMatchObject({ section: 'medical_equipment', source: 'Refuah' })
  })
})

describe('To do’s answers for a list (K2)', () => {
  const base = { changed: [], fields: [BIKUR_CHOLIM_FIELD], rows: ['Bikur cholim help'] }
  it('a section or entry put on is Add it / Don’t add it', () => {
    expect(changeAnswers({ ...base, contacts: { added: 1, removed: 0 } })).toEqual({ yes: 'Add it', no: 'Don’t add it' })
    expect(changeAnswers({ ...base, contacts: { added: 2, removed: 0 } })).toEqual({ yes: 'Add them', no: 'Don’t add them' })
  })
  it('one gone from Refuah is Take it off / Keep it', () => {
    expect(changeAnswers({ ...base, contacts: { added: 0, removed: 1 } })).toEqual({ yes: 'Take it off', no: 'Keep it' })
    expect(changeAnswers({ ...base, contacts: { added: 0, removed: 2 } })).toEqual({ yes: 'Take them off', no: 'Keep them' })
  })
  it('both at once is an update', () => {
    expect(changeAnswers({ ...base, contacts: { added: 1, removed: 1 } }).yes).toBe('Update bikur cholim help')
  })
})
