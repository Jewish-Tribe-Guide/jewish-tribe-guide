import { describe, expect, it } from 'vitest'
import { compareListed, entryWhen, eventsToKeep, hostOf, jsonLdEvents, maySameEvent, maySameEventAs, ownLink, pageEvents, pageTitle, planEvents, readEventFiled, waitingFromOthers, type EarlierEvent } from './eventsWatch'
import type { CalendarEntry } from './calendarFeed'

const TZ = 'America/New_York'
const e = (date: string, title: string, time: string | null = '7:00 PM', end?: string): CalendarEntry => ({ date, time, title, ...(end ? { end } : {}) })

describe('pageTitle', () => {
  it('takes the site’s own name first', () => {
    expect(pageTitle('<meta property="og:site_name" content="Beth Zion &amp; Beth Israel"><title>Events – BZBI</title>', 'https://bzbi.org/events')).toBe('Beth Zion & Beth Israel')
  })
  it('else the longest part of the title that isn’t Events or Calendar', () => {
    expect(pageTitle('<title>Events | Lower Merion Synagogue</title>', 'https://lms.org/events')).toBe('Lower Merion Synagogue')
    expect(pageTitle('<title>Calendar - Kehillat Bet Moshe</title>', 'https://kbm.org/cal')).toBe('Kehillat Bet Moshe')
    // Rodeph Shalom's (Dec 8): the longer part is the page's, not the place's.
    expect(pageTitle('<title>Events for December 2026 &#8211; Rodeph Shalom</title>', 'https://www.rodephshalom.org/events/')).toBe('Rodeph Shalom')
    expect(pageTitle('<title>Shabbat &amp; Holiday Calendar | Beth Am</title>', 'https://ba.org/cal')).toBe('Beth Am')
  })
  it('else the name on its feed links, for a page with no title (bzbi.org, Dec 6)', () => {
    expect(pageTitle('<link rel="alternate" type="application/rss+xml" title="BZBI &raquo; Feed" href="https://bzbi.org/feed/" />', 'https://bzbi.org/events/')).toBe('BZBI')
  })
  it('else the site', () => {
    expect(pageTitle('<p>nothing</p>', 'https://www.bzbi.org/events')).toBe('bzbi.org')
  })
})

describe('jsonLdEvents', () => {
  const page = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
  it('decodes a name’s HTML codes, as WordPress writes them (Kesher Israel, Dec 7)', () => {
    const html = page({ '@type': 'Event', name: '&#8220;Physicians and the Miracles&#8221; &#x26; more', startDate: '2026-12-09T19:00:00-05:00' })
    expect(jsonLdEvents(html, TZ)[0].title).toBe('“Physicians and the Miracles” & more')
  })
  it('reads Event data as the community’s date and time', () => {
    const html = page([
      { '@type': 'Event', name: 'Chanukah Party', startDate: '2026-12-09T19:00:00-05:00', endDate: '2026-12-09T21:00:00-05:00', url: 'https://bzbi.org/e/1' },
      { '@type': 'Organization', name: 'BZBI' },
    ])
    expect(jsonLdEvents(html, TZ)).toEqual([{ date: '2026-12-09', time: '7:00 PM', end: '9:00 PM', title: 'Chanukah Party', url: 'https://bzbi.org/e/1' }])
  })
  it('reads an @graph, and leaves out a cancelled one', () => {
    const html = page({ '@graph': [
      { '@type': 'Event', name: 'Talk', startDate: '2026-12-10T12:00:00Z' },
      { '@type': 'Event', name: 'Off', startDate: '2026-12-11T12:00:00Z', eventStatus: 'https://schema.org/EventCancelled' },
    ] })
    expect(jsonLdEvents(html, TZ).map((x) => [x.title, x.time])).toEqual([['Talk', '7:00 AM']])
  })
  it('an events page is one with Event data', () => {
    expect(pageEvents(page({ '@type': 'Event', name: 'Talk', startDate: '2026-12-10' }), TZ)?.kind).toBe('events page')
    expect(pageEvents('<p>No events</p>', TZ)).toBeNull()
  })
})

