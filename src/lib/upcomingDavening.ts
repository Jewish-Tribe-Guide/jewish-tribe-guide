import type { Season } from './season'
import { outOfSeason } from './seasonPairs'
import { fridayIsShabbos, isShabbosDay, isSomeWeeks, joinAction, parseTimeToMinutes, stepsAsideOn, TEFILLAH_LABELS, type Minyan, type MinyanDayKey, type Tefillah } from './davening'
import { anchorKey, resolveAnchorTime, type AnchorTimes } from './useZmanAnchors'
import type { LatLng } from './geo'
import type { ScheduledMinyan } from './schedules'

/** One shul's structured minyanim, trimmed to what this needs — a real
 *  DirectoryResource carries far more than this, and this stays independent
 *  of that type so it can be unit-tested with plain literals. */
export type ShulMinyanim = {
  /** The listing's id, when the caller has one — carried through to
   *  `MinyanSlot` so an answer can open the shul it names. */
  id?: string
  name: string
  geo?: LatLng | null
  /** Its regular minyanim, with any special schedule's for the dates in
   *  question (see withSchedules in schedules.ts). */
  minyanim: ScheduledMinyan[]
}

export type UpcomingDavening = {
  /** "Mincha", or "Mincha & Maariv" on the rare occasion two different
   *  tefillah types land on the exact same minute — see the loop below. */
  label: string
  /** Formatted clock time, e.g. "7:14 PM" — already resolved for anchor-based
   *  rows (sunset/candle-lighting/havdalah), not the rule text. */
  time: string
  /** `time`, as minutes since local midnight of the day it falls on (today
   *  or tomorrow, per `isTomorrow`) — not minutes-from-now. Filled from the
   *  same resolved candidate `time` comes from, so the two never disagree.
   *  Feeds formatStartsIn's own "In N min"/"In N hr M min" countdown, which
   *  needs a plain number to do arithmetic on rather than re-parsing the
   *  formatted clock string. */
  minutes: number
  /** True once every shul's minyanim for today have passed and this is
   *  tomorrow's earliest instead. Real weekdays only — see the module doc. */
  isTomorrow: boolean
  /** The one shul, when only one has a minyan at this exact minute. */
  shul: { name: string; geo?: LatLng | null } | null
  /** How many distinct shuls share this exact time — 1 means `shul` is set;
   *  more means it collapsed to "at N nearby shuls" instead of naming one. */
  shulCount: number
  /** Every shul geo in the tied group, for the caller to find the nearest
   *  one if it wants to show a distance — this function has no visitor
   *  location to do that itself. */
  shulGeos: Array<LatLng | null | undefined>
  /** The listing ids of the shuls in the tied group, once each, in the
   *  order the shuls were given (the admin's): Right now pictures one of
   *  them (board right-now-photos-dec14, C, for the minyan row). */
  shulIds: string[]
}

type Candidate = {
  shulId?: string
  shulName: string
  shulGeo: LatLng | null | undefined
  tefillah: Tefillah
  minutes: number
  time: string
  /** The row's own note ("Zoom", "Followed by bagels"). */
  notes?: string
  /** Set by sunset or candle lighting, not a fixed clock time. */
  anchored?: boolean
  /** The special schedule it's from ("Sukkos 5787"). */
  schedule?: string
  /** The minyan's own id, so a row can open its place on it. */
  minyanId?: string
  /** It only runs on days enough people sign up (davening.ts). */
  signUp?: boolean
  /** It can be joined from home (a link joinAction reads): the board's
   *  grey Online mark. */
  online?: boolean
  /** Its note says it isn't held every week (isSomeWeeks): the board's
   *  grey Some weeks mark. */
  someWeeks?: boolean
}

