import { describe, expect, it } from 'vitest'
import { messageParts, messageStatus, partSaid, submissionStatus, type Proposed, type Said, type SubmissionState } from './yourUpdatesStatus'
import type { CategoryConfig } from './categories'
import type { DirectoryResource } from '@/types'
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
  // Dec 12, board take-back.
  it('is taken back once its sender took it back', () => {
    expect(submissionStatus(row('withdrawn', '2026-12-12T12:00:00Z'), () => ({ href: '/x', name: 'ACME' }))).toEqual({ state: 'taken_back' })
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
  it('is taken back when its sender took the whole post, or every part of it, back', () => {
    const back = new Map<string, UpdateStatus>([...filed, ['t', { state: 'taken_back' }], ['t2', { state: 'taken_back' }]])
    expect(messageStatus({ status: 'taken_back', submissionIds: [] }, back)).toEqual({ state: 'taken_back' })
    expect(messageStatus({ status: 'filed', submissionIds: ['t', 't2'] }, back)).toEqual({ state: 'taken_back' })
    // A part taken back isn't waiting: the rest decides.
    expect(messageStatus({ status: 'filed', submissionIds: ['n', 't'] }, back)).toEqual({ state: 'not_changed' })
    expect(messageStatus({ status: 'filed', submissionIds: ['a', 't'] }, back)).toEqual(live('2026-11-27T10:00:00Z', '/a'))
  })
  it('is not changed once nothing of it went on and nothing waits', () => {
    expect(messageStatus({ status: 'filed', submissionIds: ['n'] }, filed)).toEqual({ state: 'not_changed' })
    expect(messageStatus({ status: 'done', submissionIds: [] }, filed)).toEqual({ state: 'not_changed' })
  })
})

// Dec 12, board take-back: a post read into several parts, one line each.
describe('messageParts', () => {
  const filed = new Map<string, UpdateStatus>([
    ['a', { state: 'live', href: '/a', at: '2026-12-11T10:00:00Z', names: ['Shalom Bakery'], onSite: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }] }],
    ['w', { state: 'waiting' }],
    ['n', { state: 'not_changed', href: '/n', at: '2026-12-11T11:00:00Z', names: ['Mekor Habracha'] }],
  ])
  const said = new Map<string, Said>([
    ['w', { name: 'Mekor Habracha', change: 'Mincha: 4:15 PM' }],
    ['n', { name: 'Mekor Habracha', change: 'Phone: 215-555-0148' }],
  ])
  it('says each part’s listing, what it changed and where it stands, in the order read', () => {
    expect(messageParts({ submissionIds: ['a', 'w', 'n'] }, filed, said)).toEqual([
      { id: 'a', state: 'live', name: 'Shalom Bakery', change: 'Hours: Friday 7 AM – 6 PM', href: '/a' },
      { id: 'w', state: 'waiting', name: 'Mekor Habracha', change: 'Mincha: 4:15 PM' },
      { id: 'n', state: 'not_changed', name: 'Mekor Habracha', change: 'Phone: 215-555-0148', href: '/n' },
    ])
  })
  // Each part carries its id, which Take back asks by.
  it('says a part taken back as taken back, with no link', () => {
    const back = new Map<string, UpdateStatus>([...filed, ['w', { state: 'taken_back' }]])
    expect(messageParts({ submissionIds: ['a', 'w'] }, back, said)?.[1]).toEqual({ id: 'w', state: 'taken_back', name: 'Mekor Habracha', change: 'Mincha: 4:15 PM' })
  })
  it('gives a post of one part none: its own status says it', () => {
    expect(messageParts({ submissionIds: ['a'] }, filed, said)).toBeUndefined()
    expect(messageParts({ submissionIds: ['a', 'gone'] }, filed, said)).toBeUndefined()
  })
})

describe('partSaid', () => {
  const category = { id: 'bakery', detailFields: [] } as unknown as CategoryConfig
  const listing = { id: 'l', name: 'Shalom Bakery', category: 'bakery', phone: '215-555-0100' } as unknown as DirectoryResource
  const proposed = (operation: string, payload: object): Proposed => ({ id: 'p', operation, target_id: 'l', payload: { category: 'bakery', name: 'Shalom Bakery', details: {}, ...payload } as Proposed['payload'] })
  it('names the listing and says the new value, as What changed does', () => {
    expect(partSaid(proposed('update', { phone: '215-555-0148' }), listing, [category])).toEqual({ name: 'Shalom Bakery', change: 'Phone: 215-555-0148' })
  })
  it('names a new place by its own name', () => {
    expect(partSaid({ ...proposed('create', { name: 'Bagel Bros' }), target_id: null }, undefined, [category])).toEqual({ name: 'Bagel Bros', change: 'New place' })
  })
})
