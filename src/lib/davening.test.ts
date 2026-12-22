import { describe, expect, it } from 'vitest'
import { clockMinutes } from './clockMinutes'
import {
  clampTimeText,
  formatAnchorRule,
  formatDays,
  groupByTefillah,
  isMinyanim,
  isSephardi,
  isSomeWeeks,
  mergeSameDayTimes,
  parseTimeToMinutes,
  type Minyan,
  type ShulInfo,
} from './davening'

const minyan = (over: Partial<Minyan> & Pick<Minyan, 'tefillah' | 'days' | 'time'>): Minyan => ({
  id: `${over.tefillah}-${over.time}`,
  ...over,
})

describe('parseTimeToMinutes', () => {
  it('parses 24-hour times', () => {
    expect(parseTimeToMinutes('19:30')).toBe(19 * 60 + 30)
    expect(parseTimeToMinutes('00:00')).toBe(0)
  })

  it('parses am/pm times with or without a space', () => {
    expect(parseTimeToMinutes('7:30am')).toBe(7 * 60 + 30)
    expect(parseTimeToMinutes('7:30 AM')).toBe(7 * 60 + 30)
    expect(parseTimeToMinutes('7:30 pm')).toBe(19 * 60 + 30)
  })

  it('handles the 12 am/pm boundary', () => {
    expect(parseTimeToMinutes('12:00am')).toBe(0)
    expect(parseTimeToMinutes('12:30am')).toBe(30)
    expect(parseTimeToMinutes('12:00pm')).toBe(12 * 60)
    expect(parseTimeToMinutes('12:30pm')).toBe(12 * 60 + 30)
  })

  it('tolerates surrounding whitespace', () => {
    expect(parseTimeToMinutes('  8:15 AM  ')).toBe(8 * 60 + 15)
  })

  it('sorts relative times last by returning Infinity', () => {
    expect(parseTimeToMinutes('20 min before sunset')).toBe(Infinity)
    expect(parseTimeToMinutes('At Havdalah')).toBe(Infinity)
    expect(parseTimeToMinutes('')).toBe(Infinity)
  })

  // A shul that enters "7am" rather than "7:00am" used to sort to the end of
  // its group, and was never its next minyan: this read only "7:15 AM" and
  // "19:30", while minyanText's clockMinutes read the rest (the health
  // sweep, Nov 20). One reader now.
  it('reads an hour without minutes, and a.m./p.m. with dots', () => {
    expect(parseTimeToMinutes('7am')).toBe(7 * 60)
    expect(parseTimeToMinutes('7 PM')).toBe(19 * 60)
    expect(parseTimeToMinutes('7:15 a.m.')).toBe(7 * 60 + 15)
    expect(parseTimeToMinutes('12pm')).toBe(12 * 60)
  })

  it('reads every time the way the listing writes them does', () => {
    for (const t of ['7am', '7 AM', '7:15am', '7:15 AM', '7:15 a.m.', '12:05am', '12pm', '19:30', '0:30', '7', '25:00', '7:75', 'At Havdalah', '']) {
      expect([t, parseTimeToMinutes(t)]).toEqual([t, clockMinutes(t) ?? Infinity])
    }
  })
})

describe('formatAnchorRule', () => {
  it('renders a zero offset as "At <zman>"', () => {
    expect(formatAnchorRule('sunset', 0)).toBe('At Sunset')
  })

  it('renders negative offsets as "before" and positive as "after"', () => {
    expect(formatAnchorRule('sunset', -20)).toBe('20 min before Sunset')
    expect(formatAnchorRule('havdalah', 10)).toBe('10 min after Havdalah')
    expect(formatAnchorRule('candle_lighting', -15)).toBe('15 min before Candle Lighting')
  })
})

