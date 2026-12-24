import { describe, expect, it } from 'vitest'
import { expiryDate, tidyCertificate } from './certificateRead'

const on = { pictures: false, today: '2026-12-22' }

describe('expiryDate', () => {
  it('reads the dates certificates write', () => {
    expect(expiryDate('12/31/2024')).toBe('2024-12-31')
    expect(expiryDate('DECEMBER 31, 2025')).toBe('2025-12-31')
    expect(expiryDate('December 31st, 2026')).toBe('2026-12-31')
    expect(expiryDate('May 2027')).toBe('2027-05-31')
    expect(expiryDate('until further notice')).toBeNull()
  })
})

describe('tidyCertificate', () => {
  it('keeps each of Meat, Dairy and Parve on its own words (Lipkin’s deli and bakery)', () => {
    const texts = ['Lipkin’s. Kosher Certification: Deli – Glatt Kosher / Bakery – Pareve, Pas Yisroel. 7594 Haverford Ave.']
    const c = tidyCertificate(
      { for_this_place: true, locations: ['7594 Haverford Ave.'], food_types: [{ type: 'Meat', quote: 'Deli – Glatt Kosher' }, { type: 'Parve', quote: 'Bakery – Pareve' }, { type: 'Dairy', quote: 'Cholov Yisroel pizza' }] },
      { ...on, texts, ourAddress: '7594 Haverford Ave, Philadelphia, PA 19151, USA' },
    )
    expect(c.foodTypes.map((f) => f.type)).toEqual(['Meat', 'Parve'])
    expect(c.foodTypes.every((f) => f.quoteCheck === 'on')).toBe(true)
  })

  it('gives nothing from a certificate for another place, or for a branch at another address (Insomnia)', () => {
    const texts = ['Insomnia Cookies, 3417 Spruce Street, Philadelphia, PA. Kosher Certification: Dairy']
    const raw = { for_this_place: true, locations: ['3417 Spruce Street, Philadelphia, PA, 19104'], food_types: [{ type: 'Dairy', quote: 'Kosher Certification: Dairy' }] }
    const branch = tidyCertificate(raw, { ...on, texts, ourAddress: '3730 Spruce St, Philadelphia, PA 19104, USA' })
    expect(branch.forThisPlace).toBe(false)
    expect(branch.notThisPlaceWhy).toBe('it gives another address (3417 Spruce Street, Philadelphia, PA, 19104)')
    expect(branch.foodTypes).toEqual([])
    const other = tidyCertificate({ ...raw, for_this_place: false }, { ...on, texts, ourAddress: '3417 Spruce St, Philadelphia, PA' })
    expect(other.foodTypes).toEqual([])
    expect(other.notThisPlaceWhy).toBe('it is for another place')
  })

  // Dec 22: Keystone-K's page for Roling's says 7878, the listing 7848.
  it('takes a certificate whose one address is a digit off ours on our street; not a branch further along', () => {
    const rolings = tidyCertificate({ for_this_place: true, locations: ['7878 Montgomery Ave.'], food_types: [] }, { ...on, texts: [''], ourAddress: '7848 Montgomery Ave, Elkins Park, PA 19027, USA' })
    expect(rolings.forThisPlace).toBe(true)
    // Two digits apart, another street, or one of several addresses: still not ours.
    expect(tidyCertificate({ for_this_place: true, locations: ['7188 Montgomery Ave.'], food_types: [] }, { ...on, texts: [''], ourAddress: '7848 Montgomery Ave, Elkins Park, PA 19027, USA' }).forThisPlace).toBe(false)
    expect(tidyCertificate({ for_this_place: true, locations: ['7878 Old York Rd.'], food_types: [] }, { ...on, texts: [''], ourAddress: '7848 Montgomery Ave, Elkins Park, PA 19027, USA' }).forThisPlace).toBe(false)
    expect(tidyCertificate({ for_this_place: true, locations: ['7878 Montgomery Ave.', '120 Main St.'], food_types: [] }, { ...on, texts: [''], ourAddress: '7848 Montgomery Ave, Elkins Park, PA 19027, USA' }).forThisPlace).toBe(false)
  })

  it('takes a certificate a few doors off as ours (Slices and Rolls, 370 and 368)', () => {
    const c = tidyCertificate({ for_this_place: true, locations: ['370 Montgomery Ave., Merion Station, PA 19066'], food_types: [] }, { ...on, texts: [''], ourAddress: '368 Montgomery Ave, Bala Cynwyd, PA 19004, USA' })
    expect(c.forThisPlace).toBe(true)
  })

  it('never says Cholov Yisroel yes on words that say on request', () => {
    const texts = ['Glatt Meat. Cholov Yisrael and Pas Yisrael are available upon request.']
    const base = { for_this_place: true, locations: [], food_types: [] }
    const c = tidyCertificate({ ...base, cholov_yisroel: 'yes', cholov_yisroel_quote: 'Cholov Yisrael and Pas Yisrael are available upon request.' }, { ...on, texts, ourAddress: '' })
    expect(c.cholovYisroel).toBe('on request')
    const made = tidyCertificate({ ...base, cholov_yisroel: 'yes', cholov_yisroel_quote: 'All dairy is Cholov Yisroel' }, { ...on, texts, ourAddress: '' })
    expect(made.cholovYisroel).toBeNull()
  })

  it('drops a food type whose words aren’t on the certificate, and marks one read off a picture as unchecked', () => {
    const raw = { for_this_place: true, locations: [], food_types: [{ type: 'Dairy', quote: 'Kosher Dairy Catering' }] }
    expect(tidyCertificate(raw, { ...on, texts: ['A page about catering.'], ourAddress: '' }).foodTypes).toEqual([])
    expect(tidyCertificate(raw, { texts: [], pictures: true, today: '2026-12-22', ourAddress: '' }).foodTypes).toEqual([{ type: 'Dairy', quote: 'Kosher Dairy Catering', quoteCheck: 'unseen' }])
  })

  it('says when a certificate has run out', () => {
    const base = { for_this_place: true, locations: [], food_types: [] }
    expect(tidyCertificate({ ...base, expires: 'DECEMBER 31, 2025' }, { ...on, texts: [''], ourAddress: '' })).toMatchObject({ expires: '2025-12-31', expired: true })
    expect(tidyCertificate({ ...base, expires: 'December 31st, 2026' }, { ...on, texts: [''], ourAddress: '' })).toMatchObject({ expired: false })
    expect(tidyCertificate({ ...base, expires: 'Passover' }, { ...on, texts: [''], ourAddress: '' })).toMatchObject({ expires: null, expired: false, expiresAsWritten: 'Passover' })
  })
})
