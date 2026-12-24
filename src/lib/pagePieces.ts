import sharp from 'sharp'
import { parseTimeToMinutes } from './davening'
import type { Strip } from './calendarRows'

// ── A crowded page, read a piece at a time (Dec 22) ─────────────────────────
// Beth Midrash Harav B'nai Jacob posts half a year on one sheet: a row for
// each Shabbos under ten columns of Hebrew headings, and at the foot four
// small boxes, one of them its usual weekday Shacharis. Read whole, as the
// PDF or as its picture, the reader gave the Shabbos rows in part (no
// Maariv after Shabbos one way, no 2:00 Mincha the other) and never the
// weekday box. Shown a fifth of the sheet at a time under the sheet's own
// headings, it gave every line of both.
//
// So a page that gives dated times and isn't a month's grid (calendarRows.ts
// cuts those by their weeks) is cut across into bands at its blank lines,
// never through a row, each read under the page's top strip (its title and
// column headings), and the readings joined.

/** How dark a pixel must be to count as ink (0 black, 255 white). */
const INK = 128
/** A row of the picture with fewer dark pixels than this is blank. */
const BLANK_BELOW = 2
/** A blank run at least this share of the height is somewhere to cut. */
const MIN_GAP = 0.0025
/** The top strip ends about this far down, at the nearest blank run
 *  between its limits. B'nai Jacob's headings end at 0.088. */
const HEAD = { about: 0.09, from: 0.05, to: 0.14 }
/** A band is about this share of the height. */
const BAND = 0.2
/** A cut moves this far, at most, to land on a blank run. */
const SNAP = 0.03
/** A page not this much taller than wide is read whole: it isn't crowded
 *  top to bottom. */
const MIN_TALL = 1.2

/** Where to cut: the top strip, and the bands under it. Null when the page
 *  has nothing to cut into (fewer than two bands). `inked`: for each row of
 *  the picture, whether it has ink. */
export function pieceBounds(inked: readonly boolean[]): { head: Strip; bands: Strip[] } | null {
  const height = inked.length
  // The middle of each blank run tall enough to cut in.
  const gaps: number[] = []
  let start = -1
  for (let y = 0; y <= height; y++) {
    const blank = y < height && !inked[y]
    if (blank && start < 0) start = y
    if (!blank && start >= 0) {
      if (y - start >= height * MIN_GAP) gaps.push(Math.round((start + y) / 2))
      start = -1
    }
  }
  const nearest = (y: number, within: number, from = 0, to = height) => {
    const ok = gaps.filter((g) => g >= from && g <= to && Math.abs(g - y) <= within)
    return ok.length ? ok.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a)) : Math.round(y)
  }
  const last = inked.lastIndexOf(true) + 1
  if (last <= 0) return null
  const headEnd = nearest(height * HEAD.about, height, height * HEAD.from, height * HEAD.to)
  const rest = last - headEnd
  const n = Math.ceil(rest / (height * BAND))
  if (n < 2) return null
  const cuts = [headEnd]
  for (let k = 1; k < n; k++) cuts.push(nearest(headEnd + (rest * k) / n, height * SNAP))
  cuts.push(last)
  const bands = cuts.slice(0, -1).map((top, i) => ({ top, bottom: cuts[i + 1] })).filter((b) => b.bottom - b.top > 4)
  return bands.length >= 2 ? { head: { top: 0, bottom: headEnd }, bands } : null
}

/** The page as pictures to read one at a time: each band under the top
 *  strip. Null when it isn't tall and crowded enough to cut. */
export async function pagePieces(png: Buffer): Promise<Buffer[] | null> {
  const { data, info } = await sharp(png).flatten({ background: '#ffffff' }).greyscale().raw().toBuffer({ resolveWithObject: true })
  if (info.height < info.width * MIN_TALL) return null
  const inked: boolean[] = []
  for (let y = 0; y < info.height; y++) {
    let dark = 0
    for (let x = 0; x < info.width && dark < BLANK_BELOW; x++) if (data[y * info.width + x] < INK) dark++
    inked.push(dark >= BLANK_BELOW)
  }
  const cut = pieceBounds(inked)
  if (!cut) return null
  const strip = (s: Strip) => sharp(png).extract({ left: 0, top: s.top, width: info.width, height: s.bottom - s.top }).toBuffer()
  const head = await strip(cut.head)
  return Promise.all(
    cut.bands.map(async (b) =>
      sharp({ create: { width: info.width, height: cut.head.bottom + (b.bottom - b.top), channels: 3, background: '#ffffff' } })
        .composite([{ input: head, top: 0, left: 0 }, { input: await strip(b), top: cut.head.bottom, left: 0 }])
        .png()
        .toBuffer(),
    ),
  )
}