describe('isMinyanim', () => {
  it('accepts a well-formed array', () => {
    expect(isMinyanim([{ id: 'a', tefillah: 'mincha', days: ['mon'], time: '1:30pm' }])).toBe(true)
    expect(isMinyanim([])).toBe(true)
  })

  it('rejects non-arrays and entries missing required keys', () => {
    expect(isMinyanim(null)).toBe(false)
    expect(isMinyanim({ tefillah: 'mincha' })).toBe(false)
    expect(isMinyanim([{ tefillah: 'mincha', days: ['mon'] }])).toBe(false)
    expect(isMinyanim([null])).toBe(false)
  })
})

describe('formatDays', () => {
  it('calls all seven weekdays "Daily"', () => {
    expect(formatDays(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])).toBe('Daily')
  })

  it('collapses three or more consecutive days into a range', () => {
    expect(formatDays(['mon', 'tue', 'wed', 'thu', 'fri'])).toBe('Mon–Fri')
    expect(formatDays(['sun', 'mon', 'tue'])).toBe('Sun–Tue')
  })

  it('lists two consecutive days rather than ranging them', () => {
    expect(formatDays(['mon', 'tue'])).toBe('Mon, Tue')
  })

  it('lists non-consecutive days individually', () => {
    expect(formatDays(['mon', 'wed', 'fri'])).toBe('Mon, Wed, Fri')
  })

  it('sorts days into week order regardless of input order', () => {
    expect(formatDays(['fri', 'mon', 'wed'])).toBe('Mon, Wed, Fri')
  })

  it('appends the pseudo-days by full name instead of folding them into a range', () => {
    expect(formatDays(['mon', 'wed', 'rosh_chodesh'])).toBe('Mon, Wed, Rosh Chodesh')
    expect(formatDays(['rosh_chodesh'])).toBe('Rosh Chodesh')
    expect(formatDays(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'holiday'])).toBe(
      'Daily, Holiday',
    )
  })

  it('returns an empty string for no days', () => {
    expect(formatDays([])).toBe('')
  })
})

describe('groupByTefillah', () => {
  const shuls: ShulInfo[] = [
    {
      name: 'Beth Israel',
      denomination: 'Orthodox',
      minyanim: [
        minyan({ tefillah: 'mincha', days: ['mon'], time: '1:30pm' }),
        minyan({ tefillah: 'shacharis', days: ['sun'], time: '8:00am' }),
      ],
    },
    {
      name: 'Ohev Shalom',
      minyanim: [minyan({ tefillah: 'shacharis', days: ['sun'], time: '7:00am' })],
    },
  ]

  it('returns groups in canonical tefillah order, omitting empty ones', () => {
    expect(groupByTefillah(shuls).map((g) => g.tefillah)).toEqual(['shacharis', 'mincha'])
  })

  it('sorts rows by first day, then time', () => {
    const shacharis = groupByTefillah(shuls).find((g) => g.tefillah === 'shacharis')
    expect(shacharis?.rows.map((r) => r.time)).toEqual(['7:00am', '8:00am'])
  })

  it('carries the shul name, denomination and day label onto each row', () => {
    const mincha = groupByTefillah(shuls).find((g) => g.tefillah === 'mincha')
    expect(mincha?.rows[0]).toMatchObject({
      shul: 'Beth Israel',
      denomination: 'Orthodox',
      daysLabel: 'Mon',
    })
  })

  it('returns nothing for no shuls', () => {
    expect(groupByTefillah([])).toEqual([])
  })
})

