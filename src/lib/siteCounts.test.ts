import { describe, expect, it } from 'vitest'
import { placesChecked, siteCounts } from './siteCounts'
import type { NamedNight } from './validatedNights'
import { CHANGES_PAGE_DAYS, changesWithin, whatChanged, type ChangeLogRow } from './whatChanged'

// The phone home's numbers (board site-alive-dec14, E). Each linked one is
// the count of what its page lists, so a visitor who taps it finds that many.
const NY = 'America/New_York'
// 9 AM in New York on Dec 14; the night's checks ran around 1-3 AM.
const NOW = Date.parse('2026-12-14T09:00:00-05:00')
const p = (id: string) => ({ id, name: id })
const night = (key: string, groups: NamedNight['groups']): NamedNight => ({ key, at: `${key}T06:00:00.000Z`, until: `${key}T07:40:00.000Z`, groups })
let nextId = 1
const row = (daysAgo: number, name: string): ChangeLogRow => ({
  id: nextId++,
  createdAt: new Date(NOW - daysAgo * 86_400_000).toISOString(),
  kind: 'listing_edited',
  source: 'submission',
  item: null,
  submissionId: null,
  hidden: false,
  listing: { id: `id-${name}`, name, category: 'grocery', status: 'approved' },
})

describe('placesChecked', () => {
  it('counts a place once however many groups validated it', () => {
    expect(placesChecked(night('2026-12-14', [{ id: 'google', title: 'Google', places: [p('a'), p('b')] }, { id: 'kosher', title: 'Kosher', places: [p('b'), p('c')] }]))).toBe(3)
  })
})

describe('siteCounts', () => {
  const base = { places: 163, nights: [] as NamedNight[], log: [] as ChangeLogRow[], now: NOW, timezone: NY }

  it('checked today is tonight’s night, the one its page shows', () => {
    const counts = siteCounts({
      ...base,
      nights: [night('2026-12-14', [{ id: 'google', title: 'Google', places: [p('a'), p('b')] }]), night('2026-12-13', [{ id: 'google', title: 'Google', places: [p('a'), p('b'), p('c')] }])],
    })
    expect(counts.checkedToday).toEqual({ count: 2, night: '2026-12-14' })
    expect(counts.places).toBe(163)
  })

  it('before tonight’s checks have run there is no number, not yesterday’s', () => {
    expect(siteCounts({ ...base, nights: [night('2026-12-13', [{ id: 'google', title: 'Google', places: [p('a')] }])] }).checkedToday).toBeNull()
  })

  it('the night is today where the community is, not in UTC', () => {
    // 11 PM Dec 13 in New York is Dec 14 in UTC: the Dec 14 night hasn't run.
    const late = Date.parse('2026-12-13T23:00:00-05:00')
    const counts = siteCounts({ ...base, now: late, nights: [night('2026-12-14', [{ id: 'google', title: 'Google', places: [p('a')] }]), night('2026-12-13', [{ id: 'google', title: 'Google', places: [p('b'), p('c')] }])] })
    expect(counts.checkedToday).toEqual({ count: 2, night: '2026-12-13' })
  })

  it('the 30 days are What changed’s own list', () => {
    const log = [row(1, 'ALDI'), row(5, 'Acme'), row(29, 'Giant'), row(40, 'Old')]
    const counts = siteCounts({ ...base, log })
    expect(counts.changes).toBe(changesWithin(whatChanged(log, NY), NOW, CHANGES_PAGE_DAYS).length)
    expect(counts.changes).toBe(3)
  })
})
