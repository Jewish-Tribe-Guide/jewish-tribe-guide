import { describe, expect, it } from 'vitest'
import { bulletinCoversTo, documentDate, pdfWords } from './pdfWords'
import { tidyRegularReading } from './scheduleReader'

// A made-up bulletin, shaped as shuls write them.
const bulletin = 'Bais Example  Parshas Vayigash  9th day of Teves 5787, December 18 - 19 ’26\nShabbos Z’manim\nMinchah/Candle Lighting 4:27 pm\nShacharis 8:30 am\nTefilos Next Week\nShacharis:\nMonday & Thursday 6:45 am\nMinchah/Maariv\nSunday Only 4:15 pm'

describe('the day a bulletin was written for', () => {
  it('is the date in its heading, when that is before today and recent', () => {
    expect(documentDate(bulletin, '2026-12-23')).toBe('2026-12-18')
  })
  it('is nothing for this week’s bulletin, an old page, or a heading with no date', () => {
    expect(documentDate(bulletin, '2026-12-17')).toBeNull()
    expect(documentDate(bulletin, '2027-01-20')).toBeNull()
    expect(documentDate('Davening Schedule\nShacharis 8:30 am\nNext updated December 18', '2026-12-23')).toBe('2026-12-18')
    expect(documentDate(`Davening Schedule\n${'Shacharis 8:30 am\n'.repeat(40)}Printed December 18`, '2026-12-23')).toBeNull()
  })
  it('speaks to the Shabbos after the one it was written for, and no further', () => {
    expect(bulletinCoversTo('2026-12-18')).toBe('2026-12-26')
    expect(bulletinCoversTo('2026-12-19')).toBe('2026-12-26')
    expect(bulletinCoversTo('2026-12-17')).toBe('2026-12-26')
  })
})

describe('a PDF’s own words', () => {
  const days = { today: '2026-12-23', days: Array.from({ length: 11 }, (_, i) => ({ date: `2026-12-${String(20 + i).padStart(2, '0')}`, names: [] })) }
  const times = [
    { tefillah: 'maariv', date: '2026-12-27', time: '4:15 pm', quote: 'Sunday Only 4:15 pm' },
    { tefillah: 'mincha_maariv', date: '2026-12-25', time: '4:27 pm', quote: 'Lighting 4:27 pm' },
    { tefillah: 'shacharis', date: '2026-12-24', time: '6:45 am', quote: 'Monday and Thursday at 6:45' },
  ]
  let n = 0
  const id = () => `p${++n}`

  it('lets a line name its prayer, as a page’s line does', () => {
    const r = tidyRegularReading({ kind: 'week', times }, { pdf: 'x', words: bulletin }, days, id)
    // Named Mincha from its whole line, "Minchah/Candle Lighting 4:27 pm":
    // the quote is only a piece of it.
    expect(r.times.find((t) => t.date === '2026-12-25')?.tefillah).toBe('mincha')
  })

  it('still keeps a time whose quote the words don’t hold, as a PDF’s always was', () => {
    const r = tidyRegularReading({ kind: 'week', times }, { pdf: 'x', words: bulletin }, days, id)
    expect(r.times.some((t) => t.date === '2026-12-24')).toBe(true)
    // Without words, as before: the AI's name stands.
    expect(tidyRegularReading({ kind: 'week', times }, { pdf: 'x' }, days, id).times.find((t) => t.date === '2026-12-25')?.tefillah).toBe('mincha_maariv')
  })

  it('is null for what isn’t a PDF', async () => {
    expect(await pdfWords(Buffer.from('not a pdf').toString('base64'))).toBeNull()
  })
})

// A made-up month's grid in a PDF: its dates are bare numbers in boxes,
// so its words name no date. Given to the rule that drops a usual time
// written again as a dated one, they lost the grid's own dated Minchas
// (the exam, Dec 23). A PDF's words name a line's prayer, and no more.
describe('a month’s grid in a PDF', () => {
  const grid = 'December 2026\nSunday Monday Tuesday Wednesday Thursday Friday Saturday\nWeekday Shacharis Sun: 8:00 Mon, Thu: 6:30\nWeekday Mincha 5:25\n27\nMincha 5:25\n28\nMincha 5:25\n29\nMincha 5:25'
  const days = { today: '2026-12-23', days: Array.from({ length: 11 }, (_, i) => ({ date: `2026-12-${String(21 + i).padStart(2, '0')}`, names: [] })) }
  let n = 0
  it('keeps its dated times beside the usual one at the same hour', () => {
    const times = [
      { tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '5:25 pm', quote: 'Weekday Mincha 5:25' },
      { tefillah: 'mincha', date: '2026-12-28', time: '5:25 pm', quote: 'Mincha 5:25' },
      { tefillah: 'mincha', date: '2026-12-29', time: '5:25 pm', quote: 'Mincha 5:25' },
    ]
    const r = tidyRegularReading({ kind: 'week', times }, { pdf: 'x', words: grid }, days, () => `g${++n}`)
    expect(r.times.filter((t) => t.date).map((t) => t.date)).toEqual(['2026-12-28', '2026-12-29'])
  })
})
