// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import type { CategoryField } from '@/lib/categories'
import HomeFeed from './HomeFeed'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/test-community', useSearchParams: () => new URLSearchParams() }))

// Board K3 (Dec 24): the computer home's middle is posts of what's
// happening now, each one thing, each saying why it is here. An event is
// titled with its own name, its host under it. No place of the day.
const NY = 'America/New_York'
const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours', filterable: true }
const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [hours] })
const events = makeCategory({ id: 'events', label: 'Event', pluralLabel: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when' }, { key: 'host', label: 'Hosted by', type: 'host' }] as CategoryField[] })
const allDay = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '00:00', close: '23:59' }]))
// A Wednesday, 2 PM in New York.
const now = Date.parse('2026-12-23T19:00:00Z')
const listings = [
  makeListing({ id: 'deli', name: 'Made-up Deli', category: 'restaurant', hours: allDay, googleDescription: 'A deli.' }),
  makeListing({ id: 'talk', name: 'A Made-up Talk', category: 'events', when: { date: '2026-12-23', start: '19:30' }, host: { id: 'shul', name: 'Made-up Shul' } }),
  makeListing({ id: 'fair', name: 'A Made-up Fair', category: 'events', when: { date: '2026-12-27', start: '10:00' } }),
]
const show = (places = listings) => renderWithProviders(<HomeFeed listings={places} categories={[food, events]} communitySlug="test-community" timezone={NY} now={now} from={{ lat: 39.95, lng: -75.16 }} />, { content: { categories: [food, events] } })

