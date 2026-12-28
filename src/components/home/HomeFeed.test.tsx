// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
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

  it('has no place of the day, and ends with a way to the rest', () => {
    show()
    expect(screen.getByTestId('home-feed')).not.toHaveTextContent(/place of the day/i)
    expect(screen.getByTestId('home-feed')).not.toHaveTextContent('Description from Google')
    expect(within(screen.getByTestId('feed-end')).getByRole('link')).toHaveTextContent('All events')
  })

  // The user, Dec 24: six rows and "That's it for now" beside "53 open"
  // made the city look dead. It's said only when it's true, and with
  // nothing else in the feed more of the open places show.
  it('says “That’s it for now” only when nothing was left out', () => {
    show()
    expect(screen.getByTestId('feed-end')).not.toHaveTextContent('That’s it for now')
    cleanup()
    show([listings[0]])
    expect(screen.getByTestId('feed-end')).toHaveTextContent(/^That’s it for now$/)
  })

  it('with no event and no minyan left, twelve open places show, and the rest are a button away', () => {
    const many = Array.from({ length: 15 }, (_, i) => makeListing({ id: `d${i}`, name: `Deli ${i}`, category: 'restaurant', hours: allDay }))
    show(many)
    expect(screen.getAllByTestId('feed-post')).toHaveLength(12)
    expect(screen.getByTestId('feed-end')).not.toHaveTextContent('That’s it for now')
    expect(within(screen.getByTestId('feed-more')).getByRole('link')).toHaveTextContent('All 15 open in Food')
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

  it('shows some of each kind and says how many more there are', () => {
    const many = [...Array.from({ length: 9 }, (_, i) => makeListing({ id: `d${i}`, name: `Deli ${i}`, category: 'restaurant', hours: allDay })), ...listings.filter((l) => l.category === 'events')]
    show(many)
    expect(screen.getAllByTestId('feed-post').filter((p) => p.getAttribute('data-kind') === 'open')).toHaveLength(6)
    const more = within(screen.getByTestId('feed-more')).getAllByRole('link')
    expect(more.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      // Nine are open and six are shown: the link says all nine, not "3 more".
      ['All 9 open in Food', '/test-community/restaurant?openNow=1'],
      ['All events', '/test-community/events'],
    ])
  })

  it('draws nothing when nothing is on, open or new', () => {
    show([makeListing({ id: 'shut', name: 'Shut', category: 'restaurant', hours: {} })])
    expect(screen.queryByTestId('home-feed')).toBeNull()
  })
})
