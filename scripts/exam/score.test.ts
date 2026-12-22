import { describe, expect, it } from 'vitest'
import { changed, minyanOf, scoreCase, totalOf, withoutContacts, withoutContactsIn } from './score'

const judged = { right: ['Shacharis Mon–Fri 7:00 AM', 'Shacharis Sun 8:00 AM', 'Mincha Fri At Candle Lighting · Winter'], wrong: ['Maariv Sat 9:00 PM'] }

describe('scoreCase', () => {
  it('says which right lines are kept and lost, which wrong ones remain, and what nobody judged', () => {
    const s = scoreCase(['Shacharis Mon-Fri  7:00 AM', 'Shacharis Sun 8:00 AM', 'Maariv Sat 9:00 PM', 'Shacharis Sat 9:30 AM'], judged)
    expect(s).toEqual({
      rightKept: ['Shacharis Mon–Fri 7:00 AM', 'Shacharis Sun 8:00 AM'],
      rightLost: ['Mincha Fri At Candle Lighting · Winter'],
      wrongGone: [],
      wrongStill: ['Maariv Sat 9:00 PM'],
      unjudged: ['Shacharis Sat 9:30 AM'],
      reworded: [],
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

  it('a line wrong for its day stays wrong whatever its note; one wrong only for its note is wrong only with that note', () => {
    const j = { right: ['Shacharis Sun 8:30 AM (Followed by bagels)'], wrong: ['Shacharis Sun, Holiday 8:30 AM (Followed by bagels)', 'Shacharis Sun 8:30 AM (for members only)'] }
    expect(scoreCase(['Shacharis Sun, Holiday 8:30 AM (bagels and lox)'], j).wrongStill).toEqual(['Shacharis Sun, Holiday 8:30 AM (Followed by bagels)'])
    expect(scoreCase(['Shacharis Sun 8:30 AM (Followed by bagels)'], j).wrongStill).toEqual([])
    expect(scoreCase(['Shacharis Sun 8:30 AM (for members only)'], j).wrongStill).toEqual(['Shacharis Sun 8:30 AM (for members only)'])
  })
})

describe('totalOf', () => {
  it('adds the pages up', () => {
    const a = scoreCase(['Shacharis Sun 8:00 AM', 'Maariv Sat 9:00 PM'], judged)
    const b = scoreCase(['Shacharis Sun 8:00 AM', 'Something new'], { right: ['Shacharis Sun 8:00 AM'], wrong: [] })
    expect(totalOf([a, b])).toEqual({ cases: 2, right: 4, rightKept: 2, wrong: 1, wrongStill: 1, unjudged: 1 })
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

