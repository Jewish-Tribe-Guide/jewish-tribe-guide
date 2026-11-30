import { describe, expect, it } from 'vitest'
import { mapLineFieldOf, readEruvStatus, readMapLine, statusFieldOf } from './eruvFieldTypes'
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
