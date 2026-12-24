// Shared types and helpers for structured minyanim data.
//
// Each synagogue stores `details.minyanim`: a Minyan[] array.
// The shared DaveningTimes card component uses the grouping helpers here
// to render a shul's times by tefillah.
//
// Day key types are re-used from hours.ts to avoid duplication.

import type { DayKey } from './hours'
import type { Season } from './season'
import { clockMinutes } from './clockMinutes'
import { DAY_KEYS, fmt12 } from './hours'

export type { DayKey }
export type { Season }
// Alias so callers can import ALL_DAYS from here instead of hours.
export { DAY_KEYS as ALL_DAYS }

/** A minyan's `days` can be a real weekday, or one of five pseudo-days a
 *  shul posts a separate schedule for: Rosh Chodesh (a Jewish calendar
 *  event, not a weekday), Yom Tov (a full Jewish holiday day — Rosh
 *  Hashana, Yom Kippur, the first/last days of Sukkot and Pesach, Shmini
 *  Atzeret, Simchat Torah, Shavuot — not Erev Yom Tov or Chol HaMoed, which
 *  keep the regular weekday schedule), and a secular Holiday (July 4th,
 *  Thanksgiving, etc.), and a Fast day (the minor fasts Hebcal lists:
 *  Tzom Gedaliah, Asara B'Tevet, Ta'anit Esther, Shiva Asar B'Tammuz; not
 *  Tisha B'Av, which shuls post as its own schedule, or Ta'anit Bechorot,
 *  Dec 19). Kept distinct from the plain `DayKey` used for
 *  hours-of-operation, which only ever means a real weekday. */
export type MinyanDayKey = DayKey | 'rosh_chodesh' | 'yom_tov' | 'holiday' | 'fast_day'

/** Every selectable "day" for a minyan, in display/sort order — real weekdays
 *  first, then the pseudo-days. */
export const ALL_MINYAN_DAYS: MinyanDayKey[] = [...DAY_KEYS, 'rosh_chodesh', 'yom_tov', 'holiday', 'fast_day']

/** The pseudo-days whose times stand in for the weekday's: on Rosh
 *  Chodesh, a public holiday or a fast day, a shul's time for it is its
 *  time for that tefillah, not one more beside the weekday's (Mekor's
 *  Thanksgiving Shacharis is its Sunday 8:30, not that and Thursday's
 *  6:45). Yom Tov isn't here: its rows already stand alone (resolveDay). */
export const STANDS_IN_DAYS: readonly MinyanDayKey[] = ['rosh_chodesh', 'holiday', 'fast_day']

/** The days a shul's usual times are kept by, in order: the weekdays,
 *  then those whose times stand in for theirs. A source's "Rosh Chodesh
 *  6:20" is a usual time like its "Monday 6:30" (Dec 19), and so is its
 *  "Shabbos & Holidays 9:00" (Yom Tov; West Hempstead, Dec 20). */
export const USUAL_DAY_KEYS: readonly MinyanDayKey[] = [...DAY_KEYS, 'rosh_chodesh', 'yom_tov', 'holiday', 'fast_day']
export const isUsualDayKey = (d: unknown): d is MinyanDayKey => (USUAL_DAY_KEYS as readonly unknown[]).includes(d)

/** Whether a row a date's keys match steps aside for another row of the
 *  same tefillah held for that date's special day (STANDS_IN_DAYS). Only a
 *  row matched by its weekday alone steps aside: one tagged for the day
 *  itself, or a schedule's (a week's, a dated one), stays. `others` are the rows that
 *  could be held that date (in season). */
export function stepsAsideOn(row: Pick<Minyan, 'tefillah' | 'days'> & { schedule?: string }, others: readonly Pick<Minyan, 'tefillah' | 'days'>[], keys: readonly MinyanDayKey[]): boolean {
  const special = keys.filter((k) => STANDS_IN_DAYS.includes(k))
  if (!special.length || row.schedule) return false
  if (row.days.some((d) => special.includes(d) || String(d).startsWith('date:'))) return false
  return others.some((o) => o !== row && o.tefillah === row.tefillah && o.days.some((d) => special.includes(d)))
}

