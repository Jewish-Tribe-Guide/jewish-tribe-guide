import { describe, expect, it } from 'vitest'
import { calendarDaysFrom, fastDayDates, fastDayNames, readHebcalDay, roshChodeshDates } from './jewishDays'

// Titles exactly as Hebcal sends them (checked against its API, Oct 1 2026),
// curly apostrophes and all.
describe('a Hebcal title, read as a day', () => {
  it('Yom Tov days, in the guide’s spelling, with their festival', () => {
    expect(readHebcalDay('Sukkot I')).toEqual({ yomTov: true, cholHamoed: false, name: 'Sukkos', festival: 'Sukkos' })
    expect(readHebcalDay('Shmini Atzeret')).toEqual({ yomTov: true, cholHamoed: false, name: 'Shemini Atzeres', festival: 'Sukkos' })
    expect(readHebcalDay('Simchat Torah')).toEqual({ yomTov: true, cholHamoed: false, name: 'Simchas Torah', festival: 'Sukkos' })
    expect(readHebcalDay('Rosh Hashana 5787')?.name).toBe('Rosh Hashanah')
    expect(readHebcalDay('Rosh Hashana II')?.yomTov).toBe(true)
    expect(readHebcalDay('Yom Kippur')?.yomTov).toBe(true)
    expect(readHebcalDay('Pesach VIII')?.yomTov).toBe(true)
    expect(readHebcalDay('Shavuot II')).toMatchObject({ yomTov: true, name: 'Shavuos' })
  })

  it('Tisha B’Av: a day of its own times, not Yom Tov; its Erev an ordinary day', () => {
    for (const t of ["Tish'a B'Av", "Tish'a B'Av (observed)", 'Tish’a B’Av']) {
      expect(readHebcalDay(t), t).toEqual({ yomTov: false, cholHamoed: false, name: "Tisha B'Av", festival: "Tisha B'Av", ownTimes: true })
    }
    expect(readHebcalDay("Erev Tish'a B'Av")).toEqual({ yomTov: false, cholHamoed: false, name: "Erev Tisha B'Av", festival: "Tisha B'Av" })
  })

  it('Chol HaMoed, however many apostrophes Hebcal uses', () => {
    for (const t of ['Sukkot VI (CH’’M)', "Sukkot VI (CH''M)", 'Pesach III (CH’M)']) {
      expect(readHebcalDay(t), t).toMatchObject({ yomTov: false, cholHamoed: true, name: 'Chol HaMoed' })
    }
  })

  it('Hoshana Rabbah is Chol HaMoed, not Yom Tov, though it starts “Sukkot”', () => {
    expect(readHebcalDay('Sukkot VII (Hoshana Raba)')).toEqual({ yomTov: false, cholHamoed: true, name: 'Hoshana Rabbah', festival: 'Sukkos' })
  })

  it('the lead-up is named, not Yom Tov', () => {
    expect(readHebcalDay('Erev Sukkot')).toEqual({ yomTov: false, cholHamoed: false, name: 'Erev Sukkos', festival: 'Sukkos' })
    expect(readHebcalDay('Erev Yom Kippur')?.yomTov).toBe(false)
  })

  it('not a festival day at all: names that only begin like one, and the rest', () => {
    for (const t of ['Yom Kippur Katan', 'Pesach Sheni', 'Rosh Hashana LaBehemot', 'Rosh Chodesh Cheshvan', 'Chanukah: 1 Candle', 'Tzom Gedaliah', 'Parashat Bereshit']) {
      expect(readHebcalDay(t), t).toBeNull()
    }
  })
})

