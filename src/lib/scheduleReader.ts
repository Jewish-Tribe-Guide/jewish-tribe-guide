import { formatAnchorRule, isUsualDayKey, type MinyanDayKey, NOT_EVERY_WEEK, parseTimeToMinutes, SOME_WEEKS_MARK, RELATIVE_ELIGIBLE, HOLIDAY_TEFILLOS, sameMinyan, TEFILLAH_LABELS, TEFILLAH_ORDER, type Tefillah, type ZmanAnchor } from './davening'
import { datesBetween, type DayZmanim, type ReadRegularTime, type RegularReading } from './scheduleUpdate'
import { DEFAULT_READER_MODEL } from './readQuestion'
import { noteAiRead, type ModelUsage } from './aiReadLog'
import { isGroupLink, linkFromMessage } from './minyanLinks'
import { isJoinLink } from './calendarFeed'
import { dateText, type ScheduleDay, type ScheduleMinyan, type SpecialSchedule } from './schedules'
import type { Festival } from './festivals'
import type { ReadingMemo } from './readingMemo'
import { fridayIsShabbos } from './shulTimes'

// ── Reading a shul's Yom Tov schedule from what it sent (step 4) ────────────
// The user's idea, agreed Oct 1: whoever has the shul's message (WhatsApp,
// email) or a photo of its flyer pastes or adds it, and the AI reads it into
// the guide's times, for that person to check before it goes to an admin.
//
// The AI reads; it never supplies a time. Each time it returns has to come
// with the words it read it from, and from pasted text, words that aren't
// in the text drop the time. Anything it can't tell ("Hakafos after Maariv
// 7:30": Maariv at 7:30, or Hakafos?) it flags rather than guesses, and the
// person settles it. A day the message doesn't mention is left out, so it
// shows "not posted", never a guess.

export type ReadTime = ScheduleMinyan & {
  /** The message's own words it was read from. */
  quote: string
  /** Whether those words were found in the pasted text. False for a photo
   *  or PDF, which the AI read itself. */
  checked: boolean
  /** Why to look twice, when the AI wasn't sure. */
  unsure?: string
}

export type ScheduleReading = {
  schedule: SpecialSchedule
  times: ReadTime[]
  /** Anything the AI noticed the message leaves out ("No Mincha on
   *  Shabbos"), said plainly. */
  missing: string | null
}

/** What's read: words, a photo, a PDF, or a calendar's pictures (a month
 *  posted as pictures on a shul's page, listingPageRun.ts), read together. */
/** A PDF's `words` are what code checks the AI's answers against
 *  (pdfWords.ts); the AI is still sent the file. */
export type ScheduleSource = { text: string } | { image: string; mime: string } | { pdf: string; words?: string | null } | { images: { mime: string; b64: string }[] }

const MAX_TEXT = 8_000
/** Room for a rule in words: "Approximately 15 minutes before candle
 *  lighting." is 48 characters, and cut at 40 it was no rule at all;
 *  West Hempstead's "Approximately 15 minutes before the earliest sunset
 *  of the week" is 66 (Dec 20). */
const MAX_TIME = 80

/** The user's message: the intro, then what was sent. */
function messageContent(intro: string, source: ScheduleSource): unknown {
  if ('text' in source) return `${intro}\n\n${source.text.slice(0, MAX_TEXT)}`
  const picture = (mime: string, b64: string) => ({ type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } })
  if ('image' in source) return [{ type: 'text', text: intro }, picture(source.mime, source.image)]
  if ('images' in source) return [{ type: 'text', text: intro }, ...source.images.map((i) => picture(i.mime, i.b64))]
  return [
    { type: 'text', text: intro },
    { type: 'file', file: { filename: 'schedule.pdf', file_data: `data:application/pdf;base64,${source.pdf}` } },
  ]
}

/** The festival's days, as the AI is told them: each date with its name, so
 *  "Shemini Atzeres" in a message is a date, and "Yom Tov" a known set. */
function daysList(f: Festival): string {
  const erev = eveOf(f)
  return `${erev} (${dateText(erev, { weekday: true })}): Erev ${f.festival}\n` + f.days.map((d) => `${d.date} (${dateText(d.date, { weekday: true })}): ${d.name}${d.yomTov ? ', Yom Tov' : d.cholHamoed ? ', Chol HaMoed' : ''}`).join('\n')
}

/** The day before the festival's first: its evening is the festival's
 *  first night (Kol Nidre, Erev Rosh Hashanah), which a shul's holiday
 *  schedule gives and the festival's own days leave out (holiday trial,
 *  Dec 21: BZBI's Kol Nidre was dropped). */
