import { describe, expect, it, vi } from 'vitest'
import { BOX_QUESTION, keepUnread } from './shulPageRead'
import type { TimesUpdate, UpdateRow } from './scheduleUpdate'

const update = (rows: Partial<UpdateRow>[]): TimesUpdate => ({
  kind: 'schedule',
  complete: true,
  season: null,
  title: null,
  startsOn: null,
  from: null,
  to: null,
  otherSeason: 0,
  rows: rows.map((r, i) => ({ id: `r${i}`, day: 'sun', tefillah: 'mincha_maariv', time: '', status: 'gone', ...r }) as UpdateRow),
})

describe('keepUnread', () => {
  it("keeps a listed time in words the page can't be checked against (Chabad's Call to Confirm, Dec 4)", () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'mon', time: 'Call to Confirm' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['kept', 'kept'])
  })

  it('takes it off when the page gives that tefillah that day a time', () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'sun', time: '4:30 PM', status: 'new' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['gone', 'new'])
  })

  it('still takes off a listed clock time the page no longer gives', () => {
    expect(keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), []).rows[0].status).toBe('gone')
  })

  // Hollywood Beach (Dec 20): "FRIDAY MINCHAH: Close to sunset. For
  // exact time, inquire by phone." was left off, as if there were none.
  it('adds a minyan the page gives only in words that nothing covers', () => {
    let n = 0
    const got = keepUnread(update([{ day: 'sun', time: '4:30 PM', status: 'same' }]), [{ tefillah: 'mincha_maariv', days: ['sun', 'fri'], time: 'Close to sunset', notes: 'For exact time, inquire by phone.' }], () => `n${n++}`)
    expect(got.rows.map((r) => `${r.day} ${r.time} ${r.status} ${r.notes ?? ''}`.trim())).toEqual(['sun 4:30 PM same', 'fri Close to sunset new For exact time, inquire by phone.'])
  })

  // Sons of Israel (Dec 20): "During the rest of the year, services begin
  // within 5 minutes of candle-lighting" was left off: the summer 7:00pm
  // on Friday counted as covering it.
  it("adds one season's time in words beside another season's clock time", () => {
    let n = 0
    const got = keepUnread(
      update([{ day: 'fri', tefillah: 'mincha_kabbalas_shabbos', time: '7:00 PM', season: 'summer', status: 'same' }]),
      [{ tefillah: 'mincha_kabbalas_shabbos', days: ['fri'], time: 'within 5 minutes of candle-lighting', notes: 'Winter only' }],
      () => `n${n++}`,
    )
    expect(got.rows.map((r) => `${r.day} ${r.time} ${r.season ?? ''} ${r.notes ?? ''}`.trim())).toEqual(['fri 7:00 PM summer', 'fri within 5 minutes of candle-lighting winter'])
  })

  it('still leaves one off when that season has a time that day', () => {
    const got = keepUnread(
      update([{ day: 'fri', tefillah: 'mincha_kabbalas_shabbos', time: '4:15 PM', notes: 'Winter only', status: 'same' }]),
      [{ tefillah: 'mincha_kabbalas_shabbos', days: ['fri'], time: 'within 5 minutes of candle-lighting', notes: 'Winter only' }],
    )
    expect(got.rows).toHaveLength(1)
  })

  it('keeps a minyan the page gives that day only in words', () => {
    const got = keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), [{ tefillah: 'mincha_maariv', days: ['sun'] }])
    expect(got.rows[0].status).toBe('kept')
  })
})

