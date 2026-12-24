import { describe, it, expect } from 'vitest'
import { checkedAt, rowChecked, OLD_AFTER_DAYS } from './rowChecked'
import type { DirectoryResource } from '@/types'

const place = (over: Partial<DirectoryResource>) => ({ id: 'p', name: 'P', category: 'food', ...over }) as DirectoryResource
const NY = 'America/New_York'
const now = Date.parse('2026-12-24T17:00:00Z')

describe('a row’s Checked line', () => {
  it('takes the latest of a person’s date, a box’s and Google’s', () => {
    expect(checkedAt(place({ confirmedAt: '2026-11-01T12:00:00Z', googleSyncedAt: '2026-12-22T08:00:00Z', sectionConfirmed: { kosher: '2026-12-10T12:00:00Z' } }))).toBe('2026-12-22T08:00:00Z')
    expect(checkedAt(place({ sectionConfirmed: { weekday: '2026-12-23T12:00:00Z' }, googleSyncedAt: '2026-12-22T08:00:00Z' }))).toBe('2026-12-23T12:00:00Z')
    expect(checkedAt(place({}))).toBeUndefined()
  })

  it('says Checked and the date, in the community’s day', () => {
    expect(rowChecked(place({ googleSyncedAt: '2026-12-22T08:00:00Z' }), now, NY)).toEqual({ text: 'Checked Dec 22', old: false })
    // 2 AM UTC is the evening before in New York.
    expect(rowChecked(place({ googleSyncedAt: '2026-12-23T02:00:00Z' }), now, NY).text).toBe('Checked Dec 22')
  })

  it('an old date says so, and a place with none says it isn’t checked yet', () => {
    expect(rowChecked(place({ confirmedAt: '2026-10-14T12:00:00Z' }), now, NY)).toEqual({ text: 'Not checked since Oct 14', old: true })
    const edge = new Date(now - (OLD_AFTER_DAYS - 1) * 86_400_000).toISOString()
    expect(rowChecked(place({ confirmedAt: edge }), now, NY).old).toBe(false)
    expect(rowChecked(place({}), now, NY)).toEqual({ text: 'Not checked yet', old: true })
    expect(rowChecked(place({ confirmedAt: '2025-06-01T12:00:00Z' }), now, NY).text).toBe('Not checked since Jun 1, 2025')
  })

  it('before the page knows the time, a dated place says Checked: the line is there, and old waits', () => {
    expect(rowChecked(place({ confirmedAt: '2026-10-14T12:00:00Z' }), null, NY)).toEqual({ text: 'Checked Oct 14', old: false })
  })
})
