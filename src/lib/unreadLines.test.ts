import { describe, expect, it } from 'vitest'
import { clocksIn, unreadLines } from './unreadLines'

// Made-up pages. The check is code alone: it names a line of the page
// that gives a prayer a clock time nothing read from the page is at.
const today = '2026-12-23'

describe('clock times on a line', () => {
  it('reads them however they are written', () => {
    expect(clocksIn('Shacharis 7:00 AM')).toEqual([[420]])
    expect(clocksIn('Friday Evening Service at 6PM')).toEqual([[1080]])
    expect(clocksIn('Services 7:00p to 8:00p')).toEqual([[1140], [1200]])
    expect(clocksIn('Erev Shabbat Services at 7:00 p.m.')).toEqual([[1140]])
    // No am or pm: either may be what was read.
    expect(clocksIn('Mincha: 4:10')).toEqual([[250, 970]])
    expect(clocksIn('Mincha before sunset')).toEqual([])
  })
})

describe('a line of the page that nothing was read from', () => {
  const page = 'Welcome to Made-up Shul\nFriday Night Services 4:15 PM\nSaturday Morning Services 9:00 AM\nWeekday Shacharis 6:45 AM\nContact us'

  it('is named when no time read is at its clock', () => {
    expect(unreadLines(page, ['6:45 AM'], today)).toEqual(['Friday Night Services 4:15 PM', 'Saturday Morning Services 9:00 AM'])
  })

  it('isn’t when a time read is at that clock, on any day and however spelled', () => {
    expect(unreadLines(page, ['6:45 AM', '4:15p', '9am'], today)).toEqual([])
    // A page with no am or pm: a time read at either half covers it.
    expect(unreadLines('Shacharis: 9:00\nMincha: 4:10', ['9:00 AM', '4:10 PM'], today)).toEqual([])
  })

  it('is never what isn’t a minyan to come to', () => {
    const not = [
      'Candle Lighting 4:18 PM',
      'Tot Shabbat Service 10:45 AM',
      'Mincha Gedolah: 12:28 PM',
      'Nightfall/Maariv: 5:18 PM',
      'After the 7:30 AM Shacharit',
      '11:45am Post-Davening Talk with a guest',
      'Friday Oneg 5:45 PM before the Friday evening service',
      '11:45AM Musaf and Kaddish',
      'Daf Yomi shiur after Shacharis 7:30 AM',
      'Office hours 9:00 AM',
      // A clock that only bounds a time given in words.
      'Mincha at candle lighting time (no later than 7:30 PM)',
    ]
    expect(unreadLines(not.join('\n'), [], today)).toEqual([])
  })

  it('is never a line with several times: which is whose isn’t code’s to say', () => {
    expect(unreadLines('Shacharis 6:30 AM and 8:00 AM\nSunday Shacharis 8:00am, Mincha 4:15pm', [], today)).toEqual([])
  })

  it('isn’t a line under a day that has passed, but is one under a day to come', () => {
    const calendar = 'Friday, December 18, 2026 / 8 Tevet 5787\n4:18pm Mincha\nSunday, December 20, 2026:\n4:05pm Mincha/Maariv\nFriday, December 25, 2026:\n4:22pm Mincha\nThursday, July 23rd\n8:30pm Maariv'
    expect(unreadLines(calendar, [], today)).toEqual(['4:22pm Mincha'])
  })

  it('knows a day’s heading however a bulletin writes it, and leaves a day beyond the watch’s reach', () => {
    const bulletin = 'FRIDAY ROSH CHODESH TEVES, DECEMBER 11, TEVES 1\n5:05 pm Mincha\nSHABBOS, DECEMBER 12, TEVES 2\n10:00 am Services\nErev Shabbos, Fri., Dec. 18\n1:15 pm: Early Mincha\nSaturday, January 9\n10:30 a.m. Shabbat Morning Service\nShabbos, December 26\n9:15 am Shacharis'
    expect(unreadLines(bulletin, [], today)).toEqual(['9:15 am Shacharis'])
  })

  it('doesn’t take an event’s date for a day’s heading', () => {
    expect(unreadLines('Chanukah party, December 5\nShabbat Services 10:00 AM', [], today)).toEqual(['Shabbat Services 10:00 AM'])
  })

  it('names a line once, and no more than it is asked for', () => {
    expect(unreadLines('Mincha 1:30 PM\nMincha 1:30 PM\nMaariv 8:00 PM\nShacharis 6:00 AM', [], today, 2)).toEqual(['Mincha 1:30 PM', 'Maariv 8:00 PM'])
  })
})
