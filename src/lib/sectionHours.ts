// ── A section's weekly hours, from the page's own lines (Dec 22) ────────────
// Weekly hours used to be read once by the any-field reader
// (messageReader.ts), which wrote the days and the times itself. Two
// readings of one page differed, and a rule given in words didn't hold:
// B'nai Sephardim's "Weekdays 5:30 am – 10:00 am" beside "Friday: 6:00 am
// until 1 hour before Shabbat" came back Monday to Friday; told that a day
// with a line of its own never takes its neighbours' hours, the next
// reading took Friday off Bess Israel's "Monday – Friday mornings". The
// user, Dec 22: "Is it better to not use old?"
//
// So this is the notes reader's design (sectionNotes.ts) for hours. The
// page is cut into numbered lines and the AI only says which lines give
// which section's hours, with the times it sees there. Code does the rest:
// - the times must be on that line, or the line isn't kept;
// - the days are the ones the line names ("Monday – Friday", "Sun, Tue"),
//   read by code, whatever the AI said;
// - "Weekdays" and "Daily" are every such day except one the section gives
//   a line of its own, whether or not that line has hours a week can hold
//   (Friday until an hour before Shabbos): a day's hours are its own line's;
// - times a line gives by appointment are not hours (Dec 23): the line
//   still counts as its days' own, and the notes reader carries it;
// - several readings are asked and a line most of them gave is kept.

import { DAYS, type FieldRead } from './fieldChanges'
import type { DayKey } from './hours'
import { DEFAULT_READER_MODEL } from './readQuestion'
import { pageLines } from './sectionNotes'

/** How many readings are asked, and joined. */
export const HOURS_READINGS = 3

export type HoursAsk = { /** The hours field's key. */ key: string; label: string }

const DAY_WORDS: readonly (readonly [DayKey, string])[] = [
  ['sun', 'sun(?:days?)?'],
  ['mon', 'mon(?:days?)?'],
  ['tue', 'tue(?:s|sdays?)?'],
  ['wed', 'wed(?:s|nesdays?)?'],
  ['thu', 'thu(?:r|rs|rsdays?)?'],
  ['fri', 'fri(?:days?)?'],
  ['sat', 'sat(?:urdays?)?|shabbos|shabbat|shabbes'],
]
const ANY_DAY = new RegExp(`\\b(?:${DAY_WORDS.map(([, w]) => w).join('|')})\\b\\.?`, 'g')
const dayOf = (word: string): DayKey => DAY_WORDS.find(([, w]) => new RegExp(`^(?:${w})\\.?$`).test(word))![0]