/**
 * The single next minyan across every shul passed in — not grouped by
 * tefillah, literally whichever thing is soonest. Two shuls at the exact
 * same minute collapse into one line ("at N nearby shuls"); two shuls five
 * minutes apart do not, even though a glance might call that "the same
 * time" — only an identical resolved minute collapses, matching the
 * distinction the actual site data forces (Congregation Sons of Israel's
 * 15-minutes-before-sunset Mincha is genuinely five minutes ahead of Lower
 * Merion's and Chabad of the Main Line's identical 10-minutes-before, and
 * showing all three as "the same" would be wrong, not just imprecise).
 *
 * `today`/`tomorrow` are the full set of day keys that apply — a plain
 * weekday plus whichever pseudo-days the caller has already resolved to be
 * true (Rosh Chodesh, Yom Tov, a secular holiday; see dayKeysFor). A
 * minyan whose `days` don't intersect either set at all is never a
 * candidate. Resolving those pseudo-days is deliberately the caller's job,
 * not this function's — it stays pure and testable with plain arrays,
 * the same reasoning as keeping the
 * Jewish-calendar lookup out of the low-level day math.
 *
 * A row this function can't put a number on is never a candidate: an
 * out-of-season row (isOutOfSeason), and a free-text time like "Call to
 * Confirm" that parseTimeToMinutes can't parse. Silently skipping a row
 * here is correct, not a bug — the alternative is a home-screen card
 * confidently naming a time that isn't actually happening.
 *
 * Returns null when nothing today or tomorrow resolves to a real time at
 * all — an empty community, or one where every shul only posts Rosh
 * Chodesh/holiday minyanim. The caller renders nothing in that case, the
 * same way `hasDaveningTimes` already gates the per-listing card.
 */
export function nextUpcomingDavening(
  shuls: ShulMinyanim[],
  opts: {
    /** Every day key that applies to today — the plain weekday plus any
     *  pseudo-days already resolved true (see dayKeysFor). */
    today: MinyanDayKey[]
    tomorrow: MinyanDayKey[]
    nowMinutes: number
    season: Season | null
    /** Keyed by `anchorKey` — see useZmanAnchors. A shul with anchor-based rows
     *  whose location hasn't resolved yet simply contributes no candidates
     *  from those rows until it does; the component re-renders when it does. */
    anchors: Record<string, AnchorTimes>
  },
): UpcomingDavening | null {
  const todayCandidates = collectCandidates(shuls, opts.today, opts.season, opts.anchors)
    .filter((c) => c.minutes >= opts.nowMinutes)
  if (todayCandidates.length > 0) {
    return buildResult(todayCandidates, false)
  }

  const tomorrowCandidates = collectCandidates(shuls, opts.tomorrow, opts.season, opts.anchors)
  if (tomorrowCandidates.length > 0) {
    return buildResult(tomorrowCandidates, true)
  }

  return null
}

function collectCandidates(
  shuls: ShulMinyanim[],
  dayKeys: MinyanDayKey[],
  season: Season | null,
  anchors: Record<string, AnchorTimes>,
): Candidate[] {
  const out: Candidate[] = []
  for (const shul of shuls) {
    // The rows that could be held this date: its keys, no schedule
    // replacing them, in season (a summer/winter pair goes by its zman,
    // seasonPairs.ts).
    const held = shul.minyanim.filter(
      (row) =>
        row.days.some((d) => dayKeys.includes(d)) &&
        !row.skipDates?.some((date) => dayKeys.includes(`date:${date}` as MinyanDayKey)) &&
        !outOfSeason(row, shul.minyanim, season, anchors[anchorKey(shul.geo)]),
    )
    for (const row of held) {
      // A Rosh Chodesh, holiday or fast-day time stands in for the weekday's.
      if (stepsAsideOn(row, held, dayKeys)) continue

      let time: string | null = null
      if (row.anchor) {
        time = resolveAnchorTime(row, anchors[anchorKey(shul.geo)])
      } else {
        time = row.time
      }
      if (!time) continue

      const minutes = parseTimeToMinutes(time)
      if (!Number.isFinite(minutes)) continue // free text ("Call to Confirm") — no number to sort by

      out.push({
        shulId: shul.id,
        shulName: shul.name,
        shulGeo: shul.geo,
        tefillah: row.tefillah,
        minutes,
        time,
        notes: row.notes?.trim() || undefined,
        anchored: !!row.anchor,
        ...(row.schedule ? { schedule: row.schedule } : {}),
        ...(row.id ? { minyanId: row.id } : {}),
        ...(row.signUp ? { signUp: true } : {}),
        ...(joinAction(row.joinLink) ? { online: true } : {}),
        ...(isSomeWeeks(row) ? { someWeeks: true } : {}),
      })
    }
  }
  return out
}