function isRealDay(d: MinyanDayKey): d is DayKey {
  return (DAY_KEYS as string[]).includes(d)
}

export type Tefillah =
  | 'shacharis'
  | 'kabbalas_shabbos'
  | 'kabbalas_shabbos_maariv'
  | 'mincha_kabbalas_shabbos'
  | 'mincha_kabbalas_shabbos_maariv'
  | 'shabbos_mussaf'
  | 'mincha'
  | 'maariv'
  | 'mincha_maariv'
  | 'mussaf'
  | 'selichos'
  | 'kol_nidre'
  | 'neilah'
  | 'shofar'
  | 'megillah'
  | 'other'

/** Canonical tefillah display order. */
export const TEFILLAH_ORDER: Tefillah[] = [
  // The holiday services (Dec 21) sit where the day has them.
  'selichos',
  'shacharis',
  'kabbalas_shabbos',
  // "Kabbalat Shabbat & Ma'ariv", where the shul's line names both (the
  // user, Dec 23: "Name both").
  'kabbalas_shabbos_maariv',
  // Friday's "Mincha and Kabbalat Shabbat", named as the shul's line
  // names it (Dec 18).
  'mincha_kabbalas_shabbos',
  // And all three where the line names all three (the user, Dec 23:
  // "name all three").
  'mincha_kabbalas_shabbos_maariv',
  'shofar',
  'mussaf',
  'shabbos_mussaf',
  'mincha',
  'neilah',
  // Mincha/Maariv before a later Maariv: the order of the day (Nov 23).
  'mincha_maariv',
  'kol_nidre',
  'maariv',
  'megillah',
  'other',
]

/** The services a holiday has and a usual week doesn't, people look up by
 *  name (Dec 21): only a holiday's schedule offers them. */
export const HOLIDAY_TEFILLOS: readonly Tefillah[] = ['selichos', 'shofar', 'mussaf', 'neilah', 'kol_nidre', 'megillah']

/** What a shul's usual week offers: no holiday services, and no Shabbos
 *  Mussaf (left out since Jul 30; a row that has one keeps it). */
export const USUAL_TEFILLOS: readonly Tefillah[] = TEFILLAH_ORDER.filter((t) => !HOLIDAY_TEFILLOS.includes(t) && t !== 'shabbos_mussaf')

/** A time's name and the note under it: an "other" time is called what
 *  its note says ("Yizkor"), never "Other" (Dec 21). */
export function minyanName(m: { tefillah: Tefillah; notes?: string }): { name: string; note: string | undefined } {
  const note = m.notes?.trim() || undefined
  return m.tefillah === 'other' && note ? { name: note, note: undefined } : { name: TEFILLAH_LABELS[m.tefillah], note }
}

/** A minyan whose note says it's Sephardi ("Sephardic Minyan, In the
 *  Chapel"), for a grey Sephardi tag on its row, as Online has (Dec 21).
 *  Not "Sfard" or "Sephard" alone: that is the Chassidic nusach. Not when
 *  the note is already the minyan's name (an "other" time). */
export function isSephardi(m: { tefillah: Tefillah; notes?: string }): boolean {
  return m.tefillah !== 'other' && /sephardi|sefardi|sefaradi|mizrach/i.test(m.notes ?? '')
}

/** Words that say a minyan isn't held every week: "twice a month", "two
 *  hybrid Friday night services per month", "every other Shabbos", "the
 *  first Friday of the month". */