// Bais Medrash of Cedarhurst, Dec 18: read on a Friday, a page's week
// runs into next week, and the AI was given the days only to Sunday
// (datesBetween stops at eight), so Monday to Friday went unread.
describe('readShulPage on a Friday', () => {
  it('gives the AI both weeks’ days and keeps next week’s times', async () => {
    const asked: string[] = []
    const answer = {
      kind: 'week',
      from: '2026-12-18',
      to: '2026-12-25',
      times: [
        { tefillah: 'mincha', date: '2026-12-18', time: '4:21 PM', quote: 'Mincha: 4:21 PM' },
        { tefillah: 'shacharis', date: '2026-12-23', time: '7:00 AM', quote: 'Monday - Friday: 7:00 AM' },
      ],
    }
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = String(input)
      if (u.includes('openai.com')) {
        asked.push(String(init?.body))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
      }
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'bmc', name: 'Bais Medrash', details: {} } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      const got = await readShulPage(listing, category, 'minyanim', { text: 'Friday, December 18:\nMincha: 4:21 PM\nSchedule: Week of December 20:\nMonday - Friday: 7:00 AM' } as Parameters<typeof readShulPage>[3], 'https://shul.example/schedule.pdf', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-18T15:00:00Z'),
        fetchImpl: fake,
      })
      expect(asked.join('')).toContain('2026-12-26 (Sat')
      expect(got.read).toContain('Shacharis Wed Dec 23 7:00 AM')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

// Young Israel of Riverdale's winter sheet, Dec 19: a row for each week,
// read for this week alone, so its later weeks went unread until they
// came. Read on a Tuesday, its weeks to six ahead are kept, each as that
// week's times.
describe('readShulPage of a table by week', () => {
  it('keeps next week’s times the table gives, and no later week’s', async () => {
    const asked: string[] = []
    const answer = {
      kind: 'week',
      times: [
        { tefillah: 'mincha', date: '2026-12-19', time: '4:20 PM', quote: 'December 19 4:20' },
        { tefillah: 'mincha', date: '2026-12-26', time: '4:25 PM', quote: 'December 26 4:25' },
      ],
    }
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('openai.com')) {
        asked.push(String(init?.body))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
      }
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'yir', name: 'Young Israel of Riverdale', details: {} } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      const got = await readShulPage(listing, category, 'minyanim', { text: 'Shabbos Mincha\nDecember 19 4:20\nDecember 26 4:25\nJanuary 2 4:30' } as Parameters<typeof readShulPage>[3], 'https://shul.example/winter.pdf', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.9, lng: -73.9 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-15T15:00:00Z'),
        fetchImpl: fake,
      })
      expect(asked.join('')).toContain('2026-12-26 (Sat')
      expect(asked.join('')).not.toContain('2026-12-27')
      expect(got.read).toEqual(expect.arrayContaining(['Mincha Sat Dec 19 4:20 PM', 'Mincha Sat Dec 26 4:25 PM']))
      // Each its own week, not one schedule.
      expect(Object.values(got.proposal?.weekLines ?? {}).map((l) => l.at(-1))).toEqual(['Not usual: Mincha Sat Dec 19 4:20 PM', 'Not usual: Mincha Sat Dec 26 4:25 PM'])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

// Dec 19: a home page's box of usual-looking times ("Shabbat Vayigash:
// Mincha M/T/W/TH 4:15 PM"), on a shul whose schedule page speaks for the
// usual times, was left out whole: a change posted only in the box never
// reached anyone. It is weighed as a week now, and where it differs from
// the usual times, the admin is asked which it is.
describe('readShulPage with a box another page speaks for', () => {
  const read = async (time: string) => {
    const answer = {
      kind: 'schedule',
      complete: true,
      heading: 'Shabbat Vayigash',
      times: [{ tefillah: 'mincha_maariv', days: ['mon', 'tue', 'wed', 'thu'], time, quote: `Mincha/Maariv M/T/W/TH ${time}` }],
    }
    const fake = (async (input: RequestInfo | URL) =>
      String(input).includes('openai.com')
        ? new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
        : new Response('{}', { status: 404 })) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const minyanim = [{ id: 'm', tefillah: 'mincha_maariv', days: ['mon', 'tue', 'wed', 'thu'], time: '4:15 PM' }]
      const listing = { id: 'yiot', name: 'Young Israel', minyanim } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      return await readShulPage(listing, category, 'minyanim', { text: `Shabbat Vayigash\nMincha/Maariv M/T/W/TH ${time}` } as Parameters<typeof readShulPage>[3], 'https://shul.example/', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.9, lng: -74 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-18T15:00:00Z'),
        fetchImpl: fake,
        otherPages: [{ url: 'https://shul.example/davening', parts: [{ part: 'weekday', size: 12 }] }],
      })
    } finally {
      vi.unstubAllGlobals()
    }
  }

  it('asks whether a time unlike the usual is next week’s or the usual now', async () => {
    const got = await read('4:30 PM')
    const lines = Object.values(got.proposal?.weekLines ?? {}).flat()
    expect(lines).toContain(BOX_QUESTION)
    expect(lines).toContain('At another time: Mincha & Maariv Mon Dec 21 4:30 PM, usually 4:15 PM')
  })

  it('files nothing when the box is the usual times', async () => {
    expect((await read('4:15 PM')).proposal).toBeNull()
  })
})

describe('readShulPage with no Friday Mincha', () => {
  const read = async (times: { tefillah: string; days: string[]; time: string; quote: string }[]) => {
    const answer = { kind: 'schedule', complete: true, times }
    const fake = (async (input: RequestInfo | URL) =>
      String(input).includes('openai.com')
        ? new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
        : new Response('{}', { status: 404 })) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'w', name: 'Woodmere', minyanim: [] } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      return await readShulPage(listing, category, 'minyanim', { text: times.map((t) => t.quote).join('\n') } as Parameters<typeof readShulPage>[3], 'https://shul.example/', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-16T15:00:00Z'),
        fetchImpl: fake,
      })
    } finally {
      vi.unstubAllGlobals()
    }
  }
  const weekdays = { tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:30 AM', quote: 'Weekday Shacharis 6:30 AM' }

  it('says so when the usual times give a weekday Mincha and none on Friday', async () => {
    const got = await read([weekdays, { tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], time: '1:00 PM', quote: 'Daily Weekday Mincha: 1:00pm' }])
    expect(got.note).toContain('Friday Mincha not found.')
  })

  it('says nothing when Friday has one', async () => {
    const got = await read([weekdays, { tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], time: '1:00 PM', quote: 'Mincha Sun–Fri 1:00 PM' }])
    expect(got.note ?? '').not.toContain('Friday Mincha')
  })
})

// A box of usual times weighed as this week's (boxAsWeek): a time for the
// other season isn't this week's (the Philly dry run, Dec 23). Made-up times.
describe('boxAsWeek and the seasons', () => {
  it('leaves a summer time out of a winter week, and keeps one for all year', async () => {
    const { boxAsWeek } = await import('./shulPageRead')
    const times = [
      { id: 'a', tefillah: 'mincha', days: ['fri'], time: '7:00 PM', notes: 'Summer only', quote: 'Friday 7:00 PM (summer)', checked: true },
      { id: 'b', tefillah: 'shacharis', days: ['sat'], time: '9:30 AM', quote: 'Shabbos 9:30 AM', checked: true },
    ] as unknown as Parameters<typeof boxAsWeek>[0]
    const winter = () => 'winter' as const
    expect(boxAsWeek(times, new Set(['shabbos']), '2026-12-23', winter).map((t) => `${t.tefillah} ${t.date}`)).toEqual(['shacharis 2026-12-26'])
    // In its own season it is this week's, as before.
    expect(boxAsWeek(times, new Set(['shabbos']), '2026-12-23', () => 'summer').map((t) => t.tefillah)).toEqual(['mincha', 'shacharis'])
  })
})
