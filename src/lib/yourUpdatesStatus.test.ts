import { describe, expect, it } from 'vitest'
import { messageStatus, submissionStatus, type SubmissionState } from './yourUpdatesStatus'
import type { UpdateStatus } from './yourUpdates'

// Where a phone's sent update stands (Nov 27, board S4c).
const row = (status: SubmissionState['status'], reviewed_at: string | null = null): SubmissionState => ({ id: 's', status, reviewed_at, target_type: 'listing', target_id: 'l' })

describe('submissionStatus', () => {
  it('is live once approved, with where; waiting while pending; otherwise not changed', () => {
    expect(submissionStatus(row('approved', '2026-11-27T12:00:00Z'), () => null)).toEqual({ state: 'live', href: null, at: '2026-11-27T12:00:00Z' })
    expect(submissionStatus(row('pending'), () => null)).toEqual({ state: 'waiting' })
    expect(submissionStatus(row('rejected'), () => null)).toEqual({ state: 'not_changed' })
    expect(submissionStatus(row('archived'), () => null)).toEqual({ state: 'not_changed' })
  })

  // Take 2 (Dec 11): a row is named after its listing, and a not-used
  // one keeps the listing's link for "See the listing".
  it('names the listing, says what went on the site, and keeps a not-used one’s listing', () => {
    const acme = () => ({ href: '/philly/grocery/acme', name: 'ACME' })
    const onSite = new Map([['s', [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }]]])
    expect(submissionStatus(row('approved', '2026-11-27T12:00:00Z'), acme, onSite)).toEqual({
      state: 'live', href: '/philly/grocery/acme', at: '2026-11-27T12:00:00Z', names: ['ACME'], onSite: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }],
    })
    expect(submissionStatus(row('rejected', '2026-11-28T09:00:00Z'), acme)).toEqual({ state: 'not_changed', href: '/philly/grocery/acme', at: '2026-11-28T09:00:00Z', names: ['ACME'] })
  })
})

describe('messageStatus', () => {
  const live = (at: string, href: string): UpdateStatus => ({ state: 'live', href, at })
  const filed = new Map<string, UpdateStatus>([
    ['a', live('2026-11-27T10:00:00Z', '/a')],
    ['b', live('2026-11-27T12:00:00Z', '/b')],
    ['w', { state: 'waiting' }],
    ['n', { state: 'not_changed' }],
  ])
  it('waits while it’s being read, and while an admin has anything of it', () => {
    expect(messageStatus({ status: 'reading', submissionIds: [] }, filed)).toEqual({ state: 'waiting' })
    expect(messageStatus({ status: 'filed', submissionIds: ['w', 'n'] }, filed)).toEqual({ state: 'waiting' })
    expect(messageStatus({ status: 'left', submissionIds: [] }, filed)).toEqual({ state: 'waiting' })
  })
  it('is live when any of it went on the site, the newest saying where', () => {
    expect(messageStatus({ status: 'left', submissionIds: ['a', 'b', 'w'] }, filed)).toEqual(live('2026-11-27T12:00:00Z', '/b'))
  })
  it('names every listing a post changed, and everything it put on the site', () => {
    const named = new Map<string, UpdateStatus>([
      ['a', { state: 'live', href: '/a', at: '2026-11-27T10:00:00Z', names: ['Shalom Bakery'], onSite: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }] }],
      ['b', { state: 'live', href: '/b', at: '2026-11-27T12:00:00Z', names: ['Kosher Korner'], onSite: [{ label: '', value: 'added Challah' }] }],
      ['n', { state: 'not_changed', href: '/n', at: '2026-11-28T00:00:00Z', names: ['Ignored'] }],
    ])
    expect(messageStatus({ status: 'filed', submissionIds: ['a', 'b', 'n'] }, named)).toEqual({
      state: 'live', href: '/b', at: '2026-11-27T12:00:00Z', names: ['Kosher Korner', 'Shalom Bakery'],
      onSite: [{ label: '', value: 'added Challah' }, { label: 'Hours', value: 'Friday 7 AM – 6 PM' }],
    })
    expect(messageStatus({ status: 'filed', submissionIds: ['n'] }, named)).toEqual({ state: 'not_changed', href: '/n', at: '2026-11-28T00:00:00Z', names: ['Ignored'] })
  })
  it('is not changed once nothing of it went on and nothing waits', () => {
    expect(messageStatus({ status: 'filed', submissionIds: ['n'] }, filed)).toEqual({ state: 'not_changed' })
    expect(messageStatus({ status: 'done', submissionIds: [] }, filed)).toEqual({ state: 'not_changed' })
  })
})
