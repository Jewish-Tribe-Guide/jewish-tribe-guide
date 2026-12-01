import { describe, expect, it } from 'vitest'
import { adminEruvStatus, adminMapLine, isMapLineShaped, keepMapSource, keepStatusSource, mapLineFieldOf, visitorMapLine, publicEruvStatus, readEruvStatus, readMapLine, statusFieldOf, visitorEruvStatus } from './eruvFieldTypes'
import { fmt } from './submissionDiff'

describe('readEruvStatus', () => {
  it('keeps a page, an email and whether it gives a date', () => {
    expect(readEruvStatus({ page: ' https://e.example/status ', dated: true })).toEqual({ page: 'https://e.example/status', dated: true })
    expect(readEruvStatus({ email: 'Alerts@E.example' })).toEqual({ email: 'alerts@e.example' })
  })
  it('is nothing with nowhere to read it from', () => {
    expect(readEruvStatus({ dated: true })).toBeNull()
    expect(readEruvStatus('https://e.example')).toBeNull()
    expect(readEruvStatus(null)).toBeNull()
  })
})

// Board G2 (Nov 30): a visitor says Up or Down; where the status is read
// from stays the listing's, and its email address an admin's.
describe('a visitor’s Up or Down', () => {
  const said = { status: 'down' as const, at: '2026-11-27T20:10:00Z' }
  it('is kept, and alone it is something to say', () => {
    expect(readEruvStatus({ page: 'https://e.example', said })).toEqual({ page: 'https://e.example', said })
    expect(readEruvStatus({ said })).toEqual({ said })
    expect(readEruvStatus({ said: { status: 'sideways', at: 'x' } })).toBeNull()
  })
  it('the site never shows the email address, only that it comes by email', () => {
    expect(publicEruvStatus({ email: 'ne@groups.example', said })).toEqual({ emailed: true, said })
    expect(publicEruvStatus({ page: 'https://e.example' })).toEqual({ page: 'https://e.example' })
  })
  it('a visitor’s edit keeps where it is read from, and times their word itself', () => {
    const stored = { email: 'ne@groups.example' }
    expect(visitorEruvStatus(stored, { emailed: true, said: { status: 'down', at: '1999-01-01T00:00:00Z' } }, '2026-11-27T20:10:00Z')).toEqual({ email: 'ne@groups.example', said })
    // An edit to something else sends the word already there: it keeps its time.
    expect(visitorEruvStatus({ ...stored, said }, { emailed: true, said }, '2026-11-30T00:00:00Z')).toEqual({ ...stored, said })
    // A visitor can't change or take off where it's read from.
    expect(visitorEruvStatus(stored, { page: 'https://evil.example' }, 'now')).toEqual(stored)
    expect(visitorEruvStatus(stored, null, 'now')).toEqual(stored)
  })
  it('on approval, against the listing as it is then', () => {
    expect(keepStatusSource({ page: 'https://new.example' }, { page: 'https://old.example', said })).toEqual({ page: 'https://new.example', said })
  })
})

describe('readMapLine', () => {
  it('keeps the address and what is left off, once each', () => {
    expect(readMapLine({ url: 'https://e.example/map.kml', leaveOut: ['A', ' A ', '', 3], hidePoints: true })).toEqual({ url: 'https://e.example/map.kml', leaveOut: ['A'], hidePoints: true })
  })
  it('is nothing without an address', () => {
    expect(readMapLine({ leaveOut: ['A'] })).toBeNull()
    expect(readMapLine([])).toBeNull()
  })
})

describe('the page’s status and map fields', () => {
  it('are found by kind, whatever they are called', () => {
    const fields = [
      { key: 'covers', type: 'textarea' as const },
      { key: 'upNow', type: 'eruvStatus' as const },
      { key: 'line', type: 'mapLine' as const },
    ]
    expect(statusFieldOf(fields)?.key).toBe('upNow')
    expect(mapLineFieldOf(fields)?.key).toBe('line')
    expect(statusFieldOf([])).toBeUndefined()
  })
})

describe('the queue shows every part of them', () => {
  const status = { key: 's', label: 'Status', type: 'eruvStatus' as const }
  const map = { key: 'm', label: 'Map', type: 'mapLine' as const }
  it('names the page or the email', () => {
    expect(fmt({ page: 'https://e.example/s', dated: true }, status)).toBe('https://e.example/s')
    expect(fmt({ email: 'a@e.example' }, status)).toBe('Emails from a@e.example')
  })
  it('names what is left off the map', () => {
    expect(fmt({ url: 'https://e.example/m.kml', leaveOut: ['Old'], hidePoints: true }, map)).toBe('https://e.example/m.kml · leaves off Old · no markers')
  })
})

