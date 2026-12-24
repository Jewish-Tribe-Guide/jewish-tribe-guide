// ── What the Jewish calendar says about a day (step 4) ──────────────────────
// Hebcal names each day of a festival ("Sukkot I", "Sukkot VI (CH’’M)",
// "Sukkot VII (Hoshana Raba)", "Shmini Atzeret"). This reads those titles
// into what a shul's schedule turns on: whether the day is Yom Tov (work
// forbidden: a shul's Yom Tov times), Chol HaMoed (the intermediate days),
// and what to call it, in the guide's own spelling, as it already writes
// Shabbos and Shacharis (agreed Oct 1): Sukkos, Shemini Atzeres, Simchas
// Torah, Hoshana Rabbah.
//
// Three titles used to be misread as Yom Tov, and are the reason this is
// its own module with its own tests: Chol HaMoed, which Hebcal marks with
// two apostrophes ("CH’’M") where the old check expected one; Hoshana
// Rabbah, which starts "Sukkot" but is the last day of Chol HaMoed; and
// names that merely begin like a festival's ("Yom Kippur Katan", "Pesach
// Sheni").

export type DayFacts = {
  yomTov: boolean
  cholHamoed: boolean
  /** The day's own name: "Chol HaMoed", "Hoshana Rabbah", "Shemini
   *  Atzeres", "Sukkos", "Erev Pesach". */
  name: string
  /** The festival it belongs to: "Sukkos" for Shemini Atzeres and
   *  Simchas Torah too, as a shul's Sukkos schedule covers them. */
  festival: string
  /** A day the shul davens on times of its own, though it isn't Yom Tov:
   *  Tisha B'Av. Its usual weekday times aren't that day's (Dec 19: with
   *  nothing posted, it showed them as an ordinary day's). */
  ownTimes?: true
}

/** Hebcal's festival names, as the guide writes them. Order matters:
 *  the longer name first ("Shmini Atzeret" isn't "Sukkot"). */
const FESTIVALS: { hebcal: string; name: string; festival: string }[] = [
  { hebcal: 'Rosh Hashana', name: 'Rosh Hashanah', festival: 'Rosh Hashanah' },
  { hebcal: 'Yom Kippur', name: 'Yom Kippur', festival: 'Yom Kippur' },
  { hebcal: 'Shmini Atzeret', name: 'Shemini Atzeres', festival: 'Sukkos' },
  { hebcal: 'Simchat Torah', name: 'Simchas Torah', festival: 'Sukkos' },
  { hebcal: 'Sukkot', name: 'Sukkos', festival: 'Sukkos' },
  { hebcal: 'Pesach', name: 'Pesach', festival: 'Pesach' },
  { hebcal: 'Shavuot', name: 'Shavuos', festival: 'Shavuos' },
]

