import { describe, expect, it } from 'vitest'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { eventsThisWeek, feedPosts, feedRest, mixed, newPlaces, openNow, FEED_LIMITS, type FeedPost } from './homeFeed'
import type { MinyanSlot } from './upcomingDavening'

const page = (id: string, fields: { key: string; type: string }[] = []) =>
  ({ id, kind: 'listing', label: id, pluralLabel: id, detailFields: fields }) as unknown as CategoryConfig
const food = page('food')
const events = page('events', [{ key: 'when', type: 'when' }])
const place = (id: string, category: string, extra: Record<string, unknown> = {}) =>
  ({ id, category, name: id, ...extra }) as unknown as DirectoryResource

describe('eventsThisWeek', () => {
  const on = (id: string, date: string, start?: string) => place(id, 'events', { when: { date, start } })

  it('keeps today through six days on, soonest first', () => {
    const got = eventsThisWeek(
      [on('later', '2026-12-22'), on('past', '2026-12-15'), on('tonight', '2026-12-16', '20:00'), on('morning', '2026-12-16', '09:00'), on('toofar', '2026-12-23'), place('noWhen', 'events')],
      [food, events],
      '2026-12-16',
    )
    expect(got.map((e) => e.item.id)).toEqual(['morning', 'tonight', 'later'])
  })

  it('reads only pages with a When field', () => {
    expect(eventsThisWeek([place('x', 'food', { when: { date: '2026-12-16' } })], [food, events], '2026-12-16')).toEqual([])
  })
})

