import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { agreedTimes, joinPieces, pagePieces, pieceBounds, withoutCandleLighting, withoutRestatedOccasions } from './pagePieces'

/** A page's rows of ink: `rows` of [from, to) inked, the rest blank. */
const inked = (height: number, rows: [number, number][]) => Array.from({ length: height }, (_, y) => rows.some(([a, b]) => y >= a && y < b))

describe('pieceBounds', () => {
  // A sheet 1000 tall: a title and headings to 85, then a row every 40
  // (30 of ink, 10 blank), to 965.
  const rows: [number, number][] = [[10, 85], ...Array.from({ length: 22 }, (_, i) => [95 + i * 40, 125 + i * 40] as [number, number])]
  const sheet = inked(1000, rows)

  it('ends the top strip at the blank line under the headings, and cuts the rest into bands at blank lines, never through a row', () => {
    const cut = pieceBounds(sheet)!
    expect(cut.head).toEqual({ top: 0, bottom: 90 })
    expect(cut.bands.length).toBe(5)
    expect(cut.bands[0].top).toBe(90)
    expect(cut.bands.at(-1)!.bottom).toBe(965)
    for (const b of cut.bands.slice(0, -1)) expect(sheet[b.bottom]).toBe(false)
    // Each band starts where the one before ended: nothing is left out.
    cut.bands.slice(1).forEach((b, i) => expect(b.top).toBe(cut.bands[i].bottom))
  })

  it('has nothing to cut on a short page or an empty one', () => {
    expect(pieceBounds(inked(1000, [[10, 85], [95, 200]]))).toBeNull()
    expect(pieceBounds(inked(1000, []))).toBeNull()
  })
})

describe('pagePieces', () => {
  const page = async (width: number, height: number, bars: [number, number][]) =>
    sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
      .composite(bars.map(([top, bottom]) => ({ input: { create: { width: width - 40, height: bottom - top, channels: 3 as const, background: '#000000' } }, top, left: 20 })))
      .png()
      .toBuffer()

  it('gives each band as a picture under the page’s top strip', async () => {
    const bars: [number, number][] = [[10, 85], ...Array.from({ length: 22 }, (_, i) => [95 + i * 40, 125 + i * 40] as [number, number])]
    const pieces = (await pagePieces(await page(600, 1000, bars)))!
    expect(pieces).toHaveLength(5)
    const first = await sharp(pieces[0]).metadata()
    expect(first.width).toBe(600)
    // The top strip (90) and the first band.
    expect(first.height).toBeGreaterThan(90 + 100)
    expect(first.height).toBeLessThan(90 + 260)
  })

  it('leaves a page that isn’t tall to be read whole', async () => {
    expect(await pagePieces(await page(1000, 800, [[10, 60], [100, 700]]))).toBeNull()
  })
})

const t = (when: string | string[], tefillah: string, time: string, occasion?: string) => (Array.isArray(when) ? { days: when, tefillah, time, ...(occasion ? { occasion } : {}) } : { date: when, days: [], tefillah, time, ...(occasion ? { occasion } : {}) })