type Time = { date?: string | null; days: readonly string[]; tefillah: string; time: string; occasion?: string | null }

/** A minyan by its first tefillah: one piece calls Friday's 4:25 "Mincha"
 *  and another "Mincha & Kabbalas Shabbos", and it is one minyan. */
const first = (tefillah: string) => tefillah.split('_')[0]
const sameTime = (t: Time) => `${t.date ?? [...t.days].sort().join(',')}|${first(t.tefillah)}|${Number.isFinite(parseTimeToMinutes(t.time)) ? parseTimeToMinutes(t.time) : t.time.trim().toLowerCase()}`

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const WEEKDAYS = new Set(DAY_KEYS)
/** Two times this close, for one minyan, may be one time and a misread. */
const NEAR_MINUTES = 15
/** A sheet's candle lighting and the calendar's differ by a minute or two. */
const CANDLES_WITHIN = 3
/** How many readings of one piece are asked. */
export const PIECE_READINGS = 5

/** A piece's times as most of its readings give them. One reading of a
 *  band of B'nai Jacob's sheet gave "Shacharis Fri Jan 1 4:30 AM", the
 *  4:30 Mincha under the wrong heading; the others didn't. A time is kept
 *  when two readings give it: the same date or weekdays, the same minyan,
 *  the same time. The other days it is said for (Rosh Chodesh, fast days)
 *  are those two readings give. A usual time is never kept as dates: a
 *  reading that writes "Monday & Thursday 6:20" out on this week's Monday
 *  and Thursday says the usual time, and those dates are dropped. Null
 *  when fewer than two readings came back: one alone isn't taken on its
 *  word. */
export function agreedTimes<T extends Time>(readings: readonly (readonly T[] | null)[]): T[] | null {
  const good = readings.filter((r): r is readonly T[] => !!r)
  if (good.length < 2) return null
  const minutes = (t: Time) => (Number.isFinite(parseTimeToMinutes(t.time)) ? parseTimeToMinutes(t.time) : t.time.trim().toLowerCase())
  const weekdays = (t: Time) => t.days.filter((d) => WEEKDAYS.has(d))
  const key = (t: Time) => `${t.date ?? weekdays(t).sort().join(',')}|${first(t.tefillah)}|${minutes(t)}`
  // A usual time written out on a date: the same minyan at the same time,
  // on a date that falls on one of its weekdays, with no occasion named.
  const writtenOut = (dated: Time, usual: Time) =>
    !!dated.date && !dated.occasion && !usual.date && first(dated.tefillah) === first(usual.tefillah) && minutes(dated) === minutes(usual) && usual.days.includes(DAY_KEYS[new Date(`${dated.date}T12:00:00Z`).getUTCDay()])
  const given = new Map<string, T[]>()
  for (const r of good) {
    const mine = new Set<string>()
    for (const t of r) {
      const k = key(t)
      if (mine.has(k)) continue
      mine.add(k)
      given.set(k, [...(given.get(k) ?? []), t])
    }
  }
  const usual: T[] = []
  const dated: T[] = []
  for (const same of given.values()) {
    // Under the fuller of the names its readings gave it ("Mincha" and
    // "Mincha & Kabbalas Shabbos" for one Friday minyan).
    const t = same.reduce((a, b) => (b.tefillah.length > a.tefillah.length ? b : a))
    if (t.date) {
      if (same.length >= 2) dated.push(t)
      continue
    }
    // A reading that wrote this usual time out on the week's dates says
    // it too: the foot of B'nai Jacob's sheet came back as "Monday &
    // Thursday 6:20" from one reading and as Mon Dec 28 and Thu Dec 31 at
    // 6:20 from two, Friday Jan 1 among them, where the sheet has 8:00.
    const says = good.filter((r) => r.some((x) => (!x.date && key(x) === key(t)) || writtenOut(x, t))).length
    if (says < 2) continue
    const other = (d: string) => !WEEKDAYS.has(d) && same.filter((x) => x.days.includes(d)).length >= Math.min(2, same.length)
    usual.push({ ...t, days: [...new Set(same.flatMap((x) => x.days))].filter((d) => WEEKDAYS.has(d) || other(d)) })
  }
  // The usual time stands; its dates written out are not a week's schedule.
  const kept = [...usual, ...dated.filter((d) => !usual.some((u) => writtenOut(d, u)))]
  // Two times for one minyan a few minutes apart, one of them from fewer
  // than most readings: the lesser is a neighbouring number misread.
  // Friday's candle lighting, 4:22, came back as a second Mincha beside
  // the sheet's 4:25 from two readings of five.
  const votes = (t: T) => given.get(key(t))?.length ?? 0
  const most = Math.floor(good.length / 2) + 1
  const when = (t: T) => t.date ?? weekdays(t).sort().join(',')
  return kept.filter((t) => {
    const mine = parseTimeToMinutes(t.time)
    if (!Number.isFinite(mine) || votes(t) >= most) return true
    return !kept.some((o) => o !== t && when(o) === when(t) && first(o.tefillah) === first(t.tefillah) && votes(o) > votes(t) && Math.abs(parseTimeToMinutes(o.time) - mine) <= NEAR_MINUTES)
  })
}