function buildResult(candidates: Candidate[], isTomorrow: boolean): UpcomingDavening {
  const minMinutes = Math.min(...candidates.map((c) => c.minutes))
  const group = candidates.filter((c) => c.minutes === minMinutes)

  // Distinct tefillah labels, in canonical order — almost always exactly one;
  // see this module's own doc for the rare tie across different tefillah types.
  const distinctTefillah = [...new Set(group.map((c) => c.tefillah))]
  const label = distinctTefillah.map((t) => TEFILLAH_LABELS[t]).join(' & ')

  // Distinct by NAME, not by row — two rows at a shul that both land at this
  // minute (e.g. a merged Mincha/Maariv pair) are still one shul, not two.
  const shulNames = [...new Set(group.map((c) => c.shulName))]

  return {
    label,
    time: group[0].time,
    minutes: minMinutes,
    isTomorrow,
    shul: shulNames.length === 1 ? { name: shulNames[0], geo: group[0].shulGeo } : null,
    shulCount: shulNames.length,
    shulGeos: group.map((c) => c.shulGeo),
    shulIds: [...new Set(group.flatMap((c) => (c.shulId ? [c.shulId] : [])))],
  }
}

/** One minyan on one day, resolved to a clock time. */
export type MinyanSlot = {
  shulId?: string
  shulName: string
  shulGeo: LatLng | null | undefined
  tefillah: Tefillah
  /** "7:14 PM", or the row's own clock text ("7:00am") for a fixed time. */
  time: string
  /** Minutes since local midnight of its own day. */
  minutes: number
  /** Set by sunset or candle lighting (see Candidate). */
  anchored?: boolean
  /** The special schedule it's from ("Sukkos 5787"). */
  schedule?: string
  /** The row's own note. */
  notes?: string
  /** The minyan's own id, so the row can open its place on it. */
  minyanId?: string
  /** It only runs on days enough people sign up (davening.ts). */
  signUp?: boolean
  /** It can be joined from home (a link joinAction reads): the board's
   *  grey Online mark. */
  online?: boolean
  /** Its note says it isn't held every week (isSomeWeeks): the board's
   *  grey Some weeks mark. */
  someWeeks?: boolean
}

/**
 * Every minyan today and tomorrow that resolves to a real time, earliest
 * first — the full list nextUpcomingDavening picks its one answer from, for a
 * search that asks about more than the next minyan ("is there a maariv at
 * 6:45", "upcoming minyanim"). Same rules for what counts: the day keys the
 * caller resolved, in season, and a time that parses (see
 * nextUpcomingDavening's own doc). Not filtered by the clock: the caller
 * decides whether a minyan earlier today still matters to the question.
 */
/** Every minyan on one day, earliest first: for "Shacharis Sunday" and
 *  "Friday night minyan". Times set by sunset are worked out from the
 *  sunset `anchors` hold, which are today's: a day or two off, a minute or
 *  two early or late, which the answer says (see askAnswer's minyanDays). */
export function minyanimOn(shuls: ShulMinyanim[], day: MinyanDayKey[], season: Season | null, anchors: Record<string, AnchorTimes>): MinyanSlot[] {
  return collectCandidates(shuls, day, season, anchors).sort((a, b) => a.minutes - b.minutes || a.shulName.localeCompare(b.shulName))
}

/** The tefillah a minyan counts as on Right now: a shul's combined
 *  "Mincha & Maariv" or "Mincha & Kabbalas Shabbos" starts with Mincha,
 *  so it is one. */
