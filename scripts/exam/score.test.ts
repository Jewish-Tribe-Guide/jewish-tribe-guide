import { describe, expect, it } from 'vitest'
import { byJudge, changed, daysOf, sameLine, minyanOf, scoreCase, totalOf, withoutContacts, withoutContactsIn } from './score'

const judged = { right: ['Shacharis Mon–Fri 7:00 AM', 'Shacharis Sun 8:00 AM', 'Mincha Fri At Candle Lighting · Winter'], wrong: ['Maariv Sat 9:00 PM'] }

describe('scoreCase', () => {
  it('says which right lines are kept and lost, which wrong ones remain, and what nobody judged', () => {
    const s = scoreCase(['Shacharis Mon-Fri  7:00 AM', 'Shacharis Sun 8:00 AM', 'Maariv Sat 9:00 PM', 'Shacharis Sat 9:30 AM'], judged)
    expect(s).toEqual({
      rightKept: ['Shacharis Mon–Fri 7:00 AM', 'Shacharis Sun 8:00 AM'],
      rightLost: ['Mincha Fri At Candle Lighting · Winter'],
      wrongGone: [],
      wrongStill: ['Maariv Sat 9:00 PM'],
      wrongMaybe: [],
      unjudged: ['Shacharis Sat 9:30 AM'],
      reworded: [],
      gapClosed: [],
      gapOpen: [],
    })
  })

  it('a page that reads nothing loses every right line and drops every wrong one', () => {
    expect(scoreCase([], judged)).toMatchObject({ rightKept: [], rightLost: judged.right, wrongGone: judged.wrong, wrongStill: [], unjudged: [] })
  })
})

describe('a line is its minyan, not its note', () => {
  it('reads the minyan out of a line: tefillah, days or date, time and season', () => {
    expect(minyanOf('Shacharis Sat Dec 26 10:00 AM (Masked; In-person; until 12:30 PM)')).toBe('shacharis sat dec 26 10:00 am')
    expect(minyanOf('Shacharis Sat Dec 26 10:00 AM (MASKED), In-Person; until 12:30 PM')).toBe('shacharis sat dec 26 10:00 am')
    expect(minyanOf('Mincha Fri At Candle Lighting · Winter')).toBe('mincha fri at candle lighting · winter')
    expect(minyanOf('Mincha & Maariv Sun–Thu 10 min before Sunset')).toBe('mincha & maariv sun-thu 10 min before sunset')
    expect(minyanOf('Shacharis Sun, Holiday 8:30 AM (Followed by bagels)')).toBe('shacharis sun, holiday 8:30 am')
    expect(minyanOf('Mincha Fri 7:00 PM · Summer')).toBe('mincha fri 7:00 pm · summer')
  })

  it('keeps a right line read again with its note in other words, and says so', () => {
    const s = scoreCase(['Shacharis Sat Dec 26 10:00 AM (MASKED), In-Person'], { right: ['Shacharis Sat Dec 26 10:00 AM (Masked; In-person)'], wrong: [] })
    expect(s.rightLost).toEqual([])
    expect(s.unjudged).toEqual([])
    expect(s.reworded).toEqual([['Shacharis Sat Dec 26 10:00 AM (Masked; In-person)', 'Shacharis Sat Dec 26 10:00 AM (MASKED), In-Person']])
  })

  it('a wrong line read again as it was is still wrong; with no note, the same minyan is too; with a note in other words it is only maybe wrong', () => {
    // No note: wrong for its day or time.
    expect(scoreCase(['Mincha & Maariv Sun–Thu 15 min before Sunset (approx.)'], { right: [], wrong: ['Mincha & Maariv Sun–Thu 15 min before Sunset'] }).wrongStill).toEqual(['Mincha & Maariv Sun–Thu 15 min before Sunset'])
    // A note, read again word for word.
    const j = { right: [], wrong: ['Shacharis Sat 9:30 AM (Ends at 11:45am)'] }
    expect(scoreCase(['Shacharis Sat 9:30 AM (Ends at 11:45am)'], j).wrongStill).toEqual(j.wrong)
    // The same minyan with another note: it may have been wrong for the note alone.
    const s = scoreCase(['Shacharis Sat 9:30 AM (until 11:30 AM)'], j)
    expect(s.wrongStill).toEqual([])
    expect(s.wrongGone).toEqual([])
    expect(s.wrongMaybe).toEqual([['Shacharis Sat 9:30 AM (Ends at 11:45am)', 'Shacharis Sat 9:30 AM (until 11:30 AM)']])
    // A minyan also judged right was wrong only for that note.
    const two = { right: ['Shacharis Sun 8:30 AM (Followed by bagels)'], wrong: ['Shacharis Sun 8:30 AM (for members only)'] }
    expect(scoreCase(['Shacharis Sun 8:30 AM (Followed by bagels)'], two)).toMatchObject({ wrongStill: [], wrongMaybe: [], wrongGone: two.wrong })
  })
})