export const NOT_EVERY_WEEK =
  /\b(?:some weeks|once (?:a|per|each|every) month|twice (?:a|per|each|every) month|(?:two|three|2|3)\b[^.;]{0,40}\b(?:a|per|each|every) month|monthly|bi-?weekly|every other (?:week|shabbat|shabbos|friday|saturday|sunday)|alternat(?:e|ing) (?:weeks?|shabbat\w*|shabbos\w*|fridays?|saturdays?)|(?:first|second|third|fourth|last|1st|2nd|3rd|4th) (?:shabbat|shabbos|friday|saturday|sunday)s?(?: nights?| mornings?| evenings?)? of (?:the|each|every)(?: english| hebrew)? month)\b/i

/** The grey mark on a minyan that isn't held every week. */
export const SOME_WEEKS_MARK = 'Some weeks'

/** A minyan whose note says it isn't held every week (the user, Dec 22:
 *  "a tag for minyanim that aren't all the time", like the ones for
 *  Sephardi and online). Until then the reader left such a service out,
 *  so a shul that says "twice a month" and keeps no calendar showed
 *  nothing for a service it holds. It is shown on its weekday with a grey
 *  Some weeks mark, as a sign-up minyan is shown though it may not run:
 *  the guide can't know which weeks. Read from the note, as isSephardi
 *  is, so the note a person types marks it too. A dated time from the
 *  shul's calendar is that date's and carries no such note. */
export function isSomeWeeks(m: { notes?: string }): boolean {
  return NOT_EVERY_WEEK.test(m.notes ?? '')
}

export const TEFILLAH_LABELS: Record<Tefillah, string> = {
  shacharis: 'Shacharis',
  kabbalas_shabbos: 'Kabbalas Shabbos',
  kabbalas_shabbos_maariv: 'Kabbalas Shabbos & Maariv',
  mincha_kabbalas_shabbos: 'Mincha & Kabbalas Shabbos',
  mincha_kabbalas_shabbos_maariv: 'Mincha, Kabbalas Shabbos & Maariv',
  shabbos_mussaf: 'Shabbos Mussaf',
  mincha: 'Mincha',
  maariv: 'Maariv',
  mincha_maariv: 'Mincha & Maariv',
  mussaf: 'Mussaf',
  selichos: 'Selichos',
  kol_nidre: 'Kol Nidre',
  neilah: 'Neilah',
  shofar: 'Shofar',
  megillah: 'Megillah',
  other: 'Other',
}

const DAY_SHORT: Record<DayKey, string> = {
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
}

export const DAY_FULL: Record<MinyanDayKey, string> = {
  sun: 'Sunday',
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  rosh_chodesh: 'Rosh Chodesh',
  yom_tov: 'Yom Tov',
  holiday: 'Holiday',
  fast_day: 'Fast days',
}

/** The relative (sunset/candle-lighting/havdalah) mode only makes sense for
 *  tefillos whose time actually moves with the zman day to day — Shacharis
 *  etc. are always clock times in practice. Kabbalas Shabbos is the one
 *  Friday-only exception: shuls commonly set it relative to candle-lighting
 *  or sunset rather than a fixed clock time, same as Mincha/Maariv. */
export const RELATIVE_ELIGIBLE: Tefillah[] = ['kabbalas_shabbos', 'kabbalas_shabbos_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv', 'mincha', 'maariv', 'mincha_maariv']

/** A zman a minyan can be defined relative to, instead of a fixed clock time. */
export type ZmanAnchor = 'sunset' | 'candle_lighting' | 'havdalah'

export const ZMAN_ANCHOR_LABELS: Record<ZmanAnchor, string> = {
  sunset: 'Sunset',
  candle_lighting: 'Candle Lighting',
  havdalah: 'Havdalah',
}

/** Human-readable rule text for an anchor + signed offset — e.g. "20 min
 *  before Sunset" / "10 min after Havdalah" / "At Sunset". This is what gets
 *  stored in `Minyan.time` for anchor-based rows, so every existing display/
 *  sort call site keeps working unchanged; `anchor`/`offsetMinutes` are only
 *  consulted when a caller wants to additionally show a calculated clock time. */
