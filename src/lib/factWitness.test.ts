import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import { factBoxes, factWitness, factsOf } from './factWitness'
import type { DirectoryResource } from '@/types'

// Made-up places on made-up pages: a place to eat with a hechsher, and a
// shul with times.
const eats = {
  id: 'eats',
  label: 'Eats',
  pluralLabel: 'Eats',
  active: true,
  detailFields: [
    { key: 'website', type: 'url', label: 'Website' },
    { key: 'hours', type: 'hours', label: 'Hours' },
    { key: 'supervision', type: 'select', label: 'Supervision', options: ['Made-up Vaad'], holds: 'hechsher' },
    { key: 'kind', type: 'select', label: 'Kind', options: ['Dairy', 'Meat'] },
  ],
} as unknown as CategoryConfig
const shuls = { id: 'shuls', label: 'Shul', pluralLabel: 'Shuls', active: true, detailFields: [{ key: 'minyanim', type: 'minyanim', label: 'Davening times' }] } as unknown as CategoryConfig

const place = (over: Record<string, unknown>) => ({ id: 'p', category: 'eats', name: 'Made-up Grill', anchorId: 'community', address: '1 Elm St', phone: '555-0100', ...over }) as unknown as DirectoryResource

describe('factBoxes', () => {
  it('a hechsher is the kosher box, usual times the weekday and Shabbos boxes, a phone the contact box', () => {
    const grill = place({ supervision: ['Made-up Vaad'] })
    expect(factBoxes(grill, eats, 'supervision')).toEqual(['kosher'])
    expect(factBoxes(grill, eats, 'phone')).toEqual(['contact'])
    expect(factBoxes(place({ category: 'shuls' }), shuls, 'minyanim')).toEqual(['weekday', 'shabbos'])
  })
})

describe('factWitness', () => {
  it('what Google keeps on a place is Google’s, as of its last sync', () => {
    const grill = place({ placeId: 'g1', googleFields: ['phone', 'hours'], googleSyncedAt: '2026-12-27T07:00:00Z', hours: { mon: '9-5' } })
    expect(factWitness(grill, eats, 'phone')).toEqual({ who: 'check', name: 'Google', at: '2026-12-27T07:00:00Z' })
    expect(factWitness(grill, eats, 'hours')).toEqual({ who: 'check', name: 'Google', at: '2026-12-27T07:00:00Z' })
    // Its address isn't among them: nobody has said.
    expect(factWitness(grill, eats, 'address')).toBeNull()
  })

  it('a hechsher a certifier’s list confirmed is that list’s', () => {
    const at = '2026-12-28T07:00:25Z'
    const grill = place({ supervision: ['Made-up Vaad'], sectionConfirmed: { kosher: at }, sectionFrom: { kosher: { from: 'Made-up Vaad', at } } })
    expect(factWitness(grill, eats, 'supervision')).toEqual({ who: 'check', name: 'Made-up Vaad', at })
  })

  it('a shul’s usual times are whichever of its two boxes was checked last', () => {
    const shul = place({
      category: 'shuls',
      minyanim: [{ id: 'm', tefillah: 'shacharis', days: ['mon'], time: '6:45 AM' }],
      sectionConfirmed: { weekday: '2026-12-28T07:01:00Z', shabbos: '2026-12-20T07:01:00Z' },
      sectionFrom: { weekday: { from: 'their website', at: '2026-12-28T07:01:00Z' }, shabbos: { from: 'their website', at: '2026-12-20T07:01:00Z' } },
    })
    expect(factWitness(shul, shuls, 'minyanim')).toEqual({ who: 'check', name: 'their website', at: '2026-12-28T07:01:00Z' })
  })

  it('a box a visitor said “Yes” to is a person’s', () => {
    const grill = place({ supervision: ['Made-up Vaad'], sectionConfirmed: { kosher: '2026-11-12T15:00:00Z' } })
    expect(factWitness(grill, eats, 'supervision')).toEqual({ who: 'person', by: 'visitor', at: '2026-11-12T15:00:00Z' })
  })

  it('a fact with no date of its own takes the listing’s, when a person gave it', () => {
    const at = '2026-10-03T12:00:00Z'
    expect(factWitness(place({ kind: 'Dairy', confirmedAt: at, confirmedBy: { by: 'edit', at } }), eats, 'kind')).toEqual({ who: 'person', by: 'edit', at })
  })

  it('a date nobody is known to have given says so, and is never guessed', () => {
    expect(factWitness(place({ kind: 'Dairy', confirmedAt: '2026-08-01T12:00:00Z' }), eats, 'kind')).toEqual({ who: 'unknown', at: '2026-08-01T12:00:00Z' })
  })

  it('a date an admin’s approval gave is the admin’s', () => {
    const at = '2026-12-28T15:00:00Z'
    expect(factWitness(place({ kind: 'Dairy', confirmedAt: at, confirmedBy: { by: 'admin', at } }), eats, 'kind')).toEqual({ who: 'person', by: 'admin', at })
    // One left from an earlier approval, under a later date nobody is known to have given: not theirs.
    expect(factWitness(place({ kind: 'Dairy', confirmedAt: at, confirmedBy: { by: 'admin', at: '2026-10-01T00:00:00Z' } }), eats, 'kind')).toEqual({ who: 'unknown', at })
  })

  it('a date an outside source once gave the whole listing speaks for no fact', () => {
    const at = '2026-09-01T07:00:00Z'
    expect(factWitness(place({ kind: 'Dairy', confirmedAt: at, confirmedFrom: { from: 'Made-up Vaad', at } }), eats, 'kind')).toBeNull()
  })

  it('nothing dated is nothing', () => {
    expect(factWitness(place({ kind: 'Dairy' }), eats, 'kind')).toBeNull()
  })
})

