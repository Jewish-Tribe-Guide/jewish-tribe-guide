import sharp from 'sharp'

// ── A calendar, a week at a time (Dec 20) ───────────────────────────────────
// A month calendar sent whole to the reader as a PDF dropped the evening
// band that runs across a row of dates ("Mincha – Ma'ariv 4:20PM ✡ Late
// Ma'ariv 9:45PM") from the Sunday it starts under: Young Israel of
// Hillcrest's Dec 27 came back without its 4:25 Mincha/Maariv and 9:45 Maariv
// in 10 reads of 10. The same calendar cut into its week rows, each read on
// its own under the month's heading, gave it in 4 of 5. So a calendar is drawn
// as a picture and cut along the lines that run the whole width of its grid.
//
// A row line is told from the band's box by its length: the band's box spans
// the weekdays (two thirds of the width, Hillcrest's 0.63–0.75), a row line
// the whole grid (0.93).
//
// Only a week with a band is read again (Dec 20, the user: cut only where
// reading whole fails): a calendar without one is read whole, as before, and
// a week read on its own can drop things too. A band is a line inside the
// week, unbroken, longer than two and a half days: Hillcrest's run three
// days or more (0.39–0.65 of the width), its text never past 0.27, and the
// box Friday and Shabbos share (two days, 0.27) isn't one.

/** A strip of the picture, top to bottom, in pixels. */
export type Strip = { top: number; bottom: number }
/** A week's row, and whether a band runs across its days. */
export type WeekRow = Strip & { band: boolean }

/** How dark a pixel must be to count as ink (0 black, 255 white). */
const INK = 128
/** A line darker over this share of the width is the grid's, when the
 *  darkest line is at least this. */
const GRID_LINE = 0.6
/** A line within this share of the darkest line's length is a grid line. */
const SAME_LENGTH = 0.9
/** Fewer week rows than this isn't a month calendar. */
const MIN_ROWS = 3
/** A line down a row this share of its height divides two days: the band
 *  across the weekdays breaks the lines it crosses. */
const DAY_LINE = 0.6
/** A week's lines down it: its two sides and five between its days, at
 *  least, less one where two days share a box (Hillcrest's last Friday and
 *  Shabbos, given to the shul office's details). */
const MIN_DAY_LINES = 6
/** A band's line is longer than this many of the seven days. */
const BAND_DAYS = 2.5
/** A row's own lines, top and bottom, are this far from its edges at most. */
const EDGE = 8

/**
 * The calendar's heading (its title and its row of weekday names) and its
 * week rows, from a greyscale picture's pixels (one byte a pixel, row by
 * row). Null when it isn't a grid of weeks.
 */
export function findWeekRows(pixels: Uint8Array, width: number, height: number): { heading: Strip; rows: WeekRow[] } | null {
  const share: number[] = []
  for (let y = 0; y < height; y++) {
    let ink = 0
    for (let x = 0; x < width; x++) if (pixels[y * width + x] < INK) ink++
    share.push(ink / width)
  }
  const longest = Math.max(...share)
  if (longest < GRID_LINE) return null
  // A line a few pixels thick is one line, at its middle.
  const lines: number[] = []
  for (let y = 0; y < height; y++) {
    if (share[y] < longest * SAME_LENGTH) continue
    let end = y
    while (end + 1 < height && share[end + 1] >= longest * SAME_LENGTH) end++
    lines.push(Math.round((y + end) / 2))
    y = end
  }
  if (lines.length < 2) return null
  const gaps = lines.slice(1).map((y, i) => ({ top: lines[i], bottom: y }))
  const tallest = Math.max(...gaps.map((g) => g.bottom - g.top))
  // A double line's sliver isn't a row.
  const strips = gaps.filter((g) => g.bottom - g.top > tallest * 0.1)
  if (!strips.length) return null
  // The row of weekday names, when there is one: a short strip first.
  const heights = strips.map((s) => s.bottom - s.top).sort((a, b) => a - b)
  const middle = heights[Math.floor(heights.length / 2)]
  const named = strips[0].bottom - strips[0].top < middle * 0.4
  const rows = named ? strips.slice(1) : strips
  if (rows.length < MIN_ROWS) return null
  // And a week is days side by side, with lines between them down the row.
  // A table of times has lines across it too (Shomrai Emunah's fall times,
  // cut into its sections, lost its Shabbos mornings), but none down it.
  const dayLines = (row: Strip) => {
    const top = row.top + 4
    const bottom = row.bottom - 4
    let runs = 0
    let inRun = false
    for (let x = 0; x < width; x++) {
      let ink = 0
      for (let y = top; y < bottom; y++) if (pixels[y * width + x] < INK) ink++
      const down = ink >= (bottom - top) * DAY_LINE
      if (down && !inRun) runs++
      inRun = down
    }
    return runs
  }
  const weeks = rows.filter((r) => dayLines(r) >= MIN_DAY_LINES).length
  if (weeks < Math.max(MIN_ROWS, rows.length / 2)) return null
  const band = (row: Strip) => {
    for (let y = row.top + EDGE; y < row.bottom - EDGE; y++) {
      let run = 0
      for (let x = 0; x < width; x++) {
        run = pixels[y * width + x] < INK ? run + 1 : 0
        if (run > width * longest * (BAND_DAYS / 7)) return true
      }
    }
    return false
  }
  return { heading: { top: 0, bottom: rows[0].top }, rows: rows.map((r) => ({ ...r, band: band(r) })) }
}