export function eveOf(f: Festival): string {
  return new Date(Date.parse(`${f.from}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
}

const TEFILLOS = TEFILLAH_ORDER.map((t) => `${t} (${TEFILLAH_LABELS[t]})`).join(', ')
/** A shul's week has no holiday services (Dec 21): Kol Nidre on a week's
 *  page is the holiday's, read with its schedule. */
const WEEK_TEFILLAH_ORDER = TEFILLAH_ORDER.filter((t) => !HOLIDAY_TEFILLOS.includes(t))
const WEEK_TEFILLOS = WEEK_TEFILLAH_ORDER.map((t) => `${t} (${TEFILLAH_LABELS[t]})`).join(', ')

export function scheduleMessages(source: ScheduleSource, f: Festival, shulName: string): unknown[] {
  const system = `You read a synagogue's schedule for a Jewish holiday and list its prayer times exactly as given.

The holiday: ${f.name}. Its days:
${daysList(f)}

Rules:
- One entry per prayer time. "tefillah" is one of: ${TEFILLOS}. A combined "Mincha/Maariv" is mincha_maariv. Kol Nidre is kol_nidre (Kol Nidre), not maariv; Neilah is neilah; Selichos (Slichot) is selichos; shofar blowing is shofar; a Megillah reading (Esther, or Eicha on Tisha B'Av) is megillah. Mussaf on Yom Tov or Rosh Hashanah is mussaf; shabbos_mussaf only on a Shabbos that isn't Yom Tov. Candle lighting, Havdalah and "Yom Tov ends" are not prayers: leave them out (the site shows them from the calendar). A prayer held at candle lighting ("Candle Lighting/Mincha") is that prayer. A service named for no prayer ("Service", "Morning Services", "Family Service") is the day's prayer at that hour: shacharis in the morning, mincha in the afternoon, maariv at night, with what tells it apart in "notes" ("Family Service", "Kahaner Auditorium"). Never a note that only says it's a service ("Morning Services", "Evening Services"): leave "notes" out. Yizkor, Tashlich and Hakafos with a time of their own are their own entry, tefillah "other", with the name as the schedule writes it in "notes" ("Yizkor", "Children's Hakafos"): an "other" always has its name. A kiddush, a meal, a reception, a class, Daf Yomi, learning, saying Tehillim, a concert or any other program is not a prayer: leave it out, and never put it in another time's "notes".
- "on" lists the days it's held, as dates from the list above (YYYY-MM-DD). Use "yom_tov" only when the schedule says the time is for every Yom Tov day of the holiday, and "chol_hamoed" only when it's for every Chol HaMoed day. When the schedule names particular days ("Yom Tov (Sat 9/26, Sun 9/27)", "first days"), list exactly those dates, never "yom_tov".
- Dates are calendar days, midnight to midnight, not Jewish days that start at nightfall. A time on the night before a day ("Fri night", "erev", "eve of", "Leil") goes on the date it falls on, the earlier one: Mincha or Maariv the night Shemini Atzeres begins, when that night is Fri Oct 2, is on Fri Oct 2.
- "time" exactly as written, with am/pm when you can tell it ("9:00am", "6:30pm", "10 min before sunset"). Never work a time out or move it. Only the time: "approximately 10:30am" or "~6:50pm" gives "10:30am" or "6:50pm", and is unsure.
- "quote": a few words copied exactly from the schedule where you read this time.
- "unsure": when you can't tell what a time is for or which day it's on, say why in a few words. A time after "after", "following" or "approx." is unsure: "Hakafos after Maariv 7:30" could be Maariv at 7:30 or Hakafos at 7:30. Minutes from sunset ("15 min after sunset") are exact, not unsure. Otherwise leave it out.
- Only times the schedule gives. Never add one it doesn't. If it names no times for a day, leave that day out.
- "missing": one short sentence on what it leaves out that a shul usually has (e.g. "No Mincha times for Shabbos."), or null.

Answer in JSON only: {"times": [{"tefillah": "...", "on": ["..."], "time": "...", "notes": "...", "quote": "...", "unsure": "..."}], "missing": "..."}`
  const intro = `The shul: ${shulName}. Its schedule:`
  const content = messageContent(intro, source)
  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ]
}

// Shkiah however it's spelled: shkia, shkiah, shkiya, shkiyah, shekiah,
// sh'kia.
const SUNSET = "(?:sunset|sundown|sh(?:e|')?kiy?ah?)"

/** A rule as written, without a hedge in front or a full stop after:
 *  "around 15 minutes before sunset", "~30 min before sundown" (Mekor
 *  Habracha's page, Oct 19), "Approximately 15 minutes before shkiah."
 *  (Sons of Israel's, Oct 21: as written, it was a "change" from the
 *  listing's own 15 min before Sunset). Shuls round; a time within two
 *  minutes is the rule anyway (scheduleUpdate.ts). */
function unhedged(time: string): string {
  return time
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    // A footnote mark: "candlelighting*" (St. Louis, Dec 19).
    .replace(/[.,;!*†]+$/, '')
    // A whole word only: "ca" isn't the start of "candle lighting" (Dec 19).
    .replace(/^(?:~|(?:approx(?:imately)?|around|about|ca|circa)\b\.?)\s*/, '')
}

/** "15 min before" the zman, "10 minutes after", "within 10 minutes
 *  after" (no later than, which is the rule): signed minutes, or null.
 *  "Within 10 minutes of" isn't read: it doesn't say before or after, and
 *  code doesn't pick one. */
function minutesFrom(t: string, zman: string): number | null {
  // "1 hour before sunset" (San Diego), "1 hr & 15 minutes before
  // Shabbat ends" (West Hartford, Dec 19), "an hour and a half".
  const hrs = '(\\d|an|one) ?(?:hours?|hrs?\\.?)(?: ?(?:&|and) ?(\\d{1,2}|a half) ?(?:min(?:ute)?s?\\.?|m)?)?'
  const mins = '(\\d{1,3}) ?(?:min(?:ute)?s?\\.?|m)'
  const m = t.match(new RegExp(`^(?:within )?(?:${hrs}|${mins}) (before|prior to|after|past|following) (?:the )?${zman}$`))
  if (!m) return null
  const hours = m[1] === undefined ? 0 : /^\d$/.test(m[1]) ? Number(m[1]) : 1
  const extra = m[2] === undefined ? 0 : m[2] === 'a half' ? 30 : Number(m[2])
  const total = m[3] !== undefined ? Number(m[3]) : hours * 60 + extra
  return total * (m[4] === 'before' || m[4] === 'prior to' ? -1 : 1)
}

/** "10 min before sunset", "15 minutes after shkia", "at sunset", "sunset":
 *  minutes from sunset (negative before), or null for anything else. */
export function readSunsetTime(time: string): number | null {
  const t = unhedged(time)
  return minutesFrom(t, SUNSET) ?? (new RegExp(`^(?:at )?${SUNSET}$`).test(t) ? 0 : null)
}

/** A time as the guide keeps it: a clock time as written, or a time from
 *  sunset as a rule worked out each day. Anything else (candle lighting, a
 *  time "after Maariv") is kept as written, and the editor says it can't
 *  be shown until it's given as one or the other (SchedulesInput). Candle
 *  lighting isn't turned into sunset: the guide only has the coming
 *  Shabbos's. */
function asGuideTime(tefillah: Tefillah, time: string): Pick<ReadTime, 'time' | 'anchor' | 'offsetMinutes'> {
  const bare = bareClock(tefillah, time)
  if (bare) return { time: bare }
  if (Number.isFinite(parseTimeToMinutes(time))) return { time }
  const fromSunset = RELATIVE_ELIGIBLE.includes(tefillah) ? readSunsetTime(time) : null
  return fromSunset === null ? { time } : { time: formatAnchorRule('sunset', fromSunset), anchor: 'sunset', offsetMinutes: fromSunset }
}

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9':]+/g, ' ')
    .trim()

/**
 * What the AI said, kept to what holds up: a known tefillah, days that are
 * the festival's own (or its Yom Tov / Chol HaMoed days), a time, and the
 * schedule's own words for it; from pasted text, words that are in the
 * text. Everything else is dropped. Named and dated as the festival is.
 */
export function tidyScheduleReading(raw: unknown, f: Festival, source: ScheduleSource, newId: () => string): ScheduleReading {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const erev = eveOf(f)
  const dates = new Set([erev, ...f.days.map((d) => d.date)])
  const hasYomTov = f.days.some((d) => d.yomTov)
  const hasChm = f.days.some((d) => d.cholHamoed)
  const text = 'text' in source ? ` ${plain(source.text)} ` : null
  const times: ReadTime[] = []
  for (const t of Array.isArray(body.times) ? body.times.slice(0, 60) : []) {
    if (!t || typeof t !== 'object') continue
    const x = t as Record<string, unknown>
    const tefillah = TEFILLAH_ORDER.find((o) => o === x.tefillah) as Tefillah | undefined
    const time = typeof x.time === 'string' ? x.time.trim().slice(0, MAX_TIME) : ''
    const quote = typeof x.quote === 'string' ? x.quote.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
    const on = (Array.isArray(x.on) ? x.on : []).filter(
      (d): d is ScheduleDay => (d === 'yom_tov' && hasYomTov) || (d === 'chol_hamoed' && hasChm) || (typeof d === 'string' && dates.has(d)),
    )
    if (!tefillah || !time || !quote || on.length === 0) continue
    if (text !== null && !text.includes(` ${plain(quote)} `)) continue
    // An "other" always has its name (Dec 21): the AI's, or else the
    // page's own words around the time ("11:00am Yizkor"). With none, it
    // would show as "Other 7:00pm", which tells no one anything.
    const given = noteOf(x.notes, 120)
    const notes = tefillah === 'other' ? given ?? nameInQuote(quote) ?? undefined : given && !saysNothing(given) ? given : undefined
    if (tefillah === 'other' && (!notes || onlyAZman(`${notes} ${quote}`))) continue
    const unsure = typeof x.unsure === 'string' && x.unsure.trim() ? x.unsure.trim().slice(0, 200) : undefined
    times.push({ id: newId(), tefillah, on: [...new Set(on)], ...asGuideTime(tefillah, time), ...(notes ? { notes } : {}), quote, checked: text !== null, ...(unsure ? { unsure } : {}) })
  }
  const missing = typeof body.missing === 'string' && body.missing.trim() ? body.missing.trim().slice(0, 300) : null
  return {
    schedule: {
      id: newId(),
      name: f.name,
      from: times.some((t) => t.on.includes(erev)) ? erev : f.from,
      to: f.to,
      mode: 'replace',
      minyanim: times.map(({ id, tefillah, on, time, anchor, offsetMinutes, notes }) => ({
        id,
        tefillah,
        on,
        time,
        ...(anchor ? { anchor, offsetMinutes } : {}),
        ...(notes ? { notes } : {}),
      })),
    },
    times,
    missing,
  }
}

/** Candle lighting, Havdalah or a Yom Tov's end, and no prayer with it:
 *  the Shtiebel's "After 7:31pm: Candle lighting" came through as an
 *  "other" prayer time (holiday trial, Dec 21). The site shows them from
 *  the calendar. */
const ZMAN_ONLY = /\b(?:candle[ -]?lighting|light candles|havdal(?:ah|a)|(?:yom tov|shabb(?:at|os)|holiday|chag|fast) ends)\b/i
const PRAYER = /\b(?:shacharit|shacharis|mincha|minchah|maariv|ma'ariv|arvit|kabbal(?:at|as|os)|service|services|davening|tefill(?:ah|a|os|ot))\b/i
function onlyAZman(words: string): boolean {
  return ZMAN_ONLY.test(words) && !PRAYER.test(words)
}

/** Notes that only say it's a service ("Morning Services", "Evening
 *  Services", "Shacharis"): Chabad of the Main Line's every time carried
 *  one (holiday trial, Dec 21). The prayer's own name already says it. */
const SERVICE_WORD = /\b(?:the|and|of|morning|afternoon|evening|night|nightly|daily|weekday|holiday|yom tov|services?|davening|prayers?|minyan(?:im)?|tefill(?:ah|a|os|ot)|shacharit|shacharis|mincha|minchah|maariv|ma['’]ariv|arvit|mussaf|musaf)\b/gi
function saysNothing(notes: string): boolean {
  return notes.replace(SERVICE_WORD, ' ').replace(/[\s,;:&/·.–—-]+/g, '') === ''
}

export async function readSchedule(
  source: ScheduleSource,
  f: Festival,
  shulName: string,
  { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch, newId = () => crypto.randomUUID() }: { apiKey: string; model?: string; fetchImpl?: typeof fetch; newId?: () => string },
): Promise<ScheduleReading & { model: string }> {
  const raw = await callReader(scheduleMessages(source, f, shulName), { apiKey, model, fetchImpl })
  return { ...tidyScheduleReading(raw, f, source, newId), model }
}

// ── Reading a shul's regular times (agreed Oct 1) ───────────────────────────
// "Update their times" on a shul's card: a whole new schedule ("Winter
// Schedule, starting Sunday, November 1"), or one Shabbos's times ("Shabbos
// Bereishis: Mincha 6:12…"). Read the same way as a Yom Tov's: the AI lists
// what the message says, each with its words, and drops nothing into it.
// What changes is worked out by plain code (scheduleUpdate.ts).

const ZMAN_WORDS: [ZmanAnchor, string][] = [
  ['candle_lighting', '(?:candle[ -]?lighting|licht ?bentsh(?:en|ing)|lighting)'],
  // "Shabbat ends", "the end of Shabbos" (San Diego, West Hartford, Dec 19):
  // the time the guide gives as Havdalah.
  ['havdalah', '(?:havdal(?:ah|a)|shab+(?:o|a)[st]h? ends|(?:the )?end of shab+(?:o|a)[st]h?)'],
]

/** "At candle lighting", "10 min after candle lighting", "havdalah", and
 *  the sunset forms readSunsetTime knows: the zman and its minutes, or
 *  null. */
export function readZmanTime(time: string): { anchor: ZmanAnchor; offsetMinutes: number } | null {
  const sunset = readSunsetTime(time)
  if (sunset !== null) return { anchor: 'sunset', offsetMinutes: sunset }
  const t = unhedged(time)
  for (const [anchor, words] of ZMAN_WORDS) {
    const offset = minutesFrom(t, words)
    if (offset !== null) return { anchor, offsetMinutes: offset }
    if (new RegExp(`^(?:at )?${words}$`).test(t)) return { anchor, offsetMinutes: 0 }
  }
  return null
}

const EVENING: Tefillah[] = ['kabbalas_shabbos', 'kabbalas_shabbos_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv', 'mincha', 'maariv', 'mincha_maariv']
/** A bare clock time is the evening for these: no shul says Kol Nidre or
 *  Neilah at 6:30 in the morning. A Megillah is read at night and in the
 *  morning, so its bare time is left as written, like an "other". */
const PM_BARE: Tefillah[] = [...EVENING, 'kol_nidre', 'neilah']
const EITHER_BARE: Tefillah[] = ['other', 'megillah']

/** What a time with no am or pm is kept as when nothing says which. */
const HALF_NOT_SAID = 'am or pm not said'

/** A clock time with no am or pm ("4:15"), as its tefillah means it: Mincha's
 *  is the afternoon, Shacharis's the morning. Where the tefillah doesn't say
 *  (one the reader couldn't name, a megillah, a Shacharis at 4:15) it is kept
 *  in the page's own words with that said, never as a time: every reader of
 *  a time takes a bare one for the morning, so a sheet's "4:15" on Shabbos
 *  was shown as 4:15 AM (Dec 31, a page of the exam). Null when the time
 *  isn't a bare one. "19:30" and "0:30" say which half they are. */
export function bareClock(tefillah: Tefillah, time: string): string | null {
  const m = time.trim().match(/^(\d{1,2}):(\d{2})$/)
  const h = Number(m?.[1])
  if (!m || h < 1 || h > 11) return null
  if (PM_BARE.includes(tefillah)) return `${h}:${m[2]}pm`
  if (!EITHER_BARE.includes(tefillah) && h >= 5 && h <= 11) return `${h}:${m[2]}am`
  return `${h}:${m[2]} (${HALF_NOT_SAID})`
}

/** A time as the guide keeps it, for a shul's regular times: a clock time
 *  (a bare "5:59" for Mincha is the afternoon, a bare "9:00" for Shacharis
 *  the morning: no shul davens Mincha at 5:59 AM), or a rule from a zman
 *  for the tefillos that move with one. Anything else as written. */
export function asRegularTime(tefillah: Tefillah, time: string): { time: string; anchor?: ZmanAnchor; offsetMinutes?: number } {
  // "8:00 AM – 8:40 AM", "6:00-7:15 pm": a minyan starts at its start;
  // its end isn't a time anyone comes for (Kesher, Oct 21: six "changes"
  // that were the same 8:00am with an end on it). The start takes the
  // end's am/pm unless it's earlier in the clock's cycle: 11:30 to 1:00 pm.
  // With no am/pm at all ("9:00–11:30", Kesher's Shabbat service, Oct
  // 22), the start is a bare time, read as the tefillah means it.
  const range = time.trim().match(/^(\d{1,2})(:\d{2})?\s*([ap]\.?m\.?)?\s*(?:–|—|-|to|until)\s*(\d{1,2})(?::\d{2})?(?:\s*([ap])\.?m\.?)?$/i)
  if (range && (range[3] || range[5] || range[2])) {
    const [, h, min = ':00', own, endH, endAp] = range
    if (own) return asRegularTime(tefillah, `${h}${min} ${own}`)
    if (!endAp) return asRegularTime(tefillah, `${h}${min}`)
    const flip = Number(h) !== 12 && Number(h) > Number(endH)
    const ap = flip ? (endAp.toLowerCase() === 'p' ? 'a' : 'p') : endAp.toLowerCase()
    return { time: `${Number(h)}${min}${ap}m` }
  }
  // "10am", "10 a.m.": the hour, as the guide writes it ("10:00am"), or
  // it's a different time from the shul's own 10:00am (Kol Tzedek, Oct 19).
  const hour = time.trim().match(/^(\d{1,2})\s*([ap])\.?\s*m\.?$/i)
  if (hour && Number(hour[1]) >= 1 && Number(hour[1]) <= 12) return { time: `${Number(hour[1])}:00${hour[2].toLowerCase()}m` }
  // "9:00 A.M.", as Mikveh Israel's calendar picture writes it (Oct 21):
  // else it's text, not a clock, and never the listing's 9:00am.
  const dotted = time.trim().match(/^(\d{1,2}):(\d{2})\s*([ap])\.\s*m\.?$/i)
  if (dotted) return { time: `${Number(dotted[1])}:${dotted[2]}${dotted[3].toLowerCase()}m` }
  const bare = bareClock(tefillah, time)
  if (bare) return { time: bare }
  if (Number.isFinite(parseTimeToMinutes(time))) return { time }
  const rule = RELATIVE_ELIGIBLE.includes(tefillah) ? readZmanTime(time) : null
  return rule ? { time: formatAnchorRule(rule.anchor, rule.offsetMinutes), ...rule } : { time }
}

/** The days the AI is told about: each date ahead, its weekday and what
 *  it's called ("Parashat Bereshit"), so "Shabbos Bereishis" is a date.
 *  `sentOn`, for a message sent before today (a newsletter read days
 *  later): its "this Shabbos" is the one after it was sent, so the days
 *  start there, and a time on a day already past is left out. */
export type ReadingDays = { today: string; sentOn?: string; days: { date: string; names: string[]; zmanim?: DayZmanim }[] }

/** A Friday's candle lighting and a Shabbos's end, as the days list
 *  writes them: they tell an undated Shabbos box which week it is.
 *  West Hempstead's page beside "Today's Calendar" (Shabbos ends 5:09)
 *  has a "Shabbat Day" box ending 5:13, next week's, read as today's on
 *  a Saturday (Dec 19). A shul's own times run a few minutes off ours, so
 *  these say only "about". */
function zmanimText(z: DayZmanim | undefined): string {
  const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`
  const parts = [z?.candleLighting !== undefined && `candle lighting about ${clock(z.candleLighting)}`, z?.havdalah !== undefined && `Shabbos ends about ${clock(z.havdalah)}`].filter(Boolean)
  return parts.length ? ` [${parts.join(', ')}]` : ''
}

/** What the shul watch asks besides the times (shulTimes.ts): what the
 *  message is as a whole, the heading its times sit under, and what it
 *  says outright isn't held. Asked only by the watch, so the paste box
 *  and the old watch read as they did. */
const DESCRIBE = `
Also say what the message is, as a whole:
- "shape": "schedule" when it sets out the shul's services: a calendar, a table or list of services by day, "Weekday Services", "Regular Minyan Times", "Shabbat schedule", this week's services. "highlight" when it picks out one or a few services among other news (a homepage box, "This Shabbat", "Join us Friday night"). "event" when it is about something other than the shul's own davening (a talk, a commemoration, a celebration, a class), even if it gives a time.
- "heading": the heading its times sit under, copied exactly, else null.
- "cancelled": each service it says outright is not held, in its own words: [{"date": "YYYY-MM-DD", "tefillah": "..." or null, "quote": "No Shabbat Services!"}], the date from the days above. A service it doesn't mention is not cancelled: leave it out. Else [].`

export function regularMessages(source: ScheduleSource, { today, sentOn, days }: ReadingDays, shulName: string, { describe = false }: { describe?: boolean } = {}): unknown[] {
  const old = !!sentOn && sentOn < today
  // A day before today is marked so, unless an old message needs it for
  // its "this Shabbos": the days start on the week's Sunday, and listed
  // as "the days ahead" Hillcrest's calendar was read from Sunday the
  // 13th on a Saturday, a past week some reads (Dec 19).
  const list = days
    .map((d) => `${d.date} (${dateText(d.date, { weekday: true })})${d.names.length ? `: ${d.names.join(', ')}` : ''}${zmanimText(d.zmanim)}${!old && d.date < today ? ' (past)' : ''}`)
    .join('\n')
  const sent =
    old
      ? `Today is ${today}, but the message was sent on ${sentOn} (${dateText(sentOn, { weekday: true })}): read "this Shabbos", "this week" and "tomorrow" from the day it was sent. The days from then:`
      // Today isn't over, whatever the hour: read on a Sunday afternoon,
      // Beth Zion-Beth Israel's 9:00 that morning was left out by one
      // reading in two, and the readings that agreed dropped it (Dec 22,
      // found by the exam). A day's minyanim are the day's, begun or not.
      : `Today is ${today}. The days, those marked (past) already over, so read nothing for them. Today is not over: give every time it has, the ones earlier in the day too:`
  const system = `You read a synagogue's prayer times from a message it sent, and list them exactly as given.

${sent}
${list}

First, what the message is:
- "kind": "schedule" when it gives the shul's usual times (what happens each week, perhaps for a season: "Winter Schedule", "Davening times"). "week" when it gives the times for particular days: this Shabbos, a parsha ("Shabbos Bereishis"), "this week", a date.
- "complete": true when it lists every minyan for the days it covers (a whole schedule, or the whole Shabbos), false when it mentions only a change or a few times ("Mincha this Shabbos will be at 5:45").
- "season": "winter" or "summer" when it says the schedule is for one, else null.
- "title": its heading, if it has one ("Winter Schedule", "Shabbos Bereishis"), else null.
- "startsOn": for a schedule that says when it starts, that date (YYYY-MM-DD), else null.
- "from", "to": for "week", the first and last dates it covers, from the days above. Else null.
- "namesDates": for "week", true when the message itself writes calendar dates for these times, in a heading or beside them ("Friday, October 30", "Weekday Services: November 1 to November 6"), false when it gives only weekdays.

Then "times", one entry per prayer time:
- "tefillah" is one of: ${WEEK_TEFILLOS}. A combined "Mincha/Maariv" is mincha_maariv; one line naming Mincha and Kabbalas Shabbos held together ("Mincha / Kabbalat Shabbat / Ma'ariv 7:00 PM") is mincha_kabbalas_shabbos: one entry, never one per prayer. Candle lighting, Shabbos ends, havdalah, a kiddush, a class or a shiur are not prayers: leave them out, or put them in "notes" of the nearest prayer.
- Times under a heading that names a day of the month are that day's, and a day before today is over: a block headed "12/12/26", "Shabbat, December 12" or "Parshat Vayeshev, Dec 11-12" when today is later gives nothing for the coming week, however current the rest of the page is. Never move its times to this week's Friday or Shabbos. Only a heading with the day in it: a month or a year alone ("Update, October 2026", "Winter 2026 schedule") is when it was written, not a date its times end on, and its times still stand.
- Only THIS shul's times. A page that lists several congregations' or places' minyanim side by side (a "community minyanim" or "local minyanim" table, a row or a column to each place) is a neighbourhood's, not this shul's: give only the row or column named for this shul, and nothing from the others; when none is named for it, give nothing from that table.
- Only the shul's own davening, held every week as given. Times the message says change from week to week ("Please check our calendar for an exact schedule each week") aren't held every week as given: leave out the times that sentence is about, and read any dates its calendar gives on their own. A service not held every week ("once a month", "two Friday night services per month", "the last Shabbat of the month", "first Friday") is still the shul's davening: give it on its weekday at its time, and put how often it is held in "notes", in the message's own words ("Two hybrid Friday night services per month"), always, so it is never taken for every week. Unless the message names its dates ("Next services: Saturday, November 7th, Saturday, December 5th"). Then each date it names from today on is a time with "date", even a date past the days above, at the time the message gives for those services, and "quote" is that date's own words; the message is then "schedule", since those dates are how the shul holds its services, never "week". A phone or online call run by someone else, a class, a program or an event: leave it out. A davening the shul names as a club or a group's ("8:15am Sunday Morning Shacharit Club", "Teen Minyan") is its own minyan, even beside another at that time: list it, its name in "notes". One said to be held at the same time as another ("Teen Mincha/Maariv takes place each Shabbat concurrent to the main sanctuary's schedule") is an entry for each of those times, written as that minyan's are ("45 minutes before shkiya"), its name in "notes".
- A morning "Shabbat service", "Shabbat morning service" or "Services", on Shabbos or a weekday, is that day's Shacharis (shacharis): the shul's own davening, not a program or an event, even listed under a heading of events ("This week's events: Shabbat service 9:30AM - 11:30AM"). When it gives a range ("9:00–11:30"), "time" is the start ("9:00") and the end goes in "notes" ("until 11:30"). A service laid out part by part ("9:00 - 9:25 Preliminary blessings and Psalms. 9:25 - 9:45 Shacharit, the morning service … 9:45 Torah reading") is the parts of one service, not a minyan for each part: one entry, at the first part's start.
- For "schedule": "days" lists the weekdays it's held, as sun, mon, tue, wed, thu, fri, sat ("Shabbos" is sat, "Sunday–Thursday" is sun to thu), and these days when the message gives a time for them: rosh_chodesh (Rosh Chodesh), yom_tov (Yom Tov, the Jewish festivals: "Yom Tov", "Chag", and "Holidays" when the message means them: "Shabbat & Holidays" is sat and yom_tov, and so is "Holidays" beside "Secular Holidays" or "Legal Holidays"), fast_day (fast days, "Taanis", "Fast Days"), holiday (legal, secular, public or national holidays: "Sundays & Legal Holidays" is sun and holiday, "Secular Holidays" is holiday). Never a weekday for them: "Rosh Chodesh: 6:20AM" is days ["rosh_chodesh"] only. Chol HaMoed is not Yom Tov and has no day of its own here, and neither are Chanukah or Purim: "Rosh Chodesh and Chol HaMoed: 6:30am" is days ["rosh_chodesh"] only. A time for one date only ("Thanksgiving, Thu Nov 26") has "date" (YYYY-MM-DD, the next such date from today, even past the days listed) and "occasion" ("Thanksgiving") instead, never a weekday. Only when the message gives the date or names a day with a fixed date; otherwise leave that time out.
- A time that names no days of its own is held on every day of the section it's under. A section headed "Weekdays" or "Daily" that gives Sunday times (a "Sundays:" line) includes Sunday: its other times without days of their own are Sunday to Friday, even where one of its lines uses "Weekdays" for Monday to Friday.
- A Mincha or Maariv under "Weekday", "Weekdays" or "Daily" with no days of its own is never Friday's, at any hour ("Daily Weekday Mincha: 1:00pm"): a shul's Friday Mincha is part of its Shabbos and often differs. It is Friday's only when its line names Friday ("Sun–Fri", "M–F").
- For "week": every time has "date", from the days above. A line under a week that gives weekdays instead of dates ("Monday - Friday: 6:00, 7:00 & 8:00 AM", "Mincha (Mon – Thurs): 4:30 PM") is on each of those days of the week it's under: one entry for each date and each time. "to" is the last date with a time.
- A Shabbos box with no date of its own ("Friday Night", "Shabbat Day") is the coming Shabbos, the first not already over. On a Shabbos a page often gives today's times ("Today's Calendar", "Today") beside such a box: that box is next Shabbos, never a second set for today, and today's box stays today's. Candle lighting and Shabbos ends move a few minutes a week, and a shul's own run a few minutes off the days above, so compare which is later, never which is nearest: the box whose Shabbos ends later is the later week.
- Weekday lines are a week's only under a heading that dates the weekdays ("Week of December 20", "Weekday Services: November 1 to November 6", "This week"). A parsha, "This Shabbos" or a candle-lighting date dates only Shabbos: weekday lines under it with no dates of their own ("Davening Times", "Shacharis - M/TH 6:20 AM") are the usual times, "schedule", with "days". So is a Shabbos service in a box headed only "This week's" or "This week's events", with no date of its own, beside usual weekday times ("Daily minyan … Sunday through Friday" then "This week's events: Shabbat service 9:30AM - 11:30AM"): it is days ["sat"], even when the box mentions a Shabbos already over.
- A table with a row for each date or week ("Week of", "October 10", "December 19") is "week": only the rows for the days above, each time on its own date. Never the usual times, even under a season heading ("Winter 2026-2027").
- In such a table a column of weekday times ("Weekly Mincha", "Weekday Mincha", "Mincha/Maariv") is never Shabbos's, even in a row dated by its Shabbos. It is on weekdays only when its row names them (a range of dates, "December 21 - 24"); a row dated by one day ("Week Of December 26") doesn't say whether the weekdays before it or after it: leave that column out.
- A footnote mark ("*", "**") goes with the column or line it is written beside: "Shabbos Mincha**" with "** Early Mincha - 2:30 PM" is a Shabbos Mincha at 2:30 as well as the column's own time, on each Shabbos the table gives, never on Friday. A footnote can name several minyanim, one after another: each is its own entry. "** Early Mincha - 2:30 PM; Sephardi - 5 minutes before listed time; regular Mincha 15 minutes earlier when there is a Shalosh Seudos" is a Mincha at 2:30, a Sephardi Mincha at "5 minutes before listed time [4:30 PM]", and the column's own time with the last part in its notes. A time counted from another of the message's times is written as it is, with the time it counts from after it in brackets, from that row: "5 minutes before listed time [4:30 PM]". Never work it out.
- A calendar laid out by date (a box for each date, a month or a week) is "week": each date's own times, for the dates above from today on, and a line running across a row of dates ("Mincha – Ma'ariv 4:20PM ✡ Late Ma'ariv 9:45PM") is on each of the dates it runs under, and no other: one across Monday to Thursday says nothing of Friday. A date it runs under that gives the same service in its own box keeps its own instead (a fast day's "Mincha – Ma'ariv 3:55PM" over the band's 4:20). A date it runs under keeps its other times as well: "EARLY MINCHA 12:40PM" in Sunday's box, over a band that starts under Sunday, is one more Mincha, and the band's times are Sunday's too. A calendar gives only the dates it has a box for: never carry its weeks on past its last date, into a month it doesn't show. Never read the usual times from a calendar, however regular its times look.
- Every time the message lists, in every section: a line with several times ("6:00, Neitz, 7:00 & 8:00 AM") is one entry per time, and two minyanim at one time (in two rooms, or two places) are two entries.
- Dates are calendar days, midnight to midnight, not Jewish days that start at nightfall. Friday night's Mincha, Maariv or Kabbalas Shabbos is on the Friday.
- "time" exactly as written, with am/pm when you can tell it ("9:00am", "5:59pm", "30 min before shkiah", "at candle lighting"). Never work a time out or move it. A time given as a zman, with no clock time, is that minyan's time all the same, and its entry is never left out: "Candle Lighting Time/Friday Night: Mincha followed by Kabbalat Shabbat" is Friday's mincha_kabbalas_shabbos "at candle lighting"; "Candle Lighting Time | Mincha" in a Shabbat Day list is Saturday's Mincha at candle lighting; "Maariv… within 5 minutes of the time for Havdalah" is Saturday's Maariv.
- A minyan the message names with no time ("Mon–Thurs Minchah: Confirm by phone", "Friday Minchah: Close to sunset, inquire by phone") is still an entry: "time" is what it says in place of one, as written and short ("Close to sunset", "Call to confirm"), and the rest goes in "notes".
- "notes": anything the message says about that one minyan ("following Kiddush"), else leave it out. When its own line or name says how it's held, say that too: "Online-Only Friday Night Services" gives "Online only", "Hybrid Shabbat Morning Services" gives "Hybrid". When there are two minyanim at one time on one day, the notes of each say what tells them apart, in the message's words: the room ("Social Hall"), the nusach ("Sephardi"), who it's for ("Teen minyan"), or how it's held ("Zoom"). Give a room only then, never on every minyan. A minyan the message names by its nusach, who it's for, how it's held or its own room ("Sephardic Minyan", "8:45am Sephardic", "Teen Minyan", "Young Professionals Minyan", "Beis Medrash Minyan", "Zoom Minyan") says so in its notes either way: "Sephardic", "Young Professionals". Write a short code out as the message spells it ("B" for "Belonofsky Sanctuary" when a key says so); never a code alone, except a mark written beside a time with no key to it ("5:05(S)"): "time" is "5:05" and "notes" is "(S)".
- "season": "summer" or "winter" for a time held in one season only (a "Summer" or "Winter" label beside it, "during daylight saving time"), else leave it out. A minyan with a summer time and a winter time is two entries, one for each season, each with its own time exactly as written. A time for "the rest of the year" beside a summer time ("In the summer… 7:00pm. During the rest of the year, services begin within 5 minutes of candle-lighting") is the winter time.
- "signUp": true when the message says this minyan is held only if enough people come or sign up ("held when there is sufficient interest", "if we have a minyan", "please confirm you're coming"). A footnote marked with * applies to the times it marks, and only those. Otherwise leave it out.
- "signUpLink": when the message gives a link to the group or form this minyan's people sign up or check in on (a WhatsApp group, a GroupMe, a sign-up form), that link exactly as written, the whole address. One link the message gives for its sign-up minyanim in general goes on each of them. Else leave it out.
- "joinLink": when the message gives a link to join this minyan from home (Zoom, Google Meet, a livestream), that link exactly as written, the whole address. Else leave it out. Never a link the message doesn't write out.
- "where": when the message says this minyan is held somewhere other than the shul itself (at another shul, at another address), that place exactly as written ("1818 Market or Mikveh Israel"). A room in the shul's own building ("in the chapel", "downstairs") is the shul itself, never a "where": it goes in "notes" only to tell two minyanim at one time apart.
- "quote": a few words copied exactly from the message where you read this time.
- "unsure": when you can't tell what a time is for or which day it's on, say why in a few words. Otherwise leave it out.
- Only times the message gives. Never add one it doesn't.
${describe ? DESCRIBE : ''}
Answer in JSON only: {"kind": "...", "complete": true, "season": null, "title": "...", "startsOn": null, "from": null, "to": null, "namesDates": false, ${describe ? '"shape": "...", "heading": "...", "cancelled": [], ' : ''}"times": [{"tefillah": "...", "days": ["..."], "date": "...", "occasion": "...", "time": "...", "notes": "...", "season": "...", "signUp": true, "signUpLink": "...", "joinLink": "...", "where": "...", "quote": "...", "unsure": "..."}]}`
  const intro = `The shul: ${shulName}. Its message:`
  const content = messageContent(intro, source)
  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ]
}

/** Once a month, on a set week: its named dates are all of it. */
const ONCE_A_MONTH = /\b(?:once (?:a|per|each|every) month|monthly|(?:the )?(?:first|second|third|fourth|last|1st|2nd|3rd|4th) (?:shabbat|shabbos|friday|saturday|sunday)(?: nights?| mornings?| evenings?)? of (?:the|each|every)(?: english| hebrew)? month)\b/i
/** A service for small children: a program, whatever prayer it is called. */
const TOTS_SERVICE = /\btots?\b|\btoddlers?\b|\bpre-?school(?:ers)?\b/i
const CHILDRENS_SERVICE = /\b(?:tot|tots|toddlers?|children[’']?s?|kids?|young famil(?:y|ies)|pre-?school(?:ers)?)\b/i
// Words that say a service isn't held every week are davening.ts's
// (NOT_EVERY_WEEK), since Dec 22 a minyan's grey Some weeks mark.
// A time whose own words name a date ("for the week of December 13",
// a table's "December 19" row) is that date's, never the usual times:
// Young Israel of Woodmere's homepage box and Young Israel of
// Riverdale's season table by week were both read as every week (Dec 18).
const COUNTED_FROM_ANOTHER = /\b(?:min(?:ute)?s?|hours?)\b.*\b(?:before|after|earlier|later|prior)\b/i
// A time counted from a zman is never counted from another minyan's,
// even one this reader can't work out: West Hempstead's "Approximately 15
// minutes before the earliest sunset of the week" was taken for one, had
// no time to count from, and was dropped on every run (Dec 20).
const FROM_A_ZMAN = new RegExp(`\\b(?:${SUNSET}|candle ?lighting|havdalah|shabb(?:at|os) ends|tzeis|nightfall|sunrise|netz|plag|chatzos)\\b`, 'i')
const SECULAR_HOLIDAYS = /\b(?:legal|secular|public|national|civil)\s+holidays?\b/i
// Chol HaMoed's weekdays aren't Yom Tov: Sons of Israel's "Rosh Chodesh
// and Chol HaMoed: 6:30am & 8:15am" was read as Yom Tov times (Dec 20).
const CHOL_HAMOED = /\bchol\s*ha-?\s*mo['’]?ed\b/i
const FESTIVAL = /\b(?:yom\s+to[vb]|yamim\s+tovim|chag(?:im)?|festivals?|holidays?)\b/i
/** Days with their own davening that are not Yom Tov: "Rosh Chodesh,
 *  Chanukah, & Fast Days 6:20" was filed for Yom Tov too (B'nai Jacob,
 *  Dec 22), which has no Shacharis at 6:20. */
const NOT_FESTIVALS = /\b(?:chanuk\w*|hanuk\w*|purim)\b/i
const countedFromAnother = (time: string) => COUNTED_FROM_ANOTHER.test(time) && !FROM_A_ZMAN.test(time)
const COUNTED_BY = /\b(\d{1,3})\s*(min(?:ute)?s?|hours?)\b.*?\b(before|after|earlier|later|prior)\b/i
// "Sephardi - 5 minutes before listed time": who the counted time is for.
const COUNTED_FOR = /^([a-z][a-z' ]{1,30}?)\s*(?:[-–—:(]|minyan\b)\s*\d/i

/** How far a counted time is from the one it counts from, in minutes:
 *  -5 for "5 minutes before listed time". */
function countedBy(time: string): number | null {
  const m = time.match(COUNTED_BY)
  if (!m) return null
  const n = Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1)
  return /^(?:before|earlier|prior)$/i.test(m[3]) ? -n : n
}

/** A clock time in the guide's own way of writing it: "4:20 PM". */
function clockText(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/**
 * Each time counted from another ("5 minutes before listed time") worked
 * out from the time it counts from: the same tefillah's on that date, or
 * on those weekdays, where the message gives one clock time for it. One
 * it can't be worked out from is left out: no one can come at it.
 */
function workOutCounted(times: ReadRegularTime[], counted: Map<ReadRegularTime, number>, written: string | null): ReadRegularTime[] {
  return times.flatMap((t) => {
    const by = counted.get(t)
    if (by === undefined) return [t]
    // Never from a time in its own footnote: "listed time" is the
    // table's. Shomrai Emunah's "** Early Mincha - 2:30 PM; Sephardi - 5
    // minutes before listed time" had two Shabbos Minchas to choose from,
    // and its Sephardi one was dropped on every round (Dec 20).
    // Its words can be on more than one line (Friday's footnote says the
    // same), so it's any time whose own line holds them.
    const words = ` ${plain(t.quote)} `
    const from = new Set(
      times
        .filter((o) => !counted.has(o) && !o.anchor && o.tefillah === t.tefillah && (t.date ? o.date === t.date : !o.date && t.days.every((d) => o.days.includes(d))))
        .filter((o) => {
          const line = lineOf(written, o.quote)
          return line === null || !` ${plain(line)} `.includes(words)
        })
        .map((o) => parseTimeToMinutes(o.time))
        .filter(Number.isFinite),
    )
    // The listed time it counts from, where the AI names it ("5 minutes
    // before listed time [4:30 PM]"): only one of that day's own times.
    // A PDF has no lines to tell the footnote's times by (Dec 20).
    const named = parseTimeToMinutes(t.time.match(/\[([^\]]+)\]\s*$/)?.[1] ?? '')
    const base = from.has(named) ? named : from.size === 1 ? [...from][0] : null
    if (base === null) return []
    return [{ ...t, time: clockText(base + by) }]
  })
}
const NAMES_A_DATE = /\b(?:week of|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? \d{1,2}(?:st|nd|rd|th)?\b)/i
const NOT_DAVENING = /\b(?:dial|call|tehillim|class|classes|shiur|shiurim|study|lecture|program|event)\b/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
const DAY_NAMES: [RegExp, number][] = [
  [/\bsun(?:day)?\b/, 0],
  [/\bmon(?:day)?\b/, 1],
  [/\btue(?:s|sday)?\b/, 2],
  [/\bwed(?:nesday)?\b/, 3],
  [/\bthu(?:rs?|rsday)?\b/, 4],
  [/\bfri(?:day)?\b/, 5],
  [/\bsat(?:urday)?\b/, 6],
]
/** Whether a date falls on the one weekday its words name, when they name
 *  one. The Little Shul's "Saturday, October 3rd", already past, came back
 *  as next year's Oct 3, a Sunday (Oct 23). "Shabbos" isn't a weekday
 *  here: "Kabbalat Shabbat, Oct 23" is a Friday. */
function onDayNamed(date: string, quote: string): boolean {
  const named = DAY_NAMES.filter(([re]) => re.test(quote.toLowerCase())).map(([, n]) => n)
  return named.length !== 1 || new Date(`${date}T12:00:00Z`).getUTCDay() === named[0]
}
/** Both said, and not the same. */
const sameClock = (a: string, b: string) => {
  const [x, y] = [parseTimeToMinutes(a), parseTimeToMinutes(b)]
  return Number.isFinite(x) && Number.isFinite(y) ? x === y : a === b
}
const differ = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && plain(a) !== plain(b)
const markOf = (notes: string | null | undefined) => notes?.match(/^\([a-z]{1,3}\)/i)?.[0] ?? null
const seasonNote = (notes: string | undefined) => notes?.match(/\b(summer|winter)\s+only\b/i)?.[1].toLowerCase() ?? null
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** A minyan's note at most `max` long: to its last whole sentence that
 *  fits, else its last whole word and "…", never cut mid-sentence with
 *  nothing to say so (Sons of Israel's "…Shabbat Mincha at SOI. For",
 *  Oct 27). */
export function clipNote(note: string, max: number): string {
  const n = note.trim()
  if (n.length <= max) return n
  const cut = n.slice(0, max + 1)
  const sentence = cut.match(/^([\s\S]*[.!?])\s/)?.[1]
  if (sentence) return sentence
  return `${cut.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:–-]+$/, '')}…`
}
/** A note's words that point at the page's own layout ("see above monthly
 *  schedule", "see below") say nothing on a listing, where there is no
 *  above (the user, Dec 23, of "18 min before Sunset (see above monthly
 *  schedule)": "that's not going to be laid out like that on the
 *  website"). */
export function withoutPagePointers(note: string): string {
  return note
    .replace(/\s*\(\s*see (?:the )?(?:above|below)\b[^)]*\)/gi, '')
    .replace(/(?:^|[;,.]\s*|\s+[-–—]\s*)see (?:the )?(?:above|below)\b[^;.]*/gi, '')
    .replace(/^[\s;,.–—-]+|[\s;,–—-]+$/g, '')
    .trim()
}
const noteOf = (v: unknown, max: number) => {
  const said = typeof v === 'string' ? withoutPagePointers(v) : ''
  return said ? clipNote(said, max) : null
}

// How a dated service is held, when its own line says: Kol Tzedek's
// calendar, Nov 5, gave "Online-Only Friday Night Kabbalat Shabbat
// Services" and "Hybrid Shabbat Morning Services", and the AI took those
// words for the services' names, so the week said neither. Each: what the
// line says, what a note that already says it has, and the note.
const HELD_AS: [RegExp, RegExp, string][] = [
  [/\b(?:online|virtual|zoom)[\s-]*only\b/i, /\b(?:online|virtual|zoom)\b/i, 'Online only'],
  [/\bhybrid\b/i, /\bhybrid\b/i, 'Hybrid'],
  [/\bin[\s-]*person[\s-]*only\b/i, /\bin[\s-]*person\b/i, 'In person only'],
]

/** A time's note with how its line says it's held, ahead of the rest:
 *  "Online only; until 8:00 PM". */
export function heldAsNote(line: string | null, notes: string | null): string | null {
  if (!line) return notes
  const add = HELD_AS.filter(([says, has]) => says.test(line) && !has.test(notes ?? '')).map(([, , as]) => as)
  return add.length ? [...add, notes].filter(Boolean).join('; ') : notes
}

/** A minyan in the morning whose line names no afternoon or evening
 *  prayer is Shacharis: Great Neck's "Early Minyan (Beit Midrash) :
 *  7:30am" came back as Mincha (Dec 18). */
/** Words in the place of a time that say there is none. */
const NOT_A_TIME = /^(?:not (?:given|listed|stated|specified|available)|n\/?a|tb[da]|none|unknown|varies|var(?:y|ies) weekly|times? (?:change|var(?:y|ies))\b.*|see (?:the |our )?(?:calendar|schedule|website|bulletin)\b.*|check (?:the |our )?(?:calendar|schedule|website)\b.*|(?:friday|saturday|sunday|shabb?[ao][st]h?|weekday)s?\s*(?:night|evening|morning|afternoon)s?|[-–—?]+)$/i

/** An evening service by its hour and the page's words, when the AI's
 *  name can't be right (Dec 22, the set-aside shuls). A Friday service at
 *  7:00 PM came back as Shacharis: on a Friday from 4:00 PM it is
 *  Kabbalas Shabbos. And an "Evening Minyan" or "Evening Services" came
 *  back as Other on one page of a shul and Maariv on another: it is
 *  Maariv, the evening's fixed name, the page's own words staying in its
 *  note. Not a class or a meal the AI called Other. */
function eveningService(tefillah: Tefillah | undefined, time: string | null, date: string | null, days: readonly unknown[], line: string, above = ''): Tefillah | undefined {
  const at = time ? parseTimeToMinutes(time) : NaN
  if (!tefillah || !Number.isFinite(at) || at < 16 * 60) return tefillah
  const friday = date ? new Date(`${date}T12:00:00Z`).getUTCDay() === 5 : days.length === 1 && days[0] === 'fri'
  if (tefillah === 'shacharis') return friday ? 'kabbalas_shabbos' : tefillah
  if (tefillah === 'other' && /\bevening (?:minyan|services?|prayers?|davening)\b/i.test(line)) return friday ? 'kabbalas_shabbos' : 'maariv'
  // And a Friday evening's "Shabbat Service", which came back as Other
  // (Dec 23, the third set-aside batch).
  // And a calendar's "Friday Night Services", its name on the line above
  // its time (Dec 23, the fourth set-aside batch).
  if (tefillah === 'other' && friday && /\b(?:shabb?[ao][st]h?|friday) (?:worship |evening |night )?services?\b/i.test(`${line}\n${above}`)) return 'kabbalas_shabbos'
  return tefillah
}

/** Words without the marks a careful transliteration puts under or
 *  over a letter ("Minḥah", "Shaḥarit"). */
const unmarked = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')

function morningMinyan(tefillah: Tefillah | undefined, time: string | null, quote: string): Tefillah | undefined {
  // A Hashkama minyan is an early Shacharis. Young Israel of the Main
  // Line's calendar has "7:45 AM Hashkama @ YIML Shul", and one reading of
  // two called it Shabbos Mussaf (Dec 22; judged wrong). Mussaf is only a
  // line of its own: one that names Shacharis or Hashkama is the morning's.
  if (tefillah === 'shabbos_mussaf' && /hashk[ao]m|shac?h[ae]ri|vasikin|vatikin/i.test(quote)) return 'shacharis'
  const evening = tefillah === 'mincha' || tefillah === 'maariv' || tefillah === 'mincha_maariv'
  if (!evening || !time || !/^\s*\d{1,2}(:\d\d)?\s*a\.?m\b/i.test(time)) return tefillah
  return /minch|\bminhah?\b|ma'?ariv|arvit|arbit|evening|kabbal/i.test(unmarked(quote)) ? tefillah : 'shacharis'
}

/** How a line says each evening prayer, in any of the spellings shuls
 *  use: "Minha" and "Arbit" as Sephardic shuls write them, and, once its
 *  marks are taken off (unmarked), "Minḥah". Said once here: the rules
 *  that name a minyan from its line all ask the same question. */
const SAYS = {
  mincha: /minch|\bminhah?\b/i,
  kabbalas: /kab+[ao]l/i,
  maariv: /\bma['’]?ariv|\barvit|\barbit/i,
} as const

/** Friday night's minyanim, by any of their names. */
const FRIDAY_NIGHT: readonly Tefillah[] = ['kabbalas_shabbos', 'kabbalas_shabbos_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv']

/** An evening minyan takes its name from the words of its own line, when
 *  the line names its prayers and gives one time: Great Neck's "Mincha and
 *  Kabbalat Shabbat 4:10pm" came back three ways on three pages (Dec 18).
 *  The user, Dec 18: name it the way the shul does, from the fixed names.
 *  Maariv after Kabbalas Shabbos goes without saying. */
export function namedByLine(tefillah: Tefillah | undefined, quote: string): Tefillah | undefined {
  if (!tefillah || !EVENING.includes(tefillah)) return tefillah
  // Only a line that gives its one time: "Teen Mincha/Maariv takes place
  // … concurrent to the main sanctuary's schedule" gives none, and its
  // Mincha and its Maariv are at two times (Sons of Israel, Dec 20).
  if ((quote.match(/\b\d{1,2}:\d\d|\b\d{1,2}\s*[ap]\.?m\b/gi) ?? []).length !== 1) return tefillah
  // "Minha" too, as Sephardic shuls write it: Shearith Israel's "Early
  // Minha/Arbit: 4:25 pm" came back as Maariv (Dec 20).
  // And "Minḥah", "Minẖah", as a shul that marks its ches writes it: a
  // calendar's "Minẖah/Ma'ariv" came back as Maariv alone, ten times
  // (Dec 23, the third set-aside batch).
  const words = unmarked(quote)
  const mincha = SAYS.mincha.test(words)
  const kabbalas = SAYS.kabbalas.test(words)
  const maariv = SAYS.maariv.test(words)
  // Kabbalas Shabbos with Maariv is named for both where the line names
  // both (the user, Dec 23: "Name both"; until then Maariv after
  // Kabbalas Shabbos went without saying), and for all three where it
  // names Mincha too ("name all three").
  if (kabbalas) return mincha ? (maariv ? 'mincha_kabbalas_shabbos_maariv' : 'mincha_kabbalas_shabbos') : maariv ? 'kabbalas_shabbos_maariv' : 'kabbalas_shabbos'
  if (mincha) return maariv ? 'mincha_maariv' : 'mincha'
  return maariv ? 'maariv' : tefillah
}

/** A name with Maariv in it is for a line that says Maariv, its own or
 *  the heading just above it (the user, Dec 23: "a line that names both
 *  is named for both"). The AI, given the fuller names to choose from,
 *  gave them to lines that name neither: "Friday night services are held
 *  at … following Candle lighting" and a calendar's "Shabbat service"
 *  came back as Kabbalas Shabbos & Maariv on one run and Kabbalas
 *  Shabbos on the next (the exam, Dec 23). Only a page's own text can
 *  say so: a picture's line is the AI's to name. */
export function maarivOnlyWhereSaid(tefillah: Tefillah | undefined, written: string | null, quote: string): Tefillah | undefined {
  if (tefillah !== 'kabbalas_shabbos_maariv' && tefillah !== 'mincha_kabbalas_shabbos_maariv') return tefillah
  if (written === null) return tefillah
  const above = lineAbove(written, quote)
  if (SAYS.maariv.test(unmarked(`${quote}\n${lineOf(written, quote) ?? ''}\n${above.length <= 200 ? above : ''}`))) return tefillah
  return tefillah === 'kabbalas_shabbos_maariv' ? 'kabbalas_shabbos' : 'mincha_kabbalas_shabbos'
}

/** The sentence or clause of `line` the quote is in, or the quote when
 *  it spans more than one: Sons of Israel's "Mincha & Maariv: … shkiah.
 *  Friday Mincha: …" is two minyanim on one line. */
function clauseOf(line: string | null, quote: string): string {
  const q = ` ${plain(quote)} `
  return line?.split(/[;|]|\.\s+(?=[A-Z])/).find((c) => ` ${plain(c)} `.includes(q)) ?? quote
}

/** How often the message writes `quote` word for word, counting a box
 *  the page shows twice once: a line that comes again whole, beside the
 *  same line before or after it, is the same box again (Great Neck's
 *  home page shows Shabbos in two boxes, Dec 18). A quote that runs over
 *  several lines is counted in the whole text. */
export function timesWritten(written: string, quote: string): number {
  const q = plain(quote)
  if (!q) return 0
  const count = (s: string) => ` ${s} `.split(` ${q} `).length - 1
  const lines = written.split('\n').map(plain)
  const kept: number[] = []
  let n = 0
  lines.forEach((line, i) => {
    const here = count(line)
    if (!here) return
    const again = kept.some((j) => lines[j] === line && ((i > 0 && lines[j - 1] === lines[i - 1]) || (lines[j + 1] ?? null) === (lines[i + 1] ?? null)))
    if (again) return
    kept.push(i)
    n += here
  })
  return n || count(plain(written))
}

/** Whether a quote is the message's own words: as written, or, where a
 *  line gives several times ("Shacharit: 7:00 AM/8:00 AM"), that line's
 *  words in order with the other times left out. Lower Merion's homepage,
 *  Nov 25: the AI quoted its second Shacharis as "Shacharit: 8:00 AM",
 *  words not in the text as written, and each line's second and third
 *  times were dropped. Only within one line, so a time still has to be
 *  beside its own words. */

export function quotedIn(written: string, quote: string): boolean {
  const q = oneSpelling(plain(quote))
  if (!q) return false
  if (` ${oneSpelling(plain(written))} `.includes(` ${q} `)) return true
  const want = q.split(' ')
  const lines = written.split('\n')
  const inOrder = (line: string) => {
    const have = oneSpelling(plain(line)).split(' ')
    let i = 0
    for (const w of have) if (w === want[i]) i++
    return i === want.length
  }
  // A table's row, a cell to a line: its name, then its times ("Ohr Chaim /
  // 8:00 / 6:45 / 9:00"). A quote of the name and one cell is the page's,
  // up to the next line with no time in it, which is the next row's name
  // (Dec 22: a neighbourhood's table came back one cell of three, the
  // others refused as words not on the page).
  const cells = (n: number) => {
    const out: string[] = []
    for (let i = n + 1; i < lines.length && i <= n + 12; i++) {
      const cell = lines[i].trim()
      if (!cell) continue
      if (!/\d/.test(cell) || cell.length > 30) break
      out.push(cell)
    }
    return out
  }
  return lines.some((line, n) => {
    if (line.length > 200) return false
    if (inOrder(line)) return true
    if (line.trim().length <= 60 && !/\d/.test(line) && cells(n).some((cell) => inOrder(`${line} ${cell}`))) return true
    // A label on a line of its own ("Weekday Shacharis:") is the line of
    // times under it's (Woodmere, Dec 18). Only a label with no time in
    // it, so another line's time never passes.
    const label = lines[n - 1]?.trim() ?? ''
    if (!label || label.length > 60 || /\d/.test(label)) return false
    if (inOrder(`${label} ${line}`)) return true
    // And the days on the line under the time (Mekor, Dec 22: "Shacharit /
    // 6:45 AM / Mon / Thu / Rosh Chodesh / Fast days", a line each). Only a
    // line with no time in it, as the label.
    const under = lines[n + 1]?.trim() ?? ''
    return !!under && under.length <= 60 && !/\d/.test(under) && inOrder(`${label} ${line} ${under}`)
  })
}

/** A tefillah's name spelled one way. The reader's own names are
 *  "Shacharis" and "Maariv", and it writes a quote with them when the page
 *  says "Shacharit" or "Ma'ariv": Mekor's weekday mornings were quoted as
 *  "Shacharis 6:45 AM" in two readings of three, and thrown out as words
 *  not on the page (Dec 22; the exam lost them one run in two). Only the
 *  name: the time and the days must still be the page's. */
const oneSpelling = (s: string) =>
  s
    .replace(/\bshach?a?ris?t?\b|\bshachris\b|\bshaharit\b/g, 'shacharis')
    .replace(/\bma'?ariv\b|\barvit\b/g, 'maariv')
    .replace(/\bminchah?\b|\bminha\b/g, 'mincha')
    .replace(/\bkabbalat\b|\bkabalat\b|\bkabalas\b/g, 'kabbalas')
    .replace(/\bshabbat\b|\bshabbos\b|\bshabbes\b/g, 'shabbos')

/** "9:00am Sephardic Minyan": its name, the quote without its time, when
 *  that leaves a short name. */
function nameInQuote(quote: string): string | null {
  const name = quote
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:[ap]\.?\s*m\b\.?)?/gi, ' ')
    // What joined the times ("5:00 & 9:00") and the days they're on
    // ("Sunday – Thursday") name no minyan: Riverdale's "Ma’ariv - 5:00 &
    // 9:00 p.m." came out a 9:00 Maariv noted "Ma’ariv - &" (Dec 20).
    .replace(/(?:^|\s)(?:&|and|,)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:,;&–—-]+|[\s:,;&–—-]+$/g, '')
  // Only a tefillah's own name ("8:15am Shacharit"), or only days, names
  // no minyan; days beside a name stay ("Sunday Morning Shacharit Club").
  const rest = name
    .replace(/\b(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|s|nesday|rsday|urday)?\b\.?/gi, ' ')
    .replace(/^[\s:,;&–—-]+|[\s:,;&–—-]+$/g, '')
  const bare = !rest || /^(?:shachari[ts]|minc?ha(?:h)?|ma['’]?ariv|arbit|minc?ha\s*[/&]\s*(?:ma['’]?ariv|arbit))$/i.test(rest)
  return name && !bare && name.length <= 40 && /[a-z]/i.test(name) ? name : null
}

/** The message's line a time was read from, when it's one service's line
 *  (a calendar's): a paragraph about several says nothing of one. */
function lineOf(written: string | null, quote: string): string | null {
  const q = ` ${plain(quote)} `
  const lines = written?.split('\n').filter((l) => l.length <= 200) ?? []
  // The line that is the quote, before a longer one that holds it: a
  // calendar's Friday "4:10pm Mincha" under four days of "4:10pm
  // Mincha/Maariv" took its name from the first of those (Dec 23, the
  // second set-aside batch).
  return lines.find((l) => ` ${plain(l)} ` === q) ?? lines.find((l) => ` ${plain(l)} `.includes(q)) ?? null
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WRITTEN_DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b|\b(\d{1,2})\/(\d{1,2})\b/gi
/** A page that says its dates cover more days than it writes out. */
const COVERS_MORE = /\bweek of\b|\bthis week\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\s*(?:[-–—]|to|through|thru)\s*(?:[a-z]+\.?\s+)?\d{1,2}\b|\b\d{1,2}\/\d{1,2}\s*[-–—]\s*\d{1,2}\/\d{1,2}\b/i
const DATES_ITSELF = /\b(?:today|tonight|tomorrow|this (?:shabb?[ao][st]h?|friday|saturday|sunday|monday|tuesday|wednesday|thursday|evening|morning))/i
/** A parsha by name ("Parshat Vayigash"), not the word in a heading. */
const NAMES_A_PARSHA = /\b[Pp]ar(?:a)?sh(?:a|ah|at|as)\s+[A-Z][a-z]/

/** The dates a page writes out with their month ("Thursday, December
 *  24", "Dec. 24th", "12/24"), each in the year nearest today. */
export function datesWritten(written: string, today: string): Set<string> {
  const out = new Set<string>()
  const year = Number(today.slice(0, 4))
  for (const m of written.matchAll(WRITTEN_DATE)) {
    const month = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : Number(m[3])
    const day = Number(m[2] ?? m[4])
    if (month < 1 || month > 12 || day < 1 || day > 31) continue
    const near = [year - 1, year, year + 1]
      .map((y) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
      .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0]
    out.add(near)
  }
  return out
}

/** A usual time written again as a dated one. A page that lists dates of
 *  its own ("Thursday, December 24: Minyan at 8:30AM", for a holiday
 *  week) beside its usual times had the usual times written onto the days
 *  between as well: "Tue Dec 22 7:00 AM", from "Tuesdays 7AM" (Dec 23, the
 *  second set-aside batch). A time on a date the page doesn't write out,
 *  at the hour of a usual time the same reading gives for that weekday,
 *  is that usual time again and is left out; the usual time stands.
 *  Unless its own line or the one above dates it in words ("Today", "This
 *  Shabbat", a parsha), or the page says its dates cover more days than
 *  it writes ("Week of", "December 21 - 24"). A calendar's own times are
 *  never touched: it gives no usual times to be written again (a month's
 *  grid writes most of its dates as a bare number). */
function withoutUsualAsDated(times: ReadRegularTime[], written: string | null, today: string): ReadRegularTime[] {
  if (written === null || COVERS_MORE.test(written)) return times
  const usual = times.filter((t) => !t.date)
  if (!usual.length) return times
  const given = datesWritten(written, today)
  const lines = written.split('\n')
  const datedInWords = (quote: string) => {
    const q = ` ${plain(quote)} `
    const i = lines.findIndex((l) => ` ${plain(l)} `.includes(q))
    const near = i >= 0 ? `${lines[i - 1] ?? ''}\n${lines[i]}` : quote
    return DATES_ITSELF.test(`${quote}\n${near}`) || NAMES_A_PARSHA.test(near)
  }
  const weekday = (date: string) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${date}T12:00:00Z`).getUTCDay()]
  const again = (t: ReadRegularTime) => usual.some((u) => u.tefillah === t.tefillah && (u.days as readonly string[]).includes(weekday(t.date!)) && sameClock(u.time, t.time) && u.anchor === t.anchor)
  return times.filter((t) => !t.date || given.has(t.date) || !again(t) || datedInWords(t.quote ?? ''))
}

/** A minyan's time in words on a date that has that minyan at a time
 *  says nothing more: "Time based on that week's Candle Lighting Time"
 *  beside Friday's own 4:30pm. */
function withoutWordsBesideATime(times: ReadRegularTime[]): ReadRegularTime[] {
  const timed = (t: ReadRegularTime) => !!t.anchor || Number.isFinite(parseTimeToMinutes(t.time))
  return times.filter((t) => !t.date || timed(t) || !times.some((o) => o !== t && o.date === t.date && timed(o) && sameMinyan(o.tefillah, t.tefillah)))
}

/** The most times one reading keeps: six weeks of a shul's month calendar
 *  at up to ten a day, more than shulPageRead's PAGE_WEEKS asks. A cap of 80 stopped
 *  New Rochelle's month at Dec 30 (Dec 19). */
const MOST_TIMES = 420

/** A usual minyan the message gives for no days and with no time, only
 *  words in place of one, is a weekday one: B'nai Abraham's "Evening –
 *  Mincha & Maariv: Please call (215) 238-2100 to find out if there will
 *  be an evening minyan" came back with no days and was dropped, so the
 *  listing said there was none (Dec 20). Friday's evening is Kabbalas
 *  Shabbos and Shabbos has its own. */
/** A line naming a day of the week, Shabbos, or days of their own. */
const NAMES_A_DAY = /\b(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?\b|\b(?:shabb?[ao][st]h?|weekdays?|daily|every ?day|rosh chodesh|holidays?|yom tov|festivals?)\b/i

function unsaidDays(tefillah: Tefillah | undefined, time: string): MinyanDayKey[] {
  if (Number.isFinite(parseTimeToMinutes(time)) || readSunsetTime(time) !== null || FROM_A_ZMAN.test(time)) return []
  if (tefillah === 'mincha' || tefillah === 'maariv' || tefillah === 'mincha_maariv') return ['sun', 'mon', 'tue', 'wed', 'thu']
  if (tefillah === 'shacharis') return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri']
  return []
}

/**
 * What the AI said about a shul's regular times, kept to what holds up: a
 * known tefillah, real weekdays or a date among the days ahead, a time,
 * and the message's own words for it (from pasted text, words that are in
 * the text). A "week" covers at most 8 days, all of them ahead.
 */
/** The line just above a time's own line, skipping blank ones; empty
 *  when the time's line isn't found or is the page's first. */
function lineAbove(written: string | null, quote: string): string {
  if (written === null) return ''
  const lines = written.split('\n')
  const line = lineOf(written, quote)
  const at = line === null ? -1 : lines.indexOf(line)
  return at > 0 ? (lines.slice(0, at).reverse().find((l) => l.trim()) ?? '') : ''
}

/** The short line just above a time's own line: a calendar writes an
 *  entry's name there ("Friday Night Services" over "Friday, Dec 25th
 *  6:15p to 7:00p"). Empty when there is none or it is a sentence. */
function headingAbove(written: string | null, quote: string): string {
  const above = lineAbove(written, quote)
  // A name, not another entry: a line with a time of its own heads nothing.
  return above.length <= 60 && !/\d{1,2}:\d\d|\b\d{1,2}\s*[ap]\.?m\b/i.test(above) ? above.trim() : ''
}

/** The secular holidays that fall on one date every year. */
const FIXED_HOLIDAYS: [RegExp, string][] = [
  [/\bnew year['’]?s(?: day)?\b/i, '01-01'],
  [/\bjuneteenth\b/i, '06-19'],
  [/\bindependence day\b|\bjuly (?:4|fourth)\b|\bfourth of july\b/i, '07-04'],
  [/\bveterans?['’]? day\b/i, '11-11'],
  [/\bchristmas(?: day)?\b/i, '12-25'],
]

/** A line that names several holidays is each one's. "8:45 AM Sunday and
 *  secular holidays: New Year's Day, … and Christmas Day", read on
 *  December 23, came back for January 1 and not for the 25th, at two
 *  shuls (Dec 23, the fourth set-aside batch; judged missed). Where a
 *  time was read onto one of the holidays its line names, it is given
 *  to the others the line names that fall in the days asked about and
 *  have no such prayer of their own from that line. */
export function forNamedHolidays(times: readonly unknown[], dates: readonly string[]): unknown[] {
  const out = [...times]
  for (const t of times) {
    if (!t || typeof t !== 'object') continue
    const x = t as { date?: unknown; quote?: unknown; tefillah?: unknown }
    if (typeof x.date !== 'string' || !DATE_RE.test(x.date) || typeof x.quote !== 'string') continue
    const named = FIXED_HOLIDAYS.filter(([re]) => re.test(x.quote as string)).map(([, day]) => day)
    if (named.length < 2 || !named.includes(x.date.slice(5))) continue
    for (const date of dates) {
      if (date === x.date || !named.includes(date.slice(5))) continue
      if (!out.some((o) => !!o && typeof o === 'object' && (o as { date?: unknown }).date === date && (o as { tefillah?: unknown }).tefillah === x.tefillah && (o as { quote?: unknown }).quote === x.quote)) out.push({ ...x, date })
    }
  }
  return out
}

/** A time that leans on a minyan the page doesn't give. "Maariv (Sun-Thu):
 *  After Mincha", on a page whose Mincha hadn't loaded ("Loading..."),
 *  came back as two dated lines saying "After Mincha", with no Mincha
 *  anywhere (Dec 23, the fourth set-aside batch; judged wrong). Beside
 *  the Mincha it follows the same words are a real answer, and stay. */
function withoutLeaningOnNothing(times: ReadRegularTime[]): ReadRegularTime[] {
  const LEANS = /^(?:immediately\s+|right\s+|directly\s+)?(?:after|following)\s+(shac?h[ae]ri[st]|minch[ao]h?|minhah?|ma['’]?ariv|arvit|kabb?al[ao][st])/i
  const family = (word: string): string => (/^sha/i.test(word) ? 'shacharis' : /^min/i.test(word) ? 'mincha' : /^kab/i.test(word) ? 'kabbalas' : 'maariv')
  return times.filter((t) => {
    if (t.anchor || /\d/.test(t.time)) return true
    const on = LEANS.exec(t.time.trim())
    if (!on) return true
    const leansOn = family(on[1])
    return times.some((o) => o !== t && o.tefillah.includes(leansOn) && (o.anchor || /\d/.test(o.time)))
  })
}

/** A time a month's grid gives "for the week" in one day's box is each
 *  weekday's from that day to Thursday: Young Israel of Greater Miami's
 *  "Mincha for the week: 5:25" sits in Sunday's box, and came back as
 *  Sunday's alone on four runs of five, on either model (Dec 23; judged
 *  missed). Only a day that has no time of that prayer of its own, and
 *  never Friday, whose Mincha goes by candle lighting. The page says the
 *  week; this writes its days out, and adds no time it doesn't give. */
export function forTheWeek(times: readonly unknown[]): unknown[] {
  const out = [...times]
  const has = (date: string, tefillah: unknown) => out.some((o) => !!o && typeof o === 'object' && (o as { date?: unknown }).date === date && (o as { tefillah?: unknown }).tefillah === tefillah)
  for (const t of times) {
    if (!t || typeof t !== 'object') continue
    const x = t as { date?: unknown; quote?: unknown; tefillah?: unknown }
    if (typeof x.date !== 'string' || !DATE_RE.test(x.date) || typeof x.quote !== 'string' || !/\bfor the week\b/i.test(x.quote)) continue
    const day = new Date(`${x.date}T12:00:00Z`).getUTCDay()
    for (let on = day + 1; on <= 4; on++) {
      const date = new Date(Date.parse(`${x.date}T12:00:00Z`) + (on - day) * 86_400_000).toISOString().slice(0, 10)
      if (!has(date, x.tefillah)) out.push({ ...x, date })
    }
  }
  return out
}

export function tidyRegularReading(raw: unknown, source: ScheduleSource, { today, days }: ReadingDays, newId: () => string): RegularReading {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  // Days before today are there only to place an old message's "this
  // Shabbos": a time on one is past.
  const ahead = new Set(days.filter((d) => d.date >= today).map((d) => d.date))
  const yearOn = new Date(Date.parse(`${today}T12:00:00Z`) + 366 * 86_400_000).toISOString().slice(0, 10)
  const text = 'text' in source ? ` ${plain(source.text)} ` : null
  // A link is checked against the words as written: a picture's or a
  // PDF's can't be, so neither gives one.
  // And a PDF's own words, where it has them (pdfWords.ts): the lines
  // name their prayers as a page's do. A quote the words don't hold is
  // still kept, as a PDF's always was: its words come out of the file in
  // an order a reader's eye doesn't follow. And they are only for a
  // line's name and note: what counts the page's dates, its links or a
  // time written twice goes by a page's own text (\`onThePage\`). A
  // month's grid in a PDF writes its dates as bare numbers, and with its
  // words given to those rules its dated Minchas were dropped as the
  // usual one written again (the exam, Dec 23).
  const written = 'text' in source ? source.text : 'pdf' in source && source.words ? source.words : null
  const onThePage = 'text' in source ? source.text : null
  const times: ReadRegularTime[] = []
  const counted = new Map<ReadRegularTime, number>()
  const besideTime = new Set<ReadRegularTime>()
  for (const t of Array.isArray(body.times) ? forNamedHolidays(forTheWeek(body.times), days.map((d) => d.date)).slice(0, MOST_TIMES) : []) {
    if (!t || typeof t !== 'object') continue
    const x = t as Record<string, unknown>
    // A mark written beside a time, "5:05(S)", is that minyan's note:
    // Young Israel of Hillcrest's calendar has an (S) minyan beside its
    // main one all Shabbos, with no key to say what S is (Dec 19).
    const given = str(x.time, MAX_TIME)
    const marked = given?.match(/^(\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?)\s*(\([a-z]{1,3}\))$/i)
    const time = marked ? marked[1].trim() : given
    const quote = typeof x.quote === 'string' ? x.quote.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
    // Its name from the page's whole line where there is one: a quote can
    // be a piece of it (Mekor's "Ma’ariv 7:00 PM").
    // Words that say no time was found aren't a time in words: "Not
    // given" and "Times change weekly" came back as lines (Dec 22, the
    // set-aside shuls).
    if (time && NOT_A_TIME.test(time.trim())) continue
    const named = maarivOnlyWhereSaid(namedByLine(morningMinyan(WEEK_TEFILLAH_ORDER.find((o) => o === x.tefillah) as Tefillah | undefined, time, quote), clauseOf(lineOf(written, quote), quote)), onThePage, quote)
    const tefillah = eveningService(named, time, typeof x.date === 'string' ? x.date : null, Array.isArray(x.days) ? x.days : [], lineOf(written, quote) ?? quote, headingAbove(written, quote))
    // A one-off can be months ahead (Thanksgiving); a week's dates are
    // checked against the days ahead below.
    // Kabbalas Shabbos is Friday night's, whatever day it came back on:
    // "Mincha, Kabbalas Shabbos, and Maariv at Shul" was filed on the
    // Saturday (Dec 23, the second set-aside batch). Not a line that
    // itself names Saturday: that isn't Kabbalas Shabbos, and is left.
    const fridays = !!tefillah && FRIDAY_NIGHT.includes(tefillah) && !/\bsat(?:urday)?s?\b/i.test(quote)
    // So is a Mincha at candle lighting: a bulletin's "Next Shabbos …
    // Minchah, Candle Lighting 4:30 pm" was filed on the Saturday (Dec 23,
    // the third set-aside batch; judged wrong, on every run since).
    const atCandles = !!tefillah && /^mincha/.test(tefillah) && !!time && /\d/.test(time) && /\bcandle[\s-]*lighting\b/i.test(`${quote} ${lineOf(written, quote) ?? ''}`) && !/\bsat(?:urday)?s?\b/i.test(quote)
    const saidDate = typeof x.date === 'string' && DATE_RE.test(x.date) ? ((fridays || atCandles) && new Date(`${x.date}T12:00:00Z`).getUTCDay() === 6 ? dayBefore(x.date) : x.date) : null
    const date = saidDate && saidDate >= today && saidDate <= yearOn ? saidDate : undefined
    if (fridays && saidDate && !date) continue
    // Yom Tov never from a line about the other holidays: "Sundays & Legal
    // Holidays" is no festival (Riverdale, Dec 19).
    // Nor from a line about Chol HaMoed that names no festival.
    const line = lineOf(written, quote) ?? quote
    const notYomTov = SECULAR_HOLIDAYS.test(quote) || ((CHOL_HAMOED.test(line) || NOT_FESTIVALS.test(line)) && !FESTIVAL.test(line))
    const givenDays = [...new Set((Array.isArray(x.days) ? x.days : []).filter(isUsualDayKey).filter((d) => !(notYomTov && d === 'yom_tov')).map((d) => (fridays && d === 'sat' ? ('fri' as const) : d)))]
    // Words in place of a time, on a line that names no day, given for
    // weekdays and Shabbos at once, are the weekdays': one read in three
    // gave B'nai Abraham's "call to find out" Saturday too, over Shabbos's
    // own time (Dec 20). Under a Shabbos heading it's Saturday's alone,
    // and stays.
    const mixed = givenDays.includes('sat') && givenDays.some((d) => ['sun', 'mon', 'tue', 'wed', 'thu'].includes(d))
    const unsaid = mixed && !date && body.kind !== 'week' && time && !NAMES_A_DAY.test(line) ? unsaidDays(tefillah, time) : []
    const weekdays = unsaid.length ? unsaid : givenDays.length || date || body.kind === 'week' || !time ? givenDays : unsaidDays(tefillah, time)
    if (!tefillah || !time || !quote || (!date && weekdays.length === 0)) continue
    if ('text' in source && !quotedIn(source.text, quote)) continue
    if (date && !onDayNamed(date, quote)) continue
    // A time's season goes where the rest of the guide reads it, its note
    // ("Winter only", seasonFromNotes), unless the note already says.
    const noted = noteOf(x.notes, 120)
    const said = marked && !noted?.includes(marked[2]) ? (noted ? `${marked[2]} ${noted}` : marked[2]) : noted
    const season = x.season === 'summer' || x.season === 'winter' ? x.season : null
    const seasoned = season && !/\b(?:summer|winter)\s+only\b/i.test(said ?? '') ? `${season === 'summer' ? 'Summer' : 'Winter'} only${said ? `- ${said}` : ''}` : said
    // A dated service held online only, or hybrid, says so when its own
    // line does (heldAsNote).
    const asNoted = date ? heldAsNote(lineOf(written, quote), seasoned) : seasoned
    // What a website says that isn't its weekly davening, read as if it
    // were, whatever the AI was told (the Oct 21 dry run: a monthly young
    // families service, the OU's daily Tehillim call, a Tuesday class).
    // A service not held every week ("twice a month", "the first Friday
    // of the month") is given on its weekday with a note that says so, for
    // its grey Some weeks mark (davening.ts, isSomeWeeks; the user, Dec
    // 22). Until then it was left out. Its note is made to say it when the
    // words were only on the page's line.
    const someWeeks = !date && NOT_EVERY_WEEK.test(`${quote} ${asNoted ?? ''}`)
    // The page's own words for how often ("Every other Shabbos", "1st
    // Saturday of each month"), which say more than "Some weeks" would.
    const howOften = (NOT_EVERY_WEEK.exec(quote)?.[0] ?? SOME_WEEKS_MARK).replace(/^./, (c) => c.toUpperCase())
    const notes = someWeeks && !NOT_EVERY_WEEK.test(asNoted ?? '') ? (asNoted ? `${howOften}: ${asNoted}` : howOften) : asNoted
    // Only a named prayer: a monthly young-families service or a class is
    // a program, and stays out as before (the Oct 21 dry run).
    if (someWeeks && tefillah === 'other') continue
    // Nor a children's service that meets some weeks (Kol Tzedek's Tot
    // Shabbat, "1st and 3rd Saturdays of every month", read as a second
    // Shacharis): a program, not a minyan.
    if (someWeeks && CHILDRENS_SERVICE.test(`${quote} ${notes ?? ''}`)) continue
    // A service for tots is a program whenever it is held: "Tot Shabbat"
    // on a calendar's date came back as that Shabbos's Shacharis, on three
    // shuls' pages (Dec 23, the third set-aside batch). Only tots: a youth
    // or a teen minyan is a minyan.
    if (TOTS_SERVICE.test(`${quote} ${lineOf(written, quote) ?? ''} ${notes ?? ''}`)) continue
    if (!date && NAMES_A_DATE.test(quote)) continue
    if (tefillah === 'other' && NOT_DAVENING.test(`${quote} ${notes ?? ''}`)) continue
    const unsure = str(x.unsure, 200)
    const occasion = date ? str(x.occasion, 40) : null
    // Its links, only as the message writes them (minyanLinks.ts): a
    // group link is a sign-up minyan's.
    const signUpLink = linkFromMessage(x.signUpLink, onThePage, isGroupLink)
    const joinLink = linkFromMessage(x.joinLink, onThePage, isJoinLink)
    const signUp = x.signUp === true || !!signUpLink
    // The same time given twice (a page's summary and its detail) is one
    // time on all the days either gives, not a second minyan.
    const at = asRegularTime(tefillah, time)
    // Who a time counted from another is for ("Sephardi - 5 minutes
    // before listed time"); never a time counted from a zman, whose line
    // names only its tefillah: Hollywood Beach's "SHABBAT MINCHAH: 20 min.
    // before sunset" came out "at SHABBAT MINCHAH" (Dec 19).
    const where = str(x.where, 80) ?? (!at.anchor && countedFromAnother(time) ? (quote.match(COUNTED_FOR)?.[1].trim() ?? null) : null)
    // "Sephardi - 5 minutes before listed time": a time counted from
    // another of the message's times, not a zman. It is worked out from
    // that time once all are read (workOutCounted): Shomrai Emunah's
    // sheet, Dec 18, gave it as a Mincha whose time read "5 minutes
    // before listed time".
    const by = !at.anchor && !Number.isFinite(parseTimeToMinutes(at.time)) && countedFromAnother(at.time) ? countedBy(at.time) : undefined
    if (by === null) continue
    // Not across seasons: 7:00 PM in summer and in winter is two times.
    // Nor two lines of one date: a calendar lists each minyan once, so
    // Sons of Israel's "9:00am Sephardic Minyan" and "9:00am Main
    // Sanctuary Minyan" are two (Nov 25: they were one, with no name).
    // A dated line the page writes more than once, under two headings
    // and with nothing else to tell them apart, is that many minyanim:
    // Shomrai Emunah's davening page has "Mincha/Maariv 4:30pm" twice on
    // Friday, in two places (Dec 18).
    const sameLine = date ? times.filter((o) => o.date === date && o.tefillah === tefillah && o.quote === quote).length : 0
    const twice = sameLine > 0 && onThePage != null && sameLine < timesWritten(onThePage, quote)
    const twin = !twice && times.find(
      (o) =>
        o.tefillah === tefillah &&
        o.date === date &&
        (!date || o.quote === quote) &&
        // One clock however it's written: Young Israel of Teaneck's
        // "Sunday 7:00, 8:00 & 9:00" beside its "SUN 7:00/8:00/9:00 AM"
        // came back "7:00" and "7:00 AM" in some reads, so the same three
        // minyanim twice, 16 lines one read and 10 the next (Dec 19).
        sameClock(o.time, at.time) &&
        o.anchor === at.anchor &&
        o.offsetMinutes === at.offsetMinutes &&
        seasonNote(o.notes) === seasonNote(notes ?? undefined) &&
        // Two that each say which they are, differently, are two minyanim
        // at one time (Shomrai Emunah's two 9:15 Shabbos Shacharis, Dec 18).
        !differ(o.where, where) &&
        !differ(o.notes, notes) &&
        // Nor one named for who it's for or its nusach beside one that
        // isn't: Sons of Israel's teen Maariv and its Maariv, both
        // "within 5 minutes of the time for Havdalah" (Dec 20).
        knownName(o.notes) === knownName(notes) &&
        // A minyan marked "(S)" beside its time is another minyan than
        // the one at that time unmarked (Hillcrest's 8:45(S) and 8:45AM).
        markOf(o.notes) === markOf(notes) &&
        // Nor Friday's Mincha with the weekdays' at the same time: joined,
        // the row keeps the weekdays' words, and a weekday Mincha whose
        // line doesn't name Friday loses Friday (fridayOnItsOwn). The
        // Cherry Hill Kollel's "Mincha Friday 1:45pm" went that way (Dec
        // 22, judged missed).
        !(tefillah === 'mincha' && !date && weekdays.includes('fri') && namesFriday(quote) && !namesFriday(o.quote)),
    )
    if (twin) {
      twin.days = [...new Set([...twin.days, ...(date ? [] : weekdays)])]
      if (signUp) twin.signUp = true
      if (signUpLink && !twin.signUpLink) twin.signUpLink = signUpLink
      if (joinLink && !twin.joinLink) twin.joinLink = joinLink
      if (where && !twin.where) twin.where = where
      continue
    }
    const row: ReadRegularTime = {
      id: newId(),
      tefillah,
      days: date ? [] : weekdays,
      ...(date ? { date } : {}),
      ...(occasion ? { occasion } : {}),
      ...at,
      ...(notes ? { notes } : {}),
      quote,
      checked: text !== null,
      ...(unsure ? { unsure } : {}),
      ...(signUp ? { signUp: true as const } : {}),
      ...(signUpLink ? { signUpLink } : {}),
      ...(joinLink ? { joinLink } : {}),
      ...(where ? { where } : {}),
    }
    times.push(row)
    if (marked) besideTime.add(row)
    if (by !== undefined) counted.set(row, by)
  }
  times.splice(0, times.length, ...withoutLeaningOnNothing(withoutWordsBesideATime(withoutUsualAsDated(workOutCounted(times, counted, onThePage), onThePage, today))))
  joinEvening(times)
  unmarkedTwice(times, besideTime)
  minyanBeside(times)
  namedApart(times)
  knownAs(times, written)
  namedService(times, written)
  fridayOnItsOwn(times)
  // A date beats the mark: when the message names the dates a monthly
  // service is held on ("Services are held the 1st Saturday of each
  // month… Next services: Saturday, November 7th"), those are its times,
  // and it isn't kept as a usual time as well. Only a once-a-month
  // service: Kol Tzedek holds two Friday nights a month and names the
  // dates of one monthly Shabbat Zimra among them, which aren't all of
  // its Friday nights (Dec 22: the Friday night was dropped for them).
  const first = (t: { tefillah: string }) => t.tefillah.split('_')[0]
  times.splice(0, times.length, ...times.filter((t) => t.date || !ONCE_A_MONTH.test(t.notes ?? '') || !times.some((d) => d.date && first(d) === first(t))))
  const dated = times.filter((t) => t.date).map((t) => t.date!).sort()
  let kind: RegularReading['kind'] = body.kind === 'week' ? 'week' : 'schedule'
  let from = typeof body.from === 'string' && ahead.has(body.from) ? body.from : (dated.find((d) => ahead.has(d)) ?? null)
  let to = typeof body.to === 'string' && ahead.has(body.to) ? body.to : ([...dated].reverse().find((d) => ahead.has(d)) ?? null)
  if (from && to && from > to) [from, to] = [to, from]
  // A time given "for the week" runs to its Thursday (forTheWeek), past
  // the last date the reading named: the week ends there, not at the box
  // the words were in.
  const weeksEnd = times.filter((t) => t.date && ahead.has(t.date) && /\bfor the week\b/i.test(t.quote)).map((t) => t.date!).sort().at(-1)
  if (to && weeksEnd && weeksEnd > to) to = weeksEnd
  // A week runs no wider than its dated times: Bais Medrash's "Week of
  // December 20" came back to Shabbos the 26th with no time on it, nine
  // days, and was thrown away as no week (Dec 18).
  const inRange = dated.filter((d) => ahead.has(d) && from && to && d >= from && d <= to)
  if (body.kind === 'week' && inRange.length && from && to && datesBetween(from, to).at(-1) !== to) {
    if (from < inRange[0]) from = inRange[0]
    if (to > inRange.at(-1)!) to = inRange.at(-1)!
  }
  // A week is its dated times: none, or more than 8 days, and it isn't one.
  if (kind === 'week' && (!from || !to || datesBetween(from, to).at(-1) !== to)) kind = 'schedule'
  const weekTimes = kind === 'week' ? times.filter((t) => t.date && t.date >= from! && t.date <= to!) : times
  // What the shul watch asked besides (DESCRIBE): only when answered.
  const shape = body.shape === 'schedule' || body.shape === 'highlight' || body.shape === 'event' ? body.shape : null
  const cancelled = (Array.isArray(body.cancelled) ? body.cancelled : []).flatMap((c): NonNullable<RegularReading['cancelled']> => {
    if (!c || typeof c !== 'object') return []
    const x = c as Record<string, unknown>
    const quote = typeof x.quote === 'string' ? x.quote.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
    const tefillah = WEEK_TEFILLAH_ORDER.find((o) => o === x.tefillah)
    if (typeof x.date !== 'string' || !ahead.has(x.date) || !quote || (text !== null && !text.includes(` ${plain(quote)} `))) return []
    return [{ date: x.date, ...(tefillah ? { tefillah } : {}), quote }]
  })
  return {
    ...(shape ? { shape, heading: str(body.heading, 120), cancelled } : {}),
    kind,
    complete: body.complete === true,
    season: body.season === 'winter' || body.season === 'summer' ? body.season : null,
    title: str(body.title, 60),
    startsOn: typeof body.startsOn === 'string' && DATE_RE.test(body.startsOn) && body.startsOn >= today ? body.startsOn : null,
    from: kind === 'week' ? from : null,
    to: kind === 'week' ? to : null,
    times: weekTimes,
    ...(kind === 'week' && body.namesDates === true ? { namesDates: true as const } : {}),
    ...seenByOne(body.seenOnce, weekTimes, (other) => tidyRegularReading(other, source, { today, days }, newId).times),
  }
}

/** The day and time a minyan is at, a weekday at a time: a reading that
 *  dates it and one that gives it as usual are speaking of one minyan. */
const slotsOf = (t: ReadRegularTime): string[] => {
  const at = t.anchor ? `${t.anchor}${t.offsetMinutes ?? 0}` : Number.isFinite(parseTimeToMinutes(t.time)) ? String(parseTimeToMinutes(t.time)) : t.time.trim().toLowerCase()
  const on = t.date ? [['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${t.date}T12:00:00Z`).getUTCDay()]] : t.days
  return on.map((d) => `${d}|${at}`)
}

/** What one reading saw and the others didn't. The watch reads the same
 *  words two or three times and keeps what two agree on; until Dec 23 a
 *  line only one gave was dropped and nobody heard of it. Anshe Emet's
 *  "Friday Evening Service at 6PM • Saturday Morning Service at 9:30AM",
 *  in a page's menu, was read on one pass in three, on run after run
 *  (the exam). The user, Dec 23: "build the one reading saw this flag".
 *  The other readings are kept beside the agreed one (readRegular), and
 *  a minyan of theirs at a day and time the agreed reading has nothing
 *  at is given here, for a person to check. Never filed: a reading that
 *  names a minyan differently, or gives it other days, isn't this. */
function seenByOne(others: unknown, agreed: readonly ReadRegularTime[], tidied: (other: unknown) => ReadRegularTime[]): { seenOnce?: ReadRegularTime[] } {
  if (!Array.isArray(others) || !others.length) return {}
  const have = new Set(agreed.flatMap(slotsOf))
  const once: ReadRegularTime[] = []
  for (const other of others.slice(0, 3)) {
    if (!other || typeof other !== 'object') continue
    for (const t of tidied({ ...(other as Record<string, unknown>), seenOnce: undefined })) {
      const slots = slotsOf(t)
      // Only a time a person can check: a clock, or a rule from a zman.
      // One reading's "View our Minyan schedule during the holidays" as
      // a time, and "every morning", were flagged on the first run.
      if (!t.anchor && !/\d/.test(t.time)) continue
      if (!slots.length || slots.some((sl) => have.has(sl))) continue
      for (const sl of slots) have.add(sl)
      once.push(t)
    }
  }
  return once.length ? { seenOnce: once } : {}
}

/** "Mincha / Kabbalat Shabbat / Ma'ariv 7:00 PM" is one minyan, however
 *  the AI splits it: Mekor's website, read three times on Oct 21, came
 *  back as Kabbalas Shabbos and Mincha & Maariv, then as Mincha, Maariv
 *  and Kabbalas Shabbos, each at 7:00 PM. Evening prayers at one time on
 *  the same days, in the same season, are the shul's Mincha & Maariv. */
function joinEvening(times: ReadRegularTime[]): void {
  const at = (t: ReadRegularTime) =>
    JSON.stringify([t.date ?? null, [...t.days].sort(), t.time, t.anchor ?? null, t.offsetMinutes ?? null, seasonNote(t.notes)])
  const groups = new Map<string, ReadRegularTime[]>()
  for (const t of times) if (EVENING.includes(t.tefillah)) groups.set(at(t), [...(groups.get(at(t)) ?? []), t])
  for (const group of groups.values()) {
    // Two of one tefillah at one time are two minyanim, not one Mincha &
    // Maariv: Sons of Israel's Teen Minyan and its Mincha, both 4:00pm
    // (Nov 25).
    if (new Set(group.map((t) => t.tefillah)).size < 2) continue
    const [keep, ...rest] = group
    // With Kabbalas Shabbos it's named for it (namedByLine): with Mincha
    // too, Mincha & Kabbalas Shabbos.
    const named = (...of: Tefillah[]) => group.some((t) => of.includes(t.tefillah))
    const withMaariv = named('maariv', 'mincha_maariv', 'kabbalas_shabbos_maariv', 'mincha_kabbalas_shabbos_maariv')
    const tefillah: Tefillah = named(...FRIDAY_NIGHT)
      ? named('mincha', 'mincha_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv') ? (withMaariv ? 'mincha_kabbalas_shabbos_maariv' : 'mincha_kabbalas_shabbos') : withMaariv ? 'kabbalas_shabbos_maariv' : 'kabbalas_shabbos'
      : 'mincha_maariv'
    const notes = keep.notes ?? ''
    Object.assign(keep, {
      tefillah,
      ...(notes ? { notes } : {}),
      ...(rest.some((t) => t.unsure) && !keep.unsure ? { unsure: rest.find((t) => t.unsure)!.unsure } : {}),
      ...(group.some((t) => t.signUp) ? { signUp: true } : {}),
      ...(!keep.signUpLink && rest.some((t) => t.signUpLink) ? { signUpLink: rest.find((t) => t.signUpLink)!.signUpLink } : {}),
      ...(!keep.joinLink && rest.some((t) => t.joinLink) ? { joinLink: rest.find((t) => t.joinLink)!.joinLink } : {}),
      ...(!keep.where && rest.some((t) => t.where) ? { where: rest.find((t) => t.where)!.where } : {}),
    })
    for (const t of rest) times.splice(times.indexOf(t), 1)
  }
}

/** A usual time with no note on days a marked one at the same clock
 *  covers is that minyan written without its room: Young Israel of
 *  Teaneck's summary gives "SUN 7:00/8:00/9:00 AM (MS)" and its list
 *  below "Sunday 7:00, 8:00 & 9:00", one set of minyanim (the user, Dec
 *  19: "I wouldn't say they are separate minyanim"). Its other days stay.
 *  Not a mark written beside its time, or a dated time: Hillcrest's
 *  "8:45(S), 8:45AM" is two minyanim. */
function unmarkedTwice(times: ReadRegularTime[], besideTime: ReadonlySet<ReadRegularTime>): void {
  for (const t of [...times]) {
    if (t.date || t.notes) continue
    const marked = times.filter((o) => o !== t && !o.date && markOf(o.notes) && !besideTime.has(o) && o.tefillah === t.tefillah && sameClock(o.time, t.time) && o.anchor === t.anchor && o.offsetMinutes === t.offsetMinutes)
    if (!marked.length) continue
    const left = t.days.filter((d) => !marked.some((o) => o.days.includes(d)))
    if (left.length === t.days.length) continue
    if (left.length) t.days = left
    else times.splice(times.indexOf(t), 1)
  }
}

/** What a minyan is known as, beyond its time: its nusach, who it's for,
 *  its own room. Written out as the page names it. */
const KNOWN_AS: [RegExp, (m: string) => string][] = [
  [/\b(?:Sephard(?:i|ic)?|Sefard(?:i|ic)?|Ashkenaz(?:i|ic)?|Nusach Ari|Edot Mizrach|Edut Mizrach)\b/i, (m) => m.replace(/\b\w/g, (c) => c.toUpperCase())],
  [/\bYoung Prof(?:essionals?|s?\.)(?=\W|$)/i, () => 'Young Professionals'],
  [/\b(?:Teen|Youth|Beginners?)\b/i, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase()],
  [/\b(?:Beis|Bais|Beit|Bet) (?:Midrash|Medrash|Hamidrash)\b/i, (m) => m.replace(/\b\w/g, (c) => c.toUpperCase())],
]

/** The name a note gives its minyan from KNOWN_AS ("teen"), if any. */
function knownName(notes: string | null | undefined): string | null {
  for (const [re] of KNOWN_AS) {
    const m = notes?.match(re)?.[0]
    if (m) return m.toLowerCase()
  }
  return null
}

/** A minyan its own line names by its nusach, who it's for or its own
 *  room says so, as the reader is told and didn't always: Forest Hills'
 *  "a Sephardic Minyan… in the Ballroom at 8:30AM" and New Rochelle's
 *  "8:45am Sephardic" came back with no note (the user, Dec 19: "should
 *  say 8:45 is sephardic"). Only a line of one time: a paragraph of
 *  several says nothing of which. */
function knownAs(times: ReadRegularTime[], written: string | null): void {
  for (const t of times) {
    if (t.notes) continue
    const line = clauseOf(lineOf(written, t.quote), t.quote)
    for (const text of new Set([t.quote, line])) {
      if ((text.match(/\b\d{1,2}:\d{2}/g) ?? []).length > 1) continue
      const names = KNOWN_AS.flatMap(([re, say]) => {
        const m = text.match(re)?.[0]
        return m ? [say(m)] : []
      })
      if (names.length) {
        t.notes = names.join(', ')
        break
      }
    }
  }
}

/** A service for families or children, kept as a minyan, says what it is.
 *  The user, Dec 23, of "Shacharis Sat 10:30 AM (Hoffberger Chapel; meets
 *  weekly during the school year)", under the heading "Family Service":
 *  "if in I think we need to be clear what it is". Its name is on its own
 *  line or the heading just above it; the note begins with it. */
const NAMED_SERVICE = /\b(?:family|children[’']?s|junior|learners[’']?) (?:service|congregation)\b/i
function namedService(times: ReadRegularTime[], written: string | null): void {
  const lines = written?.split('\n') ?? []
  for (const t of times) {
    const q = ` ${plain(t.quote)} `
    const i = lines.findIndex((l) => l.length <= 200 && ` ${plain(l)} `.includes(q))
    const above = i > 0 && lines[i - 1].trim().split(/\s+/).length <= 5 ? lines[i - 1] : ''
    const name = (t.quote.match(NAMED_SERVICE) ?? (i >= 0 ? lines[i].match(NAMED_SERVICE) : null) ?? above.match(NAMED_SERVICE))?.[0]
    if (!name || new RegExp(name.split(' ')[0], 'i').test(t.notes ?? '')) continue
    const said = name.replace(/\b\w/g, (c) => c.toUpperCase())
    t.notes = t.notes ? `${said}; ${t.notes}` : said
  }
}

/** A dated line that names only a minyan ("4:05pm Teen Minyan") is a
 *  minyan of the prayer the date has at that time: Sons of Israel's
 *  calendar has "4:05pm Teen Minyan" beside "4:05pm Mincha" each
 *  Shabbos, and the AI gave it as Other (Dec 20). Only when that date
 *  has one prayer at that time. */
function minyanBeside(times: ReadRegularTime[]): void {
  for (const t of times) {
    if (t.tefillah !== 'other' || !t.date || !/\bminyan\b/i.test(t.quote) || PRAYER_NAMED.test(t.quote)) continue
    const beside = new Set(times.filter((o) => o !== t && o.date === t.date && o.tefillah !== 'other' && sameClock(o.time, t.time)).map((o) => o.tefillah))
    if (beside.size !== 1) continue
    t.tefillah = [...beside][0]
    if (!t.notes) t.notes = nameInQuote(t.quote) ?? undefined
  }
}
const PRAYER_NAMED = /shac?h[ae]r|minch|\bminhah?\b|ma['’]?ariv|arvit|arbit|kab+[ao]l|musaf|neilah|selichos|selichot/i

/** Two minyanim at one time on one date, told apart by their names: one
 *  with no note takes its name from its line ("Sephardic Minyan"), so the
 *  week keeps both rather than one time with nothing to say which. */
function namedApart(times: ReadRegularTime[]): void {
  const at = (t: ReadRegularTime) => JSON.stringify([t.date, t.tefillah, t.time, t.anchor ?? null, t.offsetMinutes ?? null])
  const count = new Map<string, number>()
  for (const t of times) if (t.date) count.set(at(t), (count.get(at(t)) ?? 0) + 1)
  for (const t of times) {
    if (!t.date || t.notes || (count.get(at(t)) ?? 0) < 2) continue
    const name = nameInQuote(t.quote)
    if (name) t.notes = name
  }
  // Two lines that still name nothing are one minyan said twice, a day's
  // own line and the week's ("Sunday – Thursday 9:00 p.m."): Riverdale's
  // Sunday 9:00 Maariv came out twice (Dec 20). One line written twice
  // stays two (the same quote, which the reading already counted).
  const kept = new Set<string>()
  const once = times.filter((t) => {
    if (!t.date || t.notes || (count.get(at(t)) ?? 0) < 2) return true
    const k = `${at(t)}|${t.quote}`
    if ([...kept].some((o) => o.startsWith(`${at(t)}|`) && o !== k)) return false
    kept.add(k)
    return true
  })
  times.splice(0, times.length, ...once)
}

/** Whether a line names Friday: "Fri", "Friday", or F as a day ("M-F",
 *  "T/W/F"). */
/** Whether a line names Saturday night: "Sat", "Saturday", "Motzei
 *  Shabbos", "Motzash", or Shabbos itself. */
const namesSaturdayNight = (quote: string) => /\bsat|shab+[ao]s|shab+at|mo[tz]+[ae]?i|motzash/i.test(quote)
const namesFriday = (quote: string) => /fri/i.test(quote) || /(?:^|[^A-Za-z])F(?:[^A-Za-z]|$)/.test(quote)

/** A usual evening time for several days, Friday among them, isn't
 *  Friday's when the message gives Friday night its own time: Sons of
 *  Israel's "Weekdays: Approximately 15 minutes before shkiah" came back
 *  Monday to Friday, beside its Friday "Mincha followed by Kabbalat
 *  Shabbat" (Nov 25). An early Mincha that isn't Shabbos's stays
 *  (fridayIsShabbos). */
function fridayOnItsOwn(times: ReadRegularTime[]): void {
  const friday = (t: ReadRegularTime) => !t.date && EVENING.includes(t.tefillah) && fridayIsShabbos(t)
  // A Maariv over several days is Friday night's only when its line names
  // Friday: Teaneck's "Weekday Mincha/Maariv 8:00 pm" came back Monday to
  // Friday, hours into Shabbos (Dec 18). A Mincha alone can be Friday
  // afternoon's, so it keeps its days.
  for (const t of times) {
    if (!friday(t) || t.days.length < 2 || !t.days.includes('fri')) continue
    if ((t.tefillah === 'maariv' || t.tefillah === 'mincha_maariv') && !namesFriday(t.quote)) t.days = t.days.filter((d) => d !== 'fri')
  }
  // A Mincha over the weekdays is Friday's only when its line names
  // Friday, at any hour: Woodmere's "Daily Weekday Mincha: 1:00pm and
  // 3:00pm" came back Sunday to Friday, and a shul's Friday Mincha is part
  // of its Shabbos and often differs (the user, Dec 19). Not assumed; the
  // watch says it found none (fridayMinchaMissing).
  const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri'] as const
  for (const t of times) {
    if (t.date || t.tefillah !== 'mincha' || !weekdays.every((d) => t.days.includes(d))) continue
    if (!namesFriday(t.quote)) t.days = t.days.filter((d) => d !== 'fri')
  }
  // A weekday Maariv is Motzei Shabbos's only when its line names it:
  // Woodmere's "Daily Maariv: 6:00pm … 9:30pm" came back Sunday to
  // Thursday and Saturday (the user, Dec 20).
  for (const t of times) {
    if (t.date || t.tefillah !== 'maariv' || t.days.length < 2 || !t.days.includes('sat')) continue
    if (!namesSaturdayNight(t.quote)) t.days = t.days.filter((d) => d !== 'sat')
  }
  // A dated Maariv on a Friday, given by a line that also gives it on
  // the other weekdays and never names Friday, is a weekday's spread onto
  // Friday night, when a late Maariv "isn't a thing" (the user, Dec 20):
  // Bais Medrash's "Simcha Hall: 9:15 PM" and "10:00 PM", under a week
  // whose Shacharis runs Monday to Friday, came back on Friday the 25th.
  const onFriday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 5
  const spread = times.filter(
    (t) => t.date && t.tefillah === 'maariv' && onFriday(t.date) && !namesFriday(t.quote) &&
      times.some((o) => o.date && o.date !== t.date && !onFriday(o.date) && o.tefillah === 'maariv' && o.quote === t.quote && sameClock(o.time, t.time)),
  )
  if (spread.length) times.splice(0, times.length, ...times.filter((t) => !spread.includes(t)))
  if (!times.some((t) => friday(t) && t.days.length === 1 && t.days[0] === 'fri')) return
  for (const t of [...times]) {
    if (!friday(t) || t.days.length < 2 || !t.days.includes('fri')) continue
    t.days = t.days.filter((d) => d !== 'fri')
  }
}

/** How long one reading may take. A long calendar page is a long answer:
 *  Young Israel of Elkins Park's two weeks (36 lines) took 27 to 42
 *  seconds a call, measured Dec 22, against the 45 this was, and one call
 *  over it lost the whole page from an exam run. */
export const READER_TIMEOUT_MS = 75_000

async function callReader(messages: unknown[], opts: { apiKey: string; model: string; fetchImpl: typeof fetch }): Promise<unknown> {
  // Once more when the service failed (a 5xx, a 429, the connection),
  // which fails fast. Not when it refused the request, which it would
  // refuse again, and not when it ran out of time: a second 75 seconds on
  // each of a page's three readings would outlast the job that runs them
  // (300 seconds for every page it reads).
  try {
    return await callReaderOnce(messages, opts)
  } catch (err) {
    if (!(err instanceof Error) || !/Schedule reader: (?:5\d\d|429)|fetch failed|ECONNRESET|socket/i.test(err.message)) throw err
    return callReaderOnce(messages, opts)
  }
}

async function callReaderOnce(messages: unknown[], { apiKey, model, fetchImpl }: { apiKey: string; model: string; fetchImpl: typeof fetch }): Promise<unknown> {
  const asked = Date.now()
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, response_format: { type: 'json_object' } }),
    signal: AbortSignal.timeout(READER_TIMEOUT_MS),
  })
  const body = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[]; usage?: ModelUsage }
  noteAiRead({ reader: 'schedule', model, ms: Date.now() - asked, ok: res.ok, usage: body.usage })
  if (!res.ok) throw new Error(`Schedule reader: ${res.status}`)
  try {
    return JSON.parse(body.choices?.[0]?.message?.content ?? 'null')
  } catch {
    return null
  }
}

