import { describe, expect, it } from 'vitest'
import { formatStartsIn, minyanimLeftToday, minyanimOn, nextMinyansAcross, nextUpcomingDavening, shulRowByShul, type ShulMinyanim } from './upcomingDavening'
import type { Minyan } from './davening'
import { geoKey } from './useZmanAnchors'

// Real data, not fixtures invented for the test: these are (trimmed to what
// this function reads) the actual minyanim on real synagogue listings, and
// the three scenarios below are the three points in the day this was
// designed against — see the home-break mockup this shipped from. Sunset
// that day was 7:24 PM, so "10 min before sunset" is 7:14 and "15 min
// before" 7:09, shown rounded earlier to the 5 minutes (Dec 17): 7:10 and
// 7:05 below.

const kahalKadosh: ShulMinyanim = {
  name: 'Kahal Kadosh Mikveh Israel',
  geo: { lat: 39.9447, lng: -75.1469 },
  minyanim: [
    { id: 'm1', tefillah: 'shacharis', days: ['mon', 'thu'], time: '7:15am' },
    { id: 'm2', tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu'], time: '2:00pm' },
  ],
}

const sonsOfIsrael: ShulMinyanim = {
  name: 'Congregation Sons of Israel',
  geo: { lat: 40.0023, lng: -75.2967 },
  minyanim: [
    { id: 'm1', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45am' },
    {
      id: 'm2',
      tefillah: 'mincha_maariv',
      days: ['sun', 'mon', 'tue', 'wed', 'thu'],
      time: '15 min before Sunset',
      anchor: 'sunset',
      offsetMinutes: -15,
    },
  ],
}

const lowerMerion: ShulMinyanim = {
  name: 'Lower Merion Synagogue',
  geo: { lat: 40.0187, lng: -75.2635 },
  minyanim: [
    { id: 'm1', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    {
      id: 'm2',
      tefillah: 'mincha_maariv',
      days: ['sun', 'mon', 'tue', 'wed', 'thu'],
      time: '10 min before Sunset',
      anchor: 'sunset',
      offsetMinutes: -10,
    },
  ],
}

const chabadMainLine: ShulMinyanim = {
  name: 'Chabad of the Main Line',
  geo: { lat: 40.0053, lng: -75.3068 },
  minyanim: [
    { id: 'm1', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45am' },
    {
      id: 'm2',
      tefillah: 'mincha_maariv',
      days: ['sun', 'mon', 'tue', 'wed', 'thu'],
      time: '10 min before Sunset',
      anchor: 'sunset',
      offsetMinutes: -10,
    },
  ],
}

// Never a candidate — no anchor and not a clock time, exactly the real
// "Call to Confirm" row this was written against.
const bnaiAbraham: ShulMinyanim = {
  name: "B'nai Abraham Chabad",
  geo: { lat: 39.9401, lng: -75.1553 },
  minyanim: [
    { id: 'm1', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'Call to Confirm' },
  ],
}

const ALL = [kahalKadosh, sonsOfIsrael, lowerMerion, chabadMainLine, bnaiAbraham]

// Sunset resolves to 7:24 PM at every shul's own location below — real
// shuls a few miles apart don't see meaningfully different sunsets, and
// what these tests care about is the offset arithmetic, not the real
// fetched value. Keyed by each shul's own geoKey (not the community
// default) since every fixture above carries its own coordinates.
const ANCHORS = Object.fromEntries(
  [sonsOfIsrael, lowerMerion, chabadMainLine, bnaiAbraham].map((s) => [geoKey(s.geo!), { sunsetIso: '2026-09-08T19:24:00-04:00' }]),
)

describe('nextUpcomingDavening', () => {
  it('1:15 PM: the single next thing, one shul, no tie', () => {
    const result = nextUpcomingDavening(ALL, {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 13 * 60 + 15,
      season: 'summer',
      anchors: ANCHORS,
    })

    expect(result).toEqual({
      label: 'Mincha',
      time: '2:00pm',
      minutes: 14 * 60, // 2:00pm
      isTomorrow: false,
      shul: { name: 'Kahal Kadosh Mikveh Israel', geo: kahalKadosh.geo },
      shulCount: 1,
      shulGeos: [kahalKadosh.geo],
      shulIds: [],
    })
  })

  it('7:10 PM: two shuls tied at the identical resolved minute collapse; a five-minute-earlier one does not join them', () => {
    const result = nextUpcomingDavening(ALL, {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 19 * 60 + 10,
      season: 'summer',
      anchors: ANCHORS,
    })

    expect(result?.time).toBe('7:10 PM')
    expect(result?.shulCount).toBe(2)
    expect(result?.shul).toBeNull() // collapsed — no single shul to name
    expect(new Set(result?.shulGeos)).toEqual(new Set([lowerMerion.geo, chabadMainLine.geo]))
    // Sons of Israel's 7:05 already passed by 7:10 — it must not be pulled
    // into this group just for being close.
    expect(result?.shulGeos).not.toContainEqual(sonsOfIsrael.geo)
  })

  it("10:30 PM: nothing left today falls through to tomorrow's earliest — a real tie between the two shuls that actually open at 6:45 on a Wednesday", () => {
    // Lower Merion's fixture above only covers mon/thu at 6:45 — its real
    // Wednesday Shacharis is a separate, later row this test doesn't carry —
    // so it correctly sits out of tomorrow's tie group here.
    const result = nextUpcomingDavening(ALL, {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 22 * 60 + 30,
      season: 'summer',
      anchors: ANCHORS,
    })

    expect(result?.isTomorrow).toBe(true)
    expect(result?.time).toBe('6:45am')
    expect(result?.shulCount).toBe(2)
    expect(result?.shul).toBeNull()
    expect(new Set(result?.shulGeos)).toEqual(new Set([sonsOfIsrael.geo, chabadMainLine.geo]))
  })

  it('returns null when nothing resolves at all', () => {
    const result = nextUpcomingDavening([bnaiAbraham], {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 0,
      season: 'summer',
      anchors: {},
    })
    expect(result).toBeNull()
  })

  // Oct 23: Mekor's Friday, 7:00 PM in summer and at candle lighting in
  // winter. Candle lighting 5:48, clocks not back until Nov 1: winter's.
  it('a summer/winter pair goes by its zman, not the clock change', () => {
    const mekor: ShulMinyanim = {
      name: 'Mekor Habracha',
      geo: { lat: 39.9526, lng: -75.1652 },
      minyanim: [
        { id: 'f1', tefillah: 'mincha_maariv', days: ['fri'], time: '7:00 PM', season: 'summer' },
        { id: 'f2', tefillah: 'mincha_maariv', days: ['fri'], time: 'At Candle Lighting', anchor: 'candle_lighting', offsetMinutes: 0, season: 'winter' },
      ],
    }
    const at = (candleLightingIso: string) =>
      nextUpcomingDavening([mekor], { today: ['fri'], tomorrow: ['sat'], nowMinutes: 12 * 60, season: 'summer', anchors: { [geoKey(mekor.geo!)]: { candleLightingIso } } })?.time
    expect(at('2026-10-23T17:48:00-04:00')).toBe('5:48 PM')
    expect(at('2026-07-10T20:13:00-04:00')).toBe('7:00 PM')
  })

  it('excludes an out-of-season row from candidacy entirely, not just dims it', () => {
    const winterOnly: ShulMinyanim = {
      name: 'Winter Shul',
      minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['tue'], time: '1:00pm', season: 'winter' }],
    }
    const result = nextUpcomingDavening([winterOnly], {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 12 * 60,
      season: 'summer',
      anchors: {},
    })
    expect(result).toBeNull()
  })

  it('never matches a Rosh Chodesh/holiday-only row against a plain weekday', () => {
    const roshChodeshOnly: ShulMinyanim = {
      name: 'Rosh Chodesh Shul',
      minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['rosh_chodesh'], time: '7:00am' }],
    }
    const result = nextUpcomingDavening([roshChodeshOnly], {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 0,
      season: 'summer',
      anchors: {},
    })
    expect(result).toBeNull()
  })

  it('matches a Yom Tov-only row when the caller has resolved today as Yom Tov', () => {
    const yomTovOnly: ShulMinyanim = {
      name: 'Yom Tov Shul',
      minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['yom_tov'], time: '8:30am' }],
    }
    const notYomTov = nextUpcomingDavening([yomTovOnly], {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 0,
      season: 'summer',
      anchors: {},
    })
    expect(notYomTov).toBeNull()

    const isYomTov = nextUpcomingDavening([yomTovOnly], {
      today: ['tue', 'yom_tov'],
      tomorrow: ['wed'],
      nowMinutes: 0,
      season: 'summer',
      anchors: {},
    })
    expect(isYomTov?.time).toBe('8:30am')
    expect(isYomTov?.shul?.name).toBe('Yom Tov Shul')
  })

  it('joins distinct tefillah labels when different tefillah types genuinely tie', () => {
    const shulA: ShulMinyanim = { name: 'Shul A', minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['tue'], time: '6:45am' } as Minyan] }
    const shulB: ShulMinyanim = { name: 'Shul B', minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['tue'], time: '6:45am' } as Minyan] }
    const result = nextUpcomingDavening([shulA, shulB], {
      today: ['tue'],
      tomorrow: ['wed'],
      nowMinutes: 0,
      season: 'summer',
      anchors: {},
    })
    expect(result?.label).toBe('Shacharis & Mincha')
    expect(result?.shulCount).toBe(2)
  })
})