// Board G3 (Nov 30).
describe('a visitor’s note on the map, or a newer map', () => {
  const kept = { at: [39.95, -75.17] as [number, number], text: 'Wire down at 25th', on: '2026-11-20T10:00:00Z' }
  const stored = { url: 'https://cc.example/map.kml', leaveOut: ['Old'], hidePoints: true, notes: [kept] }
  const note = { at: [39.96, -75.18] as [number, number], text: 'Gap by the bridge', on: '1999-01-01T00:00:00Z' }

  it('reads notes with a spot, words and a time, and nothing else', () => {
    expect(readMapLine({ url: 'u', notes: [note, { at: [1], text: 'x', on: 'z' }, { at: [200, 0], text: 'x', on: note.on }, { at: [1, 2], text: ' ', on: note.on }] })).toEqual({ url: 'u', notes: [note] })
  })

  it('a new note is timed by the site; what of the map shows, and the notes on it, stay the listing’s', () => {
    expect(visitorMapLine(stored, { url: stored.url, notes: [note] }, '2026-11-30T12:00:00Z')).toEqual({ ...stored, notes: [kept, { ...note, on: '2026-11-30T12:00:00Z' }] })
    expect(visitorMapLine(stored, { url: stored.url, leaveOut: [], hidePoints: false }, 'now')).toEqual(stored)
  })

  it('a newer map’s address is the visitor’s to send', () => {
    expect(visitorMapLine(stored, { url: 'https://www.google.com/maps/d/viewer?mid=new' }, 'now')?.url).toBe('https://www.google.com/maps/d/viewer?mid=new')
  })

  it('on approval: the edit’s notes and address, not a note an admin cleared since', () => {
    const sent = { ...stored, url: 'https://new.example/map.kml', notes: [kept, { ...note, on: '2026-11-30T12:00:00Z' }] }
    // The admin cleared `kept` and changed what shows while it waited.
    expect(keepMapSource({ url: stored.url, leaveOut: ['Older'] }, sent, '2026-11-30T12:00:01Z')).toEqual({ url: 'https://new.example/map.kml', leaveOut: ['Older'], notes: [{ ...note, on: '2026-11-30T12:00:00Z' }] })
  })

  it('a map field’s value by its shape, and nothing that only has an address', () => {
    expect(isMapLineShaped(stored)).toBe(true)
    expect(isMapLineShaped({ url: 'u', alt: 'a photo' })).toBe(false)
    expect(isMapLineShaped('u')).toBe(false)
  })

  it('the queue shows each note, with where it is', () => {
    expect(fmt({ url: 'u', notes: [note] }, { key: 'eruvMap', label: 'Map', type: 'mapLine' })).toBe('u · note at 39.96000, -75.18000: “Gap by the bridge”')
  })
})

describe('an admin’s own edit on Places (tracker 110)', () => {
  const said = { status: 'up' as const, at: '2026-11-27T20:10:00Z' }
  // Dated is worked out from the post (board H6, Dec 1): an edit can't set
  // it, and doesn't clear one stored before.
  it('a status: the visitor’s word is the edit’s; its page or email, and Dated, stay', () => {
    expect(adminEruvStatus({ page: 'https://a.example', said }, { page: 'https://b.example', dated: true })).toEqual({ page: 'https://a.example' })
    expect(adminEruvStatus({ page: 'https://a.example', dated: true }, { page: 'https://a.example', said })).toEqual({ page: 'https://a.example', dated: true, said })
    expect(adminEruvStatus({ email: 'e@x.co' }, { email: 'e@x.co', dated: true })).toEqual({ email: 'e@x.co' })
  })
  it('a map: what shows and its notes are the edit’s; its address stays', () => {
    const note = { at: [1, 2] as [number, number], text: 'n', on: '2026-11-30T12:00:00Z' }
    expect(adminMapLine({ url: 'https://a.example/m.kml', notes: [note] }, { url: 'https://b.example/m.kml', leaveOut: ['X'] })).toEqual({ url: 'https://a.example/m.kml', leaveOut: ['X'] })
  })
})