describe('factsOf', () => {
  it('every fact a place holds, and none it doesn’t', () => {
    const grill = place({ kind: 'Dairy', website: '', supervision: [] })
    expect(factsOf(grill, eats).map((f) => f.key)).toEqual(['address', 'phone', 'kind'])
  })
})

// Design step 3, part 2: a check that dates a box says which of its
// fields it read, and its date speaks for those alone.
describe('factWitness, when a check says what it read', () => {
  const at = '2026-12-28T07:01:00Z'
  const email = { ...eats, detailFields: [...eats.detailFields, { key: 'email', type: 'text', label: 'Email' }] } as unknown as CategoryConfig

  it('the contact box’s date is the phone’s the page gave, and not the address’s', () => {
    const grill = place({ email: 'grill@example.org', sectionConfirmed: { contact: at }, sectionFrom: { contact: { from: 'their website', at, facts: ['phone', 'email'] } } })
    expect(factWitness(grill, email, 'phone')).toEqual({ who: 'check', name: 'their website', at })
    expect(factWitness(grill, email, 'email')).toEqual({ who: 'check', name: 'their website', at })
    expect(factWitness(grill, email, 'address')).toBeNull()
  })

  it('a fact it didn’t read keeps the date a person gave the listing', () => {
    const edited = '2026-10-03T12:00:00Z'
    const grill = place({ confirmedAt: edited, confirmedBy: { by: 'edit', at: edited }, sectionConfirmed: { contact: at }, sectionFrom: { contact: { from: 'their website', at, facts: ['phone'] } } })
    expect(factWitness(grill, email, 'address')).toEqual({ who: 'person', by: 'edit', at: edited })
  })

  it('a date from before checks said what they read still speaks for its whole box', () => {
    const grill = place({ sectionConfirmed: { contact: at }, sectionFrom: { contact: { from: 'their website', at } } })
    expect(factWitness(grill, email, 'address')).toEqual({ who: 'check', name: 'their website', at })
  })
})
