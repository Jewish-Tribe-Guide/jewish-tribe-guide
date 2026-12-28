import { createHash } from 'node:crypto'
import { fetchPublic } from '@/lib/menuReader'
import { addDays, dayInTimezone } from '@/lib/isoDay'
import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { readRegular } from '@/lib/scheduleReader'
import { drawPdfPage, joinWeeks, weekPictures } from '@/lib/calendarRows'
import { agreedTimes, joinPieces, pagePieces, PIECE_READINGS, withoutCandleLighting } from '@/lib/pagePieces'
import { fetchDatesInfo } from '@/lib/dateZmanim'
import { CALENDAR_HEADING, calendarWeeks } from '@/lib/calendarFeed'
import { leaveOutHeldElsewhere } from '@/lib/heldElsewhere'
import { bulletinCoversTo, documentDate, pdfWords } from '@/lib/pdfWords'
import { unreadLines } from '@/lib/unreadLines'
import { pastSeason } from '@/lib/pastSeason'
import { currentSeason, isOutOfSeason, type Season } from '@/lib/season'
import { applyUpdate, changesAnything, compareTimes, datesBetween, seasonFromNotes, seasonOf, weekdayOf, type RegularReading, type TimesUpdate, type UpdateRow } from '@/lib/scheduleUpdate'
import { readSchedules, regularMinyanim, schedulesKey, type SpecialSchedule } from '@/lib/schedules'
import { editSubmission } from '@/lib/editSubmission'
import { TIMES_PART_LABELS, fridayMinchaMissing, partsGiven, speaksFor, weekdayTimeOnShabbosNote, type PageParts, type PartGiven } from '@/lib/timesParts'
import { usualBoxOf } from '@/lib/minyanimBox'
import { timesReadLines } from '@/lib/listingPageWatch'
import { calendarListsUsual, fromReading, weekFrom, type DatedTime, type Finding, type SourceKind, type SourceRead } from '@/lib/shulTimes'
import { heldWeeks, newsletterGives, newsletterReads, withFindings } from '@/lib/shulWeekFiling'
import type { CommunityPlace } from '@/lib/shulWeekReading'
import type { CategoryConfig } from '@/lib/categories'
import { parseTimeToMinutes, sameMinyan, type Tefillah } from '@/lib/davening'
import type { DirectoryResource, ResourceSubmission } from '@/types'
import type { PageSource } from '@/lib/listingPageRun'
import type { ReadingMemo } from '@/lib/readingMemo'

// ── A shul's page, read for its times (the rebuilt watch, Nov 19) ────────────
// docs/shul-watch-rebuild.md. The page is read once, as what it is (a
// calendar, a schedule, a homepage box), and kept as sources
// (shulTimes.ts's SourceRead). With the shul's other pages' last reads and
// its newsletter's weeks, the rule says what each part of this week and
// next is; what this page decides is put on as that part's week
// (shulWeekFiling.ts). Its usual times are compared as they always were.

/** What a shul's page gave and would change, for the watch to file. */
export type ShulPageReading = {
  read: string[]
  proposal: { submission: ResourceSubmission; lines: string[]; keys: string[]; weekLines: Record<string, string[]> } | null
  note?: string
  parts: PartGiven[]
  /** What it read, as sources, kept on the watch's check for the shul's
   *  other pages to weigh. */
  shulReads: SourceRead[]
}

/** A minyan the page gives in words: what it says, as written. */
export type InWords = { tefillah: Tefillah; days: readonly string[]; time?: string; notes?: string; quote?: string }

/** The listing's minyan stays where the page gives that tefillah that day
 *  only in words (a time it can't read as one): the page still has it.
 *  So does one the listing itself gives in words ("Call to Confirm"),
 *  unless the page gives that tefillah that day a time: a page can't be
 *  checked against it, and Chabad's "please call to find out if there
 *  will be an evening minyan" read as nothing at all (Dec 4).
 *
 *  A minyan the page gives only in words that nothing on the listing
 *  covers is added as written: Hollywood Beach's "Friday Minchah: Close
 *  to sunset. For exact time, inquire by phone." is a minyan the page
 *  names, and leaving it off said there was none (the user, Dec 20). */
const otherSeason = (a: Season | undefined, b: Season | undefined) => !!a && !!b && a !== b

