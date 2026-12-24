import type { ZmanimData, ZmanEntry } from '@/types'
import { addDays, dayInTimezone } from './isoDay'
import { LIST_REACH_DAYS } from './listReach'
import { roshChodeshDates, fastDayDates, fastDayNames, calendarDaysFrom, readHebcalDay } from './jewishDays'

// ── Hebcal data layer ─────────────────────────────────────────────────────────
//
// Single place that talks to the Hebcal API and normalizes its responses into
// the `ZmanimData` shape the UI consumes. To add new sections later (holidays,
// fast days, weekly parsha, extra zmanim) extend the parsing here and populate
// the corresponding optional fields on `ZmanimData` — the route and card don't
// need to change.

const HEBCAL_BASE = 'https://www.hebcal.com'

// Cache upstream responses briefly: zmanim for a given date + location are
// fixed, so there's no need to hit Hebcal on every request.
const FETCH_OPTS: RequestInit = { next: { revalidate: 1800 } } as RequestInit

// How far past the real lookahead window the holiday-calendar query reaches,
// purely so a period starting right at the window's edge still has room to
// show its own close-out havdalah — see the holidayUrl comment in
// getZmanimData for the full reasoning. 3 covers the longest a period this
// card cares about actually runs past its first candle-lighting: a 2-day
// Rosh Hashana/Pesach/Sukkot-opening ends on day 2, so 3 is a day of slack
// on top of the longest real case, not a tuned-to-the-exact-day number.
const HOLIDAY_QUERY_PAD_DAYS = 3

export type ZmanimCoords = {
  latitude: number
  longitude: number
  timezone: string
}

// Minimal shapes for the parts of the Hebcal responses we read.
type HebcalZmanim = {
  times: Record<string, string>
}

type HebcalShabbatItem = {
  category: string
  title: string
  date: string
  /** Only present on some items — e.g. "major" on a Yom Tov `holiday` item,
   *  "fast" on a fast's `holiday`/`zmanim` items. Used here to find a fast's
   *  "Fast begins"/"Fast ends" pair (see findFastPeriod). */
  subcat?: string
  /** Which named event a "Fast begins"/"Fast ends" `zmanim` item belongs to
   *  — e.g. "Tzom Gedaliah", or "Erev Tish'a B'Av" on the begins item
   *  specifically (Tisha B'Av's fast starts the evening before; every other
   *  fast's begins/ends share one plain name). Absent on other categories. */
  memo?: string
  /** True on a Yom Tov day (Rosh Hashana, Yom Kippur, Sukkot's and
   *  Pesach's first and last days, Shmini Atzeret, Simchat Torah,
   *  Shavuot), and absent on everything else, Chanukah and Purim included,
   *  though Hebcal files those as "major" too. */
  yomtov?: boolean
}

type HebcalShabbat = {
  items?: HebcalShabbatItem[]
}

// The /hebcal calendar endpoint returns the same {category, title, date}
// item shape as /shabbat, just for an explicit date range instead of
// "whatever the next Shabbos-relevant cycle is" — see `getZmanimData`'s own
// comment on why that distinction is exactly why this needs a second
// endpoint rather than reusing the /shabbat response for holiday detection.
type HebcalCalendar = {
  items?: HebcalShabbatItem[]
}

type HebcalConverter = {
  hy: number
  hm: string
  hd: number
  /** Jewish-calendar events falling on this date — "Rosh Chodesh Elul",
   *  "Parashat Ki Tavo", "Erev Rosh Chodesh Sivan", yom tov names. Already in
   *  the response this call has always made; nothing extra is fetched for it. */
  events?: string[]
}

const WEEKDAY_INDEX = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Format an ISO datetime to "h:mm AM/PM" in the given timezone. */
function formatTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  }).format(new Date(iso))
}

/** Full weekday name (e.g. "Friday") for an ISO datetime in the given timezone. */
function weekdayName(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: tz }).format(
    new Date(iso),
  )
}

/** Abbreviated weekday + calendar date (e.g. "Fri, Sep 11") for an ISO
 *  datetime — used only for `holidayPeriod.begins`/`ends`, not the regular
 *  `shabbos.candleLighting`/`havdalah` fields (which stay the plain
 *  `weekdayName` they've always been). A holiday period spans several days
 *  and the same weekday name recurs across weeks, so "Friday" alone doesn't
 *  say WHICH Friday the way it's enough to for "this week's" ordinary
 *  candle lighting. */
