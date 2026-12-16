import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import type { DirectoryResource } from '@/types'
import type { Minyan } from './davening'
import { placePreview, previewPhoto } from './placePreview'

// A shared place's link preview carries the answer (job 18): the main fact,
// then the address, then the row's facts. Nothing depends on the hour.

const shul = makeCategory({
  id: 'synagogue',
  detailFields: [
    { key: 'minyanim', label: 'Minyanim', type: 'minyanim' },
    { key: 'nusach', label: 'Nusach', type: 'select', onCard: true, options: [{ value: 'ashkenaz', label: 'Ashkenaz' }] },
  ],
})
const food = makeCategory({
  id: 'restaurant',
  detailFields: [
    { key: 'hours', label: 'Hours', type: 'hours' },
    { key: 'parve', label: 'Parve', type: 'boolean', onCard: true },
  ],
})

const row = (over: Partial<Minyan>): Minyan => ({ id: Math.random().toString(36), tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00 AM', ...over })
const place = (over: Record<string, unknown>): DirectoryResource =>
  ({ id: 'x', name: 'Place', category: 'synagogue', address: '1 Main St', ...over }) as unknown as DirectoryResource

describe('placePreview', () => {
  it("a shul's preview is its usual weekday times, earliest first, then where and what it is", () => {
    const minyanim = [
      row({ time: '8:30 AM' }),
      row({ time: '6:45 AM' }),
      row({ tefillah: 'mincha', time: '1:45 PM', season: 'winter' }),
      row({ tefillah: 'mincha', time: '', anchor: 'sunset', offsetMinutes: -15 }),
      row({ tefillah: 'shacharis', time: '9:00 AM', days: ['sat'] }),
    ]
    expect(placePreview(place({ minyanim, nusach: 'ashkenaz' }), shul)).toBe(
      'Weekdays: Shacharis 6:45 AM, 8:30 AM · Mincha 1:45 PM (winter), 15 min before sunset. 1 Main St. Ashkenaz',
    )
  })

  it("a place with hours previews its week's hours, never whether it's open now", () => {
    const hours = { sun: { open: '09:00', close: '17:00' }, mon: null, tue: null, wed: null, thu: null, fri: null, sat: null }
    expect(placePreview(place({ category: 'restaurant', hours, parve: true }), food)).toBe('Sun 9:00 AM–5:00 PM · Mon–Sat Closed. 1 Main St. Parve')
  })

  it('stays short, dropping the last parts first', () => {
    const minyanim = Array.from({ length: 30 }, (_, i) => row({ time: `${6 + (i % 6)}:${String(10 + i).padStart(2, '0')} AM` }))
    const out = placePreview(place({ minyanim }), shul)
    expect(out.length).toBeLessThanOrEqual(200)
    expect(out.endsWith('…')).toBe(true)
  })

  it("with nothing to say, it is the address; with no address either, the category's own words", () => {
    expect(placePreview(place({}), shul)).toBe('1 Main St')
    expect(placePreview(place({ address: '' }), makeCategory({ description: 'Shuls in town' }))).toBe('Shuls in town')
  })

  it('takes the photo only when it is a web address', () => {
    expect(previewPhoto(place({ photo: 'https://x.test/a.jpg' }))).toBe('https://x.test/a.jpg')
    expect(previewPhoto(place({ photo: '/local.jpg' }))).toBeNull()
    expect(previewPhoto(place({}))).toBeNull()
  })
})
