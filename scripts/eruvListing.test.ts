import { describe, expect, it } from 'vitest'
import { eruvListingId, eruvPageFields, eruvRowToListing } from './eruvListing.mjs'
import { readEruvStatus, readMapLine } from '../src/lib/eruvFieldTypes'
import { SITE_STATE_KEYS } from '../src/lib/syncFields'

const row = {
  community_id: 'philly',
  id: 'center-city',
  name: 'Center City Eruv',
  covers: 'Center City',
  website: 'https://cc.example/',
  hotline: null,
  alerts_url: 'https://cc.example/alerts',
  status_url: 'https://cc.example/status',
  status_dated: true,
  status_email: null,
  status: 'up',
  status_words: 'The eruv is up.',
  status_posted_on: '2026-11-27',
  status_checked_at: '2026-11-28T20:00:00Z',
  status_error_at: null,
  status_error: null,
  status_email_kept: null,
  line_url: 'https://cc.example/map.geojson',
  line: { type: 'FeatureCollection', features: [] },
  line_read_at: '2026-11-28T04:00:00Z',
  line_error: null,
  line_leave_out: ['Old border'],
  line_hide_points: true,
  line_missing: [],
  active: true,
  details: { mikvahNearby: 'Yes' },
  created_at: '2026-10-07T00:00:00Z',
  updated_at: '2026-11-28T20:00:00Z',
}

describe('an eruv row as a listing', () => {
  const l = eruvRowToListing(row, 'eruv-information')

  it('is in the Eruv page, with the same id every time', () => {
    expect(l.category).toBe('eruv-information')
    expect(l.id).toBe(eruvListingId('philly', 'center-city'))
    expect(l.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(eruvListingId('philly', 'northeast')).not.toBe(l.id)
    expect(l.status).toBe('approved')
  })

  it('keeps what a person set in details, as the fields read it', () => {
    expect(l.details).toMatchObject({ covers: 'Center City', website: 'https://cc.example/', alertsUrl: 'https://cc.example/alerts', mikvahNearby: 'Yes' })
    expect(l.details).not.toHaveProperty('hotline')
    expect(readEruvStatus(l.details.eruvStatus)).toEqual({ page: 'https://cc.example/status', dated: true })
    expect(readMapLine(l.details.eruvMap)).toEqual({ url: 'https://cc.example/map.geojson', leaveOut: ['Old border'], hidePoints: true })
  })

  it('keeps what the watches read in the site’s own keys, and the old id', () => {
    expect(l.state.eruvRead.eruvStatus).toEqual({ status: 'up', words: 'The eruv is up.', postedOn: '2026-11-27', checkedAt: '2026-11-28T20:00:00Z' })
    expect(l.state.lineRead.eruvMap).toEqual({ file: row.line, readAt: '2026-11-28T04:00:00Z' })
    expect(l.state.legacyId).toBe('center-city')
    for (const k of Object.keys(l.state)) expect(SITE_STATE_KEYS).toContain(k)
    expect(l.details).toMatchObject(l.state)
  })

  it('reads status from emails only with no page', () => {
    const e = eruvRowToListing({ ...row, status_url: null, status_email: 'ne@groups.example' }, 'p')
    expect(e.details.eruvStatus).toEqual({ email: 'ne@groups.example' })
    const both = eruvRowToListing({ ...row, status_email: 'ne@groups.example' }, 'p')
    expect(both.details.eruvStatus).toEqual({ page: 'https://cc.example/status', dated: true })
  })

  it('has no status or map field when it had neither, and a hidden one is archived', () => {
    const bare = eruvRowToListing({ ...row, status_url: null, line_url: null, line: null, line_read_at: null, status: null, status_words: null, status_posted_on: null, status_checked_at: null, active: false }, 'p')
    expect(bare.details).not.toHaveProperty('eruvStatus')
    expect(bare.details).not.toHaveProperty('eruvMap')
    expect(bare.state).toEqual({ legacyId: 'center-city' })
    expect(bare.status).toBe('archived')
  })
})

describe('the Eruv page’s fields', () => {
  it('gain Status first and Map last, once', () => {
    const fields = eruvPageFields([{ key: 'covers', label: 'Where it goes', type: 'textarea' }])
    expect(fields.map((f: { key: string }) => f.key)).toEqual(['eruvStatus', 'covers', 'eruvMap'])
    expect(eruvPageFields(fields)).toEqual(fields)
  })
  it('a page never saved gets the four it always had', () => {
    expect(eruvPageFields(null).map((f: { key: string }) => f.key)).toEqual(['eruvStatus', 'covers', 'website', 'hotline', 'alertsUrl', 'eruvMap'])
  })
})