export function formatAnchorRule(
  anchor: ZmanAnchor,
  offsetMinutes: number,
  bounds: MinyanBounds = {},
): string {
  const label = ZMAN_ANCHOR_LABELS[anchor]
  const base =
    offsetMinutes === 0
      ? `At ${label}`
      : `${Math.abs(offsetMinutes)} min ${offsetMinutes < 0 ? 'before' : 'after'} ${label}`
  return `${base}${formatBounds(bounds)}`
}

/** The earliest/latest clock times a zman-based minyan is held between, as
 *  "HH:MM" (24-hour) — the exact shape an `<input type="time">` produces, so
 *  the intake form stores what it reads with no conversion, and fmt12 /
 *  parseTimeToMinutes both already understand it.
 *
 *  This is what lets a shul say "candle lighting, but never before 5:00pm and
 *  never after 7:00pm" — one rule that holds all year. `season` can't express
 *  that: the rule doesn't change with the season, it's the same rule whose
 *  clamp simply happens to bite at the two ends of the year. Keeping them
 *  separate is deliberate — `season` answers "does this minyan run now",
 *  bounds answer "what time does it start". */
export type MinyanBounds = {
  notBefore?: string
  notAfter?: string
}

/** The parenthetical a bounded rule carries, or "" when unbounded. Folded
 *  into the generated `time` text rather than kept only in the structured
 *  fields, because `time` is what every display, sort and — critically — the
 *  moderation diff reads. A bound edited from 7:00pm to 7:15pm has to READ as
 *  a change in the queue, or an admin approves it blind. */
function formatBounds({ notBefore, notAfter }: MinyanBounds): string {
  if (notBefore && notAfter) return ` (between ${fmt12(notBefore)} and ${fmt12(notAfter)})`
  if (notBefore) return ` (not before ${fmt12(notBefore)})`
  if (notAfter) return ` (not after ${fmt12(notAfter)})`
  return ''
}

/**
 * Clamps an already-formatted clock time ("6:12 PM") into a minyan's bounds,
 * returning the bound itself when the time falls outside. Both bounds are
 * inclusive; either may be omitted.
 *
 * Takes formatted text rather than an instant so it stays pure and
 * timezone-free — the caller has already resolved the zman in the community's
 * timezone, and re-deriving a wall clock here would mean threading a tz into
 * a function whose whole job is comparing two times of day.
 *
 * A time it can't parse is returned untouched. Never substitute a bound for
 * something that might not be a time at all: showing a confidently wrong
 * "5:00 PM" is worse than showing the rule text.
 */
export function clampTimeText(time: string, { notBefore, notAfter }: MinyanBounds): string {
  const mins = parseTimeToMinutes(time)
  if (!isFinite(mins)) return time
  if (notBefore && mins < parseTimeToMinutes(notBefore)) return fmt12(notBefore)
  if (notAfter && mins > parseTimeToMinutes(notAfter)) return fmt12(notAfter)
  return time
}

export type Minyan = {
  id: string
  tefillah: Tefillah
  /** Days this minyan occurs. Empty means unspecified. */
  days: MinyanDayKey[]
  /** Free text: "7:00am", "7:30 AM", "19:30", "20 min before sunset" — for
   *  anchor-based rows this is auto-generated by formatAnchorRule and kept in
   *  sync by the intake form, so it stays the display/sort value everywhere. */
  time: string
  notes?: string
  /** Set together with offsetMinutes when this minyan is defined relative to
   *  a zman rather than a fixed clock time. */
  anchor?: ZmanAnchor
  /** Signed minutes from `anchor`: negative = before, positive = after. */
  offsetMinutes?: number
  /** Earliest/latest clock time this minyan is ever held at, clamping the
   *  resolved zman — see MinyanBounds. Only meaningful alongside `anchor`; a
   *  fixed clock time is already fixed. */
  notBefore?: string
  notAfter?: string
  /** Set when a shul only runs this minyan in one half of the year — the
   *  structured form of the "Winter only" / "Summer only" that used to be
   *  typed into `notes` by hand. Which half it currently is gets derived from
   *  the community's timezone (lib/season.ts), never configured; out-of-season
   *  rows are dimmed and labelled, never hidden. Absent means all year. */
  season?: Season
  /** Set when this minyan only runs on days enough people sign up, in a
   *  WhatsApp group or with a person (the user, Oct 16). The guide can't
   *  know whether today's is on, so everywhere its time is shown it says
   *  SIGN_UP_MARK, and the listing says where to sign up. Never dimmed or
   *  hidden: it might well happen. Set per minyan, never per shul: a shul's
   *  other times stay regular. Absent means a regular minyan. */
  signUp?: MinyanSignUp
  /** Where to join it from home: its Zoom, Google Meet or livestream link
   *  (Rodeph Shalom's Thursday minyan is on Zoom: the user, Oct 22). A web
   *  link; the listing shows it on the minyan's row (joinAction). Absent:
   *  in person only, or not known. */
  joinLink?: string
}

