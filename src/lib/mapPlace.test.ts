import { describe, expect, it } from 'vitest'
import { namesPlace, placeKey, placeNamed } from './mapPlace'

// The Map's `?place=` says a place the way the place's own address does,
// not by its long id (the owner, Dec 30). Old links by id still work.
const bar = { id: 'fb212e9e-e820-46a6-bef7-4707520027a3', name: 'Bar Bombón' }
const deli = { id: '0884ba76-3e60-4863-b15e-986340d10270', name: 'Luhv Vegan Deli' }
const eruv = { id: 'eruv:center-city', name: 'Center City Eruv' }

describe('the Map’s ?place=', () => {
  it('is the place’s readable name and the start of its id, as its own address has', () => {
    expect(placeKey(bar)).toBe('bar-bomb-n-fb212e')
    expect(placeKey(bar)).not.toContain(bar.id)
  })

  it('leaves what isn’t a listing as it is (an eruv’s lines, a dropped pin)', () => {
    expect(placeKey(eruv)).toBe('eruv:center-city')
    expect(placeKey({ id: 'dropped-1', name: 'Dropped pin' })).toBe('dropped-1')
  })

  it('finds its place by the readable key, and still by the long id of an older link', () => {
    expect(placeNamed([deli, bar, eruv], 'bar-bomb-n-fb212e')).toBe(bar)
    expect(placeNamed([deli, bar, eruv], bar.id)).toBe(bar)
    expect(placeNamed([deli, bar, eruv], 'eruv:center-city')).toBe(eruv)
    expect(placeNamed([deli, bar], 'nobody-000000')).toBeUndefined()
    expect(placeNamed([deli, bar], null)).toBeUndefined()
  })

  it('knows whether the address already names a place, either way', () => {
    expect(namesPlace('bar-bomb-n-fb212e', bar)).toBe(true)
    expect(namesPlace(bar.id, bar)).toBe(true)
    expect(namesPlace('luhv-vegan-deli-0884ba', bar)).toBe(false)
    expect(namesPlace(null, bar)).toBe(false)
  })
})
