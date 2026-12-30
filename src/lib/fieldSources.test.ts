import { describe, expect, it } from 'vitest'
import type { CategoryField } from './categories'
import { fieldSources, JOB_NAME, pageReads } from './fieldSources'

const f = (x: Partial<CategoryField> & Pick<CategoryField, 'label' | 'type'>): CategoryField => ({ key: x.label.toLowerCase(), ...x })

describe('fieldSources: what keeps a field current, by its kind (board J1)', () => {
  // Until Dec 30 it gave Philadelphia's three lists, for every community.
  it('gives a hechsher field its certifier’s list, whatever the page calls it', () => {
    const ids = fieldSources(f({ key: 'kosherCert', label: 'Kosher Certification', type: 'select' }), { google: true }).map((s) => s.id)
    expect(ids).toEqual(['kosher'])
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
  // An eruv's emails are read by the eruv's own reader (eruvEmailRun), never
  // the newsletters watch, so Minyan times never lists an eruv's Status
  // (Dec 1: it did, as "Eruv · Status").
  it('ties an eruv’s status and map, emails included, to the eruv watch alone', () => {
    expect(fieldSources(f({ label: 'Status', type: 'eruvStatus' }), { google: true }).map((s) => [s.id, s.job])).toEqual([['eruvs', 'eruvs'], ['emails', 'eruvs']])
    expect(fieldSources(f({ label: 'Map', type: 'mapLine' }), { google: true }).map((s) => s.job)).toEqual(['eruvs'])
  })
  it('has nothing for a field nothing reads', () => {
    expect(fieldSources(f({ label: 'Denomination', type: 'select' }), { google: true })).toEqual([])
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
