import { describe, expect, it } from 'vitest'
import { keepStatusSource, mapLineFieldOf, publicEruvStatus, readEruvStatus, readMapLine, statusFieldOf, visitorEruvStatus } from './eruvFieldTypes'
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
  it('names the page or the email, and the date', () => {
    expect(fmt({ page: 'https://e.example/s', dated: true }, status)).toBe('https://e.example/s · says it with a date')
    expect(fmt({ email: 'a@e.example' }, status)).toBe('Emails from a@e.example')
  })
  it('names what is left off the map', () => {
    expect(fmt({ url: 'https://e.example/m.kml', leaveOut: ['Old'], hidePoints: true }, map)).toBe('https://e.example/m.kml · leaves off Old · no markers')
  })
})
