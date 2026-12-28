// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { loadUsed, storeUsed, usedParts, USED_MAX, withUsed } from './usedLocations'

// Made-up places only.
const at = (label: string, n = 1) => ({ label, lat: n, lng: -n })
beforeEach(() => window.localStorage.clear())

describe('the places used before', () => {
  it('the newest is first, once, and only the last three are kept', () => {
    let list = [at('A St'), at('B St'), at('C St')]
    list = withUsed(list, at('D St', 4))
    expect(list.map((u) => u.label)).toEqual(['D St', 'A St', 'B St'])
    expect(withUsed(list, at(' a st ', 9))).toEqual([{ label: 'a st', lat: 9, lng: -9 }, at('D St', 4), at('B St')])
    expect(withUsed(list, at('  '))).toEqual(list)
    expect(USED_MAX).toBe(3)
  })

  it('a label is its first part over the rest, the country left off', () => {
    expect(usedParts('12 Made-up St, Philadelphia, PA 19100, USA')).toEqual({ name: '12 Made-up St', sub: 'Philadelphia, PA 19100' })
    expect(usedParts('Made-up Hospital')).toEqual({ name: 'Made-up Hospital', sub: '' })
  })

  it('is kept on the device, and anything unreadable there is nothing', () => {
    expect(loadUsed()).toEqual([])
    storeUsed([at('A St'), at('B St', 2)])
    expect(loadUsed()).toEqual([at('A St'), at('B St', 2)])
    window.localStorage.setItem('jpc:used-locations', '{not json')
    expect(loadUsed()).toEqual([])
    window.localStorage.setItem('jpc:used-locations', JSON.stringify([{ label: 'A St' }, at('B St'), 'x']))
    expect(loadUsed()).toEqual([at('B St')])
  })
})