export function keepUnread(update: TimesUpdate, inWords: readonly InWords[], newId: () => string = () => crypto.randomUUID()): TimesUpdate {
  const said = (r: TimesUpdate['rows'][number]) => inWords.some((t) => t.days.includes(r.day) && sameMinyan(t.tefillah, r.tefillah))
  const listedInWords = (r: TimesUpdate['rows'][number]) => !r.anchor && !Number.isFinite(parseTimeToMinutes(r.time))
  const timed = (r: TimesUpdate['rows'][number]) => update.rows.some((x) => x.status !== 'gone' && x.day === r.day && sameMinyan(x.tefillah, r.tefillah))
  const stays = (r: TimesUpdate['rows'][number]) => said(r) || (listedInWords(r) && !timed(r))
  const rows = update.rows.map((r) => (r.status === 'gone' && stays(r) ? { ...r, status: 'kept' as const } : r))
  // Another season's time doesn't cover it: Sons of Israel's winter
  // Friday, "within 5 minutes of candle-lighting", beside its summer
  // 7:00pm (Dec 20).
  const covered = (day: string, t: InWords, season: Season | undefined) =>
    rows.some((x) => x.status !== 'gone' && x.day === day && sameMinyan(x.tefillah, t.tefillah) && !otherSeason(seasonOf(x), season))
  for (const t of inWords) {
    if (!t.time) continue
    const { season, notes } = seasonFromNotes<{ season?: Season; notes?: string }>({ notes: t.notes })
    for (const day of t.days) {
      if (covered(day, t, season)) continue
      rows.push({ id: newId(), day, tefillah: t.tefillah, time: t.time, ...(season ? { season } : {}), ...(notes ? { notes } : {}), ...(t.quote ? { quote: t.quote } : {}), status: 'new' })
    }
  }
  return { ...update, rows }
}