describe('mergeSameDayTimes', () => {
  it('joins adjacent rows with the same days and notes', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({ tefillah: 'shacharis', days: ['sun'], time: '7:30am' }),
          minyan({ tefillah: 'shacharis', days: ['sun'], time: '8:30am' }),
        ],
      },
    ])[0].rows
    const merged = mergeSameDayTimes(rows)
    expect(merged).toHaveLength(1)
    expect(merged[0].time).toBe('7:30am, 8:30am')
  })

  it('keeps rows apart when their notes differ', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({ tefillah: 'shacharis', days: ['sun'], time: '7:30am', notes: 'main' }),
          minyan({ tefillah: 'shacharis', days: ['sun'], time: '8:30am', notes: 'social hall' }),
        ],
      },
    ])[0].rows
    expect(mergeSameDayTimes(rows)).toHaveLength(2)
  })

  it('drops the anchor when merging, since it no longer maps to the joined string', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({ tefillah: 'mincha', days: ['fri'], time: 'At Sunset', anchor: 'sunset', offsetMinutes: 0 }),
          minyan({
            tefillah: 'mincha',
            days: ['fri'],
            time: '20 min before Sunset',
            anchor: 'sunset',
            offsetMinutes: -20,
          }),
        ],
      },
    ])[0].rows
    const merged = mergeSameDayTimes(rows)
    expect(merged).toHaveLength(1)
    expect(merged[0].anchor).toBeUndefined()
    expect(merged[0].offsetMinutes).toBeUndefined()
  })

  // Same reasoning as the anchor: bounds clamp ONE computed time, so carrying
  // them onto a joined "6:00pm, 6:30pm" string would have a caller clamp a
  // string that is no longer a single time.
  it('drops the bounds when merging', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({
            tefillah: 'kabbalas_shabbos',
            days: ['fri'],
            time: 'At Candle Lighting (between 5:00 PM and 7:00 PM)',
            anchor: 'candle_lighting',
            offsetMinutes: 0,
            notBefore: '17:00',
            notAfter: '19:00',
          }),
          minyan({
            tefillah: 'kabbalas_shabbos',
            days: ['fri'],
            time: 'At Sunset',
            anchor: 'sunset',
            offsetMinutes: 0,
          }),
        ],
      },
    ])[0].rows
    const merged = mergeSameDayTimes(rows)
    expect(merged).toHaveLength(1)
    expect(merged[0].notBefore).toBeUndefined()
    expect(merged[0].notAfter).toBeUndefined()
  })

  it('preserves the bounds on an unmerged row', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({
            tefillah: 'kabbalas_shabbos',
            days: ['fri'],
            time: 'At Candle Lighting (between 5:00 PM and 7:00 PM)',
            anchor: 'candle_lighting',
            offsetMinutes: 0,
            notBefore: '17:00',
            notAfter: '19:00',
          }),
        ],
      },
    ])[0].rows
    expect(mergeSameDayTimes(rows)[0].notBefore).toBe('17:00')
    expect(mergeSameDayTimes(rows)[0].notAfter).toBe('19:00')
  })

  it('preserves the anchor on an unmerged row', () => {
    const rows = groupByTefillah([
      {
        name: 'Beth Israel',
        minyanim: [
          minyan({ tefillah: 'mincha', days: ['fri'], time: 'At Sunset', anchor: 'sunset', offsetMinutes: 0 }),
        ],
      },
    ])[0].rows
    expect(mergeSameDayTimes(rows)[0].anchor).toBe('sunset')
  })
})

// ── Bounded (clamped) zman rules ───────────────────────────────────────────────
//
// The case these exist for: a shtiebel that davens Kabbalas Shabbos at candle
// lighting, but never before 5:00pm and never after 7:00pm. Seasons can't
// express it — the rule is one rule all year, and the clamp only bites at the
// two ends of the year — so it lives on the time rule itself.