export async function readRegular(
  source: ScheduleSource,
  days: ReadingDays,
  shulName: string,
  {
    apiKey,
    model = DEFAULT_READER_MODEL,
    fetchImpl = fetch,
    newId = () => crypto.randomUUID(),
    describe = false,
    memo,
  }: {
    apiKey: string
    model?: string
    fetchImpl?: typeof fetch
    newId?: () => string
    describe?: boolean
    /** The watch's kept readings: the same words are given the reading
     *  they got before (readingMemo.ts). */
    memo?: ReadingMemo
  },
): Promise<RegularReading & { model: string }> {
  const messages = regularMessages(source, days, shulName, { describe })
  // The first reading these words got, whatever week it was read in
  // (sameWords below). Recalled on every read, so it stays kept.
  const words = ['the same words, whatever the week', regularMessages(source, { today: '', days: [] }, shulName, { describe })]
  const first = memo?.recall(words, model, '')
  const kept = memo?.recall(messages, model, days.today)
  if (kept !== undefined) return { ...sameWords(tidyRegularReading(kept, source, days, newId), first, source, days, newId), model }
  // Only the watch's reads, which are kept: a paste goes to a person.
  if (!memo) return { ...tidyRegularReading(await callReader(messages, { apiKey, model, fetchImpl }), source, days, newId), model }
  // A reading a person will check (the Add box's): asked once, and kept
  // as given, for the watch's first read of the same words to give back.
  // Asked until two agree it took a shul with three pages, two of them
  // sheets, past the Add box's four minutes (Dec 28: its draft came with
  // no times at all).
  if (memo.once) {
    const raw = await callReader(messages, { apiKey, model, fetchImpl })
    if (raw && typeof raw === 'object') {
      memo.keep(messages, model, days.today, raw)
      if (first === undefined) memo.keep(words, model, '', raw)
    }
    return { ...sameWords(tidyRegularReading(raw, source, days, newId), first, source, days, newId), model }
  }
  const tidied = (r: unknown) => tidyRegularReading(r, source, days, () => '')
  // Every reading asked for, so what only one of them saw isn't lost
  // with it (seenByOne): they are kept beside the agreed one, in the memo
  // too, so the next night's read of the same words says it again.
  const asked: unknown[] = []
  const ask = async () => {
    const r = await callReader(messages, { apiKey, model, fetchImpl })
    asked.push(r)
    return r
  }
  const { raw, agreed } = await agreedReading(ask, (r) => readingSignature(tidied(r)), (raws) => readingOfMost(raws, tidied))
  const others = asked.filter((r) => r && typeof r === 'object' && r !== raw)
  const whole = raw && typeof raw === 'object' && others.length ? { ...(raw as Record<string, unknown>), seenOnce: others } : raw
  const reading = tidyRegularReading(whole, source, days, newId)
  // Kept with the others only when they saw something it didn't.
  if (agreed) memo.keep(messages, model, days.today, reading.seenOnce ? whole : raw)
  // And as these words' first reading, when they had none.
  if (agreed && first === undefined) memo.keep(words, model, '', raw)
  return { ...sameWords(reading, first, source, days, newId), model }
}

