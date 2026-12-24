import { describe, it, expect } from 'vitest'
import { checkedAt, mainFactBoxes, rowChecked, OLD_AFTER_DAYS } from './rowChecked'
import type { CategoryConfig } from './categories'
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

// The user, Dec 24: "Yes, use main fact". The row's date is the date of
// what the row is read for, by the page's field types.
describe('the date is the main fact’s', () => {
  const page = (detailFields: Record<string, unknown>[]) => ({ detailFields }) as unknown as CategoryConfig
  const food = page([{ key: 'cert', type: 'select', holds: 'hechsher' }, { key: 'hours', type: 'hours' }])
  const shuls = page([{ key: 'minyanim', type: 'minyanim' }])
  const mikvahs = page([{ key: 'women', type: 'boolean' }, { key: 'men', type: 'boolean' }, { key: 'womenHours', type: 'hours', audienceKey: 'women' }, { key: 'menHours', type: 'hours', audienceKey: 'men' }])
  const hotels = page([{ key: 'hours', type: 'hours' }])
  const yesterday = '2026-12-23T08:00:00Z'

  it('a place with a hechsher: its certification’s date, not Google’s refresh', () => {
    const deli = place({ cert: 'IKC', googleSyncedAt: yesterday, sectionConfirmed: { kosher: '2026-06-01T12:00:00Z' } } as never)
    expect(mainFactBoxes(deli, food)).toEqual(['kosher'])
    expect(rowChecked(deli, now, NY, food)).toEqual({ text: 'Not checked since Jun 1', old: true })
    // Nobody and nothing has checked the certification: Google's date doesn't stand in.
    expect(rowChecked(place({ cert: 'IKC', googleSyncedAt: yesterday } as never), now, NY, food)).toEqual({ text: 'Not checked yet', old: true })
    expect(rowChecked(place({ cert: 'IKC', sectionConfirmed: { kosher: yesterday } } as never), now, NY, food)).toEqual({ text: 'Checked Dec 23', old: false })
  })

  it('a place with minyan times: its times’ date, the latest of the usual and this week’s', () => {
    const shul = place({ minyanim: [{ id: 'm' }], googleSyncedAt: yesterday, sectionConfirmed: { weekday: '2026-12-01T12:00:00Z', week: '2026-12-20T12:00:00Z' } } as never)
    expect(checkedAt(shul, shuls)).toBe('2026-12-20T12:00:00Z')
    // A person's date for the whole listing speaks for its times too.
    expect(checkedAt(place({ minyanim: [{ id: 'm' }], confirmedAt: '2026-12-22T12:00:00Z' } as never), shuls)).toBe('2026-12-22T12:00:00Z')
  })

  it('a place with hours of its own kinds: the sections it offers', () => {
    const mikvah = place({ women: true, men: false, googleSyncedAt: yesterday, sectionConfirmed: { women: '2026-12-10T12:00:00Z', men: '2026-12-22T12:00:00Z' } } as never)
    expect(mainFactBoxes(mikvah, mikvahs)).toEqual(['women'])
    expect(checkedAt(mikvah, mikvahs)).toBe('2026-12-10T12:00:00Z')
  })

  it('a place with none of those, or without the fact itself: the latest of anything', () => {
    expect(checkedAt(place({ googleSyncedAt: yesterday }), hotels)).toBe(yesterday)
    // A shul with no times listed, a food place with no hechsher given.
    expect(checkedAt(place({ minyanim: [], googleSyncedAt: yesterday } as never), shuls)).toBe(yesterday)
    expect(checkedAt(place({ cert: '', googleSyncedAt: yesterday } as never), food)).toBe(yesterday)
  })
})