describe('a line is the days it stands for', () => {
  it('lays a line out by its days, and leaves a dated line as its date', () => {
    expect(daysOf('Mincha Fri, Sat At Candle Lighting · Winter')).toEqual(['mincha fri at candle lighting · winter', 'mincha sat at candle lighting · winter'])
    expect(daysOf('Shacharis Mon–Fri 7:00 AM')).toHaveLength(5)
    expect(daysOf('Shacharis Mon, Thu, Rosh Chodesh, Fast days 6:20 AM')).toEqual(['shacharis mon 6:20 am', 'shacharis thu 6:20 am', 'shacharis rosh chodesh 6:20 am', 'shacharis fast days 6:20 am'])
    expect(daysOf('Mincha & Maariv Sun–Thu 10 min before Sunset')).toHaveLength(5)
    expect(daysOf('Shacharis Sat Dec 26 10:00 AM (Masked)')).toEqual(['shacharis sat dec 26 10:00 am'])
    expect(daysOf('Shacharis Rosh Chodesh 6:45 AM')).toEqual(['shacharis rosh chodesh 6:45 am'])
  })

  // Chabad of the Main Line, Dec 22: once the reader began to read
  // Shabbos's Mincha too, Friday's came back grouped with it.
  it('keeps a right line read again in another grouping, and leaves the new day to be judged', () => {
    const s = scoreCase(['Mincha Fri, Sat At Candle Lighting · Winter', 'Shacharis Mon, Tue 7:00 AM', 'Shacharis Wed–Fri 7:00 AM'], { right: ['Mincha Fri At Candle Lighting · Winter', 'Shacharis Mon–Fri 7:00 AM'], wrong: [] })
    expect(s.rightLost).toEqual([])
    expect(s.rightKept).toHaveLength(2)
    expect(s.unjudged).toEqual(['Mincha Fri, Sat At Candle Lighting · Winter'])
  })

  it('loses a right line when one of its days is gone', () => {
    expect(scoreCase(['Shacharis Mon–Thu 7:00 AM'], { right: ['Shacharis Mon–Fri 7:00 AM'], wrong: [] }).rightLost).toEqual(['Shacharis Mon–Fri 7:00 AM'])
  })

  it('matches a wrong line as the line it was: "Mon–Thu" judged wrong may mean Sunday was missing, not that Monday is wrong', () => {
    const j = { right: [], wrong: ['Mincha & Maariv Mon–Thu 15 min before Sunset'] }
    expect(scoreCase(['Mincha & Maariv Mon–Thu 15 min before Sunset'], j).wrongStill).toEqual(j.wrong)
    expect(scoreCase(['Mincha & Maariv Sun–Thu 15 min before Sunset'], j).wrongStill).toEqual([])
  })
})

describe('a right line the reader never gave', () => {
  // Leyv Ha-Ir, Dec 20: "Shacharis Sat Jan 2 10:30 AM" was judged right off
  // another service's copy of the page. Our reading gave nothing, then and now.
  const j = { right: ['Shacharis Sat Dec 26 10:30 AM'], wrong: [], rightElsewhere: ['Shacharis Sat Jan 2 10:30 AM'] }

  it('is a gap, not a loss, while it isn’t read', () => {
    const s = scoreCase(['Shacharis Sat Dec 26 10:30 AM'], j)
    expect(s.rightLost).toEqual([])
    expect(s.gapOpen).toEqual(['Shacharis Sat Jan 2 10:30 AM'])
    expect(totalOf([s])).toMatchObject({ right: 1, rightKept: 1, gaps: 1, gapsClosed: 0 })
  })

  it('is a gap closed, and not an unjudged line, once it is read', () => {
    const s = scoreCase(['Shacharis Sat Dec 26 10:30 AM', 'Shacharis Sat Jan 2 10:30 AM (in person)'], j)
    expect(s.gapClosed).toEqual(['Shacharis Sat Jan 2 10:30 AM'])
    expect(s.unjudged).toEqual([])
  })
})

describe('totalOf', () => {
  it('adds the pages up', () => {
    const a = scoreCase(['Shacharis Sun 8:00 AM', 'Maariv Sat 9:00 PM'], judged)
    const b = scoreCase(['Shacharis Sun 8:00 AM', 'Something new'], { right: ['Shacharis Sun 8:00 AM'], wrong: [] })
    expect(totalOf([a, b])).toEqual({ cases: 2, right: 4, rightKept: 2, wrong: 1, wrongStill: 1, unjudged: 1, gaps: 0, gapsClosed: 0 })
  })
})

describe('changed', () => {
  it('lists what a page gained and lost since the run before, and nothing with no run before', () => {
    expect(changed(['A 7:00', 'B 8:00'], ['B  8:00', 'C 9:00'])).toEqual({ gained: ['C 9:00'], lost: ['A 7:00'] })
    expect(changed(undefined, ['A 7:00'])).toEqual({ gained: [], lost: [] })
  })
})

