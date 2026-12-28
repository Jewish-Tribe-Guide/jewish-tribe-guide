import { describe, expect, it } from 'vitest'
import { searchEventsPages, type EventsPageRead } from './eventsFind'
import { EVENT_LINK_WORDS, scheduleLinks } from './schedulePages'

// A made-up shul's site. Its events are on a page its home page links.
const links = (rows: [string, string][]) => `<html><body>${rows.map(([href, text]) => `<a href="${href}">${text}</a>`).join(' ')}${'<a href="/x">.</a>'.repeat(8)}</body></html>`
const site: Record<string, string> = {
  'https://shul.example/': links([['/upcoming', 'Upcoming Events'], ['/davening', 'Davening Times'], ['/donate', 'Donate'], ['/past-events', 'Past Events'], ['/rentals', 'Event Rentals'], ['/learning', 'Learning']]),
  'https://shul.example/upcoming': links([]),
  'https://shul.example/learning': links([]),
}
const fetchOne = async (url: string) => (site[url] ? { url, html: site[url] } : null)
const reads = (by: Record<string, EventsPageRead>) => async (url: string) => by[url] ?? { title: 'Made-up Shul', kind: null, events: [] }

describe('the words of a link to a site’s events', () => {
  it('ranks its events page first, and never its past events, davening times, rentals or donations', () => {
    const found = scheduleLinks(site['https://shul.example/'], 'https://shul.example/', '2026-12-25', EVENT_LINK_WORDS).map((l) => l.url.replace('https://shul.example', ''))
    expect(found).toEqual(['/upcoming', '/learning'])
  })
})

describe('a site’s page of events, found', () => {
  it('is the page that gives the most events to come, though the home page was given', async () => {
    const found = await searchEventsPages('https://shul.example/', {
      render: null,
      fetchOne,
      read: reads({
        'https://shul.example/': { title: 'Made-up Shul', kind: null, events: ['dinner|2027-01-10'] },
        'https://shul.example/upcoming': { title: 'Made-up Shul', kind: 'events page', events: ['dinner|2027-01-10', 'talk|2027-01-14', 'concert|2027-02-01'] },
      }),
    })
    // The home page's one event is on the events page too: that page over again.
    expect(found).toEqual([{ url: 'https://shul.example/upcoming', link: 'Upcoming Events', title: 'Made-up Shul', kind: 'events page', found: 3 }])
  })

  it('keeps a second page that gives events the first doesn’t', async () => {
    const found = await searchEventsPages('https://shul.example/', {
      render: null,
      fetchOne,
      read: reads({
        'https://shul.example/upcoming': { title: 'Made-up Shul', kind: 'events page', events: ['talk|2027-01-14', 'concert|2027-02-01'] },
        'https://shul.example/learning': { title: 'Made-up Shul', kind: null, events: ['class|2027-01-12'] },
      }),
    })
    expect(found.map((f) => [f.url, f.found])).toEqual([['https://shul.example/upcoming', 2], ['https://shul.example/learning', 1]])
  })

  it('a site with no events anywhere, or one that doesn’t open, gives none', async () => {
    expect(await searchEventsPages('https://shul.example/', { render: null, fetchOne, read: reads({}) })).toEqual([])
    expect(await searchEventsPages('https://gone.example/', { render: null, fetchOne, read: reads({}) })).toEqual([])
  })

  it('a page that can’t be read is passed over, not the end of the search', async () => {
    const found = await searchEventsPages('https://shul.example/', {
      render: null,
      fetchOne,
      read: async (url) => {
        if (url === 'https://shul.example/') throw new Error('refused')
        return url.endsWith('/upcoming') ? { title: 'Made-up Shul', kind: 'calendar', events: ['talk|2027-01-14'] } : null
      },
    })
    expect(found.map((f) => f.url)).toEqual(['https://shul.example/upcoming'])
  })
})
