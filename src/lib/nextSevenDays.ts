import { TEFILLAH_ORDER, type MinyanDayKey, minyanName, stepsAsideOn } from './davening'
import { clockMinutes } from './clockMinutes'
import { noteText, timeText } from './minyanText'
import { outOfSeason } from './seasonPairs'
import { resolveAnchorTime, type AnchorTimes } from './useZmanAnchors'
import { isOneDayAddition, type DateFacts, type DayPosting, type ScheduledMinyan, type SpecialSchedule } from './schedules'
import type { Season } from './season'

// ── A shul's next seven days, as one list (the user, Dec 16: "Merge") ───────
// Google's hours start on today and run a week; a shul's posted week used to
// sit in its own boxes beside the usual times, two answers to "when can I
// daven there?". Now one list, a row a date from today: each date's times
// from whatever has that date (withSchedules), and each run of dates
// labelled by where its times came from, so the source stays beside the
// fact. A source still changes only what it covers: a date a posted week
// doesn't reach has the usual times, under their own line.

/** Where a date's times come from: a week the shul posted (or a one-day
 *  addition, a calendar's dated service), a Yom Tov schedule, or the
 *  usual times. */
export type DaySource = 'week' | 'special' | 'usual'

export type NextRow = {
  minyan: ScheduledMinyan
  /** The clock time where it's known (a zman's, this week), else as given. */
  time: string
  source: DaySource
  /** The schedule it's from, when it is. */
  post?: SpecialSchedule
}

/** What a special date says beside its times (the user, Dec 21: "just to
 *  acknowledge that we're aware"): the day's name under the date, as
 *  Google Maps names a holiday under the weekday, and a mark with the
 *  times, green when the shul gave that day times of its own ("Holiday
 *  times"), grey when they are only the usual ones. A Yom Tov with no
 *  times of its own has none listed: "No times posted" (agreed Dec 21),
 *  since a shul's weekday times don't hold on Yom Tov; Chol HaMoed, Erev
 *  Yom Tov, a fast or Rosh Chodesh keeps the usual times, marked so. */
export type DayNote = {
  name: string
  mark: { own: boolean; text: string } | null
  noTimes?: true
}

export type NextDay = { date: string; rows: NextRow[]; note?: DayNote }

/** A run of dates with one source; dates with nothing next to each other
 *  in it are one entry ("Sun–Wed No minyan"). */
export type NextBand = {
  source: DaySource
  days: { from: string; to: string; rows: NextRow[]; note?: DayNote }[]
  /** The schedules its times are from, the first the one its line names. */
  posts: SpecialSchedule[]
}

export type NextSevenDays = { days: NextDay[]; bands: NextBand[]; hasWeek: boolean }

/**
 * `minyanim` and `posting` are withSchedules' answer for `dates` (the shul's
 * entry in useMinyanSchedule); `keysFor` a date's day keys (dayKeysFor).
 */