describe('formatStartsIn', () => {
  it('exactly at the target reads as "Now", not "In 0 min"', () => {
    expect(formatStartsIn(13 * 60, 13 * 60, false)).toBe('Now')
  })

  it('under an hour away', () => {
    expect(formatStartsIn(13 * 60, 13 * 60 + 12, false)).toBe('In 12 min')
  })

  it('exactly one hour away — no dangling "0 min"', () => {
    expect(formatStartsIn(13 * 60, 14 * 60, false)).toBe('In 1 hr')
  })

  it('over an hour away, with minutes left over', () => {
    expect(formatStartsIn(13 * 60, 14 * 60 + 12, false)).toBe('In 1 hr 12 min')
  })

  it('several hours away', () => {
    expect(formatStartsIn(6 * 60, 8 * 60, false)).toBe('In 2 hr')
  })

  it('tomorrow — target is measured from the NEXT day\'s midnight, 24h ahead of today\'s', () => {
    // 11pm tonight, tomorrow's minyan at 7am: 8 hours away.
    expect(formatStartsIn(23 * 60, 7 * 60, true)).toBe('In 8 hr')
  })
})

describe('shulRowByShul', () => {
  const opts = (nowMinutes: number, anchors = {}) => ({ today: ['mon' as const], tomorrow: ['tue' as const], nowMinutes, season: null, anchors })
  const kk = { ...kahalKadosh, id: 'kk' }
  const m = (over: Partial<Minyan>): Minyan => ({ id: 'x', tefillah: 'shacharis', days: ['sat'], time: '9:00am', ...over })
  const shul = (id: string, minyanim: Minyan[]): ShulMinyanim => ({ id, name: id, minyanim })

  it('gives each shul its own next minyan, keyed by listing id, in one clock style', () => {
    // 7:00 AM Monday: Shacharis at 7:15 is next.
    expect(shulRowByShul([kk], opts(7 * 60))).toEqual({ kk: { text: 'Shacharis 7:15 AM', tone: 'minyan' } })
    // 10 AM: Shacharis is over; Mincha at 2:00pm, written "2:00 PM".
    expect(shulRowByShul([kk], opts(10 * 60)).kk.text).toBe('Mincha 2:00 PM')
  })

  // Oct 16: one that only runs when enough sign up says so, before its
  // own note; the next regular one says nothing extra.
  // "Check group first" taken off for now (the user, Dec 14: "clutter").
  it('says nothing of a sign-up group on the next one, for now: its own note only', () => {
    const signUp = { link: 'https://chat.whatsapp.com/Aa11' }
    const rows = shulRowByShul(
      [shul('late', [m({ days: ['mon'], tefillah: 'maariv', time: '9:45pm', notes: 'Upstairs', signUp }), m({ id: 'y', days: ['mon'], tefillah: 'mincha', time: '1:45pm' })])],
      opts(14 * 60),
    )
    expect(rows.late).toEqual({ text: 'Maariv 9:45 PM', tone: 'minyan', note: 'Upstairs' })
    expect(shulRowByShul([shul('late', [m({ days: ['mon'], tefillah: 'mincha', time: '1:45pm' })])], opts(12 * 60)).late.note).toBeUndefined()
  })

  it('says "tomorrow" once today’s are over', () => {
    expect(shulRowByShul([kk], opts(15 * 60)).kk.text).toBe('Mincha 2:00 PM tomorrow')
  })

  it('says what a shul with nothing today or tomorrow has instead, quietly', () => {
    const rows = shulRowByShul(
      [
        shul('none', []),
        shul('shabbos', [m({ days: ['sat'] }), m({ tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm' })]),
        shul('thursday', [m({ days: ['thu'] })]),
        // Friday evening is erev Shabbos, whatever it's called.
        shul('erev', [m({ days: ['sat'] }), m({ tefillah: 'mincha_maariv', days: ['fri'], time: '7:00pm' })]),
        // Friday morning is a weekday.
        shul('friday', [m({ days: ['fri'], time: '7:00am' })]),
      ],
      opts(7 * 60),
    )
    expect(rows).toEqual({
      none: { text: 'No davening times listed', tone: 'quiet' },
      // Oct 6: when, not just "Shabbos only".
      shabbos: { text: 'Shabbos: Fri 6:00 PM, Sat 9:00 AM', tone: 'quiet' },
      thursday: { text: 'Nothing today or tomorrow', tone: 'quiet' },
      erev: { text: 'Shabbos: Fri 7:00 PM, Sat 9:00 AM', tone: 'quiet' },
      friday: { text: 'Nothing today or tomorrow', tone: 'quiet' },
    })
  })

  it('a Shabbos-only shul with only Shabbos morning says just that; one with no times to give says “Shabbos only”', () => {
    const rows = shulRowByShul([shul('sat', [m({ time: '10:00am' })]), shul('worded', [m({ time: 'After Kiddush' })])], opts(7 * 60))
    expect(rows.sat.text).toBe('Shabbos: Sat 10:00 AM')
    expect(rows.worded.text).toBe('Shabbos only')
  })

  it('carries the note on the minyan the row names', () => {
    const zoom = shul('zoom', [m({ days: ['mon'], time: '8:00am', notes: 'Zoom' })])
    expect(shulRowByShul([zoom], opts(7 * 60)).zoom).toEqual({ text: 'Shacharis 8:00 AM', tone: 'minyan', note: 'Zoom' })
  })

  // "8am" was words to the reader this used (the health sweep, Nov 20):
  // skipped as the next minyan and said under the row instead.
  it('takes a time written without minutes as the next minyan, not as words', () => {
    const plain = shul('plain', [m({ days: ['mon'], time: '8am' }), m({ id: 'y', days: ['mon'], tefillah: 'mincha', time: '1:45 p.m.' })])
    expect(shulRowByShul([plain], opts(7 * 60)).plain).toEqual({ text: 'Shacharis 8:00 AM', tone: 'minyan' })
    expect(shulRowByShul([plain], opts(9 * 60)).plain).toEqual({ text: 'Mincha 1:45 PM', tone: 'minyan' })
  })

  it('says a minyan today with words for a time under the next one, which skips it', () => {
    const bnai = shul('bnai', [
      m({ tefillah: 'mincha_maariv', days: ['mon'], time: 'Call to Confirm' }),
      m({ days: ['tue'], time: '7:15am' }),
    ])
    expect(shulRowByShul([bnai], opts(15 * 60)).bnai).toEqual({
      text: 'Shacharis 7:15 AM tomorrow',
      tone: 'minyan',
      note: 'Mincha & Maariv today: call to confirm',
    })
  })

  it('gives a Shabbos-only shul the note all its minyanim share, and not two different ones', () => {
    const monthly = shul('monthly', [m({ notes: 'Meets the first weekend of every month' })])
    const two = shul('two', [m({ notes: 'Ends at 12:15pm' }), m({ tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm', notes: 'Ends at 7:30pm' })])
    const rows = shulRowByShul([monthly, two], opts(7 * 60))
    expect(rows.monthly.note).toBe('Meets the first weekend of every month')
    expect(rows.two.note).toBeUndefined()
  })

  it('says nothing yet for a shul whose sunset-based times haven’t arrived: "nothing today" may not be true', () => {
    const sunset = shul('sunset', [m({ tefillah: 'mincha', days: ['mon'], time: '10 min before sunset', anchor: 'sunset', offsetMinutes: -10 })])
    expect(shulRowByShul([sunset], opts(7 * 60))).toEqual({})
  })

  it('leaves out a shul with no listing id', () => {
    const { id: _id, ...noId } = kk
    void _id
    expect(shulRowByShul([noId], opts(7 * 60))).toEqual({})
  })
})

describe('nextMinyansAcross: the Synagogues page’s Next minyan card', () => {
  const m = (over: Partial<Minyan>): Minyan => ({ id: 'x', tefillah: 'mincha', days: ['mon'], time: '6:20pm', ...over })
  const shul = (id: string, minyanim: Minyan[], geo?: { lat: number; lng: number }): ShulMinyanim => ({ id, name: id, minyanim, geo })
  const opts = (nowMinutes: number, anchors = {}) => ({ today: ['mon' as const], tomorrow: ['tue' as const], nowMinutes, season: null, anchors })
  const miles: Record<string, number> = { near: 0.2, far: 8.2, mid: 5.1 }
  const milesOf = (id: string) => miles[id]

  it('names the soonest two, one line per shul', () => {
    const lines = nextMinyansAcross(
      [
        shul('mid', [m({ time: '6:25pm' })]),
        shul('near', [m({ time: '6:20pm' }), m({ id: 'y', tefillah: 'maariv', time: '8:00pm' })]),
        shul('far', [m({ time: '7:00pm' })]),
      ],
      opts(17 * 60),
      milesOf,
    )
    expect(lines).toEqual([
      { shulId: 'near', shulName: 'near', label: 'Mincha', time: '6:20 PM', minutes: 18 * 60 + 20, tomorrow: false },
      { shulId: 'mid', shulName: 'mid', label: 'Mincha', time: '6:25 PM', minutes: 18 * 60 + 25, tomorrow: false },
    ])
  })

  it('on the same minute, names the nearer shul, whatever the alphabet says', () => {
    // "far" sorts first by name ("f" < "n"); the nearer one still wins.
    const lines = nextMinyansAcross([shul('far', [m({})]), shul('near', [m({})])], opts(17 * 60), milesOf, 1)
    expect(lines?.map((l) => l.shulName)).toEqual(['near'])
  })

  it('reads two tefillos at one shul on the same minute as one line', () => {
    const lines = nextMinyansAcross(
      [shul('near', [m({}), m({ id: 'y', tefillah: 'maariv' })])],
      opts(17 * 60),
      milesOf,
    )
    expect(lines?.[0].label).toBe('Mincha & Maariv')
  })

  it('goes on to tomorrow once today’s run out, and says so', () => {
    const lines = nextMinyansAcross(
      [shul('near', [m({ time: '9:00pm', tefillah: 'maariv' }), m({ id: 'y', tefillah: 'shacharis', days: ['tue'], time: '6:45am' })]), shul('mid', [m({ id: 'z', tefillah: 'shacharis', days: ['tue'], time: '7:00am' })])],
      opts(20 * 60),
      milesOf,
    )
    expect(lines?.map((l) => `${l.time} ${l.label} · ${l.shulName}`)).toEqual(['9:00 PM Maariv · near', '7:00 AM Shacharis tomorrow · mid'])
  })

  it('waits for sunset-based times rather than naming a later minyan first', () => {
    const geo = { lat: 40, lng: -75.2 }
    const sunsetShul = shul('near', [m({ anchor: 'sunset', offsetMinutes: -10, time: '10 min before Sunset' })], geo)
    const fixed = shul('far', [m({ time: '7:30pm' })])
    expect(nextMinyansAcross([sunsetShul, fixed], opts(17 * 60), milesOf)).toBeNull()
    const ready = { [geoKey(geo)]: { sunsetIso: '2026-09-08T18:30:00-04:00' } }
    expect(nextMinyansAcross([sunsetShul, fixed], opts(17 * 60, ready), milesOf)?.map((l) => l.time)).toEqual(['6:20 PM', '7:30 PM'])
  })

  it('is an empty list, not null, when nothing is left today or tomorrow', () => {
    expect(nextMinyansAcross([shul('near', [m({ days: ['sat'] })])], opts(17 * 60), milesOf)).toEqual([])
  })
})

describe('minyanimLeftToday: Right now’s count of what’s left', () => {
  const at = (h: number, m = 0) => minyanimLeftToday(ALL, { today: ['mon'], nowMinutes: h * 60 + m, season: 'summer', anchors: ANCHORS })

  it('counts only the next tefillah, the next one included', () => {
    // Monday 6:30 AM: Shacharis at 6:45 (three shuls) and 7:15.
    expect(at(6, 30)).toEqual({ tefillah: 'shacharis', count: 4 })
    expect(at(7, 0)).toEqual({ tefillah: 'shacharis', count: 1 })
  })

  it('counts a combined Mincha & Maariv as a Mincha', () => {
    // 1:15 PM: Mincha at 2:00, and Mincha & Maariv at 7:09, 7:14, 7:14.
    expect(at(13, 15)).toEqual({ tefillah: 'mincha', count: 4 })
    expect(at(15, 0)).toEqual({ tefillah: 'mincha', count: 3 })
  })

  it('counts a combined one as a Maariv when Maariv is next', () => {
    const maariv: ShulMinyanim = { name: 'Maariv shul', minyanim: [{ id: 'x', tefillah: 'maariv', days: ['mon'], time: '7:00pm' }] }
    expect(minyanimLeftToday([...ALL, maariv], { today: ['mon'], nowMinutes: 18 * 60 + 50, season: 'summer', anchors: ANCHORS })).toEqual({ tefillah: 'maariv', count: 4 })
  })

  it('is null once nothing is left today', () => {
    expect(at(20, 0)).toBeNull()
  })
})

describe('minyanimOn a special day (Dec 19)', () => {
  const shul = (minyanim: Partial<Minyan>[]): ShulMinyanim => ({ id: 's', name: 'Mekor', geo: null, minyanim: minyanim.map((m, i) => ({ id: String(i), tefillah: 'shacharis', days: [], time: '', ...m }) as Minyan) })
  it('on Thanksgiving, the holiday time is Thursday’s Shacharis, not one more beside it', () => {
    const s = shul([{ days: ['sun', 'holiday'], time: '8:30am' }, { days: ['mon', 'thu'], time: '6:45am' }, { days: ['thu'], time: '1:30pm', tefillah: 'mincha' }])
    expect(minyanimOn([s], ['thu', 'holiday'], null, {}).map((m) => m.time)).toEqual(['8:30am', '1:30pm'])
    expect(minyanimOn([s], ['thu'], null, {}).map((m) => m.time)).toEqual(['6:45am', '1:30pm'])
  })
})

// The user, Dec 22: a minyan not held every week is on the board with a
// grey Some weeks mark, as a sign-up minyan is.
describe('a minyan held some weeks', () => {
  it('is on the day’s list, marked', () => {
    const shul: ShulMinyanim = {
      name: 'Kol Tzedek',
      geo: { lat: 39.95, lng: -75.22 },
      minyanim: [
        { id: 'k1', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:30pm', notes: 'We hold two hybrid Friday night services per month.' },
        { id: 'k2', tefillah: 'shacharis', days: ['fri'], time: '7:30am' },
      ],
    }
    const slots = minyanimOn([shul], ['fri'], null, {})
    expect(slots.map((s) => [s.tefillah, !!s.someWeeks])).toEqual([
      ['shacharis', false],
      ['kabbalas_shabbos', true],
    ])
  })
})