/** Where a sign-up minyan's people say they're coming: its WhatsApp
 *  group's join link, or a person to text to be added (for a group that's
 *  invite-only). Either may be missing; both empty still means sign-up. */
export type MinyanSignUp = {
  link?: string
  name?: string
  phone?: string
}

/** What a sign-up minyan says wherever its time is shown. Not "If 10
 *  come": every minyan needs ten, so that doesn't say what's different
 *  (the user, Oct 16). */
export const SIGN_UP_MARK = 'Check group first'

/** The button a sign-up minyan's box shows: its group's join link (a web
 *  link only, since it comes from the public), or a text to its person.
 *  Null when it has neither. */
export function signUpAction(s: MinyanSignUp): { href: string; label: string; phone?: string } | null {
  const link = s.link?.trim()
  if (link && /^https?:\/\/[^\s]+$/i.test(link)) return { href: link, label: 'Say you’re coming' }
  const digits = s.phone?.replace(/[^\d+]/g, '') ?? ''
  if (digits.replace(/\D/g, '').length >= 7) {
    const name = s.name?.trim()
    return { href: `sms:${digits}`, label: name ? `Text ${name} to be added` : 'Text to be added', phone: s.phone!.trim() }
  }
  return null
}

/** "Sign-up: chat.whatsapp.com/Ab12", "Sign-up: text Moshe 215-555-0142",
 *  "Sign-up": for summaries and the moderation queue, where where people
 *  sign up is something a moderator approves like any other content. */