/** The picture of each week with a band: the calendar's heading over that
 *  week's row. Null when the picture isn't a grid of weeks, or no week has
 *  a band. */
export async function weekPictures(png: Buffer): Promise<Buffer[] | null> {
  const { data, info } = await sharp(png).flatten({ background: '#ffffff' }).greyscale().raw().toBuffer({ resolveWithObject: true })
  const found = findWeekRows(new Uint8Array(data), info.width, info.height)
  if (!found) return null
  const { heading } = found
  const banded = found.rows.filter((r) => r.band)
  if (!banded.length) return null
  const top = await sharp(png).flatten({ background: '#ffffff' }).extract({ left: 0, top: heading.top, width: info.width, height: heading.bottom - heading.top }).png().toBuffer()
  return Promise.all(
    banded.map(async (row) => {
      const h = row.bottom - row.top
      const week = await sharp(png).flatten({ background: '#ffffff' }).extract({ left: 0, top: row.top, width: info.width, height: h }).png().toBuffer()
      const tall = heading.bottom - heading.top
      return sharp({ create: { width: info.width, height: tall + h, channels: 3, background: '#ffffff' } })
        .composite([
          { input: top, top: 0, left: 0 },
          { input: week, top: tall, left: 0 },
        ])
        .png()
        .toBuffer()
    }),
  )
}

/** A PDF's first page as a picture, 2400 pixels wide: the size the week
 *  rows were read at. Null when it can't be drawn. */
export async function drawPdfPage(pdf: Buffer): Promise<Buffer | null> {
  try {
    const { renderPageAsImage } = await import('unpdf')
    const png = await renderPageAsImage(new Uint8Array(pdf), 1, { canvasImport: () => import('@napi-rs/canvas'), width: 2400 })
    return Buffer.from(png)
  } catch {
    return null
  }
}

/** A calendar's reading, its weeks read one at a time: the whole page's
 *  reading, with the dated times each week's picture gave in place of its
 *  own. A week whose read failed keeps the whole page's times for its dates,
 *  and so does a date its week gave fewer times for: a reading drops times,
 *  it seldom makes them up (Hillcrest, Dec 20: one read of a week lost four
 *  days' Shacharis the whole page had). */
export function joinWeeks<R extends { times: readonly { date?: string | null }[]; cancelled?: readonly unknown[] }>(whole: R, weeks: readonly (R | null)[]): R {
  const read = weeks.filter((w): w is R => !!w)
  const count = (times: readonly { date?: string | null }[]) => {
    const n = new Map<string, number>()
    for (const t of times) if (t.date) n.set(t.date, (n.get(t.date) ?? 0) + 1)
    return n
  }
  const before = count(whole.times)
  const after = count(read.flatMap((w) => w.times))
  const fromWeek = (date: string) => (after.get(date) ?? 0) >= (before.get(date) ?? 0) && after.has(date)
  const times = [...whole.times.filter((t) => !t.date || !fromWeek(t.date)), ...read.flatMap((w) => w.times.filter((t) => !!t.date && fromWeek(t.date)))]
  const cancelled = [...(whole.cancelled ?? []), ...read.flatMap((w) => w.cancelled ?? [])]
  return { ...whole, times, ...(cancelled.length ? { cancelled } : {}) } as R
}