describe('withoutContacts', () => {
  it('takes out emails and phone numbers and leaves times and dates alone', () => {
    expect(withoutContacts('Call Rabbi Cohen (215) 555-1234 or 215.555.9876, rabbi@shul.org. Shacharis 6:45 AM, Dec 20 2026, 12/20/2026.')).toBe('Call Rabbi Cohen (000) 000-0000 or (000) 000-0000, name@example.org. Shacharis 6:45 AM, Dec 20 2026, 12/20/2026.')
  })

  it('gives each WhatsApp group and Zoom room a made-up name, the same one each time it appears', () => {
    const text = 'Maariv: https://chat.whatsapp.com/CjDFU3kTCgVIm8C95u01fo?mode=wwt and Mincha https://chat.whatsapp.com/GFwnMlhJWM5HFNPN7HgUjC, again https://chat.whatsapp.com/CjDFU3kTCgVIm8C95u01fo. Shiur: https://us02web.zoom.us/j/81234567890?pwd=abcDEF'
    expect(withoutContacts(text)).toBe('Maariv: https://chat.whatsapp.com/example1 and Mincha https://chat.whatsapp.com/example2, again https://chat.whatsapp.com/example1. Shiur: https://us02web.zoom.us/j/example3')
  })

  it('reaches into a saved listing, keeping its shape', () => {
    expect(withoutContactsIn({ name: 'Shul', minyanim: [{ time: '6:45am', signUp: { link: 'https://chat.whatsapp.com/AbC123' } }], note: 'write to gabbai@shul.org', text: 'Office\n215-922-5446\nJoin https://chat.whatsapp.com/AbC123' })).toEqual({ name: 'Shul', minyanim: [{ time: '6:45am', signUp: { link: 'https://chat.whatsapp.com/example1' } }], note: 'write to name@example.org', text: 'Office\n(000) 000-0000\nJoin https://chat.whatsapp.com/example1' })
  })
})

// Dec 22: Claude judges first and a person checks its exceptions and a
// sample, so the exam says whose marks a score rests on.
describe('byJudge', () => {
  it('counts a person’s right lines apart from the ones only Claude judged', () => {
    const judged = { right: ['Shacharis Mon 7:00 AM', 'Mincha Mon 4:30 PM', 'Maariv Mon 8:00 PM'], wrong: [], byClaude: ['Mincha Mon 4:30 PM', 'Maariv Mon 8:00 PM'] }
    const s = scoreCase(['Shacharis Mon 7:00 AM', 'Mincha Mon 4:30 PM'], judged)
    expect(byJudge(s, judged)).toEqual({ person: [1, 1], claude: [1, 2] })
    expect(byJudge(s, { ...judged, byClaude: undefined })).toEqual({ person: [2, 3], claude: [0, 0] })
  })
})

// Dec 22: a mikvah's note, on a saved page whose contacts are made up.
describe('sameLine for a section’s note', () => {
  it('is its section and how it begins, up to a phone or an email', () => {
    const judged = 'Men’s Notes: To schedule an appointment, please complete the form below. For any questions, feel free to contact our scheduler at ev…'
    const now = 'Men’s Notes: To schedule an appointment, please complete the form below. For any questions, feel free to contact our scheduler at na…'
    expect(sameLine(judged)).toBe(sameLine(now))
    expect(sameLine('Men’s Notes: Call 520-881-7956 to book')).toBe(sameLine('Men’s Notes: Call (000) 000-0000 to book'))
    expect(sameLine('Men’s Notes: By appointment only.')).not.toBe(sameLine('Women’s Notes: By appointment only.'))
    expect(sameLine('Men’s Notes: By appointment only.')).not.toBe(sameLine('Men’s Notes: Walk in any morning.'))
    // An hours line is compared whole.
    expect(sameLine('Men’s Hours, Mon–Thu: 5:30 AM–10:00 AM')).not.toBe(sameLine('Men’s Hours, Mon–Fri: 5:30 AM–10:00 AM'))
  })
})


// Temple Sholom's calendar writes "6:15p": read back as written on one
// run and as "6:15 PM" on the next, its Friday service was "lost" (Dec 23).
describe('one clock, however it is spelled', () => {
  it('counts "6:15p" and "6:15 PM" as the same minyan', () => {
    const s = scoreCase(['Kabbalas Shabbos Fri Dec 25 6:15 PM (Zoom, or at Temple)'], { right: ['Kabbalas Shabbos Fri Dec 25 6:15p (Until 7:30p)'], wrong: [] })
    expect(s.rightLost).toEqual([])
    expect(minyanOf('Shacharis Sat 9:00a (until 9:45 AM)')).toBe(minyanOf('Shacharis Sat 9:00 AM'))
    // A different time is still a different minyan.
    expect(minyanOf('Kabbalas Shabbos Fri 6:15p')).not.toBe(minyanOf('Kabbalas Shabbos Fri 6:15 AM'))
  })
})