function countsAs(t: Tefillah): Tefillah {
  // "Kabbalas Shabbos & Maariv" starts with Kabbalas Shabbos.
  if (t === 'kabbalas_shabbos_maariv') return 'kabbalas_shabbos'
  return t === 'mincha_maariv' || t === 'mincha_kabbalas_shabbos' || t === 'mincha_kabbalas_shabbos_maariv' ? 'mincha' : t
}

/** Right now's minyan row (board right-now-minyan-count-dec13; the user,
 *  Dec 13: "these are the remaining open minyanim"): the tefillah that's
 *  next today, and how many of it are still to come, the next one
 *  included ("Mincha · 3 more today"). A combined Mincha & Maariv counts
 *  as a Mincha, and as a Maariv too when Maariv is what's next. Null when
 *  nothing is left today. */
export function minyanimLeftToday(
  shuls: ShulMinyanim[],
  opts: { today: MinyanDayKey[]; nowMinutes: number; season: Season | null; anchors: Record<string, AnchorTimes> },
): { tefillah: Tefillah; count: number } | null {
  const left = minyanimOn(shuls, opts.today, opts.season, opts.anchors).filter((m) => m.minutes >= opts.nowMinutes)
  if (left.length === 0) return null
  const tefillah = countsAs(left[0].tefillah)
  const count = left.filter((m) => countsAs(m.tefillah) === tefillah || (tefillah === 'maariv' && m.tefillah === 'mincha_maariv')).length
  return { tefillah, count }
}

export function listMinyanim(
  shuls: ShulMinyanim[],
  opts: { today: MinyanDayKey[]; tomorrow: MinyanDayKey[]; season: Season | null; anchors: Record<string, AnchorTimes> },
): { today: MinyanSlot[]; tomorrow: MinyanSlot[] } {
  const sorted = (c: Candidate[]) => c.sort((a, b) => a.minutes - b.minutes || a.shulName.localeCompare(b.shulName))
  return {
    today: sorted(collectCandidates(shuls, opts.today, opts.season, opts.anchors)),
    tomorrow: sorted(collectCandidates(shuls, opts.tomorrow, opts.season, opts.anchors)),
  }
}

/** "In 12 min" / "In 1 hr 12 min" / "In 2 hr" / "Now" — a plain-language
 *  countdown to `target` (minutes since local midnight of the day it falls
 *  on), from `nowMinutes` (minutes since local midnight of TODAY). When
 *  `isTomorrow`, `target` is added to 1440 first so the subtraction still
 *  lands on a positive count regardless of how far past midnight `nowMinutes`
 *  is — this is never called with a `target` that's actually further than 24h
 *  out (nextUpcomingDavening never looks past tomorrow), so there's no
 *  ">24h" case to format.
 *
 *  Exactly 0 minutes away reads as "Now", not "In 0 min" — the card is
 *  naming something happening at this instant, and "In 0 min" reads as a
 *  bug, not a countdown. */
export function formatStartsIn(nowMinutes: number, target: number, isTomorrow: boolean): string {
  const targetFromNow = isTomorrow ? target + 24 * 60 : target
  const delta = Math.max(0, targetFromNow - nowMinutes)
  if (delta === 0) return 'Now'
  const hours = Math.floor(delta / 60)
  const minutes = delta % 60
  if (hours === 0) return `In ${minutes} min`
  if (minutes === 0) return `In ${hours} hr`
  return `In ${hours} hr ${minutes} min`
}

/** What a shul's row says about davening, its status and, when there is
 *  one, the shul's own note for its third line. */
export type ShulRowStatus = {
  /** "Mincha 6:34 PM", "Shacharis 7 AM tomorrow"; or, with nothing today or
   *  tomorrow, "Shabbos only", "Nothing today or tomorrow", "No davening
   *  times listed". */
  text: string
  /** A time to go by, or a quiet "nothing soon". */
  tone: 'minyan' | 'quiet'
  /** The shul's own words: the note on the minyan the status names
   *  ("Zoom"), or a minyan today with words for a time ("Mincha & Maariv
   *  today: call to confirm", which the status skips, having no clock time
   *  to sort by). */
  note?: string
}