function weekdayAndDate(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz }).format(
    new Date(iso),
  )
}

/** Today's civil date (YYYY-MM-DD) and weekday index in the given timezone. */
function todayInTimezone(tz: string): { dateStr: string; dayOfWeek: number } {
  const now = new Date()
  const dateStr = dayInTimezone(tz, now)
  const shortDow = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: tz,
  }).format(now)
  return { dateStr, dayOfWeek: WEEKDAY_INDEX.indexOf(shortDow) }
}

/** How many days ahead the Shabbat & Holiday Times card looks for an
 *  upcoming Yom Tov: through the end of the current week (Sunday–Saturday),
 *  or 3 days, whichever is more.
 *
 *  The 3-day floor exists specifically for a holiday landing early the
 *  following week — checked from Thursday or Friday, "days left in this
 *  week" alone shrinks to 1–2, which would give almost no advance notice of
 *  a holiday starting the coming Sunday or Monday. The floor guarantees at
 *  least 3 days of notice regardless of where in the week today falls; the
 *  week-length half is what lets it see further on a Sunday or Monday, when
 *  there's a full week of runway to look across (up to 6 days, reaching all
 *  the way to that Saturday's Havdalah).
 *
 *  `dayOfWeek` is 0 (Sunday) through 6 (Saturday), same convention as
 *  `todayInTimezone`'s own return value and WEEKDAY_INDEX above. */
export function lookaheadDays(dayOfWeek: number): number {
  const daysLeftInWeek = 6 - dayOfWeek
  return Math.max(daysLeftInWeek, 3)
}

/** Hebcal's holiday titles carry a suffix that means nothing to a visitor
 *  glancing at a compact card: a Hebrew year ("Rosh Hashana 5787"), a day
 *  number ("Sukkot II", "Pesach VII"), or a chol hamoed marker
 *  ("Sukkot III (CH'M)"). Strips those down to the plain name Zmanim &
 *  Shabbos' own fuller page can still expand on. An "Erev "-prefixed title
 *  is preferred to KEEP its prefix when it's the only holiday name found in
 *  the period (see `findHolidayPeriod`) — this normalizer only ever runs on
 *  a title the caller has already decided is the one to show. */
