import { describe, expect, it } from 'vitest'
import type { CategoryField } from './categories'
import { fieldSources, JOB_NAME, pageReads, pageSourceOff, sourceOn, switchSource, pagesOnWatch } from './fieldSources'

const f = (x: Partial<CategoryField> & Pick<CategoryField, 'label' | 'type'>): CategoryField => ({ key: x.label.toLowerCase(), ...x })

describe('fieldSources: what keeps a field current, by its kind (board J1)', () => {
  it('gives a hechsher field the three kosher lists, whatever the page calls it', () => {
    const ids = fieldSources(f({ key: 'kosherCert', label: 'Kosher Certification', type: 'select' }), { google: true }).map((s) => s.id)
    expect(ids).toEqual(['kosher:keystone', 'kosher:mekor', 'kosher:kcl'])
    expect(fieldSources(f({ key: 'x', label: 'Hechsher', type: 'select', holds: 'hechsher' }), { google: false }).map((s) => s.id)).toEqual(ids)
  })
  it('gives hours Google only on a page found on Google', () => {
    expect(fieldSources(f({ label: 'Hours', type: 'hours' }), { google: true }).map((s) => s.id)).toEqual(['google', 'site'])
    expect(fieldSources(f({ label: 'Hours', type: 'hours' }), { google: false }).map((s) => s.id)).toEqual(['site'])
  })
  it('ties each source to the watch that reads it', () => {
    expect(fieldSources(f({ label: 'Hours', type: 'hours' }), { google: false, reads: 'hours' })[0].job).toBe('hours')
    expect(fieldSources(f({ label: 'Davening Times', type: 'minyanim' }), { google: true }).map((s) => s.job)).toEqual(['times', 'newsletters'])
  })
  it('has nothing for a field nothing reads', () => {
    expect(fieldSources(f({ label: 'Denomination', type: 'select' }), { google: true })).toEqual([])
  })
})

describe('switchSource and pageSourceOff', () => {
  it('saves only what is off, and nothing when all are on', () => {
    const off = switchSource({}, 'emails', false)
    expect(off).toEqual({ watchOff: ['emails'] })
    expect(sourceOn(off, 'emails')).toBe(false)
    expect(switchSource(off, 'emails', true)).toEqual({ watchOff: undefined })
  })
  it('turns a source off for a page once every field it reads has it off', () => {
    const hours = f({ label: 'Hours', type: 'hours', watchOff: ['site'] })
    const phone = f({ label: 'Hotline', type: 'tel' })
    expect(pageSourceOff({ detailFields: [hours] }, 'site')).toBe(true)
    expect(pageSourceOff({ detailFields: [hours, phone] }, 'site')).toBe(false)
    expect(pageSourceOff({ detailFields: [hours, { ...phone, watchOff: ['site'] }] }, 'site')).toBe(true)
  })
  it('leaves on a source no field on the page uses', () => {
    expect(pageSourceOff({ detailFields: [f({ label: 'Hours', type: 'hours' })] }, 'menus')).toBe(false)
  })
})

describe('pageReads agrees with pageReadsFor', async () => {
  const { pageReadsFor } = await import('./listingPageWatch')
  const pages = [
    [f({ label: 'Davening Times', type: 'minyanim' })],
    [f({ key: 'hours', label: 'Hours', type: 'hours' })],
    [f({ key: 'hours', label: 'Hours', type: 'hours' }), f({ key: 'womensHours', label: 'Women’s hours', type: 'hours' })],
    [f({ label: 'Hotline', type: 'tel' })],
  ]
  it.each(pages.map((detailFields, i) => [i, detailFields] as const))('page %i', (_, detailFields) => {
    const pr = pageReadsFor({ detailFields })
    expect(pageReads({ detailFields })).toBe(pr?.kind === 'hours' && pr.keys.includes('hours') ? null : (pr?.kind ?? null))
  })
})

it('names each watch as the Watches tab does', async () => {
  const { NIGHT_KINDS } = await import('./nightKinds')
  expect(JOB_NAME).toEqual(Object.fromEntries(NIGHT_KINDS.map((k) => [k.id, k.name])))
})

describe('pagesOnWatch: a watch’s On these pages (board J2)', () => {
  const hechsher = { key: 'kosherCert', label: 'Kosher Certification', type: 'select' as const }
  const pages = [
    { id: 'restaurant', label: 'Food', detailFields: [{ ...hechsher, watchOff: ['kosher:kcl'] }, { key: 'menu', label: 'Menu', type: 'url' as const }] },
    { id: 'grocery', label: 'Grocery', detailFields: [{ ...hechsher, label: 'Hechsher' }] },
    { id: 'shul', label: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Davening times', type: 'minyanim' as const }] },
  ]
  it('lists each page with a field the watch reads, and which sources are on', () => {
    expect(pagesOnWatch(pages, ['kosher'])).toEqual([
      { pageId: 'restaurant', page: 'Food', fieldKey: 'kosherCert', field: 'Kosher Certification', line: 'Keystone-K’s and Mekor Habracha’s lists' },
      { pageId: 'grocery', page: 'Grocery', fieldKey: 'kosherCert', field: 'Hechsher', line: 'All three lists' },
    ])
  })
  it('names a page with every source off', () => {
    const off = [{ ...pages[2], detailFields: [{ ...pages[2].detailFields[0], watchOff: ['site', 'emails'] }] }]
    expect(pagesOnWatch(off, ['times', 'newsletters'])).toEqual([{ pageId: 'shul', page: 'Shuls', fieldKey: 'minyanim', field: 'Davening times', line: 'Off on this page' }])
    expect(pagesOnWatch(pages, ['times', 'newsletters'])[0].line).toBe('Its schedule page and its emails')
  })
})