describe('the days ahead', () => {
  // Hebcal's own response for Philadelphia, Sep 30 – Oct 8 2026.
  const items = [
    { category: 'holiday', title: 'Sukkot V (CH’’M)', date: '2026-09-30' },
    { category: 'holiday', title: 'Sukkot VI (CH’’M)', date: '2026-10-01' },
    { category: 'holiday', title: 'Sukkot VII (Hoshana Raba)', date: '2026-10-02' },
    { category: 'candles', title: 'Candle lighting: 6:23pm', date: '2026-10-02T18:23:00-04:00' },
    { category: 'holiday', title: 'Shmini Atzeret', date: '2026-10-03' },
    { category: 'candles', title: 'Candle lighting: 7:20pm', date: '2026-10-03T19:20:00-04:00' },
    { category: 'holiday', title: 'Simchat Torah', date: '2026-10-04' },
    { category: 'havdalah', title: 'Havdalah: 7:18pm', date: '2026-10-04T19:18:00-04:00' },
  ]

  it('each festival day in the range, named, from today on', () => {
    expect(calendarDaysFrom(items, '2026-10-01', '2026-10-07').map((d) => [d.date, d.name, d.yomTov])).toEqual([
      ['2026-10-01', 'Chol HaMoed', false],
      ['2026-10-02', 'Hoshana Rabbah', false],
      ['2026-10-03', 'Shemini Atzeres', true],
      ['2026-10-04', 'Simchas Torah', true],
    ])
  })
})

describe('the days ahead that are Rosh Chodesh', () => {
  // Rosh Chodesh Teves 5787 is two days, Dec 9 and 10 2026, during Chanukah.
  const items = [
    { category: 'holiday', title: 'Chanukah: 7 Candles', date: '2026-12-09' },
    { category: 'roshchodesh', title: 'Rosh Chodesh Tevet', date: '2026-12-09' },
    { category: 'roshchodesh', title: 'Rosh Chodesh Tevet', date: '2026-12-10' },
    { category: 'roshchodesh', title: 'Rosh Chodesh Shvat', date: '2027-01-08' },
    { category: 'holiday', title: 'Erev Rosh Chodesh', date: '2026-12-08' },
  ]

  it('each day of it in the range, and only its own items', () => {
    expect(roshChodeshDates(items, '2026-12-07', '2026-12-14')).toEqual(['2026-12-09', '2026-12-10'])
  })

  it('nothing outside the range', () => {
    expect(roshChodeshDates(items, '2026-12-10', '2026-12-14')).toEqual(['2026-12-10'])
    expect(roshChodeshDates(items, '2026-12-11', '2027-01-07')).toEqual([])
  })
})

describe('fastDayDates (Dec 19)', () => {
  // Hebcal's items, as its mf=on answer has them.
  const items = [
    { category: 'holiday', subcat: 'fast', title: 'Asara B’Tevet', date: '2026-12-20' },
    { category: 'zmanim', subcat: 'fast', title: 'Fast begins', date: '2026-12-20T05:43:00-05:00' },
    { category: 'holiday', subcat: 'fast', title: 'Ta’anit Bechorot', date: '2027-04-21' },
    { category: 'holiday', subcat: 'major', title: 'Tish’a B’Av', date: '2027-08-12' },
    { category: 'holiday', subcat: 'fast', title: 'Tzom Tammuz', date: '2027-07-22' },
  ]
  it('names the minor fasts, not the firstborn’s, not Tisha B’Av, and only in the range', () => {
    expect(fastDayDates(items, '2026-12-19', '2027-12-31')).toEqual(['2026-12-20', '2027-07-22'])
    expect(fastDayDates(items, '2026-12-21', '2027-07-01')).toEqual([])
  })
})

describe('fastDayNames (Dec 21)', () => {
  it('names each fast as the guide writes it, for under its date in a shul’s list', () => {
    const items = [
      { category: 'holiday', subcat: 'fast', title: 'Asara B’Tevet', date: '2026-12-20' },
      { category: 'holiday', subcat: 'fast', title: 'Ta’anit Bechorot', date: '2027-04-21' },
      { category: 'holiday', subcat: 'fast', title: 'Tzom Gedaliah', date: '2027-10-04' },
      { category: 'holiday', subcat: 'fast', title: 'Ta’anit Esther', date: '2027-03-11' },
      { category: 'holiday', subcat: 'fast', title: 'Tzom Tammuz', date: '2027-07-22' },
      { category: 'holiday', subcat: 'fast', title: 'Some New Fast', date: '2027-08-01' },
    ]
    expect(fastDayNames(items, '2026-12-19', '2027-12-31')).toEqual({
      '2026-12-20': 'Asarah B’Teves',
      '2027-10-04': 'Tzom Gedaliah',
      '2027-03-11': 'Taanis Esther',
      '2027-07-22': '17 Tammuz',
      '2027-08-01': 'Fast day',
    })
  })
})
