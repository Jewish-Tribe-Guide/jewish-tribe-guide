import { describe, expect, it } from 'vitest'
import { linkFieldOf, planLinks, REFUAH_WATCH_NAME } from './refuah-links-on-suggestions.mjs'
import { REFUAH_WATCH_NAME as WATCH } from '../src/lib/refuahWatch'

const page = 'https://refuah.com/hospitals/abc123'
const waiting = (over: Record<string, unknown> = {}) => ({ id: 1, status: 'pending', operation: 'create', submitted_by: { name: REFUAH_WATCH_NAME }, note: `On Refuah: ${page}. Refuah has 3 contacts for it.`, payload: { category: 'hospital', name: 'Made-up General', details: { bikur: [1] } }, ...over })
const fieldOf = (c: string) => (c === 'hospital' ? 'r' : null)

describe('a hospital suggested before the watch filled its Refuah link', () => {
  it('gets the page from its note in the link field, and nothing else of it changes', () => {
    const [p, ...rest] = planLinks([waiting()], fieldOf)
    expect(rest).toEqual([])
    expect(p).toMatchObject({ id: 1, name: 'Made-up General', key: 'r', page })
    expect(p.payload).toEqual({ category: 'hospital', name: 'Made-up General', details: { bikur: [1], r: page } })
  })

  it('leaves one that has a link, one not waiting, one from anyone else, an edit, and one with no Refuah page in its note', () => {
    const others = [
      waiting({ payload: { category: 'hospital', name: 'Has One', details: { r: 'https://refuah.com/hospitals/zzz' } } }),
      waiting({ status: 'approved' }),
      waiting({ status: 'rejected' }),
      waiting({ submitted_by: { name: 'A visitor' } }),
      waiting({ operation: 'update' }),
      waiting({ note: 'A hospital near the centre.' }),
      waiting({ payload: { category: 'restaurant', name: 'Not A Hospital', details: {} } }),
    ]
    expect(planLinks(others, fieldOf)).toEqual([])
  })

  it('the field is the one a hospital already keeps a Refuah page in, else the one link shown as a line', () => {
    const fields = [{ key: 'w', type: 'url' }, { key: 'r', type: 'url', linkInDetails: true }, { key: 'n', type: 'text' }]
    expect(linkFieldOf(fields, [{ details: { w: 'https://refuah.com/hospitals/q1' } }])).toBe('w')
    expect(linkFieldOf(fields, [])).toBe('r')
    expect(linkFieldOf([{ key: 'w', type: 'url' }, { key: 'x', type: 'url' }], [])).toBeNull()
  })

  it('knows the watch by the name the watch files under', () => {
    expect(REFUAH_WATCH_NAME).toBe(WATCH)
  })
})