describe('eventsToKeep', () => {
  const today = '2026-12-06'
  it('keeps community events coming up, soonest first', () => {
    const kept = eventsToKeep([e('2026-12-20', 'Gala', '6:00 PM'), e('2026-12-09', 'Chanukah Party'), e('2026-12-01', 'Gone by')], today)
    expect(kept.map((x) => x.title)).toEqual(['Chanukah Party', 'Gala'])
  })
  it('leaves out services, minyanim and members-only events', () => {
    const kept = eventsToKeep([e('2026-12-09', 'Shacharit'), e('2026-12-09', 'Kabbalat Shabbat Service'), e('2026-12-09', 'Members Only Dinner'), e('2026-12-10', 'Board Meeting'), e('2026-12-11', 'Book Talk')], today)
    expect(kept.map((x) => x.title)).toEqual(['Book Talk'])
  })
  it('leaves out a committee’s or board’s meeting with words between (Kol Tzedek, Dec 8)', () => {
    const kept = eventsToKeep([e('2026-12-09', 'KT Neighbors and Reparations Committee General Meeting'), e('2026-12-09', 'Board of Trustees Meeting'), e('2026-12-09', 'Ritual Committee Monthly Meeting'), e('2026-12-09', 'Committee Fair: Meet Our Committees'), e('2026-12-09', 'Community Meeting on Security')], today)
    expect(kept.map((x) => x.title)).toEqual(['Committee Fair: Meet Our Committees', 'Community Meeting on Security'])
  })
  it('leaves out a day the building or office is closed (Society Hill, Dec 8)', () => {
    const titles = ['Building Closed  -  Christmas', 'Building Closed', 'Office Closed for Thanksgiving', 'Synagogue closed - New Year’s Day', 'Closed: MLK Day', 'Offices are closed']
    const kept = eventsToKeep([...titles.map((t) => e('2026-12-24', t)), e('2026-12-24', 'Closed Captioned Film Night'), e('2026-12-24', 'Closing Party')], today)
    expect(kept.map((x) => x.title)).toEqual(['Closed Captioned Film Night', 'Closing Party'])
  })
  it('leaves out anything every week, a weekly class included', () => {
    const kept = eventsToKeep([e('2026-12-08', 'Talmud Class'), e('2026-12-15', 'Talmud Class'), e('2026-12-09', 'Chanukah Party')], today)
    expect(kept.map((x) => x.title)).toEqual(['Chanukah Party'])
  })
  it('a monthly thing is not weekly', () => {
    expect(eventsToKeep([e('2026-12-08', 'Rosh Chodesh Lunch'), e('2027-01-06', 'Rosh Chodesh Lunch')], today)).toHaveLength(2)
  })
  it('and nothing past the days it reads ahead', () => {
    expect(eventsToKeep([e('2027-03-01', 'Purim')], today)).toEqual([])
  })
})

describe('hostOf', () => {
  const places = [
    { id: 'bzbi', name: 'BZBI', website: 'https://www.bzbi.org' },
    { id: 'lms', name: 'Lower Merion Synagogue', website: 'lms.org/' },
  ]
  it('is the one place whose website is the source’s site', () => {
    expect(hostOf('https://bzbi.org/events', places)).toEqual({ id: 'bzbi', name: 'BZBI', address: '' })
    expect(hostOf('https://calendar.google.com/x', places)).toBeNull()
  })
  // Dec 6: BZBI's calendar gives no address, so a new event couldn't be
  // added to the guide (Address is needed) until one was typed in. Its
  // host's is the likeliest; the admin sees it and can change it.
  it('carries the host’s address, for an event its calendar gives none', () => {
    expect(hostOf('https://bzbi.org/events', [{ ...places[0], address: '1 Bzbi St' }])).toEqual({ id: 'bzbi', name: 'BZBI', address: '1 Bzbi St' })
  })
  it('none when two places share the site', () => {
    expect(hostOf('https://bzbi.org/events', [...places, { id: 'b2', name: 'BZBI Hebrew School', website: 'bzbi.org' }])).toBeNull()
  })
})