/** Each shul's row, keyed by listing id: its own next minyan by the same
 *  rules as nextUpcomingDavening (it runs once per shul), so a row and the
 *  home screen's davening card can't disagree about what's next. A shul
 *  with no id is left out, and so is one whose sunset-based times haven't
 *  arrived yet: until they do, "nothing today" might not be true. */
export function shulRowByShul(
  shuls: ShulMinyanim[],
  opts: Parameters<typeof nextUpcomingDavening>[1],
): Record<string, ShulRowStatus> {
  const out: Record<string, ShulRowStatus> = {}
  for (const shul of shuls) {
    if (!shul.id) continue
    const status = shulRowStatus(shul, opts)
    if (status) out[shul.id] = status
  }
  return out
}

function shulRowStatus(shul: ShulMinyanim, opts: Parameters<typeof nextUpcomingDavening>[1]): ShulRowStatus | null {
  const rows = shul.minyanim
  if (rows.length === 0) return { text: 'No davening times listed', tone: 'quiet' }

  const shulAnchors = opts.anchors[anchorKey(shul.geo)]
  const today = (row: Minyan) => row.days.some((d) => opts.today.includes(d)) && !outOfSeason(row, rows, opts.season, shulAnchors)
  // Words where a time goes ("Call to confirm"): never the next minyan, so
  // said under it.
  const worded = rows.find((row) => today(row) && !row.anchor && row.time.trim() && !Number.isFinite(parseTimeToMinutes(row.time)))
  const wordedNote = worded ? `${TEFILLAH_LABELS[worded.tefillah]} today: ${lowerFirst(worded.time.trim())}` : undefined

  const next = nextUpcomingDavening([shul], opts)
  if (next) {
    const day = next.isTomorrow ? opts.tomorrow : opts.today
    const at = collectCandidates([shul], day, opts.season, opts.anchors).filter((c) => c.minutes === next.minutes)
    const own = at.find((c) => c.notes)?.notes
    return {
      text: `${next.label} ${clockTime(next.minutes)}${next.isTomorrow ? ' tomorrow' : ''}`,
      tone: 'minyan',
      note: wordedNote ?? own,
    }
  }

  const anchorsReady = !!opts.anchors[anchorKey(shul.geo)]
  const soon = (row: Minyan) => row.days.some((d) => opts.today.includes(d) || opts.tomorrow.includes(d))
  if (!anchorsReady && rows.some((row) => row.anchor && soon(row))) return null

  // Only Shabbos (and Yom Tov): Shabbos days, or Friday evening's davening
  // (fridayIsShabbos). Friday Shacharis and an early Mincha are a weekday's.
  const shabbosOnly = rows.every(
    (row) =>
      row.days.length > 0 &&
      row.days.every((d) => d === 'yom_tov' || isShabbosDay(d, row)),
  )
  if (shabbosOnly) {
    // A note every minyan shares ("Meets the first weekend of every
    // month") says something about the shul; two different ones ("Ends at
    // 12:15", "Ends at 7:30") belong to their own minyanim.
    const notes = [...new Set(rows.map((row) => row.notes?.trim()).filter((n): n is string => !!n))]
    return { text: shabbosTimes(shul, opts) ?? 'Shabbos only', tone: 'quiet', note: wordedNote ?? (notes.length === 1 ? notes[0] : undefined) }
  }
  return { text: 'Nothing today or tomorrow', tone: 'quiet', note: wordedNote }
}

/** A Shabbos-only shul's row says when (Oct 6): "Shabbos: Fri 6 PM, Sat
 *  10:45 AM", the first Friday-evening minyan and the first on Shabbos,
 *  this season's, at this week's times for a candle-lighting or sunset one.
 *  Null when neither has a time to give (a Yom Tov-only shul, words for
 *  times). */