/** The day key a usual time carries for an occasion the page names. */
const OCCASION_DAY: [RegExp, string][] = [
  [/rosh\s*chodesh|ראש\s*חודש|ר["״]ח/i, 'rosh_chodesh'],
  [/\bfast\b|taanis|taanit|tzom|צום|תענית/i, 'fast_day'],
  [/legal holiday|federal holiday|thanksgiving|new year/i, 'holiday'],
]

/** A dated time that only says again what a usual time already says for
 *  its occasion: the foot of B'nai Jacob's sheet gives "Rosh Chodesh,
 *  Chanukah & fast days 6:20 & 7:30" and, in another box, the dates Rosh
 *  Chodesh falls on, and the reader wrote the first out on each of the
 *  second, a Shabbos among them, when a weekday's time doesn't hold. The
 *  usual time with its day (the calendar knows when Rosh Chodesh is) is
 *  the one kept. */
export function withoutRestatedOccasions<T extends Time>(times: readonly T[]): T[] {
  const usual = times.filter((t) => !t.date)
  return times.filter((t) => {
    if (!t.date || !t.occasion) return true
    const day = OCCASION_DAY.find(([says]) => says.test(t.occasion!))?.[1]
    if (!day) return true
    return !usual.some((u) => u.days.includes(day) && u.tefillah === t.tefillah && parseTimeToMinutes(u.time) === parseTimeToMinutes(t.time))
  })
}

/** A page's reading, its pieces read one at a time: every time a piece
 *  gave, once, then any the whole page gave that no piece did (a reading
 *  drops times, it seldom makes them up: calendarRows.ts). What kind of
 *  page it is stays the whole page's reading. With no piece read, the
 *  whole page's. */
export function joinPieces<R extends { times: readonly Time[] }>(whole: R, pieces: readonly (R | null)[]): R {
  const read = pieces.filter((p): p is R => !!p)
  if (!read.length) return whole
  // One minyan read twice is kept once, under the fuller of its names.
  const kept = new Map<string, Time>()
  for (const t of [...read.flatMap((p) => p.times), ...whole.times]) {
    const k = sameTime(t)
    const was = kept.get(k)
    if (!was || t.tefillah.length > was.tefillah.length) kept.set(k, t)
  }
  return { ...whole, times: withoutRestatedOccasions([...kept.values()]) as R['times'] }
}

/** A date's candle lighting, in minutes from midnight, when it has one. */
export type CandleLighting = (date: string) => number | undefined

/** A minyan at candle lighting beside the same minyan a few minutes on is
 *  the sheet's candle-lighting column read as a time to daven: B'nai
 *  Jacob's 4:22 beside its Friday Mincha at 4:25, from most readings of
 *  one run (Dec 22). The date's own candle lighting is known, so that one
 *  is dropped. A minyan at candle lighting with no other beside it stays:
 *  some shuls do daven then. */
export function withoutCandleLighting<T extends Time>(times: readonly T[], candleLighting: CandleLighting): T[] {
  return times.filter((t) => {
    if (!t.date) return true
    const lit = candleLighting(t.date)
    const at = parseTimeToMinutes(t.time)
    if (lit === undefined || !Number.isFinite(at) || Math.abs(at - lit) > CANDLES_WITHIN) return true
    return !times.some((o) => o !== t && o.date === t.date && first(o.tefillah) === first(t.tefillah) && parseTimeToMinutes(o.time) > at && parseTimeToMinutes(o.time) - at <= NEAR_MINUTES)
  })
}