function normalizeHolidayName(title: string): string {
  return title
    .replace(/\s*\(CH['’]{1,2}M\)\s*$/i, '')
    .replace(/\s+(I|II|III|IV|V|VI|VII|VIII)$/, '')
    .replace(/\s+\d{4}$/, '')
    .trim()
}

/** True for a full Yom Tov day ("Sukkot I", "Pesach VIII", "Shmini
 *  Atzeret"), false for the lead-up ("Erev Sukkot"), Chol HaMoed and
 *  Hoshana Rabbah (a shul's weekday times, plus Hallel), minor days, and
 *  names that only begin like a festival's ("Yom Kippur Katan"). See
 *  jewishDays.ts, which reads every title the same way. */
function isYomTovEvent(event: string): boolean {
  return readHebcalDay(event)?.yomTov ?? false
}

/** Groups a date-ranged Hebcal response into the next complete Yom Tov
 *  period — a `candles` item, everything after it up to and including the
 *  next `havdalah` — and names it from whichever `holiday` item in that
 *  stretch isn't an "Erev " one (falling back to the Erev title itself, if
 *  that's all there is).
 *
 *  `windowEnd` ("YYYY-MM-DD") is the real lookahead boundary — the one a
 *  visitor was actually promised — which is deliberately NOT the same date
 *  the Hebcal query itself was asked for. A period's own `begins` can land
 *  exactly on the last day of the window with its `ends` one or two days
 *  past it (a 2-day Rosh Hashana starting Friday ends Sunday), so
 *  `getZmanimData` queries a few days further than `windowEnd` specifically
 *  to have a chance at seeing that close-out havdalah at all; the caller
 *  would otherwise report a Yom Tov as having "no time to show" (see
 *  `lookaheadDays`'s whole reason for existing) purely because its own
 *  ending fell one calendar day outside an unpadded query. This is what
 *  stops that padding from also silently pulling in a SECOND, later period
 *  that starts after `windowEnd` — one that's genuinely not upcoming yet by
 *  the window's own definition.
 *
 *  Returns `null` when there's no complete, in-window period: no `candles`
 *  item at all (the ordinary case — no Yom Tov within the lookahead), a
 *  `candles` with no `havdalah` following it anywhere in the padded
 *  response (the period doesn't end within what Hebcal returned at all, so
 *  there's nothing honest to put in "ends"), or a `candles` that starts
 *  after `windowEnd` (a real period, just not an upcoming one yet). An
 *  ordinary Friday with no `holiday` item anywhere in its span still forms
 *  a "period" by this reading — the caller is the one that decides whether
 *  a holiday-less period is worth surfacing here at all, since the regular
 *  `shabbos.candleLighting`/`havdalah` fields already cover that case on
 *  their own. */
function findHolidayPeriod(
  items: HebcalShabbatItem[],
  timezone: string,
  windowEnd: string,
  nowMs: number,
): ZmanimData['holidayPeriod'] {
  // The first period that hasn't already ended. The response now begins a day
  // before today (see the holidayUrl comment in getZmanimData), so it can open
  // with a period that finished hours ago — last Shabbos, or a Yom Tov whose
  // havdalah has passed — and that must not be what gets reported.
  let startIdx = -1
  let endIdx = -1
  for (let from = 0; ; ) {
    startIdx = items.findIndex((i, idx) => idx >= from && i.category === 'candles')
    if (startIdx === -1) return null
    endIdx = items.findIndex((i, idx) => idx >= startIdx && i.category === 'havdalah')
    if (endIdx === -1) return null
    if (new Date(items[endIdx].date).getTime() > nowMs) break
    from = endIdx + 1
  }
  if (items[startIdx].date.slice(0, 10) > windowEnd) return null

  const span = items.slice(startIdx, endIdx + 1)
  const holidayItems = span.filter((i) => i.category === 'holiday')
  // Only a Yom Tov makes a period: a Shabbos with a Chanukah day in it is
  // just Shabbos (Dec 11, 2026: the site called it "Yom Tov tonight").
  if (!holidayItems.some((i) => i.yomtov)) return null

  const named = holidayItems.find((i) => !i.title.startsWith('Erev ')) ?? holidayItems[0]

  const toEntry = (item: HebcalShabbatItem): ZmanEntry => ({
    label: weekdayAndDate(item.date, timezone),
    time: formatTime(item.date, timezone),
    iso: item.date,
  })

  // Every `candles` item in the span, not just the first — a 2-day Yom Tov
  // (Rosh Hashana, the opening/closing of Sukkot and Pesach, Shavuot) lights
  // again the second night from an existing flame, at its own later time
  // Hebcal reports separately from the first night's. `begins` stays the
  // first one alone, for callers that only want a single "when does this
  // start" fact.
  const candleLightings = span.filter((i) => i.category === 'candles').map(toEntry)

  return {
    name: normalizeHolidayName(named.title),
    begins: toEntry(span[0]),
    candleLightings,
    ends: toEntry(span[span.length - 1]),
  }
}

/** Finds the next fast day within the lookahead window — Tzom Gedaliah,
 *  Asara B'Tevet, Ta'anit Esther, Shiva Asar B'Tammuz, Tisha B'Av, or
 *  Ta'anit Bechorot. Hebcal reports these as a `category: 'zmanim',
 *  subcat: 'fast'` pair titled literally "Fast begins"/"Fast ends", each
 *  carrying the fast's name in `memo` — a different shape from
 *  `findHolidayPeriod`'s candles/holiday/havdalah grouping, so this doesn't
 *  reuse it. Two things that shape forces:
 *
 *  - Tisha B'Av's fast starts the evening before, so its "Fast begins" memo
 *    is "Erev Tish'a B'Av" while "Fast ends" is the plain "Tish'a B'Av" —
 *    every other fast's begins/ends share one identical name. Preferring
 *    the end item's memo (falling back to the begin item's own, with any
 *    "Erev " stripped) gets the plain name either way.
 *  - Ta'anit Bechorot (the Fast of the Firstborn, Erev Pesach) has a
 *    "Fast begins" with no "Fast ends" at all — it's traditionally ended
 *    early by a siyum, not a published zman — so `ends` is nullable here,
 *    unlike `findHolidayPeriod`'s `ends`, where a missing havdalah means no
 *    period at all. A fast genuinely can lack a published end time; a
 *    multi-day Yom Tov period missing its havdalah is just an unpadded
 *    query, which is a real difference in what "missing" means between the
 *    two.
 *
 *  Yom Kippur is a fast too, but Hebcal never gives it this "Fast begins"/
 *  "Fast ends" pair — it's a `maj` holiday with its own candle-lighting/
 *  havdalah, already covered by `holidayPeriod`, so nothing here would ever
 *  double-report it. */
function findFastPeriod(
  items: HebcalShabbatItem[],
  timezone: string,
  windowEnd: string,
  nowMs: number,
  today: string,
): ZmanimData['fastPeriod'] {
  const isFastZman = (i: HebcalShabbatItem) => i.category === 'zmanim' && i.subcat === 'fast'

  // The end of the fast that begins at `beginIdx`, if Hebcal publishes one:
  // the next fast-related zmanim item — unless that's actually a LATER fast's
  // "Fast begins" (Ta'anit Bechorot's case), which means this one has none.
  const findEnd = (beginIdx: number): HebcalShabbatItem | null => {
    for (let i = beginIdx + 1; i < items.length; i++) {
      if (!isFastZman(items[i])) continue
      if (items[i].title === 'Fast begins') return null
      if (items[i].title === 'Fast ends') return items[i]
    }
    return null
  }

  // The first fast that hasn't already finished. The response starts a day
  // before today (see getZmanimData), so a fast that began last evening
  // (Tisha B'Av) is found while it's still on, and one that ended yesterday is
  // skipped. Same grace the card applies afterwards, so a fast that ended
  // moments ago stays up as long as it always has. A fast with no published
  // end (Ta'anit Bechorot) counts as over once its own day has passed.
  let startIdx = -1
  let endItem: HebcalShabbatItem | null = null
  for (let from = 0; ; from = startIdx + 1) {
    startIdx = items.findIndex((i, idx) => idx >= from && isFastZman(i) && i.title === 'Fast begins')
    if (startIdx === -1) return null
    endItem = findEnd(startIdx)
    const over = endItem
      ? new Date(endItem.date).getTime() + FAST_GRACE_PERIOD_MS <= nowMs
      : items[startIdx].date.slice(0, 10) < today
    if (!over) break
  }
  if (items[startIdx].date.slice(0, 10) > windowEnd) return null

  const toEntry = (item: HebcalShabbatItem): ZmanEntry => ({
    label: weekdayAndDate(item.date, timezone),
    time: formatTime(item.date, timezone),
    iso: item.date,
  })

  return {
    name: endItem?.memo ?? items[startIdx].memo?.replace(/^Erev\s+/, '') ?? 'Fast Day',
    begins: toEntry(items[startIdx]),
    ends: endItem ? toEntry(endItem) : null,
  }
}

/** Adds `offsetMinutes` to a Hebcal instant and formats the result the same
 *  way `formatTime` does — used to turn an anchor (sunset/candle-lighting/
 *  havdalah) plus a signed offset into a real clock time for a minyan defined
 *  relative to that zman (e.g. "20 min before sunset"). */
export function applyOffsetMinutes(iso: string, offsetMinutes: number, timezone: string): string {
  const shifted = new Date(new Date(iso).getTime() + offsetMinutes * 60_000)
  return formatTime(shifted.toISOString(), timezone)
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, FETCH_OPTS)
  if (!res.ok) throw new Error(`Hebcal request failed (${res.status}): ${url}`)
  return (await res.json()) as T
}

/**
 * Fetch and normalize today's zmanim + the upcoming Shabbos for a location.
 * Throws if any of the Hebcal requests fail — the caller decides how to surface it.
 */
export async function getZmanimData(coords: ZmanimCoords): Promise<ZmanimData> {
  const { latitude, longitude, timezone } = coords
  const { dateStr, dayOfWeek } = todayInTimezone(timezone)
  // Y-M-D as plain integers (no leading zeros) — gy/gm/gd, not `date=`. The
  // /shabbat endpoint silently ignores a `date=YYYY-MM-DD` param and always
  // falls back to Hebcal's own server clock; gy/gm/gd is the param set it
  // actually reads to pick "the Shabbos ahead" relative to a given day. That
  // distinction is what previously made candle-lighting/havdalah return last
  // week's Shabbos instead of the upcoming one for most of the week.
  const [gy, gm, gd] = dateStr.split('-').map(Number)

  const geo = `latitude=${latitude}&longitude=${longitude}&tzid=${encodeURIComponent(timezone)}`
  const zmanimUrl = `${HEBCAL_BASE}/zmanim?cfg=json&${geo}&date=${dateStr}`
  const shabbatUrl = `${HEBCAL_BASE}/shabbat?cfg=json&${geo}&b=18&M=on&gy=${gy}&gm=${gm}&gd=${gd}`
  const converterUrl = `${HEBCAL_BASE}/converter?cfg=json&date=${dateStr}&g2h=1`
  // /shabbat (above) answers "what's the next Shabbos-relevant cycle", which
  // is exactly wrong for holiday detection: from an ordinary Tuesday with a
  // plain Friday two days out and a Yom Tov six days out, it returns only
  // that Friday — the Yom Tov, further away, never appears, even though it's
  // well inside the lookahead window. /hebcal takes an explicit start/end
  // range instead, so this asks for exactly the window this card cares
  // about rather than whatever cycle Hebcal decides is "next". c=on (candle
  // lighting) + maj=on (major holidays, which is what actually carries the
  // havdalah/second-candle items a period needs) + mf=on (minor fasts —
  // Tzom Gedaliah, Asara B'Tevet, Ta'anit Esther, Shiva Asar B'Tammuz,
  // Tisha B'Av, Ta'anit Bechorot; see findFastPeriod) with the rest of the
  // minor-calendar categories turned off — nothing else here is shown on
  // the card, so there's no reason to ask Hebcal to compute it.
  //
  // The query itself reaches a few days PAST windowEnd (see
  // HOLIDAY_QUERY_PAD_DAYS) — a period starting right at the edge of the
  // real window can still end a day or two later (Rosh Hashana is 2 days),
  // and without the padding that close-out havdalah would fall outside what
  // Hebcal was even asked for, making an upcoming Yom Tov look like it had
  // "no time to show" for a reason that has nothing to do with the
  // 3-day-floor problem `lookaheadDays` actually solves. `findHolidayPeriod`
  // is what keeps this padding from also surfacing a second, later period
  // that starts past the real window; `findFastPeriod` needs no equivalent
  // guard since a fast is always a single day, never a multi-day span that
  // could straddle the window's edge the way a Yom Tov period can.
  //
  // The query STARTS a day before today: a period that began last night — Yom
  // Kippur day, the second day of Rosh Hashana, Shabbos itself — has its
  // candle-lighting yesterday, and a query starting today never sees it. The
  // card then skipped straight to the NEXT period (Sukkot, on Yom Kippur)
  // while today's was still going. The finders below drop whatever has
  // already ended, so the extra day only ever contributes something that is
  // genuinely still in progress.
  const nowMs = Date.now()
  const windowEnd = addDays(dateStr, lookaheadDays(dayOfWeek))
  // The days a shul's list can show (LIST_REACH_DAYS), or the card's
  // window and its padding, whichever reaches further.
  const calendarEnd = [addDays(windowEnd, HOLIDAY_QUERY_PAD_DAYS), addDays(dateStr, LIST_REACH_DAYS)].sort().at(-1)!
  const holidayUrl = `${HEBCAL_BASE}/hebcal?cfg=json&v=1&start=${addDays(dateStr, -1)}&end=${calendarEnd}&${geo}&c=on&maj=on&min=off&mod=off&s=off&mf=on&nx=on&d=off&o=off&F=off&D=off`

  const [zmanim, shabbat, converter, holidayCalendar] = await Promise.all([
    fetchJson<HebcalZmanim>(zmanimUrl),
    fetchJson<HebcalShabbat>(shabbatUrl),
    fetchJson<HebcalConverter>(converterUrl),
    fetchJson<HebcalCalendar>(holidayUrl),
  ])

  const t = zmanim.times
  const dailyZmanim: ZmanEntry[] = [
    { label: 'Sunrise', time: formatTime(t.sunrise, timezone) },
    { label: 'Latest Shema', time: formatTime(t.sofZmanShma, timezone) },
    { label: 'Latest Shacharis', time: formatTime(t.sofZmanTfilla, timezone) },
    { label: 'Sunset', time: formatTime(t.sunset, timezone), iso: t.sunset },
    { label: 'Nightfall', time: formatTime(t.tzeit7083deg, timezone) },
  ]

  const items = shabbat.items ?? []
  const candleItem = items.find((i) => i.category === 'candles')
  const havdalahItem = items.find((i) => i.category === 'havdalah')
  const parshaItem = items.find((i) => i.category === 'parashat')

  const toEntry = (item: HebcalShabbatItem | undefined): ZmanEntry | null =>
    item
      ? { label: weekdayName(item.date, timezone), time: formatTime(item.date, timezone), iso: item.date }
      : null

  return {
    hebrewDate: `${converter.hd} ${converter.hm} ${converter.hy}`,
    dayOfWeek,
    isFriday: dayOfWeek === 5,
    isShabbos: dayOfWeek === 6,
    dailyZmanim,
    shabbos: {
      candleLighting: toEntry(candleItem),
      havdalah: toEntry(havdalahItem),
    },
    // Future-friendly: already available from Hebcal, exposed for later UI use.
    parsha: parshaItem?.title,
    // Everything the Hebrew calendar says about today, minus the parsha (which
    // has its own field above and is a property of the week, not the day).
    holidays: (converter.events ?? []).filter((e) => !e.startsWith('Parashat')),
    // Matched on the prefix rather than an exact name because Hebcal qualifies
    // it with the month — "Rosh Chodesh Elul". Deliberately excludes "Erev
    // Rosh Chodesh": this drives which minyanim show for TODAY, and a minyan
    // tagged Rosh Chodesh means the day itself.
    //
    // Known edge: the Jewish day begins at sunset, so a maariv tagged Rosh
    // Chodesh on erev Rosh Chodesh is already Rosh Chodesh while this still
    // says false. Not chased here — the converter is queried for the daytime
    // date, which is right for shacharis and mincha, and being late by an
    // evening errs toward showing a row rather than hiding one only after the
    // fallback in useCalendarDays has already been resolved.
    isRoshChodesh: (converter.events ?? []).some((e) => e.startsWith('Rosh Chodesh')),
    isYomTov: (converter.events ?? []).some(isYomTovEvent),
    holidayPeriod: findHolidayPeriod(holidayCalendar.items ?? [], timezone, windowEnd, nowMs),
    // Each festival day from today to the end of what was asked for, so a
    // page can name the days ahead ("Fri · Hoshana Rabbah") and a shul's
    // Yom Tov times can apply tomorrow too, not only today.
    days: calendarDaysFrom(holidayCalendar.items ?? [], dateStr, calendarEnd),
    daysThrough: calendarEnd,
    // The days ahead that are Rosh Chodesh (nx=on above), for a shul's Rosh
    // Chodesh minyan tomorrow. Today's stays isRoshChodesh, the converter's.
    roshChodeshDays: roshChodeshDates(holidayCalendar.items ?? [], dateStr, calendarEnd),
    // The fast days ahead (mf=on above), today's included, for a shul's
    // fast-day minyan.
    fastDays: fastDayDates(holidayCalendar.items ?? [], dateStr, calendarEnd),
    // Each fast's name, as Hebcal gives it ("Tzom Gedaliah"), for the
    // list to name the day.
    fastDayNames: fastDayNames(holidayCalendar.items ?? [], dateStr, calendarEnd),
    fastPeriod: findFastPeriod(holidayCalendar.items ?? [], timezone, windowEnd, nowMs, dateStr),
  }
}

function entryMs(entry: ZmanEntry | null | undefined): number | null {
  return entry?.iso ? new Date(entry.iso).getTime() : null
}

/** Whether a period counts as already over at `nowMs` — `false` whenever its
 *  end is unknown (no `iso` at all, or Ta'anit Bechorot's genuinely absent
 *  `ends`), since "can't tell" should never hide something that might still
 *  be current. `graceMs` pushes the effective end back, so a caller can keep
 *  something visible a while after its real end time. */
function hasEnded(ends: ZmanEntry | null | undefined, nowMs: number, graceMs = 0): boolean {
  const ms = entryMs(ends)
  return ms !== null && ms + graceMs <= nowMs
}

/** Whether `now` falls inside the current/upcoming Shabbos itself — between
 *  candle lighting and havdalah, both ends inclusive of "we don't actually
 *  know" (missing `iso` on either side reads as "not in progress", same as
 *  `hasEnded`'s own convention).
 *
 *  This exists so a holiday landing within the lookahead window (see
 *  `lookaheadDays`) can't silently replace "Havdalah tonight" with "Begins
 *  [holiday]" while Havdalah hasn't happened yet: `findHolidayPeriod` only
 *  guards its far edge (`windowEnd`), not this one, and a query made from
 *  Saturday afternoon reaches forward far enough that a Yom Tov starting
 *  Sunday or Monday night already satisfies it — mid-Shabbos, before that
 *  week's own Havdalah. Consulted only through `holidayOverShabbos`, which
 *  also lets a Yom Tov that has already begun win. */
export function isShabbosCurrentlyInProgress(shabbos: ZmanimData['shabbos'], nowMs: number): boolean {
  const beginMs = entryMs(shabbos.candleLighting)
  const endMs = entryMs(shabbos.havdalah)
  if (beginMs === null || endMs === null) return false
  return beginMs <= nowMs && nowMs < endMs
}

/** Whether the Yom Tov block shows instead of the Shabbos one. It does,
 *  except while a Shabbos is under way and the Yom Tov hasn't begun yet:
 *  checked Saturday afternoon with Rosh Hashana starting Sunday night, the
 *  page still says tonight's havdalah (isShabbosCurrentlyInProgress).
 *
 *  A Yom Tov that has begun always wins, including one that starts on or
 *  runs through Shabbos. When Shabbos runs straight into Yom Tov, Hebcal
 *  gives no havdalah on Saturday night (the next is the Yom Tov's own, at
 *  its end), so "Shabbos in progress" lasts the whole Yom Tov. Without the
 *  begun check, Shmini Atzeret on Shabbos (Oct 2, 2026) showed as plain
 *  Shabbos from Friday's candles to Sunday night, hiding the Yom Tov's name
 *  and Saturday night's candle lighting. */
export function holidayOverShabbos(
  shabbos: ZmanimData['shabbos'],
  holidayPeriod: ZmanimData['holidayPeriod'],
  nowMs: number,
): boolean {
  if (!holidayPeriod) return false
  const beganMs = entryMs(holidayPeriod.begins)
  if (beganMs !== null && beganMs <= nowMs) return true
  return !isShabbosCurrentlyInProgress(shabbos, nowMs)
}

/** How long the fast block stays up after `fastPeriod.ends` before the card
 *  falls back to Shabbos/holiday — long enough that a visitor checking the
 *  card right after a fast ends (havdalah, a quick bite) still sees it
 *  named, without lingering into the next morning. Not applied to
 *  `holidayPeriod`/`shabbos`, which the fast is being compared against:
 *  those never get their own "already ended" check here, since Hebcal's
 *  /shabbat response always reports the upcoming cycle, never a past one. */
const FAST_GRACE_PERIOD_MS = 90 * 60 * 1000

/** ShabbatTimesCard used to show the fast block (Tzom Gedaliah, say)
 *  alongside the holiday-or-Shabbos block, since the two can genuinely
 *  coincide — a fast in Rosh Hashana's own week. Now the card shows only
 *  one at a time: whichever hasn't ended and begins soonest, so a Monday
 *  fast takes the card until it's over, then Friday's Shabbos (or an
 *  upcoming holiday) takes it back.
 *
 *  Falls back to preferring the fast whenever timing can't be compared
 *  (either side missing `iso` — real Hebcal-sourced data always has it, see
 *  `getZmanimData`'s own `toEntry` helpers, but a caller testing this in
 *  isolation might not bother) rather than picking arbitrarily, since a
 *  same-day fast is virtually always the sooner of the two in practice. */
export function resolvePrimaryZmanimBlock(data: ZmanimData, nowMs: number): 'fast' | 'holiday' | 'shabbos' {
  // An upcoming holiday never preempts a Shabbos that's still in progress;
  // one that has begun always does — see holidayOverShabbos.
  const primary = data.holidayPeriod && holidayOverShabbos(data.shabbos, data.holidayPeriod, nowMs)
    ? { kind: 'holiday' as const, begins: data.holidayPeriod.begins }
    : { kind: 'shabbos' as const, begins: data.shabbos.candleLighting }

  if (!data.fastPeriod || hasEnded(data.fastPeriod.ends, nowMs, FAST_GRACE_PERIOD_MS)) return primary.kind

  const fastBeginsMs = entryMs(data.fastPeriod.begins)
  const primaryBeginsMs = entryMs(primary.begins)
  const fastIsSooner = fastBeginsMs === null || primaryBeginsMs === null || fastBeginsMs <= primaryBeginsMs

  return fastIsSooner ? 'fast' : primary.kind
}