export function nextSevenDays({
  minyanim,
  posting,
  schedules,
  dates,
  keysFor,
  season,
  anchors,
}: {
  minyanim: readonly ScheduledMinyan[]
  posting: Record<string, DayPosting> | undefined
  schedules: readonly SpecialSchedule[]
  dates: readonly DateFacts[]
  keysFor: (d: DateFacts) => MinyanDayKey[]
  season: Season | null
  anchors: AnchorTimes | undefined
}): NextSevenDays {
  const sourceOf = (post: SpecialSchedule | undefined): DaySource => (!post ? 'usual' : post.kind === 'week' || isOneDayAddition(post) ? 'week' : 'special')
  const days: (NextDay & { source: DaySource; whole?: SpecialSchedule })[] = dates.map((d) => {
    const keys = keysFor(d)
    const special: MinyanDayKey[] = keys.filter((k) => k === 'yom_tov' || k === 'rosh_chodesh' || k === 'fast_day')
    const held = minyanim.filter((m) => m.days.some((k) => keys.includes(k)) && !m.skipDates?.includes(d.date) && !outOfSeason(m, minyanim, season, anchors))
    // A Rosh Chodesh, holiday or fast-day time stands in for the weekday's.
    const all = held
      .filter((m) => !stepsAsideOn(m, held, keys))
      .map((m): NextRow => {
        const post = m.schedule ? schedules.find((s) => s.name === m.schedule && s.from <= d.date && d.date <= s.to) : undefined
        return { minyan: m, time: (m.anchor ? resolveAnchorTime(m, anchors) : null) ?? timeText(m), source: sourceOf(post), ...(post ? { post } : {}) }
      })
      .sort((a, b) => (clockMinutes(a.time) ?? 1440) - (clockMinutes(b.time) ?? 1440) || TEFILLAH_ORDER.indexOf(a.minyan.tefillah) - TEFILLAH_ORDER.indexOf(b.minyan.tefillah))
    const p = posting?.[d.date]
    // Times of the day's own: a schedule's or a posted week's, or a minyan
    // the shul keeps for such a day (its Yom Tov, Rosh Chodesh or fast-day
    // times).
    const own = all.some((r) => r.source !== 'usual' || r.minyan.days.some((k) => special.includes(k)))
    // A week that is the shul's whole week and has nothing this date: the
    // week's "No minyan", not the usual times' (SpecialSchedule.whole).
    const whole = p?.kind === 'schedule' && p.thisWeek ? schedules.find((s) => s.kind === 'week' && s.whole && s.from <= d.date && d.date <= s.to) : undefined
    const note = dayNote(d, own || !!whole)
    // A shul's usual week doesn't hold on Yom Tov: its own times only, and
    // with none, none (agreed Dec 21).
    const rows = d.yomTov === true ? all.filter((r) => r.source !== 'usual' || r.minyan.days.some((k) => special.includes(k))) : all
    const source: DaySource = rows.some((r) => r.source === 'week') || (whole && !rows.length) ? 'week' : rows.some((r) => r.source === 'special') ? 'special' : 'usual'
    return { date: d.date, rows, source, ...(whole ? { whole } : {}), ...(note ? { note: rows.length || note.noTimes ? note : { ...note, mark: null } } : {}) }
  })

  const bands: NextBand[] = []
  for (const day of days) {
    let band = bands.at(-1)
    if (!band || band.source !== day.source) bands.push((band = { source: day.source, days: [], posts: [] }))
    const last = band.days.at(-1)
    if (last && !last.rows.length && !day.rows.length && !last.note && !day.note) last.to = day.date
    else band.days.push({ from: day.date, to: day.date, rows: day.rows, ...(day.note ? { note: day.note } : {}) })
    for (const post of [...day.rows.map((r) => r.post), day.rows.length ? undefined : day.whole]) if (post && !band.posts.includes(post)) band.posts.push(post)
  }
  // The week's own post before a one-day addition, the newsletter's before
  // the website's (firstCovering's order): the one the band's line names.
  for (const band of bands) band.posts.sort((a, b) => Number(a.kind !== 'week') - Number(b.kind !== 'week') || Number(a.postedBy === 'website') - Number(b.postedBy === 'website'))
  return { days: days.map(({ date, rows, note }) => ({ date, rows, ...(note ? { note } : {}) })), bands, hasWeek: bands.some((b) => b.source === 'week') }
}

/** A date's name and mark (DayNote), or nothing on an ordinary day. */
export function dayNote(d: DateFacts, own: boolean): DayNote | null {
  const name = d.name ?? (d.fastDay ? (d.fastName ?? 'Fast day') : null) ?? (d.roshChodesh ? 'Rosh Chodesh' : null)
  if (!name) return null
  // What the shul's own times are called: a fast's (Tisha B'Av too), a
  // Rosh Chodesh's, or a festival's, its Erev and Chol HaMoed included.
  const ownText = d.fastDay || d.festival === "Tisha B'Av" ? 'Fast day times' : d.festival ? 'Holiday times' : d.roshChodesh ? 'Rosh Chodesh times' : 'Holiday times'
  if (own) return { name, mark: { own: true, text: ownText } }
  if (d.yomTov === true) return { name, mark: null, noTimes: true }
  return { name, mark: { own: false, text: 'Usual times' } }
}

/** One line of a day on the list: a minyan, and how it's told apart.
 *  Two minyanim that would read the same (the same prayer at the same
 *  time, say three rooms on Yom Tov) each carry their note after the time
 *  (`tell`), as a station board prints the platform beside two trains at
 *  the same time; a normal day gains no words. Ones with nothing to tell
 *  them apart (the same note, or none) are one line with a `count`
 *  (Dec 21, the user: every minyan on the first screen, never two that
 *  look the same, and no more text than that needs). */
export type DayLine = { row: NextRow; tell?: string; count?: number }

export function dayLines(rows: NextRow[]): DayLine[] {
  const reads = (r: NextRow) => `${minyanName(r.minyan).name}|${r.time}`
  const told = (r: NextRow) => noteText(minyanName(r.minyan).note) ?? ''
  const lines: DayLine[] = []
  const at = new Map<string, DayLine>()
  for (const row of rows) {
    const key = `${reads(row)}|${told(row).toLowerCase()}`
    const same = at.get(key)
    if (same) same.count = (same.count ?? 1) + 1
    else at.set(key, lines[lines.push({ row }) - 1])
  }
  const clash = new Map<string, number>()
  for (const l of lines) clash.set(reads(l.row), (clash.get(reads(l.row)) ?? 0) + 1)
  return lines.map((l) => (clash.get(reads(l.row))! > 1 && told(l.row) ? { ...l, tell: told(l.row) } : l))
}
