import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { findWeekRows, joinWeeks, weekPictures } from './calendarRows'

/** A white page with black lines across it, each [y, from, to] in pixels,
 *  and lines down it, each [x, from, to]. */
function page(width: number, height: number, lines: [number, number, number][], down: [number, number, number][] = DAYS): Uint8Array {
  const px = new Uint8Array(width * height).fill(255)
  for (const [y, from, to] of lines) for (let t = 0; t < 3; t++) for (let x = from; x < to; x++) px[(y + t) * width + x] = 0
  for (const [x, from, to] of down) for (let t = 0; t < 3; t++) for (let y = from; y < to; y++) px[y * width + x + t] = 0
  return px
}

// Hillcrest's December, in miniature: a title, the grid's top line, a short
// row of weekday names, five week rows, and in each week the evening band's
// box, which spans Monday to Thursday only.
const W = 700
// Seven days a week: the grid's two sides and six lines between, from its
// top line to its bottom.
const DAYS: [number, number, number][] = [20, 114, 208, 302, 396, 490, 584, 677].map((x) => [x, 80, 683])
const grid = (y: number): [number, number, number] => [y, 20, 680]
const band = (y: number): [number, number, number] => [y, 120, 560]
const LINES = [grid(60), grid(80), grid(200), grid(320), grid(440), grid(560), grid(680), band(180), band(190), band(300), band(310), band(420), band(430)]

describe('findWeekRows', () => {
  it('cuts a month into its weeks along the lines that span the grid, not the band', () => {
    const found = findWeekRows(page(W, 720, LINES), W, 720)
    expect(found?.rows.map((r) => [r.top, r.bottom])).toEqual([
      [81, 201],
      [201, 321],
      [321, 441],
      [441, 561],
      [561, 681],
    ])
    // The title and the weekday names head every week.
    expect(found?.heading).toEqual({ top: 0, bottom: 81 })
  })

  it('a grid without a row of weekday names starts its weeks at its top line', () => {
    const found = findWeekRows(page(W, 720, [grid(80), grid(200), grid(320), grid(440)], DAYS.map(([x]) => [x, 80, 443])), W, 720)
    expect(found?.rows).toHaveLength(3)
    expect(found?.heading).toEqual({ top: 0, bottom: 81 })
  })

  it('a page with too few rows, or no grid, is not a month', () => {
    expect(findWeekRows(page(W, 720, [grid(80), grid(200), grid(320)]), W, 720)).toBeNull()
    expect(findWeekRows(page(W, 720, [band(100), band(300)]), W, 720)).toBeNull()
  })

  it('a table of times, ruled across but not down, is not a month', () => {
    // Shomrai Emunah's fall times: sections ruled the width of the page,
    // which cut apart lost the Shabbos mornings under the table.
    expect(findWeekRows(page(W, 720, LINES, []), W, 720)).toBeNull()
    // Two lines down it, a table's columns, aren't a week's days either.
    expect(findWeekRows(page(W, 720, LINES, [[20, 80, 683], [677, 80, 683]]), W, 720)).toBeNull()
  })
})

describe('weekPictures', () => {
  it('gives each week under the heading, as a picture', async () => {
    const png = await sharp(Buffer.from(page(W, 720, LINES)), { raw: { width: W, height: 720, channels: 1 } }).png().toBuffer()
    const weeks = await weekPictures(png)
    expect(weeks).toHaveLength(5)
    const meta = await sharp(weeks![0]).metadata()
    expect([meta.width, meta.height]).toEqual([W, 81 + 120])
  })
})

describe('joinWeeks', () => {
  const t = (date: string | undefined, time: string) => ({ date, time })
  it("takes each week's own dated times over the whole page's", () => {
    // Read whole, Hillcrest's Sunday the 27th had only its morning; its
    // week, read alone, gave the band's evening times too.
    const whole = { kind: 'week', times: [t('2026-12-27', '7:00 AM'), t('2026-12-28', '4:20 PM'), t(undefined, 'usual')] }
    const week = { kind: 'week', times: [t('2026-12-27', '7:00 AM'), t('2026-12-27', '4:25 PM'), t('2026-12-27', '9:45 PM'), t('2026-12-28', '4:20 PM')] }
    expect(joinWeeks(whole, [week]).times).toEqual([t(undefined, 'usual'), ...week.times])
  })

  it("keeps the whole page's times for a week whose read failed", () => {
    const whole = { times: [t('2026-12-20', '7:00 AM'), t('2026-12-27', '7:00 AM')] }
    const week = { times: [t('2026-12-20', '8:00 AM')] }
    expect(joinWeeks(whole, [week, null]).times).toEqual([t('2026-12-27', '7:00 AM'), t('2026-12-20', '8:00 AM')])
  })
})