describe('formatAnchorRule with bounds', () => {
  it('appends nothing when neither bound is set', () => {
    expect(formatAnchorRule('candle_lighting', 0, {})).toBe('At Candle Lighting')
  })

  it('names a lower bound on its own', () => {
    expect(formatAnchorRule('candle_lighting', 0, { notBefore: '17:00' })).toBe(
      'At Candle Lighting (not before 5:00 PM)',
    )
  })

  it('names an upper bound on its own', () => {
    expect(formatAnchorRule('candle_lighting', 0, { notAfter: '19:00' })).toBe(
      'At Candle Lighting (not after 7:00 PM)',
    )
  })

  it('reads as a window when both are set', () => {
    expect(
      formatAnchorRule('candle_lighting', 0, { notBefore: '17:00', notAfter: '19:00' }),
    ).toBe('At Candle Lighting (between 5:00 PM and 7:00 PM)')
  })

  it('keeps the offset phrasing in front of the window', () => {
    expect(formatAnchorRule('sunset', -20, { notAfter: '19:00' })).toBe(
      '20 min before Sunset (not after 7:00 PM)',
    )
  })
})

describe('clampTimeText', () => {
  const bounds = { notBefore: '17:00', notAfter: '19:00' }

  it('leaves a time inside the window alone', () => {
    expect(clampTimeText('6:12 PM', bounds)).toBe('6:12 PM')
  })

  it('raises a time below the lower bound', () => {
    expect(clampTimeText('4:18 PM', bounds)).toBe('5:00 PM')
  })

  it('lowers a time above the upper bound', () => {
    expect(clampTimeText('8:04 PM', bounds)).toBe('7:00 PM')
  })

  it('treats each bound as inclusive', () => {
    expect(clampTimeText('5:00 PM', bounds)).toBe('5:00 PM')
    expect(clampTimeText('7:00 PM', bounds)).toBe('7:00 PM')
  })

  it('applies a lone bound without needing the other', () => {
    expect(clampTimeText('4:18 PM', { notBefore: '17:00' })).toBe('5:00 PM')
    expect(clampTimeText('4:18 PM', { notAfter: '19:00' })).toBe('4:18 PM')
  })

  it('is a no-op with no bounds set', () => {
    expect(clampTimeText('4:18 PM', {})).toBe('4:18 PM')
  })

  // Never invent a time: an unparseable input is passed straight through
  // rather than being replaced by a bound that may be nothing like it.
  it('passes through a time it cannot parse', () => {
    expect(clampTimeText('At Havdalah', bounds)).toBe('At Havdalah')
  })
})

// Oct 16: where a minyan that only runs when enough sign up takes its
// sign-ups. It comes from the public, so only a web link is ever a link.
describe('signing up for a minyan', () => {
  it('opens the group’s link, a web link only', async () => {
    const { signUpAction } = await import('./davening')
    expect(signUpAction({ link: ' https://chat.whatsapp.com/Aa11 ' })).toEqual({ href: 'https://chat.whatsapp.com/Aa11', label: 'Say you’re coming' })
    expect(signUpAction({ link: 'javascript:alert(1)' })).toBeNull()
    expect(signUpAction({ link: 'chat.whatsapp.com/Aa11' })).toBeNull()
  })

  it('or texts the person who adds people, by name', async () => {
    const { signUpAction } = await import('./davening')
    expect(signUpAction({ name: 'Moshe', phone: '(215) 555-0142' })).toEqual({ href: 'sms:2155550142', label: 'Text Moshe to be added', phone: '(215) 555-0142' })
    expect(signUpAction({ phone: '+1 215 555 0142' })?.href).toBe('sms:+12155550142')
    expect(signUpAction({ name: 'Moshe', phone: '555' })).toBeNull()
    expect(signUpAction({})).toBeNull()
  })

  it('says where in a summary, for the moderator', async () => {
    const { formatMinyanimSummary } = await import('./davening')
    expect(formatMinyanimSummary([{ id: 'a', tefillah: 'maariv', days: ['mon'], time: '9:45pm', signUp: { link: 'https://chat.whatsapp.com/Aa11' } }])).toBe('Maariv · Mon · 9:45pm · Sign-up: chat.whatsapp.com/Aa11')
    expect(formatMinyanimSummary([{ id: 'a', tefillah: 'maariv', days: ['mon'], time: '9:45pm', signUp: { name: 'Moshe', phone: '215-555-0142' } }])).toBe('Maariv · Mon · 9:45pm · Sign-up: text Moshe 215-555-0142')
  })
})