const even = (s: string) => s.toLowerCase().replace(/[‘’`]/g, "'").replace(/[–—−]/g, '-').replace(/\s+/g, ' ')

/** The days a line names, and whether it says "weekdays" or "daily".
 *  "Before Shabbos" and "until Shabbat" name a time, not a day; "Erev
 *  Shabbos" is Friday. */
export function daysOn(line: string): { days: DayKey[]; every: 'weekdays' | 'all' | null } {
  const s = even(line)
    .replace(/\b(?:before|until|till|til|after|to) (?:shabbos|shabbat|shabbes)\b/g, ' ')
    .replace(/\berev (?:shabbos|shabbat|shabbes)\b/g, 'friday')
    .replace(/\bmotzei (?:shabbos|shabbat|shabbes)\b/g, 'saturday')
  const found = [...s.matchAll(ANY_DAY)].map((m) => ({ day: dayOf(m[0]), at: m.index!, end: m.index! + m[0].length }))
  const days = new Set<DayKey>()
  for (let i = 0; i < found.length; i++) {
    const next = found[i + 1]
    // "Monday - Friday", "Sun through Thu": every day from one to the other.
    if (next && /^\s*(?:nights?|evenings?|mornings?)?\s*(?:-|to|through|thru)\s*$/.test(s.slice(found[i].end, next.at))) {
      for (let d = DAYS.indexOf(found[i].day); ; d = (d + 1) % 7) {
        days.add(DAYS[d])
        if (DAYS[d] === next.day) break
      }
      i++
    } else days.add(found[i].day)
  }
  const every = /\bweek ?days?\b/.test(s) ? 'weekdays' : /\b(?:daily|every ?day|each day|7 days|seven days|nightly|every (?:night|evening|morning)|each (?:night|evening|morning))\b/.test(s) ? 'all' : null
  return { days: DAYS.filter((d) => days.has(d)), every }
}

type Token = { at: number; end: number; mins: number[] }

/** Every time of day on a line, where it is and what it could mean as
 *  minutes: "5:30 am", "5am", "10" beside a dash, "noon". A time with no am
 *  or pm could be either. Not a count ("48 hours", "30 minutes"), a price
 *  or part of a phone. `s` is the line evened out. */
function clockTokens(s: string): Token[] {
  const out: Token[] = []
  for (const m of s.matchAll(/\b(noon|midnight)\b/g)) out.push({ at: m.index!, end: m.index! + m[0].length, mins: [m[1] === 'noon' ? 720 : 0] })
  for (const m of s.matchAll(/(?<![\d$./])(\d{1,2})(?::(\d{2}))?(?![\d:/])\s*(a\.?m\b\.?|p\.?m\b\.?)?/g)) {
    const h = Number(m[1])
    const min = Number(m[2] ?? 0)
    if (min > 59 || h > 23) continue
    const at = m.index!
    const end = at + m[0].trimEnd().length
    const after = s.slice(at + m[0].length)
    if (/^\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?|months?|years?)\b/.test(after)) continue
    if (m[3]) {
      if (h >= 1 && h <= 12) out.push({ at, end, mins: [(h % 12) * 60 + min + (m[3].startsWith('p') ? 720 : 0)] })
      continue
    }
    // No am or pm: a time only when written as one ("5:30"), or a bare
    // number beside the dash of a range ("5-10am").
    if (m[2] === undefined && !/^\s*(?:-|to\b)/.test(after) && !/(?:-|\bto)\s*$/.test(s.slice(0, at))) continue
    out.push({ at, end, mins: h > 12 ? [h * 60 + min] : [(h % 12) * 60 + min, (h % 12) * 60 + min + 720] })
  }
  return out.sort((x, y) => x.at - y.at)
}

/** Every time of day a line could be giving, as minutes. */
export function clockTimesOn(line: string): Set<number> {
  return new Set(clockTokens(even(line)).flatMap((t) => t.mins))
}

/** The days a line gives for one range of times, or for "closed". A line
 *  may give several ("Mon & Wed: 2–7 // Tue & Thu: 4–7 // Fri: Closed //
 *  Sun: 9–4", AJU's): each range's days are the ones named just before it,
 *  since the range before; else just after it; else the line's. */
export function daysFor(line: string, what: { open: number; close: number } | 'closed'): { days: DayKey[]; every: 'weekdays' | 'all' | null } {
  const s = even(line)
  const tokens = clockTokens(s)
  const stops = [...tokens.map((t) => ({ at: t.at, end: t.end })), ...[...s.matchAll(/\bclosed\b/g)].map((m) => ({ at: m.index!, end: m.index! + m[0].length }))].sort((x, y) => x.at - y.at)
  let from: number
  let to: number
  if (what === 'closed') {
    const c = stops.find((p) => s.slice(p.at, p.end) === 'closed')
    if (!c) return daysOn(line)
    from = c.at
    to = c.end
  } else {
    const o = tokens.find((t) => t.mins.includes(what.open) && tokens.some((c) => c.at > t.at && c.mins.includes(what.close)))
    const c = o && tokens.find((t) => t.at > o.at && t.mins.includes(what.close))
    if (!o || !c) return daysOn(line)
    from = o.at
    to = c.end
  }
  const before = s.slice(Math.max(0, ...stops.filter((p) => p.end <= from).map((p) => p.end)), from)
  const said = daysOn(before)
  if (said.days.length || said.every) return said
  const after = s.slice(to, Math.min(s.length, ...stops.filter((p) => p.at >= to).map((p) => p.at)))
  const then = daysOn(after)
  return then.days.length || then.every ? then : daysOn(line)
}

/** Whether a line gives a range of times as times to book in, not times the
 *  door is open: "by appointment Monday through Friday from 9 to 3pm"
 *  (Natick's keilim). The user, Dec 23: "Note only". As hours they would
 *  read "Open now" and pass that filter; the notes reader quotes the line,
 *  times and all. Only the range's own sentence counts: Scarsdale's "by
 *  appointment only for Men and Women. Please call - Friday hours from
 *  10-2pm" keeps its Friday, and "an appointment outside our regular hours
 *  (Monday-Friday, 9:00am-2:00pm)" is AJU's regular hours. */
export function byAppointment(line: string, range: { open: number; close: number }): boolean {
  return /\bby (?:appointment|appt)\b|\bappointments? only\b/.test(sentenceOf(line, range) ?? '')
}

/** The sentence of `line` a range of hours is in, or null. */
function sentenceOf(line: string, range: { open: number; close: number }): string | null {
  const s = even(line)
  const tokens = clockTokens(s)
  const o = tokens.find((t) => t.mins.includes(range.open) && tokens.some((c) => c.at > t.at && c.mins.includes(range.close)))
  if (!o) return null
  const ends = [...s.matchAll(/(?<!\b[ap]\.m)[.!?]\s/g)].map((m) => m.index! + 1)
  const from = Math.max(0, ...ends.filter((e) => e <= o.at))
  const to = Math.min(s.length, ...ends.filter((e) => e > o.at))
  return s.slice(from, to)
}

/** Hours its own sentence gives for a season ("from 3-6 pm in the summer,
 *  and 1:30 – 4 p.m. in the winter") aren't the week's hours: the table
 *  can't say which season it is, and both came back as Friday's, one
 *  over the other (Dec 23, the third set-aside batch). They are the
 *  section's note. */
export function forASeason(line: string, range: { open: number; close: number }): boolean {
  return /\b(?:summer|winter)\b/.test(sentenceOf(line, range) ?? '')
}

const minutes = (hhmm: unknown): number | null => {
  const m = typeof hhmm === 'string' ? hhmm.trim().match(/^(\d{1,2}):(\d{2})$/) : null
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  return Number(m[1]) * 60 + Number(m[2])
}
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function sectionHoursPrompt(sections: readonly HoursAsk[]): string {
  return `You are shown a place's own web page as numbered lines, and the sections of the place (${sections.map((s) => s.label).join(', ')}).
For each section, give every line that says when that section is open on some day or days of an ordinary week. One entry for each line and each range of times on it:
{"line": the line's number, "days": the days as a list of sun, mon, tue, wed, thu, fri, sat, "open": "HH:MM", "close": "HH:MM"} with 24-hour times, as that line states them.
- A line that names a day but whose opening or closing is not a clock time (sunset, candle lighting, nightfall, "an hour before Shabbos", "by appointment", "call") still gets an entry, with "open": null and "close": null: it says that day is not the other days' hours.
- A line that says the section is closed on a day: "closed": true, with null times.
- When the days are named on another line (a heading or a table's first column), give the line with the times as "line" and the days that heading names.
- Only hours for an ordinary week. Nothing for one date, a holiday, a fast day, or a season that is over.
- Only this place. Hours for a mikvah at this place's address or in its building are this place's, whatever the page calls it; hours for a place at another address are not.
- When the page says the place does not have a section (women only, no keilim), give nothing for that section. Hours the page gives with no section named belong to the section they are about; when the place has one section, to it.
- Davening and class times are not opening hours.
Answer as JSON: {"<section key>": [entries]}, with every section key, and [] for a section the page gives no hours for.`
}

type Entry = { line: number; open: number | null; close: number | null; closed: boolean; days: DayKey[] }

/** One reading's entries for a section, kept to what the page bears out:
 *  a line that exists, and times that are on it. */
function entriesOf(raw: unknown, lines: readonly string[]): Entry[] {
  if (!Array.isArray(raw)) return []
  const out: Entry[] = []
  for (const e of raw as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue
    const n = Number(e.line)
    if (!Number.isInteger(n) || n < 1 || n > lines.length) continue
    const line = lines[n - 1]
    const days = Array.isArray(e.days) ? DAYS.filter((d) => (e.days as unknown[]).includes(d)) : []
    const closed = e.closed === true && /\bclosed\b/i.test(line)
    const open = minutes(e.open)
    const close = minutes(e.close)
    const on = clockTimesOn(line)
    const timed = !closed && open !== null && close !== null && on.has(open) && on.has(close) && !byAppointment(line, { open, close }) && !forASeason(line, { open, close })
    out.push({ line: n, open: timed ? open : null, close: timed ? close : null, closed, days })
  }
  return out
}

const most = (n: number, of: number) => n * 2 > of

/** Each section's weekly hours, from the readings: the lines most of them
 *  gave, each with the days its own words name. Null when no reading came
 *  back as one. */
export function buildHours(readings: readonly unknown[], sections: readonly HoursAsk[], lines: readonly string[]): FieldRead[] | null {
  const came = readings.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
  if (!came.length) return null
  const out: FieldRead[] = []
  for (const section of sections) {
    const each = came.map((r) => entriesOf(r[section.key], lines))
    // A line the section gives a day on, with hours a week can hold or not.
    const claimed = [...new Set(each.flatMap((es) => es.map((e) => e.line)))].filter((n) => most(each.filter((es) => es.some((e) => e.line === n)).length, came.length))
    const ownDays = (but: number) => new Set(claimed.filter((n) => n !== but).flatMap((n) => daysOn(lines[n - 1]).days))
    const kinds = new Map<string, { e: Entry; by: Entry[] }>()
    each.forEach((es) => {
      const seen = new Set<string>()
      for (const e of es) {
        if (!e.closed && e.open === null) continue
        const k = `${e.line}|${e.closed ? 'closed' : `${e.open}-${e.close}`}`
        if (seen.has(k)) continue
        seen.add(k)
        const kind = kinds.get(k) ?? { e, by: [] }
        kind.by.push(e)
        kinds.set(k, kind)
      }
    })
    const byHours = new Map<string, { open: number | null; close: number | null; closed: boolean; days: Set<DayKey> }>()
    for (const { e, by } of kinds.values()) {
      if (!most(by.length, came.length)) continue
      const said = daysFor(lines[e.line - 1], e.closed ? 'closed' : { open: e.open!, close: e.close! })
      let days: DayKey[]
      if (said.days.length) days = said.days
      else if (said.every) {
        const own = ownDays(e.line)
        days = (said.every === 'all' ? DAYS : DAYS.filter((d) => d !== 'sun' && d !== 'sat')).filter((d) => !own.has(d))
      } else {
        // The line names no day (a heading above does): the days most of
        // the readings that gave the line agree on, day for day.
        days = DAYS.filter((d) => most(by.filter((b) => b.days.includes(d)).length, by.length))
      }
      if (!days.length) continue
      const k = e.closed ? 'closed' : `${e.open}-${e.close}`
      const group = byHours.get(k) ?? { open: e.open, close: e.close, closed: e.closed, days: new Set<DayKey>() }
      for (const d of days) group.days.add(d)
      byHours.set(k, group)
    }
    for (const g of [...byHours.values()].sort((a, b) => DAYS.findIndex((d) => a.days.has(d)) - DAYS.findIndex((d) => b.days.has(d)))) {
      out.push({ key: section.key, hours: { days: DAYS.filter((d) => g.days.has(d)), open: g.open === null ? null : hhmm(g.open), close: g.close === null ? null : hhmm(g.close), closed: g.closed, when: 'every_week' } })
    }
  }
  return out
}

/** Reads a page for each section's weekly hours. Null when the reading
 *  failed: the caller reads the page the old way. */
export async function readSectionHours(
  name: string,
  sections: readonly HoursAsk[],
  text: string,
  { apiKey, address, model = DEFAULT_READER_MODEL, fetchImpl = fetch, readings = HOURS_READINGS }: { apiKey: string; address?: string | null; model?: string; fetchImpl?: typeof fetch; readings?: number },
): Promise<FieldRead[] | null> {
  const lines = pageLines(text)
  if (!sections.length || !lines.length) return []
  const ask = async (): Promise<unknown> => {
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: sectionHoursPrompt(sections) },
          { role: 'user', content: [`Place: ${name}${address ? `, ${address}` : ''}`, `Sections: ${sections.map((s) => `"${s.key}" (${s.label})`).join(', ')}`, '', ...lines.map((l, i) => `${i + 1}. ${l}`)].join('\n') },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    try {
      return JSON.parse(body.choices?.[0]?.message?.content ?? 'null')
    } catch {
      return null
    }
  }
  const got = await Promise.all(Array.from({ length: readings }, () => ask().catch(() => null)))
  return buildHours(got, sections, lines)
}