/** The same words give the same usual times, whatever week they are read
 *  in. A page is asked again when a new week comes into view, for that
 *  week's dated times, and the question holds the week's days, so the
 *  whole answer came back afresh: the usual times with it. Measured Dec
 *  27 on eight pages, each read once and then three times a week later
 *  with nothing changed: the usual times differed in 12 of 24 (a kollel's
 *  learning at 6:15 there and gone, a Friday night service by two names,
 *  a line tagged winter then summer). Each difference is a card for an
 *  admin about a page that didn't change.
 *
 *  So the first agreed reading of these words stands for their usual
 *  times (those with no date), and what kind of message it is; a later
 *  reading of the same words gives only its dated times. Words that
 *  change are other words, read afresh. */
function sameWords(reading: RegularReading, first: unknown, source: ScheduleSource, days: ReadingDays, newId: () => string): RegularReading {
  if (first === undefined || first === null || typeof first !== 'object') return reading
  const was = tidyRegularReading(first, source, days, newId)
  const usual = was.times.filter((t) => !t.date)
  if (!usual.length) return reading
  return { ...reading, kind: was.kind, complete: was.complete, season: was.season, times: [...usual, ...reading.times.filter((t) => !!t.date)] }
}

/** What a reading says, for telling whether two readings agree: each
 *  time's tefillah, days, date and time, and whether its note names a
 *  season. Not the quotes or a note's other words, which the AI words
 *  afresh each time. */