describe('joinPieces', () => {
  // B'nai Jacob's sheet, Dec 22: the PDF whole gave Shabbos without Maariv;
  // a band of rows gave all five; the foot gave the weekday Shacharis.
  const whole = { kind: 'schedule', times: [t('2026-12-25', 'mincha_kabbalas_shabbos', '4:25pm'), t('2026-12-26', 'shacharis', '9:00am'), t('2026-12-26', 'mincha', '2:00pm'), t('2026-12-26', 'mincha', '4:10pm')] }
  const rows = { kind: 'schedule', times: [t('2026-12-25', 'mincha', '4:25 PM'), t('2026-12-26', 'shacharis', '9:00am'), t('2026-12-26', 'mincha', '2:00pm'), t('2026-12-26', 'mincha', '4:10pm'), t('2026-12-26', 'maariv', '5:23pm')] }
  const foot = { kind: 'page', times: [t(['sun'], 'shacharis', '8:00 AM'), t(['mon', 'thu', 'rosh_chodesh', 'fast_day'], 'shacharis', '6:20 AM'), t(['tue', 'wed', 'fri'], 'shacharis', '6:30 AM')] }

  it('has every time a piece gave, once, and stays the kind of page the whole reading said', () => {
    const joined = joinPieces(whole, [rows, null, foot])
    expect(joined.kind).toBe('schedule')
    expect(joined.times).toHaveLength(8)
    // Friday's 4:25 came as "Mincha" from a piece and "Mincha & Kabbalas
    // Shabbos" from the whole page: one minyan, under the fuller name.
    expect(joined.times.filter((x) => 'date' in x && x.date === '2026-12-25').map((x) => x.tefillah)).toEqual(['mincha_kabbalas_shabbos'])
    expect(joined.times.filter((x) => 'date' in x && x.date === '2026-12-26').map((x) => `${x.tefillah} ${x.time}`)).toEqual(['shacharis 9:00am', 'mincha 2:00pm', 'mincha 4:10pm', 'maariv 5:23pm'])
    expect(joined.times.filter((x) => !('date' in x)).map((x) => x.days.join(','))).toEqual(['sun', 'mon,thu,rosh_chodesh,fast_day', 'tue,wed,fri'])
  })

  it('keeps a time only the whole page gave, and the whole page’s reading when no piece was read', () => {
    const more = { kind: 'schedule', times: [...whole.times, t('2026-12-27', 'shacharis', '8:00am')] }
    expect(joinPieces(more, [rows]).times.some((x) => 'date' in x && x.date === '2026-12-27')).toBe(true)
    expect(joinPieces(whole, [null, null])).toBe(whole)
  })
})

describe('agreedTimes', () => {
  it('keeps a time two readings give and drops one only one does (the 4:30 Mincha read as Shacharis)', () => {
    const a = [t('2027-01-01', 'shacharis', '8:00am'), t('2027-01-01', 'mincha', '4:30pm'), t('2027-01-01', 'shacharis', '4:30am')]
    const b = [t('2027-01-01', 'shacharis', '8:00 AM'), t('2027-01-01', 'mincha_kabbalas_shabbos', '4:30pm')]
    const c = [t('2027-01-01', 'shacharis', '8:00am'), t('2027-01-02', 'maariv', '5:28pm')]
    expect(agreedTimes([a, b, c])!.map((x) => `${'date' in x ? x.date : ''} ${x.tefillah} ${x.time}`)).toEqual(['2027-01-01 shacharis 8:00am', '2027-01-01 mincha_kabbalas_shabbos 4:30pm'])
  })

  it('gives a usual time the other days two readings say it is for, not one reading’s Yom Tov', () => {
    const a = [t(['mon', 'thu', 'rosh_chodesh', 'fast_day'], 'shacharis', '6:20 AM')]
    const b = [t(['mon', 'thu', 'rosh_chodesh', 'yom_tov', 'fast_day'], 'shacharis', '6:20 AM')]
    const c = [t(['mon', 'thu'], 'shacharis', '6:20 AM')]
    expect(agreedTimes([a, b, c])!.map((x) => x.days)).toEqual([['mon', 'thu', 'rosh_chodesh', 'fast_day']])
  })

  it('keeps a usual time as usual when other readings wrote it out on the week’s dates, and drops those dates', () => {
    const usual = [t(['mon', 'thu'], 'shacharis', '6:20 AM'), t(['tue', 'wed', 'fri'], 'shacharis', '6:30 AM'), t('2027-01-01', 'shacharis', '8:00am')]
    const out = [t('2026-12-28', 'shacharis', '6:20am'), t('2026-12-31', 'shacharis', '6:20am'), t('2026-12-29', 'shacharis', '6:30am'), t('2027-01-01', 'shacharis', '6:30am'), t('2027-01-01', 'shacharis', '8:00am')]
    const got = agreedTimes([usual, out, out])!.map((x) => ('date' in x ? `${x.date} ${x.time}` : `${x.days.join(',')} ${x.time}`))
    // Friday Jan 1 keeps only the sheet's own 8:00, not the usual 6:30.
    expect(got).toEqual(['mon,thu 6:20 AM', 'tue,wed,fri 6:30 AM', '2027-01-01 8:00am'])
  })

  it('keeps a dated time that names its occasion, and one on a day the usual time isn’t for', () => {
    const a = [t(['mon', 'thu'], 'shacharis', '6:20 AM'), t('2026-12-28', 'shacharis', '6:20am', 'Asarah B’Teves'), t('2026-12-26', 'shacharis', '9:00am')]
    expect(agreedTimes([a, a])!).toHaveLength(3)
  })

  it('drops a time a few minutes from a better-attested one for the same minyan (candle lighting read as Mincha)', () => {
    const right = [t('2026-12-25', 'mincha', '4:25pm'), t('2026-12-26', 'mincha', '2:00pm'), t('2026-12-26', 'mincha', '4:10pm')]
    const wrong = [...right, t('2026-12-25', 'mincha', '4:22pm')]
    const got = agreedTimes([right, right, right, wrong, wrong])!.map((x) => `${'date' in x ? x.date : ''} ${x.time}`)
    expect(got).toEqual(['2026-12-25 4:25pm', '2026-12-26 2:00pm', '2026-12-26 4:10pm'])
    // Two real minyanim close together, each from most readings, both stay.
    const two = [t(['sun'], 'mincha', '1:30pm'), t(['sun'], 'mincha', '1:45pm')]
    expect(agreedTimes([two, two, two])!).toHaveLength(2)
  })

  it('doesn’t take one reading on its word', () => {
    expect(agreedTimes([[t(['sun'], 'shacharis', '8:00am')], null, null])).toBeNull()
  })
})