/** Every date from `from` to `to`, however many. */
export function everyDate(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

/** A reading's weekday-only times put on the week it's about: a page that
 *  says "this week" by weekday ("Mon–Fri 7:00") gives dates. */
/** What the admin is asked of a box that differs from the usual times. */
export const BOX_QUESTION = 'Their schedule page says otherwise: next week only, or their usual times now?'

/** A page's usual-looking times for a part another page speaks for, each
 *  on the next date its weekday falls on, today to six days on: weighed
 *  with the shul's sources as a week. A home page's box under a parsha
 *  ("Shabbat Vayigash: Mincha M/T/W/TH 4:15 PM") reads as the usual
 *  times, and where it differs from the shul's schedule page it may be
 *  next week's or a new usual time (the user, Dec 19: kept open until a
 *  source settles it). The same as the usual times, it files nothing; a
 *  whole week from a calendar or newsletter wins; else it is asked. */
export function boxAsWeek(times: RegularReading['times'], left: ReadonlySet<'weekday' | 'shabbos'>, today: string, seasonOn?: (date: string) => Season | null): DatedTime[] {
  if (!left.size) return []
  const dates = everyDate(today, addDays(today, 6))
  return times.flatMap((t) =>
    dates
      .filter((date) => {
        const part = usualBoxOf(weekdayOf(date), t)
        // A time for the other season isn't this week's: Chabad of the
        // Main Line's "Mincha Fri 7:00 PM · Summer" was asked about for
        // Friday, December 25 (the Philly dry run, Dec 23).
        if (seasonOn && isOutOfSeason(seasonOf({ notes: t.notes }), seasonOn(date))) return false
        return t.days.includes(weekdayOf(date)) && !!part && left.has(part)
      })
      .map((date) => ({
        date,
        tefillah: t.tefillah,
        time: t.time,
        ...(t.anchor ? { anchor: t.anchor } : {}),
        ...(t.offsetMinutes != null ? { offsetMinutes: t.offsetMinutes } : {}),
        ...(t.notes ? { notes: t.notes } : {}),
        ...(t.quote ? { quote: t.quote } : {}),
      })),
  )
}

/** The weeks a shul's page is read for, Sunday to Shabbos: this one and
 *  next. A visitor sees the next seven days, and the page is read again
 *  each week, so a later week is read when it comes. Six weeks (Dec 19,
 *  for Riverdale's table of weeks) made a month calendar's read so long
 *  the AI stopped partway: New Rochelle's at Jan 2 of Jan 23. A page of
 *  this week's times says nothing of the next. */
export const PAGE_WEEKS = 2
export function pageWeeks(today: string): { from: string; to: string }[] {
  const sunday = calendarWeeks(today)[0].sunday
  return Array.from({ length: PAGE_WEEKS }, (_, i) => ({ from: addDays(sunday, 7 * i), to: addDays(sunday, 7 * i + 6) }))
}

function onItsWeek(r: RegularReading, week: { from: string; to: string }): RegularReading {
  if (r.kind !== 'week') return r
  const from = r.from ?? week.from
  const to = r.to ?? week.to
  const dates = datesBetween(from, to)
  return { ...r, from, to, times: r.times.flatMap((t) => (t.date ? [t] : dates.filter((d) => t.days.includes(weekdayOf(d))).map((date) => ({ ...t, date })))) }
}

/** "Their newsletter usually gives Shabbos, so this page waits for it." */
function waitingNote(findings: readonly Finding[]): string | null {
  const parts = [...new Set(findings.flatMap((f) => (f.do === 'nothing' && f.reason === 'waiting' ? [f.part] : [])))]
  if (!parts.length) return null
  const what = parts.length === 2 ? 'the week' : parts[0] === 'shabbos' ? 'Shabbos' : 'the weekdays'
  return `Their newsletter usually gives ${what}, so what this page says of it waits for it.`
}

/**
 * Reads a shul's page with the AI and decides what it files, against the
 * listing as it is now. `otherReads`: the shul's other pages' last reads.
 * `waiting`: weeks waiting in To do that no website posted (the
 * newsletter's), which win as the listing's do.
 */
export async function readShulPage(
  listing: DirectoryResource,
  category: CategoryConfig,
  key: string,
  source: PageSource,
  url: string,
  {
    apiKey,
    where,
    now = Date.now(),
    fetchImpl,
    others,
    otherReads = [],
    otherPages = [],
    watchUrl = url,
    waiting = [],
    newId = () => crypto.randomUUID(),
    memo,
  }: {
    apiKey: string
    where: CommunityPlace
    now?: number
    fetchImpl?: typeof fetch
    others?: () => Promise<readonly DirectoryResource[]>
    otherReads?: readonly SourceRead[]
    /** The shul's other pages and the parts each last gave: of them all,
     *  one speaks for each usual part (speaksFor). */
    otherPages?: readonly PageParts[]
    /** The watch's own address, which the other pages' parts are known
     *  by, when the page was fetched from another (a redirect). */
    watchUrl?: string
    waiting?: readonly SpecialSchedule[]
    newId?: () => string
    /** Readings kept from the page's last read (readingMemo.ts). */
    memo?: ReadingMemo
  },
): Promise<ShulPageReading> {
  const { timezone } = where
  const today = dayInTimezone(timezone, now)
  // A page for a season that has passed says so in its heading, and
  // isn't read (pastSeason.ts): an old year's sheet left on the site
  // was taken as the shul's usual times.
  const old = source.text ? pastSeason(source.text, today) : null
  if (old) return { read: [], proposal: null, note: `Not read: this page is an old schedule, for ${old}.`, parts: [], shulReads: [] }
  const weeks = pageWeeks(today)
  const span = { from: weeks[0].from, to: weeks.at(-1)!.to }
  const coords = listing.geo ?? where.mapCenter
  const info = await fetchDatesInfo({ latitude: coords.lat, longitude: coords.lng, timezone }, span.from, span.to)
  // Every day of the span, both weeks: datesBetween stops at eight, and a
  // page read on a Friday was given Sunday as its last day, so its next
  // week's times went unread (Bais Medrash, Dec 18).
  const days = (from: string, to: string) => ({ today, days: everyDate(from, to).map((date) => ({ date, names: info.names[date] ?? [], ...(info.zmanim[date] ? { zmanim: info.zmanim[date] } : {}) })) })
  const sk = schedulesKey(key)
  let minyanim = regularMinyanim(listing[key])
  let schedules = readSchedules(listing[sk])
  const season = currentSeason(now, timezone)
  const usual = minyanim.filter((m) => !seasonOf(m) || !season || seasonOf(m) === season)
  const at = new Date(now).toISOString()
  const src = (kind: SourceKind) => ({ id: url, kind, label: url, at })
  const elsewhere: string[] = []
  const notHeldElsewhere = async (r: RegularReading): Promise<RegularReading> => {
    const { times, left } = await leaveOutHeldElsewhere(r.times, { shulId: listing.id, key, zmanim: info.zmanim, others })
    elsewhere.push(...left)
    return { ...r, times }
  }

  // What only one of a reading's two or three passes saw, from every
  // read of this page: said to the admin below, never filed (the user,
  // Dec 23: "build the one reading saw this flag").
  const seenOnce: NonNullable<RegularReading['seenOnce']> = []
  // Every time any read of this page gave, as written: what a line of the
  // page is held against to say nothing was read from it (unreadLines).
  const timesRead: string[] = []
  const readIt: typeof readRegular = async (...asking) => {
    const r = await readRegular(...asking)
    seenOnce.push(...(r.seenOnce ?? []))
    timesRead.push(...r.times.map((t) => t.time), ...(r.seenOnce ?? []).map((t) => t.time))
    return r
  }

  const byWeeks = async (whole: RegularReading & { model: string }, pdf: string, asked = days(span.from, span.to)) => {
    const png = await drawPdfPage(Buffer.from(pdf, 'base64'))
    const pictures = png ? await weekPictures(png) : null
    // Not a month's grid: a crowded sheet (B'nai Jacob's half year, with
    // its usual weekday Shacharis in a box at the foot) is read a band at
    // a time under its own headings, and the readings joined
    // (pagePieces.ts). Read whole it gave Shabbos in part and no weekday.
    if (!pictures) {
      // What the pieces gave is kept with the watch's readings under the
      // sheet itself, so a sheet that hasn't changed isn't read again when
      // its week comes due, and reads the same.
      const sheet = ['page in pieces', createHash('sha256').update(pdf).digest('hex')]
      const was = memo?.recall(sheet, whole.model, '')
      // A column of candle lighting read as a minyan is dropped by the
      // date's own candle lighting (withoutCandleLighting).
      const joinedWith = (piece: typeof whole) => {
        const all = joinPieces(whole, [piece])
        return { ...all, times: withoutCandleLighting(all.times, (date) => info.zmanim[date]?.candleLighting) }
      }
      if (was && typeof was === 'object' && Array.isArray((was as { times?: unknown }).times)) return joinedWith(was as typeof whole)
      const pieces = png ? await pagePieces(png).catch(() => null) : null
      if (!pieces) return whole
      // Each piece five times, and only what two readings agree on
      // (agreedTimes): one reading took a 4:30 Mincha for Shacharis.
      const read = await Promise.all(
        pieces.map(async (p) => {
          const several = await Promise.all(
            Array.from({ length: PIECE_READINGS }, () => readIt({ image: p.toString('base64'), mime: 'image/png' }, asked, listing.name, { apiKey, fetchImpl, describe: true }).catch(() => null)),
          )
          const times = agreedTimes(several.map((r) => r?.times ?? null))
          const first = several.find((r) => !!r)
          return times && first ? { ...first, times } : null
        }),
      )
      const got = read.filter((r): r is NonNullable<typeof r> => !!r)
      if (!got.length) return whole
      const joined = { ...whole, times: got.flatMap((r) => r.times) }
      // Kept only when every piece was read: a sheet read in part is read again.
      if (got.length === pieces.length) memo?.keep(sheet, whole.model, '', { times: joined.times })
      return joinedWith(joined)
    }
    const weeks = await Promise.all(
      pictures.map((p) => readIt({ image: p.toString('base64'), mime: 'image/png' }, asked, listing.name, { apiKey, fetchImpl, describe: true, memo }).catch(() => null)),
    )
    return joinWeeks(whole, weeks)
  }

  const reads: SourceRead[] = []
  // A box of usual-looking times on a page whose parts another page
  // speaks for: weighed as a week, never filed as usual (boxAsWeek).
  const boxReads: SourceRead[] = []
  let usualUpdate: TimesUpdate | null = null
  let spoken: TimesUpdate | null = null
  const leftTo: string[] = []
  let images: { mime: string; b64: string }[] | null = null
  if (source.pictures?.length) {
    const got = await Promise.all(source.pictures.map((u) => fetchPublic(u, { fetchImpl, headers: WATCH_FETCH_HEADERS, pictures: true }).catch(() => null)))
    images = got.flatMap((g) => (g?.type === 'picture' ? [{ mime: g.mime, b64: g.body }] : []))
    if (!images.length) return { read: [], proposal: null, note: 'Their calendar’s pictures couldn’t be opened.', parts: [], shulReads: [] }
  }
  // A picture isn't always a month's calendar: Kehillas B'nai Shalom's
  // "minyanim.JPG" is its standing schedule, and read a week at a time it
  // came back as this week's dated days ("Shacharis Tue Dec 22 7:15 AM"),
  // which would lapse with the week (Dec 22). So pictures are first read
  // whole, as a PDF is: when they give times with no dates they are the
  // usual times; when they give dates they are a calendar, read by weeks.
  const pictured = images ? await readIt({ images }, days(span.from, span.to), listing.name, { apiKey, fetchImpl, describe: true, memo }).catch(() => null) : null
  const standing = pictured && pictured.times.length && !pictured.times.some((t) => t.date) ? pictured : null
  if (source.weeks && !standing) {
    // A calendar: a week at a time. It is the shul's schedule when it
    // lists the usual minyanim, else its classes and events.
    const shape = source.calendar && calendarListsUsual(source.calendar.services, usual) ? ('schedule' as const) : ('highlight' as const)
    const lastPosted = source.calendar?.services.map((e) => e.date).sort().at(-1)
    for (const w of source.weeks) {
      // Read mid-week, a calendar lists from today: it shows those days.
      const shows = { from: w.from, to: w.to }
      const extra = lastPosted ? { lastPosted } : {}
      if (!images && !w.lines.length) {
        reads.push({ source: src('calendar'), shape, shows, ...extra, times: [] })
        continue
      }
      const r = await readIt(images ? { images } : { text: [CALENDAR_HEADING, ...w.lines].join('\n') }, days(shows.from, shows.to), listing.name, { apiKey, fetchImpl, describe: true, memo })
      const got = fromReading(await notHeldElsewhere(r), src('calendar'), { week: shows, shows, shape, ...extra })
      // The calendar's join links onto its times, by code: a time on a
      // date the calendar links, at that time (calendarJoins).
      const joins = w.joins ?? []
      const linked = got.times.map((t) => {
        const join = joins.find((j) => j.date === t.date && parseTimeToMinutes(j.time) === parseTimeToMinutes(t.time))
        return join && !t.joinLink ? { ...t, joinLink: join.link } : t
      })
      reads.push({ ...got, times: linked })
    }
  } else {
    const asked = { apiKey, fetchImpl, describe: true, memo }
    // A PDF the reader couldn't get through in time (B'nai Jacob's sheet,
    // 2.5 MB of picture, timed out two reads in three, Dec 22) is read as
    // the picture of its first page instead of failing the page.
    const asPicture = async (err: unknown) => {
      const png = source.text === null && source.pdf ? await drawPdfPage(Buffer.from(source.pdf, 'base64')) : null
      if (!png) throw err
      return readIt({ image: png.toString('base64'), mime: 'image/png' }, days(span.from, span.to), listing.name, asked)
    }
    // A PDF's own words, for code to check the reading against, and the
    // day a bulletin was written for (pdfWords.ts): one read the week
    // after is about its own week, and gives nothing past it. Bais
    // Medrash of Ranchleigh's bulletin for Dec 18–19, read on the 23rd,
    // had its "Tefilos Next Week" written on the week after as well (Dec
    // 23, the third set-aside batch; the rule is tested on a made-up one).
    const words = source.text === null && source.pdf ? await pdfWords(source.pdf) : null
    const sentOn = words ? documentDate(words, today) : null
    const asOf = (d: ReturnType<typeof days>) => (sentOn ? { ...d, sentOn } : d)
    const itsDays = asOf(days(sentOn && sentOn < span.from ? sentOn : span.from, span.to))
    const inItsWeek = <R extends RegularReading>(r: R): R => (sentOn ? { ...r, times: r.times.filter((t) => !t.date || t.date <= bulletinCoversTo(sentOn)) } : r)
    const read = standing ?? (await readIt(source.text !== null ? { text: source.text } : { pdf: source.pdf!, ...(words ? { words } : {}) }, itsDays, listing.name, asked).catch(asPicture))
    const whole = inItsWeek(read)
    // A calendar PDF is read again a week at a time (calendarRows.ts): read
    // whole, the band across a row of dates was dropped from the date it
    // starts under (Hillcrest's Sunday, Dec 20). Only one that gives times
    // by date: a table of usual times has lines across it too, and its rows
    // read apart would lose their columns. (Hillcrest's own reading calls it
    // a "schedule", so its kind can't tell.)
    // Its pieces are read as of the same day, and cut at the same
    // Shabbos: read from today, they gave the week after back (the exam,
    // Dec 23: the bulletin's seven wrong lines were all still read).
    const raw = source.text === null && whole.times.some((t) => t.date) ? inItsWeek(await byWeeks(whole, source.pdf!, itsDays)) : whole
    const r = onItsWeek(await notHeldElsewhere(raw), { from: today, to: weeks[0].to })
    reads.push(fromReading(r, src(r.complete ? 'schedule' : 'page'), { week: span }))
    // Its usual times, compared as they always were: never a calendar's.
    // Only those it can give as a time, a clock's or a rule from a zman: a
    // time in words ("concurrent to the main sanctuary's schedule",
    // "within 5 minutes of candle-lighting") can't be shown on the
    // listing, and filed it took the place of Sons of Israel's Teen Mincha
    // at 45 min before sunset and Maariv at 5 min before Havdalah (Nov 25).
    // The listing's own times for those stay (keepUnread).
    const asTime = (t: (typeof r.times)[number]) => !!t.anchor || Number.isFinite(parseTimeToMinutes(t.time))
    const undated = r.times.filter((t) => !t.date && asTime(t))
    const inWords = r.times.filter((t) => !t.date && !asTime(t))
    // And only from a page that sets out its services: one about a class
    // or an event that names a minyan in passing ("after the 9:00 AM
    // Shacharit minyan", Lower Merion's learning page, Dec 1) gives none.
    const setsOutServices = r.shape !== 'event'
    if (r.kind === 'schedule' && setsOutServices && undated.length) {
      const usualRead = { ...r, times: undated }
      usualUpdate = keepUnread(compareTimes(minyanim, usualRead, { season, zmanim: info.zmanim }), inWords)
      // One page speaks for each usual part, and for the whole of it: a
      // minyan it doesn't give is proposed gone, for an admin to approve.
      // A part another page speaks for, this one files nothing of
      // (the shul rules review, step 3, Dec 3).
      const speaks = new Set<'weekday' | 'shabbos' | null>()
      const left = new Set<'weekday' | 'shabbos'>()
      for (const given of partsGiven([usualUpdate])) {
        if (given.part === 'week') continue
        const to = speaksFor(watchUrl, given, otherPages)
        if (to) {
          leftTo.push(`${TIMES_PART_LABELS[given.part]} are left to ${to}.`)
          left.add(given.part)
        } else speaks.add(given.part)
      }
      const box = boxAsWeek(undated, left, today, (date) => currentSeason(Date.parse(`${date}T17:00:00Z`), timezone))
      const heading = r.heading ?? r.title
      if (box.length) boxReads.push({ source: src('page'), shape: 'highlight', ...(heading ? { heading } : {}), shows: { from: today, to: addDays(today, 6) }, times: box, asks: BOX_QUESTION })
      if (speaks.size) {
        const whole = keepUnread(compareTimes(minyanim, { ...usualRead, complete: true }, { season, zmanim: info.zmanim, parts: speaks }), inWords)
        // Its Yom Tov times go with whatever it speaks for: no other part
        // holds them (West Hempstead's "Shabbat & Holidays", Dec 20).
        // A minyan the listing has that one reading of this page still
        // gave isn't gone: it is in doubt, and the note says so (once,
        // below). Mekor Habracha's two summer lines, on its page all
        // along, were given by one reading and left out by the others,
        // and were filed as no longer there (Dec 28).
        const onceUsual = seenOnce.filter((t) => !t.date && asTime(t))
        const withOnce = onceUsual.length ? compareTimes(minyanim, { ...usualRead, complete: true, times: [...undated, ...onceUsual] }, { season, zmanim: info.zmanim, parts: speaks }) : null
        const stillGone = withOnce && new Set(withOnce.rows.filter((x) => x.status === 'gone').map((x) => `${x.day} ${x.rowId}`))
        const rows = stillGone ? whole.rows.map((x) => (x.status === 'gone' && !stillGone.has(`${x.day} ${x.rowId}`) ? { ...x, status: 'kept' as const } : x)) : whole.rows
        spoken = { ...whole, rows: rows.filter((x) => speaks.has(usualBoxOf(x.day, x)) || x.day === 'yom_tov') }
      }
    }
  }

  const changes: string[] = []
  // Usual times only: a date, this page's or a week's, is never held up
  // against them (Nov 19).
  if (spoken && changesAnything(spoken)) {
    const posted = applyUpdate(minyanim, spoken)
    minyanim = posted.minyanim
    changes.push(...posted.changes)
  }

  // This week and next, by the rule, with the shul's other sources.
  const weekLines: Record<string, string[]> = {}
  const decided: Finding[] = []
  const gives = newsletterGives(schedules, today)
  for (const week of weeks) {
    const sources = [...reads, ...boxReads, ...otherReads.filter((r) => r.source.id !== url), ...newsletterReads([...schedules, ...waiting], week)]
    const ctx = { week, today, usual, held: heldWeeks([...schedules, ...waiting], week), zmanim: info.zmanim, newsletterGives: gives }
    const findings = weekFrom(sources, ctx)
    const mine = findings.filter((f) => f.do === 'nothing' || f.from.source.id === url)
    decided.push(...mine.filter((f) => f.do === 'nothing' && reads.some((r) => r.times.some((t) => t.date >= week.from && t.date <= week.to))))
    const put = withFindings(schedules, mine, ctx, { now, newId })
    schedules = put.schedules
    Object.assign(weekLines, put.lines)
    for (const lines of Object.values(put.lines)) changes.push(...lines)
  }

  const dated = reads.flatMap((r) => r.times.filter((t) => t.date >= span.from && t.date <= span.to))
  const row = (t: (typeof dated)[number]): UpdateRow => ({ id: '', day: t.date, tefillah: t.tefillah, time: t.time, ...(t.notes ? { notes: t.notes } : {}), status: 'new' })
  const read = [...timesReadLines(usualUpdate?.rows ?? []), ...timesReadLines(dated.map(row))]
  const parts = [...partsGiven(usualUpdate ? [usualUpdate] : []), ...(dated.length ? [{ part: 'week' as const, size: dated.length }] : [])]
  // A page that speaks for the usual times and leaves the shul with a
  // weekday Mincha and none on Friday: said, never filled in (Dec 20).
  const noFriday = spoken && fridayMinchaMissing(minyanim) ? 'Friday Mincha not found.' : ''
  // A Shabbos Shacharis at the weekdays' time beside another that day:
  // read as the page has it, and said to the admin (Penn Wynne, Dec 22).
  const looksOff = weekdayTimeOnShabbosNote(dated)
  // A minyan one pass read and the others didn't, at a day and time
  // nothing here was read at: for a person to check against the page.
  const onceLines = timesReadLines(seenOnce.filter((t) => !t.date || (t.date >= span.from && t.date <= span.to)).flatMap((t) => (t.date ? [t.date] : t.days).map((day): UpdateRow => ({ id: '', day, tefillah: t.tefillah, time: t.time, ...(t.notes ? { notes: t.notes } : {}), status: 'new' })))).filter((l) => !read.includes(l))
  const once = onceLines.length ? `Seen on one reading only: ${[...new Set(onceLines)].slice(0, 6).join('; ')}.` : ''
  // A line of the page's own text that gives a prayer a clock time no
  // read of it gave, by code alone (unreadLines): for a person to check.
  // Not a PDF or a picture, which have no lines to go by, and not a page
  // nothing was read from at all, which the watch already says.
  const notRead = source.text && timesRead.length ? unreadLines(source.text, timesRead, today, 4) : []
  const unread = notRead.length ? `On the page, not read: ${notRead.map((l) => `“${l}”`).join('; ')}.` : ''
  const note = [waitingNote(decided), ...leftTo, ...elsewhere.map((l) => `${l}.`), noFriday, looksOff, once, unread].filter(Boolean).join(' ') || undefined
  const proposal = changes.length ? { submission: editSubmission(category, listing, { [key]: minyanim, [sk]: schedules }), lines: changes, keys: [key, sk], weekLines } : null
  // Kept only when it says something of a date: a calendar's empty week
  // does, a page of usual times doesn't.
  const shulReads = reads.filter((r) => r.times.length || r.cancelled?.length || r.source.kind === 'calendar')
  return { read, proposal, ...(note ? { note } : {}), parts, shulReads }
}