describe('maySameEvent', () => {
  it('says may for a shared word of weight, not for a common one', () => {
    expect(maySameEvent('Chanukah Party', 'Community Chanukah Celebration')).toBe(true)
    expect(maySameEvent('Chanukah Party', 'Purim Party Night')).toBe(true)
    expect(maySameEvent('Book Talk', 'Purim Event')).toBe(false)
  })
})

describe('maySameEventAs', () => {
  const at = (name: string, start?: string, hostId: string | null = null, date = '2026-12-09') => ({ name, when: { date, ...(start ? { start } : {}) }, hostId })
  it('the same host on the same day, whatever it is called', () => {
    expect(maySameEventAs(at('Latke Night', '18:00', 'h1'), at('Chanukah Party', '18:30', 'h1'))).toBe(true)
  })
  it('a close name on the same day, whoever hosts it', () => {
    expect(maySameEventAs(at('Chanukah Party', '18:00', 'h1'), at('Community Chanukah Celebration', '18:00', 'h2'))).toBe(true)
  })
  it('not when both starts are more than an hour apart', () => {
    expect(maySameEventAs(at('Chanukah Party', '10:00', 'h1'), at('Chanukah Party', '19:00', 'h1'))).toBe(false)
    expect(maySameEventAs(at('Chanukah Party', '18:00'), at('Chanukah Party', '19:00'))).toBe(true)
  })
  it('a missing time rules nothing out', () => {
    expect(maySameEventAs(at('Latke Night', undefined, 'h1'), at('Chanukah Party', '18:00', 'h1'))).toBe(true)
  })
  it('never on another day, and no host is not the same host', () => {
    expect(maySameEventAs(at('Chanukah Party', '18:00', 'h1'), at('Chanukah Party', '18:00', 'h1', '2026-12-10'))).toBe(false)
    expect(maySameEventAs(at('Latke Night'), at('Book Talk'))).toBe(false)
  })
})

describe('compareListed', () => {
  const today = '2026-12-06'
  const listed = { id: 'r1', name: 'Chanukah Party', title: 'Chanukah Party', when: { date: '2026-12-09', start: '18:00' } }
  it('a listed event at another time has moved', () => {
    expect(compareListed([listed], [e('2026-12-09', 'Chanukah Party', '7:00 PM')], today).moved).toEqual([{ event: listed, when: { date: '2026-12-09', start: '19:00' }, link: null }])
  })
  it('a moved one carries its own page, if the calendar gives one (E1)', () => {
    const later = { ...e('2026-12-09', 'Chanukah Party', '7:00 PM'), url: 'https://bzbi.org/event/chanukah-party/' }
    expect(compareListed([listed], [later], today).moved[0].link).toBe('https://bzbi.org/event/chanukah-party/')
  })
  it('as it was, nothing', () => {
    expect(compareListed([listed], [e('2026-12-09', 'Chanukah Party', '6:00 PM')], today)).toEqual({ moved: [], gone: [] })
  })
  it('off the calendar, gone; gone by, let be', () => {
    expect(compareListed([listed], [], today).gone).toEqual([listed])
    expect(compareListed([{ ...listed, when: { date: '2026-12-01' } }], [], today).gone).toEqual([])
  })
})

it('entryWhen and readEventFiled', () => {
  expect(entryWhen(e('2026-12-09', 'x', '7:30 PM', '9:00 PM'))).toEqual({ date: '2026-12-09', start: '19:30', end: '21:00' })
  expect(entryWhen(e('2026-12-09', 'x', null))).toEqual({ date: '2026-12-09' })
  expect(readEventFiled({ source: 'u', title: 't', when: { date: '2026-12-09' } })).toEqual({ source: 'u', title: 't', when: { date: '2026-12-09' } })
  expect(readEventFiled({ source: 'u', title: 't' })).toBeNull()
  expect(readEventFiled({ source: 'u', title: 't', when: { date: '2026-12-09' }, link: 'https://x.org/e' })?.link).toBe('https://x.org/e')
})

