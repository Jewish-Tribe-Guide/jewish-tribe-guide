import { TEFILLAH_ORDER, type MinyanDayKey, stepsAsideOn } from './davening'
import { clockMinutes } from './clockMinutes'
import { timeText } from './minyanText'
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

export type NextDay = { date: string; rows: NextRow[] }

/** A run of dates with one source; dates with nothing next to each other
 *  in it are one entry ("Sun–Wed No minyan"). */
export type NextBand = {
  source: DaySource
  days: { from: string; to: string; rows: NextRow[] }[]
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
    const held = minyanim.filter((m) => m.days.some((k) => keys.includes(k)) && !m.skipDates?.includes(d.date) && !outOfSeason(m, minyanim, season, anchors))
    // A Rosh Chodesh, holiday or fast-day time stands in for the weekday's.
    const rows = held
      .filter((m) => !stepsAsideOn(m, held, keys))
      .map((m): NextRow => {
        const post = m.schedule ? schedules.find((s) => s.name === m.schedule && s.from <= d.date && d.date <= s.to) : undefined
        return { minyan: m, time: (m.anchor ? resolveAnchorTime(m, anchors) : null) ?? timeText(m), source: sourceOf(post), ...(post ? { post } : {}) }
      })
      .sort((a, b) => (clockMinutes(a.time) ?? 1440) - (clockMinutes(b.time) ?? 1440) || TEFILLAH_ORDER.indexOf(a.minyan.tefillah) - TEFILLAH_ORDER.indexOf(b.minyan.tefillah))
    const p = posting?.[d.date]
    // A week that is the shul's whole week and has nothing this date: the
    // week's "No minyan", not the usual times' (SpecialSchedule.whole).
    const whole = p?.kind === 'schedule' && p.thisWeek ? schedules.find((s) => s.kind === 'week' && s.whole && s.from <= d.date && d.date <= s.to) : undefined
    const source: DaySource = rows.some((r) => r.source === 'week') || (whole && !rows.length) ? 'week' : rows.some((r) => r.source === 'special') ? 'special' : 'usual'
    return { date: d.date, rows, source, ...(whole ? { whole } : {}) }
  })

  const bands: NextBand[] = []
  for (const day of days) {
    let band = bands.at(-1)
    if (!band || band.source !== day.source) bands.push((band = { source: day.source, days: [], posts: [] }))
    const last = band.days.at(-1)
    if (last && !last.rows.length && !day.rows.length) last.to = day.date
    else band.days.push({ from: day.date, to: day.date, rows: day.rows })
    for (const post of [...day.rows.map((r) => r.post), day.rows.length ? undefined : day.whole]) if (post && !band.posts.includes(post)) band.posts.push(post)
  }
  // The week's own post before a one-day addition, the newsletter's before
  // the website's (firstCovering's order): the one the band's line names.
  for (const band of bands) band.posts.sort((a, b) => Number(a.kind !== 'week') - Number(b.kind !== 'week') || Number(a.postedBy === 'website') - Number(b.postedBy === 'website'))
  return { days: days.map(({ date, rows }) => ({ date, rows })), bands, hasWeek: bands.some((b) => b.source === 'week') }
}