/** One time as it is compared between readings. */
const timeSignature = (t: RegularReading['times'][number]) =>
  [t.tefillah, [...t.days].sort().join(','), t.date ?? '', t.anchor ? `${t.anchor}${t.offsetMinutes ?? 0}` : parseTimeToMinutes(t.time) ?? t.time, t.occasion ? 'o' : '', t.notes?.match(/\b(winter|summer)\b/i)?.[1].toLowerCase() ?? ''].join('|')

export function readingSignature(r: RegularReading): string {
  return JSON.stringify([r.kind, r.complete, r.season, r.times.map(timeSignature).sort()])
}

/**
 * Three readings, no two alike: the reading most of them give, a time at
 * a time. Until Dec 22 the first was used and not kept, so a page whose
 * readings each differed by a line was asked again every night and filed
 * whichever came first. Read four times each, 5 of Philly's 28 pages gave
 * a line in some readings and not others (the exam, Dec 22): B'nai
 * Abraham's weekday Shacharis came back once with "Winter" on it,
 * Mekor's holiday 8:30 half the time. Each reading mostly agrees with the
 * others; it is one line that differs. So a time is kept when two of the
 * three give it (the same minyan, days or date, time and season), and
 * what kind of page it is, is what two of them say. Null when the
 * readings can't be laid beside each other, or when they give one minyan
 * three ways and none twice: that isn't settled by leaving it out.
 */