// Oct 22: a minyan people can join from home (Rodeph Shalom's Thursday
// minyan, on Zoom). It can come from the public, so only a web link is
// ever a link.
describe('joining a minyan from home', () => {
  it('says how, by where the link goes', async () => {
    const { joinAction } = await import('./davening')
    expect(joinAction(' https://upenn.zoom.us/j/97084263584 ')).toEqual({ href: 'https://upenn.zoom.us/j/97084263584', label: 'Join on Zoom' })
    expect(joinAction('https://meet.google.com/abc-defg-hij')?.label).toBe('Join on Google Meet')
    expect(joinAction('https://www.youtube.com/@shul/live')?.label).toBe('Watch on YouTube')
    expect(joinAction('https://youtu.be/abc')?.label).toBe('Watch on YouTube')
    expect(joinAction('https://shul.example/live')?.label).toBe('Join online')
    expect(joinAction('https://upenn.zoom.us/j/1', 'Thu Shacharis')?.label).toBe('Join Thu Shacharis on Zoom')
    expect(joinAction('https://shul.example/live', 'Thu Shacharis')?.label).toBe('Join Thu Shacharis online')
  })

  it('a web link only', async () => {
    const { joinAction } = await import('./davening')
    expect(joinAction('javascript:alert(1)')).toBeNull()
    expect(joinAction('zoom.us/j/1')).toBeNull()
    expect(joinAction('')).toBeNull()
    expect(joinAction(undefined)).toBeNull()
  })

  it('says where in a summary, for the moderator', async () => {
    const { formatMinyanimSummary } = await import('./davening')
    expect(formatMinyanimSummary([{ id: 'a', tefillah: 'shacharis', days: ['thu'], time: '8:10 AM', joinLink: 'https://upenn.zoom.us/j/97084263584' }])).toBe('Shacharis · Thu · 8:10 AM · Online: upenn.zoom.us/j/97084263584')
  })
})

describe('isSephardi (Dec 21)', () => {
  it('reads a Sephardi minyan from its note, as shuls write it', () => {
    for (const notes of ['Sephardic Minyan', 'Shacharit: / / (Sephardic Minyan) /', 'Sephardic Minyan, In the Chapel', 'Sefardi', 'Edot HaMizrach']) {
      expect(isSephardi({ tefillah: 'shacharis', notes })).toBe(true)
    }
  })
  it('not Nusach Sfard, which is Chassidic, and not when the note is the minyan’s name', () => {
    for (const notes of ['Nusach Sfard', 'Sephard', 'Beis Midrash', undefined]) expect(isSephardi({ tefillah: 'shacharis', notes })).toBe(false)
    expect(isSephardi({ tefillah: 'other', notes: 'Sephardic Minyan' })).toBe(false)
  })
})

// The user, Dec 22: "a tag for minyanim that aren't all the time".
describe('isSomeWeeks (Dec 22)', () => {
  it('reads a minyan not held every week from its note, as shuls write it', () => {
    for (const notes of [
      'We hold two hybrid Friday night services per month followed by tea and cookies.',
      'Twice a month',
      'Once a month',
      'Every other Shabbos',
      'The first Friday of the month',
      'Second Friday Night of the month followed by dinner',
      'Some weeks: check the calendar',
      'Some weeks',
      'Alternating weeks',
      'Monthly',
    ]) {
      expect(isSomeWeeks({ notes }), notes).toBe(true)
    }
  })

  it('not a minyan held every week, whatever else its note says', () => {
    for (const notes of ['Followed by bagels, lox, and Torah', 'Winter only', 'In the chapel', 'Two minyanim: 8:00 and 9:00', 'Summer months', undefined]) expect(isSomeWeeks({ notes }), String(notes)).toBe(false)
  })
})