describe('the computer home’s feed', () => {
  afterEach(cleanup)

  it('each post is one thing and says why it is here', () => {
    show()
    const posts = screen.getAllByTestId('feed-post')
    const said = posts.map((p) => [p.getAttribute('data-kind'), within(p).getByTestId('feed-title').textContent, within(p).getByTestId('feed-why').textContent?.replace(/^ · /, '')])
    expect(said).toEqual(expect.arrayContaining([
      ['event', 'A Made-up Talk', 'Tonight'],
      ['open', 'Made-up Deli', 'Open now'],
      ['event', 'A Made-up Fair', 'Sunday'],
    ]))
    // An event is titled with its own name; its host is under it.
    const talk = posts.find((p) => p.textContent?.includes('A Made-up Talk'))!
    expect(talk).toHaveTextContent('Made-up Shul · 7:30 PM')
    expect(talk).toHaveAttribute('href', expect.stringContaining('/test-community/events/'))
  })

  it('mixes the kinds: an open place goes between two events', () => {
    show()
    expect(screen.getAllByTestId('feed-post').map((p) => p.getAttribute('data-kind'))).toEqual(['event', 'open', 'event'])
  })

  it('has no place of the day, and no links to other pages at its foot', () => {
    show()
    expect(screen.getByTestId('home-feed')).not.toHaveTextContent(/place of the day/i)
    expect(screen.getByTestId('home-feed')).not.toHaveTextContent('Description from Google')
    // No buttons to other pages at its foot: Right now, beside it, has those.
    expect(within(screen.getByTestId('feed-end')).queryByRole('link')).toBeNull()
  })

  // The user, Dec 24: six rows and "That's it for now" beside "53 open"
  // made the city look dead. It's said only when it's true, and with
  // nothing else in the feed more of the open places show.
  it('says “That’s it for now” only when nothing was left out', () => {
    show([listings[0]])
    expect(screen.getByTestId('feed-end')).toHaveTextContent(/^That’s it for now$/)
    cleanup()
    show(Array.from({ length: 15 }, (_, i) => makeListing({ id: `d${i}`, name: `Deli ${i}`, category: 'restaurant', hours: allDay })))
    expect(screen.getByTestId('feed-end')).not.toHaveTextContent('That’s it for now')
  })

  // The owner, Dec 28: "should we say show all open now or something? That
  // way it's one deduction and it just opens more on this page. No thinking
  // page." One button, and ten more rows under the ones there, which stay.
  it('Show more brings ten more rows in place, and says “That’s it for now” at the end', async () => {
    window.sessionStorage.clear()
    const many = Array.from({ length: 30 }, (_, i) => makeListing({ id: `d${String(i).padStart(2, '0')}`, name: `Deli ${String(i).padStart(2, '0')}`, category: 'restaurant', hours: allDay }))
    show(many)
    const names = () => screen.getAllByTestId('feed-post').map((p) => p.textContent?.match(/Deli \d\d/)?.[0])
    expect(names()).toHaveLength(12)
    const first = names()
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(names()).toHaveLength(22)
    // The rows there before haven't moved, and none is shown twice.
    expect(names().slice(0, 12)).toEqual(first)
    expect(new Set(names()).size).toBe(22)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(names()).toHaveLength(30)
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    expect(screen.getByTestId('feed-end')).toHaveTextContent(/^That’s it for now$/)
  })

  // Back from a place opened far down the feed draws the home again: it
  // comes back as long as it was left.
  it('keeps how far it was opened, for the visit', async () => {
    window.sessionStorage.clear()
    const many = Array.from({ length: 30 }, (_, i) => makeListing({ id: `d${i}`, name: `Deli ${i}`, category: 'restaurant', hours: allDay }))
    show(many)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    cleanup()
    show(many)
    expect(screen.getAllByTestId('feed-post')).toHaveLength(22)
  })

  // The user, Dec 24: "give people a little more information about these
  // places instead of just names". A place's own: its hechsher and Meat,
  // Dairy or Parve, its short words, what you'd find there, and a caveat.
  it('a place says more than its name: its badges, its own words and what you’d find there', () => {
    const cert: CategoryField = { key: 'cert', label: 'Hechsher', type: 'select', renderAs: 'badge', filterable: true }
    const short: CategoryField = { key: 'short', label: 'Short description', type: 'text', renderAs: 'row' }
    const dishes: CategoryField = { key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true }
    const rich = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [hours, cert, short, dishes] })
    const place = makeListing({ id: 'pizza', name: 'Made-up Pizza', category: 'restaurant', hours: allDay, cert: 'IKC', short: 'Vegan pizzeria', dishes: ['Pizza', 'Calzones', 'Salads', 'Fries', 'Soup'] })
    renderWithProviders(<HomeFeed listings={[place, makeListing({ id: 'plain', name: 'Made-up Plain', category: 'restaurant', hours: allDay })]} categories={[rich]} communitySlug="test-community" timezone={NY} now={now} from={{ lat: 39.95, lng: -75.16 }} />, { content: { categories: [rich] } })
    const post = screen.getAllByTestId('feed-post').find((p) => p.textContent?.includes('Made-up Pizza'))!
    expect(post).toHaveTextContent(/IKC · Food/)
    expect(within(post).getByTestId('feed-things')).toHaveTextContent('Pizza, calzones, salads +2')
    // A place with none of these is its name and its facts, as before.
    const plain = screen.getAllByTestId('feed-post').find((p) => p.textContent?.includes('Made-up Plain'))!
    expect(within(plain).queryByTestId('feed-things')).toBeNull()
    expect(within(plain).queryByTestId('feed-said')).toBeNull()
  })

  it('shows some of each kind, and the rest come with Show more', async () => {
    window.sessionStorage.clear()
    const many = [...Array.from({ length: 9 }, (_, i) => makeListing({ id: `d${i}`, name: `Deli ${i}`, category: 'restaurant', hours: allDay })), ...listings.filter((l) => l.category === 'events')]
    show(many)
    const open = () => screen.getAllByTestId('feed-post').filter((p) => p.getAttribute('data-kind') === 'open')
    expect(open()).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(open()).toHaveLength(9)
  })

  it('draws nothing when nothing is on, open or new', () => {
    show([makeListing({ id: 'shut', name: 'Shut', category: 'restaurant', hours: {} })])
    expect(screen.queryByTestId('home-feed')).toBeNull()
  })
})