export function readingOfMost(raws: readonly unknown[], tidied: (raw: unknown) => RegularReading): unknown | null {
  type Raw = Record<string, unknown> & { times?: unknown[] }
  const all = raws.filter((r): r is Raw => !!r && typeof r === 'object' && Array.isArray((r as Raw).times))
  if (all.length < 3) return null
  // Each time as its reading gave it, under what it reads as on its own.
  const each = all.map((raw) =>
    (raw.times ?? []).flatMap((time) => {
      const one = tidied({ ...raw, times: [time] }).times
      return one.length === 1 ? [{ sig: timeSignature(one[0]), time }] : []
    }),
  )
  const votes = new Map<string, number>()
  for (const mine of each) for (const sig of new Set(mine.map((t) => t.sig))) votes.set(sig, (votes.get(sig) ?? 0) + 1)
  const most = Math.floor(all.length / 2) + 1
  const kept = new Set<string>()
  const times: unknown[] = []
  for (const mine of each) {
    for (const t of mine) {
      if ((votes.get(t.sig) ?? 0) < most || kept.has(t.sig)) continue
      kept.add(t.sig)
      times.push(t.time)
    }
  }
  // A minyan each reading gives its own way (Sunday to Thursday in one,
  // Monday to Thursday in another) isn't settled by dropping every
  // version: with none of them kept, the page is asked again, as before.
  const minyan = (sig: string) => sig.split('|').filter((_, i) => i === 0 || i === 3).join('|')
  const settled = new Set([...kept].map(minyan))
  const open = new Map<string, number>()
  for (const mine of each) for (const m of new Set(mine.filter((t) => !kept.has(t.sig)).map((t) => minyan(t.sig)))) if (!settled.has(m)) open.set(m, (open.get(m) ?? 0) + 1)
  if ([...open.values()].some((n) => n >= 2)) return null
  // What kind of page, whether whole, which season: as two of them say.
  const about = (r: Raw) => {
    const t = tidied(r)
    return JSON.stringify([t.kind, t.complete, t.season])
  }
  const kinds = all.map(about)
  const base = all.find((_, i) => kinds.filter((k) => k === kinds[i]).length >= most) ?? all[0]
  return { ...base, times }
}