export function signUpText(s: MinyanSignUp): string {
  const link = s.link?.trim().replace(/^https?:\/\//i, '')
  if (link) return `Sign-up: ${link}`
  const who = [s.name?.trim(), s.phone?.trim()].filter(Boolean).join(' ')
  return who ? `Sign-up: text ${who}` : 'Sign-up'
}

/** "Join on Zoom": a minyan's join link as the listing shows it, a web
 *  link only (it can come from the public). Null for anything else.
 *  `what` names the minyan, where the link isn't on its row: "Join
 *  Thursday Shacharis on Zoom". */
export function joinAction(link: string | undefined, what?: string): { href: string; label: string } | null {
  const href = link?.trim()
  if (!href || !/^https?:\/\/[^\s]+$/i.test(href)) return null
  let host: string
  try {
    host = new URL(href).hostname.toLowerCase()
  } catch {
    return null
  }
  const on = (d: string) => host === d || host.endsWith(`.${d}`)
  const [verb, service] = on('zoom.us') ? ['Join', 'Zoom'] : on('meet.google.com') ? ['Join', 'Google Meet'] : on('youtube.com') || on('youtu.be') ? ['Watch', 'YouTube'] : on('vimeo.com') ? ['Watch', 'Vimeo'] : ['Join', null]
  return { href, label: [verb, what, service ? `on ${service}` : 'online'].filter(Boolean).join(' ') }
}

/** "Online: upenn.zoom.us/j/123": for summaries and the moderation queue,
 *  where a link from the public is approved like any other content. */
export function joinText(link: string): string {
  return `Online: ${link.trim().replace(/^https?:\/\//i, '')}`
}

export const SEASON_LABELS: Record<Season, string> = {
  winter: 'Winter only',
  summer: 'Summer only',
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Parse "7:30am" / "7 AM" / "19:30" to minutes-since-midnight for sorting.
 * Returns Infinity for relative times ("At sunset", "15 min before sunset").
 * The same reader as the listing's own (clockMinutes.ts), so a time it
 * shows is a time this can sort.
 */
export function parseTimeToMinutes(time: string): number {
  return clockMinutes(time) ?? Infinity
}

// ── Friday: the weekdays' or Shabbos's (one rule, Dec 2) ────────────────────
/** Before this, a Friday Mincha is the day's, not Shabbos's: Lower
 *  Merion's "Mincha Gedolah: 12:18 PM" went on its Shabbos (Nov 25). An
 *  early Kabbalas Shabbos, even in winter, isn't before 3:00 PM. */
const FRIDAY_SHABBOS_FROM = 14 * 60

/** Whether a Friday time is Shabbos's: Friday night is, Friday morning and
 *  an early-afternoon Mincha at a clock time aren't. The one place Friday
 *  is split; every box, table, part and week asks it (fridayRule.test.ts
 *  fails on a split by Shacharis alone anywhere else). */
export function fridayIsShabbos({ tefillah, time, anchor }: { tefillah?: Tefillah; time?: string; anchor?: ZmanAnchor }): boolean {
  if (tefillah === 'shacharis') return false
  if (tefillah !== 'mincha' || anchor || time === undefined) return true
  return parseTimeToMinutes(time) >= FRIDAY_SHABBOS_FROM
}

const COMBINED: readonly Tefillah[] = ['mincha_maariv', 'kabbalas_shabbos', 'kabbalas_shabbos_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv']
const EVENING: readonly Tefillah[] = ['mincha', 'maariv', ...COMBINED]

/** One minyan, whatever a source calls it: Friday's "Mincha / Kabbalat
 *  Shabbat" is the listing's Mincha/Maariv, and a "Mincha followed by
 *  Maariv" the usual Maariv's crowd. Mincha alone isn't Maariv alone, and
 *  a time the AI couldn't name ("other") is only another "other". The one
 *  place this is decided (usualApart.test.ts). */
export function sameMinyan(a: Tefillah, b: Tefillah): boolean {
  return a === b || ((COMBINED.includes(a) || COMBINED.includes(b)) && EVENING.includes(a) && EVENING.includes(b))
}

/** Whether a time on this day of the week is Shabbos's: Saturday, or
 *  Friday by fridayIsShabbos. */
export function isShabbosDay(day: string, t: { tefillah?: Tefillah; time?: string; anchor?: ZmanAnchor }): boolean {
  return day === 'sat' || (day === 'fri' && fridayIsShabbos(t))
}

/** Returns true when `v` is a valid Minyan[]. */
export function isMinyanim(v: unknown): v is Minyan[] {
  return (
    Array.isArray(v) &&
    v.every(
      (e) =>
        e != null &&
        typeof e === 'object' &&
        'tefillah' in e &&
        'days' in e &&
        'time' in e,
    )
  )
}

/**
 * Human-readable day range label.
 *  - All 7 weekdays → "Daily"
 *  - Consecutive block of ≥ 3 weekdays → "Mon–Fri"
 *  - Otherwise → "Mon, Wed, Fri"
 *  - Rosh Chodesh / Holiday aren't part of the weekday rotation — they're
 *    appended by full name instead of folded into a range, e.g. "Mon, Wed,
 *    Rosh Chodesh".
 *  - Empty → ""
 */
export function formatDays(days: MinyanDayKey[]): string {
  if (!days.length) return ''
  const real = days.filter(isRealDay)
  const pseudo = days.filter((d) => !isRealDay(d))
  const parts: string[] = []
  if (real.length === DAY_KEYS.length) {
    parts.push('Daily')
  } else if (real.length) {
    const indices = real.map((d) => DAY_KEYS.indexOf(d)).sort((a, b) => a - b)
    const consecutive = indices.every((idx, i) => i === 0 || idx === indices[i - 1] + 1)
    parts.push(
      consecutive && real.length >= 3
        ? `${DAY_SHORT[DAY_KEYS[indices[0]]]}–${DAY_SHORT[DAY_KEYS[indices[indices.length - 1]]]}`
        : indices.map((i) => DAY_SHORT[DAY_KEYS[i]]).join(', '),
    )
  }
  for (const p of pseudo) parts.push(DAY_FULL[p])
  return parts.join(', ')
}

// ── Group types ────────────────────────────────────────────────────────────────

export type ShulInfo = {
  name: string
  denomination?: string
  driveMinutes?: number | null
  walkMinutes?: number | null
  /** Coordinates, when known — lets callers look up a calculated clock time
   *  for this shul's anchor-based rows (see useZmanAnchors). */
  geo?: { lat: number; lng: number } | null
  minyanim: Minyan[]
}

export type ByTefillahGroup = {
  tefillah: Tefillah
  label: string
  rows: Array<{
    shul: string
    days: MinyanDayKey[]
    daysLabel: string
    time: string
    notes?: string
    denomination?: string
    driveMinutes?: number | null
    walkMinutes?: number | null
    anchor?: ZmanAnchor
    offsetMinutes?: number
    notBefore?: string
    notAfter?: string
    season?: Season
  }>
}

// ── Grouping helpers ───────────────────────────────────────────────────────────

export function groupByTefillah(shuls: ShulInfo[]): ByTefillahGroup[] {
  const map = new Map<Tefillah, ByTefillahGroup['rows']>()
  for (const t of TEFILLAH_ORDER) map.set(t, [])

  for (const shul of shuls) {
    for (const m of shul.minyanim) {
      map.get(m.tefillah)?.push({
        shul: shul.name,
        days: m.days,
        daysLabel: formatDays(m.days),
        time: m.time,
        notes: m.notes,
        denomination: shul.denomination,
        driveMinutes: shul.driveMinutes,
        walkMinutes: shul.walkMinutes,
        anchor: m.anchor,
        offsetMinutes: m.offsetMinutes,
        notBefore: m.notBefore,
        notAfter: m.notAfter,
        season: m.season,
      })
    }
  }

  return TEFILLAH_ORDER.filter((t) => (map.get(t)?.length ?? 0) > 0).map((t) => ({
    tefillah: t,
    label: TEFILLAH_LABELS[t],
    rows: (map.get(t) ?? []).sort((a, b) => {
      const aDay = a.days.length > 0 ? Math.min(...a.days.map((d) => ALL_MINYAN_DAYS.indexOf(d))) : Infinity
      const bDay = b.days.length > 0 ? Math.min(...b.days.map((d) => ALL_MINYAN_DAYS.indexOf(d))) : Infinity
      return aDay - bDay || parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time)
    }),
  }))
}

/**
 * Merges adjacent rows (from a ByTefillahGroup, already sorted by day then
 * time) that share the same days and notes into one, joining their times with
 * a comma — e.g. two separate Shacharis minyanim on Sunday (7:30am and
 * 8:30am, entered as two Minyan entries) read as "Sun  7:30am, 8:30am" on the
 * compact listing card instead of two stacked lines. The "All davening
 * times" modal intentionally does NOT use this — every minyan should still
 * count as its own row there.
 */
export function mergeSameDayTimes(rows: ByTefillahGroup['rows']): ByTefillahGroup['rows'] {
  const merged: ByTefillahGroup['rows'] = []
  for (const row of rows) {
    const prev = merged[merged.length - 1]
    // Season is part of the identity, not a detail: a shul that runs 6:30pm in
    // winter and sunset-anchored in summer has two minyanim for the same days,
    // and merging them into "6:30pm, 15 min before Sunset" would lose the only
    // thing that says when each applies.
    if (prev && prev.daysLabel === row.daysLabel && prev.notes === row.notes && prev.season === row.season) {
      // Joining two rows' `time` into one string means neither row's anchor
      // maps to it anymore — drop anchor/offsetMinutes so callers don't try
      // to show a calculated time for a merged multi-time string.
      merged[merged.length - 1] = {
        ...prev,
        time: `${prev.time}, ${row.time}`,
        anchor: undefined,
        offsetMinutes: undefined,
        // Bounds clamp a single resolved time; a joined multi-time string
        // isn't one, so they'd have a caller clamp something meaningless.
        notBefore: undefined,
        notAfter: undefined,
      }
    } else {
      merged.push(row)
    }
  }
  return merged
}

/**
 * Every minyan, one per line, in the app's own display order:
 *
 *   Shacharis · Mon, Thu, Rosh Chodesh · 6:45am
 *   Mincha · Sat · 12:20pm · Winter only · following Kiddush
 *
 * For the moderation queue, where the whole point is seeing exactly what an
 * edit proposes. The summary it replaced was "5 minyanim: Shacharis, Mincha"
 * — a count and the distinct tefillos — so changing a time, a day, a note or
 * the season produced a byte-identical string and the diff reported the field
 * as unchanged. A moderator approving a davening-times edit could not see
 * what they were approving.
 *
 * Sorted rather than left in array order, so merely reordering the rows isn't
 * reported as a change. Sorting can only remove that noise; it can't hide a
 * real difference in content, which is the direction that matters here.
 *
 * `anchor`/`offsetMinutes` aren't printed: `time` is generated from them by
 * formatAnchorRule and kept in sync by the intake form, so it already reads
 * "15 min before Sunset". `id` is bookkeeping. Both are asserted as
 * deliberate exclusions in davening.test.ts, which fails if a new field is
 * added to Minyan without deciding whether a moderator should see it.
 */
export function formatMinyanimSummary(minyanim: Minyan[]): string {
  if (minyanim.length === 0) return '—'
  return [...minyanim]
    .sort(
      (a, b) =>
        TEFILLAH_ORDER.indexOf(a.tefillah) - TEFILLAH_ORDER.indexOf(b.tefillah) ||
        parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time) ||
        formatDays(a.days).localeCompare(formatDays(b.days)),
    )
    .map((m) =>
      [
        TEFILLAH_LABELS[m.tefillah],
        formatDays(m.days) || 'Daily',
        m.time,
        m.season && SEASON_LABELS[m.season],
        m.signUp && signUpText(m.signUp),
        m.joinLink && joinText(m.joinLink),
        m.notes,
      ]
        .filter(Boolean)
        .join(' · '),
    )
    .join('\n')
}

/** The page Minyanim by time opens on: of the pages with a minyanim
 *  field, the one whose places carry the most minyanim. Any page can be
 *  given the field (Nov 10: any field goes in any box), so the first page
 *  holding it may have no minyanim at all — Food did, on the test project,
 *  and "next maariv" landed on Food with nothing to show. With no places
 *  read yet, or none with minyanim, the first page holding the field. */
export function minyanimPage<C extends { id: string; detailFields: readonly { key: string; type: string }[] }>(
  categories: readonly C[],
  listings: readonly ({ category: string } & Record<string, unknown>)[] | null | undefined,
): C | undefined {
  const withField = categories
    .map((c) => ({ c, key: c.detailFields.find((f) => f.type === 'minyanim')?.key }))
    .filter((x): x is { c: C; key: string } => !!x.key)
  let best = withField[0]
  let most = 0
  for (const x of withField) {
    const n = (listings ?? []).filter((l) => l.category === x.c.id && isMinyanim(l[x.key]) && (l[x.key] as Minyan[]).length > 0).length
    if (n > most) {
      best = x
      most = n
    }
  }
  return best?.c
}
