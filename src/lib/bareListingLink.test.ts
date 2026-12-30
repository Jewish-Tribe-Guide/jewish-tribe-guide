import { describe, expect, it } from 'vitest'
import { parseBareListingLink, parseOldPlaceLink, withRestOfSearch } from './bareListingLink'

// A place has one address, its own: /philly/grocery/goldi-a1b2c3. Two older
// forms are sent on to it by the proxy: its bare id as the last part, and
// (until Dec 30, what a row tapped in a category's list wrote) its id as
// `?item=` on its category's address.

const ID = 'd3661e08-9941-41b7-be41-9bb36cf34614'
const q = (s: string) => new URLSearchParams(s)

describe('a place’s older address, ?item=<id> on its category’s', () => {
  it('is read from a category’s address that names a place', () => {
    expect(parseOldPlaceLink('/philly/cemetery', q(`item=${ID}`))).toEqual({ community: 'philly', category: 'cemetery', id: ID })
    // An id from before the place was a listing (an eruv's).
    expect(parseOldPlaceLink('/philly/eruv', q('item=center-city'))).toEqual({ community: 'philly', category: 'eruv', id: 'center-city' })
  })

  it('isn’t read from any other address', () => {
    expect(parseOldPlaceLink('/philly/cemetery', q('q=stone'))).toBeNull()
    expect(parseOldPlaceLink('/philly/cemetery', q('item='))).toBeNull()
    // A place's own address, the Map, the home, an API route's own `item`.
    expect(parseOldPlaceLink('/philly/cemetery/montefiore-d3661e', q(`item=${ID}`))).toBeNull()
    expect(parseOldPlaceLink('/philly', q(`item=${ID}`))).toBeNull()
    expect(parseOldPlaceLink('/', q(`item=${ID}`))).toBeNull()
  })

  it('takes the rest of the address’s search along, without the item', () => {
    expect(withRestOfSearch('/philly/cemetery/montefiore-d3661e', q(`item=${ID}&match=stone&form=edit`))).toBe('/philly/cemetery/montefiore-d3661e?match=stone&form=edit')
    expect(withRestOfSearch('/philly/cemetery/montefiore-d3661e', q(`item=${ID}`))).toBe('/philly/cemetery/montefiore-d3661e')
  })
})

describe('a place’s bare-id address', () => {
  it('is a category’s address with a whole id after it, and nothing else', () => {
    expect(parseBareListingLink(`/philly/cemetery/${ID}`)).toEqual({ community: 'philly', category: 'cemetery', id: ID })
    expect(parseBareListingLink('/philly/cemetery/montefiore-d3661e')).toBeNull()
    expect(parseBareListingLink(`/philly/cemetery/${ID}/more`)).toBeNull()
  })
})