/**
 * The AI doesn't read one page the same way twice, and the memo
 * (readingMemo.ts) keeps whichever reading came first for as long as the
 * words stand. In the Philly trial (Dec 20) single reads, now and then,
 * gave Sons of Israel's Sunday-Thursday as Monday-Thursday, merged its
 * Shabbos 8:00 with Sunday's, read B'nai Abraham's Friday Mincha as
 * Kabbalas Shabbos and dropped a Friday's Winter. So words read afresh
 * are read twice, at once; when the two disagree, a third decides. With
 * no two alike, what most of the three give is used, a time at a time
 * (readingOfMost, Dec 22); only when they can't be laid beside each other
 * is the first used, and not kept, so the next read asks again.
 */
export async function agreedReading(read: () => Promise<unknown>, signature: (raw: unknown) => string, ofMost?: (raws: unknown[]) => unknown | null): Promise<{ raw: unknown; agreed: boolean }> {
  const [a, b] = await Promise.all([read(), read()])
  if (a === null || b === null) return { raw: a ?? b, agreed: false }
  const sa = signature(a)
  if (sa === signature(b)) return { raw: a, agreed: true }
  const c = await read()
  if (c === null) return { raw: a, agreed: false }
  const sc = signature(c)
  if (sc === sa) return { raw: a, agreed: true }
  if (sc === signature(b)) return { raw: b, agreed: true }
  // No two alike: what most of the three give, a time at a time
  // (readingOfMost), which is kept as an agreed reading is.
  const most = ofMost?.([a, b, c])
  return most ? { raw: most, agreed: true } : { raw: a, agreed: false }
}
