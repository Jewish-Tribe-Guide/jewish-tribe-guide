import { describe, expect, it } from 'vitest'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { eventLinksFrom } from './eventLinks'

// The links between a place and the events it hosts (boards N1–N8).
const events = makeCategory({
  id: 'events',
  detailFields: [
    { key: 'when', label: 'When', type: 'when', renderAs: 'row' },
    { key: 'by', label: 'Hosted by', type: 'host', renderAs: 'row' },
  ],
})
const shuls = makeCategory({ id: 'shul', detailFields: [] })
const kesher = makeListing({ id: 'k1', name: 'Kesher Israel', category: 'shul' })
const ev = (id: string, date: string | null, host: string | null) =>
  makeListing({ id, name: id, category: 'events', when: date ? { date } : null, by: host ? { id: host, name: 'Kesher Israel' } : null })

describe('eventLinksFrom', () => {
  it('gathers each host’s events’ days, and where its own listing is', () => {
    const l = eventLinksFrom([events, shuls], [kesher, ev('a', '2026-12-09', 'k1'), ev('b', '2026-11-01', 'k1'), ev('c', '2026-12-10', null)])
    expect(l.hosting).toEqual({ k1: { page: 'events', dates: ['2026-12-09', '2026-11-01'] } })
    expect(l.hosts).toEqual({ k1: { page: 'shul', listing: expect.stringContaining('kesher') } })
  })

  it('an event with no day yet counts as to come', () => {
    expect(eventLinksFrom([events, shuls], [kesher, ev('a', null, 'k1')]).hosting.k1.dates).toEqual(['9999-12-31'])
  })

  it('links nothing from a page that isn’t shown, nor to a host whose page isn’t', () => {
    expect(eventLinksFrom([shuls], [kesher, ev('a', '2026-12-09', 'k1')]).hosting).toEqual({})
    expect(eventLinksFrom([events], [kesher, ev('a', '2026-12-09', 'k1')]).hosts).toEqual({})
  })
})