function shabbosTimes(shul: ShulMinyanim, opts: Parameters<typeof nextUpcomingDavening>[1]): string | null {
  const first = (day: MinyanDayKey, keep: (c: Candidate) => boolean) =>
    collectCandidates([shul], [day], opts.season, opts.anchors)
      .filter(keep)
      .sort((a, b) => a.minutes - b.minutes)[0]
  // An anchored time has no clock time of its own: Shabbos's.
  const fri = first('fri', (c) => fridayIsShabbos({ tefillah: c.tefillah, time: c.anchored ? undefined : c.time }))
  const sat = first('sat', () => true)
  const parts = [fri && `Fri ${clockTime(fri.minutes)}`, sat && `Sat ${clockTime(sat.minutes)}`].filter(Boolean)
  return parts.length ? `Shabbos: ${parts.join(', ')}` : null
}

/** One line of a category page's Next minyan card. */
export type NextMinyanLine = {
  shulId: string
  shulName: string
  /** "Mincha & Maariv", or "Shacharis tomorrow". */
  label: string
  /** "6:20 PM", in the rows' one clock style. */
  time: string
  /** Minutes from midnight, for saying "Friday night". */
  minutes: number
  tomorrow: boolean
}

/**
 * The next few minyanim across a list of shuls, one per shul, for the
 * Synagogues page's Next minyan card: soonest first, and on the same minute
 * the nearer shul first (then by name), never alphabetical alone, which
 * named a shul 8 mi away over one at 0.2 mi. Today's still to come, then
 * tomorrow's once today's run out. Two tefillos a shul holds on the same
 * minute read as one ("Mincha & Maariv").
 *
 * Null while a sunset-based time the answer depends on is still arriving:
 * until it does, a later minyan could be named as the next one.
 */
export function nextMinyansAcross(
  shuls: ShulMinyanim[],
  opts: Parameters<typeof nextUpcomingDavening>[1],
  milesOf: (shulId: string) => number | null | undefined,
  limit = 2,
): NextMinyanLine[] | null {
  const soon = (row: Minyan) => row.days.some((d) => opts.today.includes(d) || opts.tomorrow.includes(d))
  const waiting = shuls.some(
    (s) => !opts.anchors[anchorKey(s.geo)] && s.minyanim.some((row) => row.anchor && soon(row)),
  )
  if (waiting) return null

  const miles = (c: Candidate) => milesOf(c.shulId ?? '') ?? Infinity
  // Infinity - Infinity is NaN, which falls through to the name.
  const order = (a: Candidate, b: Candidate) => a.minutes - b.minutes || miles(a) - miles(b) || a.shulName.localeCompare(b.shulName)

  const out: NextMinyanLine[] = []
  const shown = new Set<string>()
  const take = (candidates: Candidate[], isTomorrow: boolean) => {
    const sorted = candidates.filter((c) => c.shulId).sort(order)
    for (const c of sorted) {
      if (out.length >= limit) return
      if (shown.has(c.shulId!)) continue
      shown.add(c.shulId!)
      const together = [...new Set(sorted.filter((o) => o.shulId === c.shulId && o.minutes === c.minutes).map((o) => o.tefillah))]
      const label = together.map((t) => TEFILLAH_LABELS[t]).join(' & ')
      out.push({ shulId: c.shulId!, shulName: c.shulName, label: isTomorrow ? `${label} tomorrow` : label, time: clockTime(c.minutes), minutes: c.minutes, tomorrow: isTomorrow })
    }
  }
  take(collectCandidates(shuls, opts.today, opts.season, opts.anchors).filter((c) => c.minutes >= opts.nowMinutes), false)
  take(collectCandidates(shuls, opts.tomorrow, opts.season, opts.anchors), true)
  return out
}

// "Call to Confirm" reads mid-sentence as "call to confirm".
const lowerFirst = (s: string) => s.toLowerCase()

/** Minutes since midnight → "7:00 AM" / "6:34 PM". A fixed-time row stores its
 *  own text ("7:00am"), a sunset-based one a formatted time ("6:34 PM"); a
 *  list of rows reads better in one style. */
export function clockTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
