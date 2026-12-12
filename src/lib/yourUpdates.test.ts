// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { hasLiveNews, KEEP_MAX, KEEP_MS, LIVE_KEEP_MS, loadUpdates, markSeenLive, postName, recordUpdates, removeUpdate, restoreUpdate } from './yourUpdates'

// "Your updates" on You (Nov 27, board S4c): what this phone sent, by id.
const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`

beforeEach(() => localStorage.clear())

describe('recordUpdates', () => {
  it('keeps what was sent, newest first, per community, leaving out ids that aren’t real', () => {
    recordUpdates('philly', 'submission', [id(1)], 'ACME', 'Changes', 1000)
    recordUpdates('philly', 'message', [id(2), 'ok', null], 'ACME has challah', 'Post', 2000)
    expect(loadUpdates('philly', 3000)).toEqual([
      { kind: 'message', id: id(2), name: 'ACME has challah', what: 'Post', at: 2000 },
      { kind: 'submission', id: id(1), name: 'ACME', what: 'Changes', at: 1000 },
    ])
    expect(loadUpdates('ues', 3000)).toEqual([])
  })

  it('forgets the old ones, keeps at most a few dozen, and never one twice', () => {
    recordUpdates('philly', 'submission', [id(1)], 'Old', 'Changes', 0)
    expect(loadUpdates('philly', KEEP_MS + 1)).toEqual([])
    for (let n = 0; n < KEEP_MAX + 5; n++) recordUpdates('philly', 'submission', [id(n)], `P${n}`, 'Changes', 10 + n)
    recordUpdates('philly', 'submission', [id(KEEP_MAX + 4)], 'Again', 'Changes', 100)
    const kept = loadUpdates('philly', 200)
    expect(kept).toHaveLength(KEEP_MAX)
    expect(kept.filter((u) => u.id === id(KEEP_MAX + 4))).toHaveLength(1)
  })

  it('reads nothing from storage that isn’t its own shape', () => {
    localStorage.setItem('jpc:your-updates:philly', '{"x":1}')
    expect(loadUpdates('philly')).toEqual([])
    localStorage.setItem('jpc:your-updates:philly', JSON.stringify([{ kind: 'message', id: 'nope', name: 'x', what: 'Post', at: Date.now() }]))
    expect(loadUpdates('philly')).toEqual([])
  })
})

describe('postName', () => {
  it('is a post’s first words, or says it was a photo', () => {
    expect(postName('  ACME   has challah ')).toBe('ACME has challah')
    expect(postName('x'.repeat(60))).toBe(`${'x'.repeat(39)}…`)
    expect(postName('')).toBe('Your photo')
  })
})

describe('hasLiveNews', () => {
  const live = (at: string) => ({ state: 'live' as const, href: null, at })
  it('is an update that went live after You was last opened, counting before it ever was', () => {
    expect(hasLiveNews({ a: live('2026-11-27T12:00:00Z') }, Date.parse('2026-11-27T10:00:00Z'))).toBe(true)
    expect(hasLiveNews({ a: live('2026-11-27T12:00:00Z') }, Date.parse('2026-11-27T13:00:00Z'))).toBe(false)
    expect(hasLiveNews({ a: live('2026-11-27T12:00:00Z') }, null)).toBe(true)
    expect(hasLiveNews({ a: { state: 'waiting' }, b: { state: 'not_changed' } }, null)).toBe(false)
  })
})

// Take 2 (Dec 11): what was sent kept with it, Remove on this phone only,
// and a live one leaving a week after You first showed it.
describe('take 2', () => {
  it('keeps what was sent, and drops a stored one that doesn’t read right without losing the update', () => {
    recordUpdates('philly', 'submission', [id(1)], 'ACME', 'Changes', 1000, { rows: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }] })
    recordUpdates('philly', 'message', [id(2)], 'ACME has challah', 'Post', 2000, { text: 'ACME has challah now' })
    expect(loadUpdates('philly', 3000).map((u) => u.sent)).toEqual([{ text: 'ACME has challah now' }, { rows: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }] }])
    localStorage.setItem('jpc:your-updates:philly', JSON.stringify([{ kind: 'submission', id: id(3), name: 'X', what: 'Changes', at: 1000, sent: { rows: 'nope' } }]))
    expect(loadUpdates('philly', 3000)).toEqual([{ kind: 'submission', id: id(3), name: 'X', what: 'Changes', at: 1000 }])
  })

  it('removes one on this phone, and Undo puts it back in its place', () => {
    for (const n of [1, 2, 3]) recordUpdates('philly', 'submission', [id(n)], `P${n}`, 'Changes', n * 1000)
    const gone = removeUpdate('philly', id(2))
    expect(loadUpdates('philly', 5000).map((u) => u.name)).toEqual(['P3', 'P1'])
    restoreUpdate('philly', gone!)
    expect(loadUpdates('philly', 5000).map((u) => u.name)).toEqual(['P3', 'P2', 'P1'])
  })

  it('takes a live one off a week after You first showed it, and only then', () => {
    recordUpdates('philly', 'submission', [id(1), id(2)], 'ACME', 'Changes', 1000)
    markSeenLive('philly', [id(1)], 5000)
    markSeenLive('philly', [id(1)], 9000) // seen again: the first look counts
    expect(loadUpdates('philly', 5000 + LIVE_KEEP_MS - 1).map((u) => u.id)).toEqual([id(1), id(2)])
    expect(loadUpdates('philly', 5000 + LIVE_KEEP_MS).map((u) => u.id)).toEqual([id(2)])
  })
})