describe('withoutRestatedOccasions', () => {
  it('drops a Rosh Chodesh date that only repeats the usual Rosh Chodesh time, a Shabbos among them', () => {
    const times = [
      t(['mon', 'thu', 'rosh_chodesh', 'fast_day'], 'shacharis', '6:20 AM'),
      t('2027-01-09', 'shacharis', '6:20 AM', 'Rosh Chodesh'), // a Shabbos
      t('2027-02-08', 'shacharis', '6:20am', 'Rosh Chodesh'),
      t('2027-03-22', 'mincha', '6:55pm', 'Taanis Esther'),
      t('2027-03-23', 'shacharis', '7:30am', 'Purim'),
    ]
    expect(withoutRestatedOccasions(times).map((x) => ('date' in x ? x.date : 'usual'))).toEqual(['usual', '2027-03-22', '2027-03-23'])
  })

  it('keeps a dated time when no usual time speaks for its occasion', () => {
    const times = [t(['mon', 'thu'], 'shacharis', '6:20 AM'), t('2027-02-08', 'shacharis', '6:20am', 'Rosh Chodesh')]
    expect(withoutRestatedOccasions(times)).toHaveLength(2)
  })
})

describe('withoutCandleLighting', () => {
  // Dec 25, 2026: candle lighting 4:21 by the calendar, 4:22 on the sheet.
  const lit = (date: string) => (date === '2026-12-25' ? 16 * 60 + 21 : undefined)

  it('drops a minyan at candle lighting when the same minyan is a few minutes later', () => {
    const times = [t('2026-12-25', 'mincha_kabbalas_shabbos', '4:22pm'), t('2026-12-25', 'mincha', '4:25pm'), t('2026-12-26', 'mincha', '4:10pm')]
    expect(withoutCandleLighting(times, lit).map((x) => `${'date' in x ? x.date : ''} ${x.time}`)).toEqual(['2026-12-25 4:25pm', '2026-12-26 4:10pm'])
  })

  it('keeps a minyan held at candle lighting when it is the only one, and any time on a day with no candle lighting', () => {
    expect(withoutCandleLighting([t('2026-12-25', 'mincha', '4:22pm')], lit)).toHaveLength(1)
    expect(withoutCandleLighting([t('2026-12-26', 'mincha', '4:22pm'), t('2026-12-26', 'mincha', '4:25pm')], lit)).toHaveLength(2)
  })
})

