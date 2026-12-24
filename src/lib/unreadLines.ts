// Lines of a page that give a clock time beside a prayer's name, at a
// time nothing read from the page is at. The watch's readings are the
// AI's; this is code alone, reading the page's own text, so it can say
// "the page has a line we didn't read" whatever the AI did (the user,
// Dec 23, of what we miss when the information is there: "anything to do
// about those", and of building it: "in a reliable and responsible way").
//
// It files nothing and names no minyan. It only points a person at a
// line. And it is kept quiet on purpose: a line counts as read when any
// time the page gave is at the same clock, on whatever day, so what it
// does say is a time the reader gave nowhere.

import { parseTimeToMinutes } from './davening'

const CLOCK = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b\.?|\b(\d{1,2}):(\d{2})([ap])\b|\b(\d{1,2}):(\d{2})\b(?!\s*[ap]\.?\s*m)/gi
/** A prayer by name, or the words a shul uses for its services. */
const PRAYER = /\bshac?h[ae]ri[st]\b|\bhashk[ao]mah?\b|\bvasikin\b|\bvatikin\b|\bnetz\b|\bminch[ao]h?\b|\bminhah?\b|\bma['’]?ariv\b|\barvit\b|\barbit\b|\bkabb?al[ao][st]\b|\bmusaf\b|\bmussaf\b|\bminyan(?:im)?\b|\bdavening\b|\bservices?\b/i
/** What a line of times is about when it isn't a minyan to come to: a
 *  class or a meal, a zman, a part of a service, a line that only points
 *  at a minyan ("after the 7:30 Shacharit"), or small children's. */
const NOT_DAVENING =
  /\btots?\b|\btoddlers?\b|\bpre-?school|\bages?\b|\bteen lounge\b|\bclass(?:es)?\b|\bshiur(?:im)?\b|\blecture\b|\btalk\b|\bstudy\b|\blearning\b|\boneg\b|\bkiddush\b|\bseudah?\b|\bshalosh\b|\bmeeting\b|\boffice\b|\bhavdal|\bshema\b|\bsunset\b|\bsunrise\b|\bnightfall\b|\bshkia|\btzeis|\bchatzos|\bzman|\bgedol[ao]h?\b|\bketan[ao]h?\b|\bplag\b|\bearliest\b|\blatest\b|\btorah service\b|\bmusaf\b|\bmussaf\b|\bkaddish\b|\b(?:after|before|following|post-?)\s*(?:the\s+)?(?:\d|davening|shac?h|minch|ma['’]?ariv|services?|minyan)|\bno (?:later|earlier) than\b|\bends?\b|\bregister|\brsvp\b|\bcall\b|\bphone\b|\bfax\b|\bcopyright\b|©/i
/** Candle lighting on a line that names no prayer with it is a zman. */
const ONLY_CANDLES = /\bcandle[\s-]*lighting\b/i
const WITH_CANDLES = /\bminch|\bminha|\bkabb?al/i

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const A_DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?|\b(\d{4})-(\d{2})-(\d{2})\b/i

/** The date a line names, as the nearest such day to today. */
function dateOn(line: string, today: string): string | null {
  const m = A_DATE.exec(line)
  if (!m) return null
  if (m[4]) return `${m[4]}-${m[5]}-${m[6]}`
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1, day = Number(m[2])
  if (day < 1 || day > 31) return null
  const iso = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (m[3]) return iso(Number(m[3]))
  const y = Number(today.slice(0, 4)), now = Date.parse(`${today}T12:00:00Z`)
  return [y - 1, y, y + 1].map(iso).sort((a, b) => Math.abs(Date.parse(`${a}T12:00:00Z`) - now) - Math.abs(Date.parse(`${b}T12:00:00Z`) - now))[0]
}

const unmarked = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '')

/** The clock times a line writes, in minutes. A time with no am or pm
 *  ("4:25") is taken both ways: either may be what was read. */
export function clocksIn(line: string): number[][] {
  const out: number[][] = []
  const half = (h: string, min: string, ap: string) => parseTimeToMinutes(`${h}:${min} ${ap.toLowerCase()}m`)
  for (const m of line.matchAll(CLOCK)) {
    // "7:00 pm", "7pm", "7 p.m."; then a calendar's "7:00p".
    const at = m[3] ? half(m[1], m[2] ?? '00', m[3]) : m[6] ? half(m[4], m[5], m[6]) : NaN
    if (Number.isFinite(at)) out.push([at])
    else if (m[7]) {
      const h = Number(m[7]), min = Number(m[8])
      if (h >= 1 && h <= 12 && min < 60) out.push([(h % 12) * 60 + min, (h % 12) * 60 + min + 720])
      else if (h > 12 && h < 24 && min < 60) out.push([h * 60 + min])
    }
  }
  return out
}

const HEADS_A_DAY = /^(?:erev\s+)?(?:(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?|shabb?[ao][st]h?)\b\.?[^0-9]{0,40}?\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|^\d{4}-\d{2}-\d{2}\b/i

/** How far ahead a day under its heading is still the watch's to read. */
const DAYS_AHEAD = 10
/** A day's heading speaks for this many lines under it, no more. */
const DAYS_LINES = 20

/** The page's lines that name a prayer at a clock time no time read from
 *  the page is at. `readTimes` are the times read, as written ("7:00 AM",
 *  "6:15p"): the agreed reading's and any a single reading saw. A line
 *  under a date that has passed isn't unread: a calendar's last week, a
 *  page's "past schedules". */
export function unreadLines(text: string, readTimes: readonly string[], today: string, most = 6): string[] {
  const read = new Set(readTimes.flatMap((t) => clocksIn(t).flat()))
  const until = new Date(Date.parse(`${today}T12:00:00Z`) + DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10)
  const seen = new Set<string>()
  const out: string[] = []
  // The date the lines are under: a calendar's heading for a day.
  let under: string | null = null
  let since = 0
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim()
    const words = unmarked(line)
    const clocks = clocksIn(words)
    const named = dateOn(words, today)
    // Only a line that begins with its day heads a day ("Friday, December
    // 25, 2026:", "Shabbat, December 18-19, 2026 / 9 Tevet 5787"), and
    // only for the lines just under it: an event's "Chanukah party,
    // December 5" heads nothing.
    if (named && !clocks.length && line.length <= 70 && HEADS_A_DAY.test(words)) {
      under = named
      since = 0
    } else if (++since > DAYS_LINES) under = null
    if (line.length < 8 || line.length > 160) continue
    const on = named ?? under
    // A day that has passed, or one under a heading further off than the
    // watch reads: neither is the watch's to have read.
    if (on && (on < today || (under && !named && on > until))) continue
    if (!PRAYER.test(words) || NOT_DAVENING.test(words)) continue
    if (ONLY_CANDLES.test(words) && !WITH_CANDLES.test(words)) continue
    // One time on the line, and nothing read at it. A line of several
    // times is a table's row or a paragraph: which time is whose isn't
    // code's to say. A time the reader gave only in words ("10 min before
    // sunset") says nothing of a clock, so it covers no line.
    if (clocks.length !== 1 || clocks[0].some((c) => read.has(c))) continue
    const key = words.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(line)
    if (out.length >= most) break
  }
  return out
}