// Board K3 (Dec 24): a mixture of what's happening now, several of each
// kind as posts of their own, no two of a kind together when another
// kind can go between, and nothing that is a pick.
describe('the feed of what is happening now', () => {
  const HOURS = [{ key: 'hours', type: 'hours' }]
  const eats = page('eats', HOURS)
  const all = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '00:00', close: '23:59' }]))
  // A Wednesday afternoon in New York.
  const now = new Date('2026-12-23T19:00:00Z')
  const at = (lat: number) => ({ lat, lng: -75.16 })
  const open = (id: string, lat: number, extra: Record<string, unknown> = {}) => place(id, 'eats', { hours: all, geo: at(lat), ...extra })
  const slot = (shulId: string, minutes: number) => ({ shulId, shulName: shulId, shulGeo: null, tefillah: 'mincha', time: '4:45 PM', minutes }) as MinyanSlot
  const kinds = (posts: FeedPost[]) => posts.map((p) => p.kind)

  it('open places are the nearest that are open, not a pick', () => {
    const got = openNow([open('far', 40.5), open('near', 39.96), open('mid', 40.1), place('shut', 'eats', { hours: {}, geo: at(39.95) }), place('talk', 'events', { when: { date: '2026-12-23' } })], [eats, events], now, at(39.95))
    expect(got.map((o) => o.item.id)).toEqual(['near', 'mid', 'far'])
  })

  it('with the pages Right now counts as open given, only their places are posts', () => {
    const clinic = page('clinic', HOURS)
    const listings = [open('deli', 39.97), place('ward', 'clinic', { hours: all, geo: at(39.951) })]
    expect(openNow(listings, [eats, clinic, events], now, at(39.95)).map((o) => o.item.id)).toEqual(['ward', 'deli'])
    expect(openNow(listings, [eats, clinic, events], now, at(39.95), ['eats']).map((o) => o.item.id)).toEqual(['deli'])
    expect(feedPosts({ listings, categories: [eats, clinic, events], today: '2026-12-23', now, from: at(39.95), openPages: ['eats'] }).map((p) => p.kind === 'open' && p.item.id)).toEqual(['deli'])
    expect(feedRest({ listings, categories: [eats, clinic, events], today: '2026-12-23', now, from: at(39.95), openPages: [] })).toEqual([])
  })

  it('a new place is one added in the last month, the newest first', () => {
    const got = newPlaces([place('old', 'eats', { addedAt: '2026-09-01T12:00:00Z' }), place('newer', 'eats', { addedAt: '2026-12-20T12:00:00Z' }), place('new', 'eats', { addedAt: '2026-12-05T12:00:00Z' }), place('talk', 'events', { addedAt: '2026-12-22T12:00:00Z' })], [eats, events], now.getTime())
    expect(got.map((n) => n.item.id)).toEqual(['newer', 'new'])
  })

  it('no two of a kind sit together while another kind has any', () => {
    const post = (kind: FeedPost['kind'], id: string) => ({ kind, item: place(id, 'eats'), category: eats }) as FeedPost
    const got = mixed({ event: [post('event', 'e1'), post('event', 'e2'), post('event', 'e3')], open: [post('open', 'o1'), post('open', 'o2'), post('open', 'o3')], minyan: [post('minyan', 'm1'), post('minyan', 'm2')], new: [post('new', 'n1')] })
    expect(got).toHaveLength(9)
    for (let i = 1; i < got.length; i++) expect(got[i]!.kind, `posts ${i - 1} and ${i}`).not.toBe(got[i - 1]!.kind)
    // Only one kind left: they follow one another, none lost.
    expect(kinds(mixed({ event: [post('event', 'a'), post('event', 'b')], open: [], minyan: [], new: [] }))).toEqual(['event', 'event'])
  })

  it('holds several of each kind, each its own post, and shows a place once', () => {
    const listings = [
      ...Array.from({ length: 9 }, (_, i) => open(`o${i}`, 39.96 + i / 100, i === 1 ? { addedAt: '2026-12-20T12:00:00Z' } : {})),
      place('n1', 'eats', { addedAt: '2026-12-21T12:00:00Z' }),
      ...['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'].map((date, i) => place(`e${i}`, 'events', { when: { date, start: '19:00' } })),
      place('shulA', 'eats'),
    ]
    const minyanim = [slot('shulA', 1005), ...Array.from({ length: 6 }, (_, i) => slot(`shul${i}`, 1080 + i))]
    const asked = { listings, categories: [eats, events], today: '2026-12-23', now, from: at(39.95), minyanim }
    const got = feedPosts(asked)
    const count = (k: FeedPost['kind']) => got.filter((p) => p.kind === k).length
    expect([count('event'), count('open'), count('minyan'), count('new')]).toEqual([FEED_LIMITS.event, FEED_LIMITS.open, FEED_LIMITS.minyan, 1])
    // About a dozen and more: enough to scroll.
    expect(got.length).toBeGreaterThanOrEqual(12)
    // o1 is new too, and already shown as open: the new post is the other.
    expect(got.find((p) => p.kind === 'new')).toMatchObject({ item: { id: 'n1' } })
    const minyan = got.filter((p) => p.kind === 'minyan')
    expect(minyan[0]).toMatchObject({ shul: { id: 'shulA' } })
    expect(minyan[1]).toMatchObject({ shul: null })
    // What it left out comes after, for "Show more": the three open places, three minyanim and two events past the first rows, and no place twice.
    const rest = feedRest(asked)
    const left = (kind: FeedPost['kind']) => rest.filter((p) => p.kind === kind).length
    expect([left('event'), left('open'), left('minyan'), left('new')]).toEqual([2, 3, 3, 0])
    const idOf = (p: FeedPost) => (p.kind === 'minyan' ? `${p.slot.shulName}:${p.slot.minutes}` : p.item.id)
    expect(rest.map(idOf).filter((id) => got.map(idOf).includes(id))).toEqual([])
  })

  it('has nothing more when everything fits', () => {
    expect(feedRest({ listings: [open('only', 39.96)], categories: [eats, events], today: '2026-12-23', now, from: at(39.95) })).toEqual([])
  })

  it('with nothing on, open or new, there is no post', () => {
    expect(feedPosts({ listings: [place('shut', 'eats', { hours: {} })], categories: [eats, events], today: '2026-12-23', now, from: null })).toEqual([])
  })
})
