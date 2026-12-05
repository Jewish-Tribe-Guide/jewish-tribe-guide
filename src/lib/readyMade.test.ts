import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { CategoryField, FieldType } from './categories'
import { listLine, matchesSearch, pageMenu, pageToCopy, readyMadeFields, readyMadePages } from './readyMade'

const denomination = (options: string[]): CategoryField => ({
  key: 'denomination',
  label: 'Denomination',
  type: 'select',
  options: options.map((o) => ({ value: o, label: o })),
})
const shuls = makeCategory({
  id: 'synagogue',
  pluralLabel: 'Synagogues',
  detailFields: [
    { key: 'photo', label: 'Photo', type: 'image' },
    denomination(['Orthodox', 'Conservative', 'Reform', 'Reconstructionist']),
    { key: 'minyanim', label: 'Davening Times (Minyanim)', type: 'minyanim' },
    { key: 'website', label: 'Website', type: 'url' },
  ],
})
const schools = makeCategory({ id: 'school', pluralLabel: 'Schools', hasPhone: false, detailFields: [{ ...denomination(['Orthodox']), key: 'd' }] })
const food = makeCategory({
  id: 'restaurant',
  pluralLabel: 'Food',
  detailFields: [
    { key: 'kosher', label: 'Kosher Certification', type: 'select', options: [{ value: 'IKC', label: 'IKC' }], caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' } },
    { key: 'kosherPartial', label: 'Not everything here is kosher', type: 'boolean', renderAs: 'hidden' },
    { key: 'kosherNote', label: 'What is the exception?', type: 'textarea', renderAs: 'hidden' },
    { key: 'short', label: 'Short Description', type: 'text', showInHeader: true },
  ],
})
const everywhere = [
  { community: 'philly', category: shuls },
  { community: 'philly', category: schools },
  { community: 'dc', category: food },
  { community: 'dc', category: makeCategory({ id: 'synagogue', pluralLabel: 'Synagogues', detailFields: [] }) },
]
const bare = { hasAddress: false, hasPhone: false, fields: [] }

describe('listLine', () => {
  it('names up to three, then says how many more', () => {
    expect(listLine(['A'])).toBe('A')
    expect(listLine(['A', 'B', 'C'])).toBe('A, B and C')
    expect(listLine(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more')
  })
})

describe('readyMadePages', () => {
  it('lists each page once by name, its own community’s copy first, with its own fields as the line', () => {
    const rows = readyMadePages(everywhere, [], 'philly')
    expect(rows.map((r) => [r.pluralLabel, r.line])).toEqual([
      ['Food', 'Kosher Certification, Short Description'],
      ['Schools', 'Denomination'],
      ['Synagogues', 'Denomination, Davening Times (Minyanim)'],
    ])
    expect(rows.find((r) => r.id === 'synagogue')!.source).toBe(shuls)
  })

  it('leaves out a page with no fields of its own', () => {
    const rows = readyMadePages([{ community: 'dc', category: makeCategory({ id: 'seed', detailFields: [{ key: 'website', label: 'Website', type: 'url' }] }) }], [], 'philly')
    expect(rows).toEqual([])
  })

  it('says which the community already has, by address or by name', () => {
    const rows = readyMadePages(everywhere, [makeCategory({ id: 'shuls', pluralLabel: 'Synagogues' })], 'philly')
    expect(rows.map((r) => r.ownId)).toEqual([null, null, 'shuls'])
  })

  it('copies a page without its community’s photos or nearby lists', () => {
    const copy = pageToCopy(makeCategory({ cardImageUrl: 'x', cardBandImageUrl: 'y', active: false, walkList: [] as never }))
    expect(copy).toMatchObject({ cardImageUrl: null, cardBandImageUrl: null, active: true, walkList: undefined })
  })
})

describe('readyMadeFields', () => {
  it('lists every field once, with the pages it’s on and what it holds, and the basics as Most pages', () => {
    const rows = readyMadeFields(everywhere, bare)
    expect(rows.map((r) => [r.label, r.line])).toEqual([
      ['Address', 'Most pages · puts the page on the map'],
      ['Davening Times (Minyanim)', 'Synagogues · davening times'],
      ['Denomination', 'Schools, Synagogues · Orthodox, Conservative, Reform and 1 more'],
      ['Hours', 'Most pages'],
      ['Kosher Certification', 'Food · IKC'],
      ['Phone', 'Most pages'],
      ['Short Description', 'Food · a line under the name'],
      ['Website', 'Most pages'],
    ])
  })

  it('leaves out what the page already has', () => {
    const rows = readyMadeFields(everywhere, { hasAddress: true, hasPhone: false, fields: [{ key: 'x', label: 'denomination ', type: 'select' }, { key: 'website', label: 'Website', type: 'url' }] })
    expect(rows.map((r) => r.label)).not.toContain('Denomination')
    expect(rows.map((r) => r.label)).not.toContain('Address')
    expect(rows.map((r) => r.label)).not.toContain('Website')
  })

  it('on one page’s menu, gives only that page’s fields and basics', () => {
    expect(readyMadeFields(everywhere, bare, 'Schools').map((r) => r.label)).toEqual(['Address', 'Denomination'])
  })

  it('brings a caveat’s flag and note with its field', () => {
    const kosher = readyMadeFields(everywhere, bare).find((r) => r.label === 'Kosher Certification')!
    expect(kosher.companions?.map((f) => f.key)).toEqual(['kosherPartial', 'kosherNote'])
  })

  // The certificate link comes with its field (the user, Nov 9), not as a
  // row of its own.
  it('offers a partner with its field, not on its own', () => {
    const link: CategoryField = { key: 'k', label: 'Kosher Certification URL', type: 'url', linkLabel: 'Certification' }
    const withLink = { community: 'dc', category: { ...food, detailFields: [...food.detailFields, link] } }
    const rows = readyMadeFields([withLink], bare)
    expect(rows.map((r) => r.label)).not.toContain('Kosher Certification URL')
    expect(rows.find((r) => r.label === 'Kosher Certification')!.partner).toMatchObject({ key: 'k', type: 'url' })
    expect(readyMadeFields(everywhere, bare).find((r) => r.label === 'Kosher Certification')!.partner).toBeFalsy()
  })

  it('names up to three pages on a field’s line', () => {
    const page = (n: string) => ({ community: 'dc', category: makeCategory({ id: n, pluralLabel: n, detailFields: [{ key: 'd', label: 'Description', type: 'textarea' }] }) })
    expect(readyMadeFields(['A', 'B', 'C', 'D', 'E'].map(page), bare).find((r) => r.label === 'Description')!.line).toBe('A, B, C and 2 more · text')
  })

  // Keyed on FieldType, so a new kind is a compile error until it has its
  // word. image is a basic (Photo), never a row of its own.
  it('says every kind on a field’s line', () => {
    const words: Record<Exclude<FieldType, 'image'>, string> = {
      select: 'choices',
      boolean: 'yes or no',
      tags: 'a list of items',
      url: 'link',
      contacts: 'contacts',
      text: 'text',
      textarea: 'text',
      number: 'a number',
      hours: 'hours',
      tel: 'phone',
      minyanim: 'davening times',
      eruvStatus: 'an eruv status',
      mapLine: 'an eruv boundary',
      when: 'a date and time',
      host: 'a host',
    }
    const detailFields = Object.keys(words).map((type) => ({ key: `k_${type}`, label: `F ${type}`, type: type as FieldType }))
    const rows = readyMadeFields([{ community: 'dc', category: makeCategory({ id: 'mikvah', pluralLabel: 'Mikvah', detailFields }) }], bare)
    for (const [type, word] of Object.entries(words)) expect(rows.find((r) => r.label === `F ${type}`)?.line).toBe(`Mikvah · ${word}`)
  })

  it('names the page menu’s pages once each', () => {
    expect(pageMenu(everywhere)).toEqual(['Food', 'Schools', 'Synagogues'])
  })

  it('searches by every word typed, in the name or the line', () => {
    expect(matchesSearch({ label: 'Kosher Store', line: 'Grocery · a list' }, 'kosher groc')).toBe(true)
    expect(matchesSearch({ label: 'Kosher Store', line: 'Grocery' }, 'parking')).toBe(false)
  })
})

// Nov 9: the Eruv page's Add a field offers what an eruv has: its own four
// rows, what other communities' Eruv pages made, and, as on every page (the
// user, Nov 9: "when I add more fields I don't see the fields existing
// showing up as options"), every listing page's field an eruv can hold.
// One list for every page, the Eruv's included (tracker 110, Nov 30). Until
// then the Eruv page had a list of its own (readyEruvFields), cut to the
// kinds its old table could hold, and no other page was offered its Status
// or Map.
describe('the Eruv page’s fields and every page’s, in one list', () => {
  const eruvPage = makeCategory({
    id: 'eruv-information',
    kind: 'listing',
    pluralLabel: 'Eruv',
    hasAddress: false,
    hasPhone: false,
    detailFields: [
      { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' },
      { key: 'covers', label: 'Where it goes', type: 'textarea' },
      { key: 'certifiedBy', label: 'Certified by', type: 'text' },
      { key: 'eruvMap', label: 'Map', type: 'mapLine' },
    ],
  })
  const pages = [...everywhere, { community: 'philly', category: eruvPage }]

  it('offers any page the Eruv page’s Status and Map, as ready-made fields', () => {
    const offered = readyMadeFields(pages, bare)
    expect(offered.find((f) => f.label === 'Status')).toMatchObject({ pages: ['Eruv'], line: 'Eruv · an eruv status', field: { type: 'eruvStatus' } })
    expect(offered.find((f) => f.label === 'Map')).toMatchObject({ pages: ['Eruv'], line: 'Eruv · an eruv boundary', field: { type: 'mapLine' } })
  })

  it('offers the Eruv page what any page is offered: every kind, and the basics it hasn’t got', () => {
    const has = { hasAddress: false, hasPhone: false, fields: eruvPage.detailFields }
    const labels = readyMadeFields(pages, has).map((f) => f.label)
    for (const any of ['Davening Times (Minyanim)', 'Denomination', 'Address', 'Phone']) expect(labels).toContain(any)
    for (const own of ['Status', 'Map', 'Certified by']) expect(labels).not.toContain(own)
  })

  it('lists the Eruv page in the page menu, and narrows to it', () => {
    expect(pageMenu(pages)).toContain('Eruv')
    expect(readyMadeFields(pages, bare, 'Eruv').map((f) => f.label)).toEqual(['Certified by', 'Map', 'Status', 'Where it goes'])
  })
})