/** Chol HaMoed as Hebcal marks it: "(CH’’M)", "(CH''M)" or "(CH’M)". */
const CHOL_HAMOED = /\(CH['’]{1,2}M\)/i
const HOSHANA_RABBAH = /Hoshana Rab/i

/** A Hebcal title read as a day of a festival, or null for anything else
 *  (Rosh Chodesh, Chanukah, a fast, a parsha, "Yom Kippur Katan"). */
export function readHebcalDay(title: string): DayFacts | null {
  // "Tish'a B'Av", "Tish'a B'Av (observed)" when Shabbos pushes it to Sunday.
  const av = title.match(/^(Erev )?Tish.a B.Av\b/)
  if (av) return av[1] ? { yomTov: false, cholHamoed: false, name: "Erev Tisha B'Av", festival: "Tisha B'Av" } : { yomTov: false, cholHamoed: false, name: "Tisha B'Av", festival: "Tisha B'Av", ownTimes: true }
  const erev = title.startsWith('Erev ')
  const rest = erev ? title.slice(5) : title
  const f = FESTIVALS.find((x) => rest === x.hebcal || rest.startsWith(`${x.hebcal} `))
  if (!f) return null
  // What follows the name: a day number ("II"), a year ("5787"), a
  // marker ("(CH’’M)"). Anything else ("Katan", "Sheni") is another day.
  const tail = rest.slice(f.hebcal.length).trim()
  if (tail && !/^((I|II|III|IV|V|VI|VII|VIII)\b|\d{4}\b|\()/.test(tail)) return null
  if (erev) return { yomTov: false, cholHamoed: false, name: `Erev ${f.name}`, festival: f.festival }
  if (HOSHANA_RABBAH.test(tail)) return { yomTov: false, cholHamoed: true, name: 'Hoshana Rabbah', festival: f.festival }
  if (CHOL_HAMOED.test(tail)) return { yomTov: false, cholHamoed: true, name: 'Chol HaMoed', festival: f.festival }
  return { yomTov: true, cholHamoed: false, name: f.name, festival: f.festival }
}

/** One day ahead, as the calendar has it. */
export type CalendarDay = DayFacts & { date: string }

/**
 * Each day from `from` to `to` (YYYY-MM-DD, inclusive) that the calendar
 * names as part of a festival, from a Hebcal date-range response's
 * `holiday` items. A day with no entry is an ordinary day, within the range
 * asked for; outside it, nothing is known, and callers mustn't read a
 * missing day as an ordinary one.
 */
/**
 * Each date from `from` to `to` (YYYY-MM-DD, inclusive) that is Rosh
 * Chodesh, from a Hebcal date-range response asked with `nx=on`. Its
 * `roshchodesh` items are titled "Rosh Chodesh Kislev"; a two-day Rosh
 * Chodesh is two items. Erev Rosh Chodesh is not Rosh Chodesh: a minyan
 * tagged Rosh Chodesh means the day itself.
 */
/** Hebcal's minor fasts that aren't a public fast day's schedule: Ta'anit
 *  Bechorot is the firstborn's alone. Tisha B'Av (filed "major") and Yom
 *  Kippur aren't minor fasts. */
const NOT_A_FAST_DAY = /^Ta.anit Bechorot/

/**
 * Each date from `from` to `to` (YYYY-MM-DD, inclusive) that is a fast day
 * a shul's "Fast days" times are for: Tzom Gedaliah, Asara B'Tevet,
 * Ta'anit Esther, Tzom Tammuz, from a Hebcal date-range response asked
 * with `mf=on` (`holiday` items with `subcat: "fast"`). Hebcal moves a
 * fast off Shabbos itself.
 */
export function fastDayDates(items: readonly { category: string; title: string; date: string; subcat?: string }[], from: string, to: string): string[] {
  const dates = new Set<string>()
  for (const i of items) {
    if (i.category !== 'holiday' || i.subcat !== 'fast' || NOT_A_FAST_DAY.test(i.title)) continue
    const date = i.date.slice(0, 10)
    if (date >= from && date <= to) dates.add(date)
  }
  return [...dates].sort()
}

/** Hebcal's minor fasts, as the guide writes them (Shabbos, Sukkos): short,
 *  for under a date in a shul's list. */
const FAST_NAMES: [RegExp, string][] = [
  [/^Tzom Gedal/i, 'Tzom Gedaliah'],
  [/^Asara B/i, 'Asarah B’Teves'],
  [/^Ta.anit Esther/i, 'Taanis Esther'],
  [/^Tzom Tammuz|^17 (of )?Tamm/i, '17 Tammuz'],
]

/** Each fast day's name by date, as fastDayDates finds them, in the
 *  guide's spelling ("Asarah B’Teves"); "Fast day" for one it doesn't
 *  know. */
export function fastDayNames(items: readonly { category: string; title: string; date: string; subcat?: string }[], from: string, to: string): Record<string, string> {
  const names: Record<string, string> = {}
  for (const i of items) {
    if (i.category !== 'holiday' || i.subcat !== 'fast' || NOT_A_FAST_DAY.test(i.title)) continue
    const date = i.date.slice(0, 10)
    if (date >= from && date <= to) names[date] ??= FAST_NAMES.find(([re]) => re.test(i.title))?.[1] ?? 'Fast day'
  }
  return names
}

export function roshChodeshDates(items: readonly { category: string; title: string; date: string }[], from: string, to: string): string[] {
  const dates = new Set<string>()
  for (const i of items) {
    if (i.category !== 'roshchodesh' || !i.title.startsWith('Rosh Chodesh')) continue
    const date = i.date.slice(0, 10)
    if (date >= from && date <= to) dates.add(date)
  }
  return [...dates].sort()
}

export function calendarDaysFrom(items: readonly { category: string; title: string; date: string }[], from: string, to: string): CalendarDay[] {
  const out = new Map<string, CalendarDay>()
  for (const i of items) {
    if (i.category !== 'holiday') continue
    const date = i.date.slice(0, 10)
    if (date < from || date > to) continue
    const facts = readHebcalDay(i.title)
    if (!facts) continue
    const had = out.get(date)
    // A day with two entries keeps the weightier: Yom Tov over the rest.
    if (!had || (facts.yomTov && !had.yomTov)) out.set(date, { date, ...facts })
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date))
}