it('ownLink: an entry’s own page, never the page read (E1)', () => {
  expect(ownLink('https://bzbi.org/event/party/', 'https://bzbi.org/events/')).toBe('https://bzbi.org/event/party/')
  expect(ownLink('https://www.bzbi.org/events', 'https://bzbi.org/events/')).toBeNull()
  expect(ownLink('http://bzbi.org/events/#dec', 'https://bzbi.org/events')).toBeNull()
  expect(ownLink(undefined, 'https://bzbi.org/events')).toBeNull()
})

describe('planEvents', () => {
  const today = '2026-12-06'
  const party = e('2026-12-09', 'Chanukah Party', '6:00 PM')
  const filedParty = (over: Partial<EarlierEvent> = {}): EarlierEvent => ({
    id: 's1', operation: 'create', status: 'approved', targetId: 'r1',
    event: { source: 'u', title: 'Chanukah Party', when: { date: '2026-12-09', start: '18:00' } }, ...over,
  })
  const listing = { id: 'r1', name: 'Chanukah Party', when: { date: '2026-12-09', start: '18:00' } }
  const plan = (over: Partial<Parameters<typeof planEvents>[0]>) => planEvents({ entries: [], today, earlier: [], onPage: [], pending: [], ...over })

  it('files each event coming up once', () => {
    const p = plan({ entries: [party, e('2026-12-20', 'Gala')] })
    expect(p.create.map((c) => c.entry.title)).toEqual(['Chanukah Party', 'Gala'])
    expect(plan({ entries: [party], earlier: [filedParty({ status: 'rejected', targetId: null })] }).create).toEqual([])
  })
  it('not one waiting in To do from anyone', () => {
    expect(plan({ entries: [party], pending: [{ name: 'chanukah party', when: { date: '2026-12-09' } }] }).create).toEqual([])
  })
  it('says a listing on that day with a name like it may be the same', () => {
    const p = plan({ entries: [party], onPage: [{ id: 'x', name: 'Community Chanukah Celebration', when: { date: '2026-12-09' } }] })
    expect(p.create[0].alreadyListed).toEqual({ id: 'x', name: 'Community Chanukah Celebration', date: '2026-12-09' })
  })
  it('a listing on that day by the calendar’s own host may be the same, under another name', () => {
    const p = plan({ entries: [party], hostId: 'bzbi', onPage: [{ id: 'x', name: 'Latke Night', when: { date: '2026-12-09' }, hostId: 'bzbi' }] })
    expect(p.create[0].alreadyListed).toEqual({ id: 'x', name: 'Latke Night', date: '2026-12-09' })
    const later = plan({ entries: [party], hostId: 'bzbi', onPage: [{ id: 'x', name: 'Latke Night', when: { date: '2026-12-09', start: '10:00' }, hostId: 'bzbi' }] })
    expect(later.create[0].alreadyListed).toBeNull()
  })
  it('says one waiting in To do with a name like it may be the same, and still files it', () => {
    const p = plan({ entries: [party], pending: [{ name: 'Community Chanukah Celebration', when: { date: '2026-12-09' } }] })
    expect(p.create[0].alsoWaiting).toEqual({ name: 'Community Chanukah Celebration', date: '2026-12-09' })
    expect(p.differences.join('\n')).toContain('may be one waiting')
  })
  it('a listed event as the calendar has it is matching, and not new', () => {
    const p = plan({ entries: [party], earlier: [filedParty()], onPage: [listing] })
    expect(p).toMatchObject({ create: [], moved: [], gone: [], matching: 1 })
  })
  it('one that moved comes back as a change, once', () => {
    const later = e('2026-12-09', 'Chanukah Party', '7:00 PM')
    const p = plan({ entries: [later], earlier: [filedParty()], onPage: [listing] })
    expect(p.moved).toEqual([{ event: { ...listing, title: 'Chanukah Party' }, when: { date: '2026-12-09', start: '19:00' }, link: null }])
    expect(p.create).toEqual([])
    expect(p.differences).toContain('Chanukah Party: its time has a change')
    const again = plan({ entries: [later], earlier: [filedParty(), filedParty({ id: 's2', operation: 'update', status: 'rejected', event: { source: 'u', title: 'Chanukah Party', when: { date: '2026-12-09', start: '19:00' } } })], onPage: [listing] })
    expect(again.moved).toEqual([])
  })
  it('one off the calendar is gone, once; an empty read removes nothing', () => {
    const p = plan({ entries: [e('2026-12-20', 'Gala')], earlier: [filedParty()], onPage: [listing] })
    expect(p.gone.map((g) => g.id)).toEqual(['r1'])
    expect(plan({ entries: [e('2026-12-20', 'Gala')], earlier: [filedParty(), filedParty({ id: 's3', operation: 'delete', status: 'pending' })], onPage: [listing] }).gone).toEqual([])
    expect(plan({ entries: [], earlier: [filedParty()], onPage: [listing] }).gone).toEqual([])
  })
  it('its own waiting one that moved is said again, not filed twice', () => {
    const p = plan({ entries: [e('2026-12-10', 'Chanukah Party', '6:00 PM')], earlier: [filedParty({ status: 'pending', targetId: null })] })
    expect(p.create).toEqual([])
    expect(p.replace).toEqual([{ id: 's1', entry: e('2026-12-10', 'Chanukah Party', '6:00 PM'), when: { date: '2026-12-10', start: '18:00' } }])
  })
  it('a listed event whose own page is new or another comes back as a change, once (E1)', () => {
    const page = 'https://bzbi.org/event/chanukah-party/'
    const linked = { ...party, url: page }
    const p = plan({ entries: [linked], earlier: [filedParty()], onPage: [listing], links: true })
    expect(p.relinked).toEqual([{ event: { ...listing, title: 'Chanukah Party' }, link: page }])
    expect(p.differences).toEqual(['Chanukah Party: its event page has a change'])
    expect(p.matching).toBe(1)
    // Only while the page has a link field; not when it's the one listed;
    // not when the calendar gives none; not again once an admin left it out.
    expect(plan({ entries: [linked], earlier: [filedParty()], onPage: [listing] }).relinked).toEqual([])
    expect(plan({ entries: [linked], earlier: [filedParty()], onPage: [{ ...listing, link: page }], links: true }).relinked).toEqual([])
    expect(plan({ entries: [party], earlier: [filedParty()], onPage: [listing], links: true }).relinked).toEqual([])
    const left = filedParty({ id: 's2', operation: 'update', status: 'rejected', event: { source: 'u', title: 'Chanukah Party', when: listing.when, link: page } })
    expect(plan({ entries: [linked], earlier: [filedParty(), left], onPage: [listing], links: true }).relinked).toEqual([])
  })
  it('a second date of a listed event is a new event', () => {
    const p = plan({ entries: [party, e('2027-01-20', 'Chanukah Party', '6:00 PM')], earlier: [filedParty()], onPage: [listing] })
    expect(p.create.map((c) => c.when.date)).toEqual(['2027-01-20'])
  })
})

describe('waitingFromOthers', () => {
  it('counts every new event waiting but the source’s own: a person’s, another calendar’s, a newsletter’s', () => {
    const when = { date: '2026-12-13' }
    const waiting = [
      { name: 'Mine', when, source: 'https://bzbi.org/events' },
      { name: 'A person’s', when, source: null },
      { name: 'Another calendar’s', when, source: 'https://mekor.org/calendar' },
      { name: 'A newsletter’s', when, source: 'newsletter@mekor' },
    ]
    expect(waitingFromOthers(waiting, 'https://bzbi.org/events').map((e) => e.name)).toEqual(['A person’s', 'Another calendar’s', 'A newsletter’s'])
  })
})
