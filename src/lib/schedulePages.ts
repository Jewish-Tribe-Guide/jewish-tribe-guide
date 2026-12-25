import { htmlToText, siteOf } from './menuReader'
import { partsFromRead, speaksFor, type PageParts, type TimesPart } from './timesParts'

// ── Finding a shul's schedule pages from its website (step 4, Dec 18) ──────
// Today an admin points each shul's watch at a page. This finds the pages
// from the shul's own website, as menuLinks finds a restaurant's menu: its
// home page's links, ranked by what they say. A shul's home page is often
// the schedule itself (Kesher Israel, Kol Tzedek, Lower Merion), so it is
// always the first candidate; reading tells which page gives the times.

/** What a link to a shul's times says, strongest first. */
const SAYS: [RegExp, number][] = [
  // The times themselves.
  [/\b(minyan(im|s)?|davening|daven|tefill(ot|os|ah|oth)|prayer (times|schedule|services)|service (times|schedule)|davening times|minyan times)\b/, 5],
  // This week's bulletin gives this week's times whole, ahead of a
  // calendar: Shaare Tefilla's are only there (Dec 20).
  [/\bthis week[’']?s?\b.*\b(bulletin|newsletter|schedule)\b/, 4.5],
  [/\b(services|worship|schedule|times)\b/, 4],
  // Where a week's are posted.
  // "Zmanim" is many shuls' word for their own times (B'nai Jacob's
  // "current-zmanim.pdf", Dec 22), and others' for the day's halachic
  // times, which the reader gives nothing for: worth a look, below a schedule.
  [/\b(calendar|shabbat|shabbos|this week|weekly|zmanim|zemanim|luach)\b/, 3],
  [/\b(newsletter|bulletin|e-?news|announcements)\b/, 2],
]

/** Pages that are never the times, whatever else they say: "Donate to
 *  our services", a holiday's tickets, a member's login. */
const NEVER = /\b(donat\w*|give|giving|login|log in|sign in|member(ship)?|join us|dues|pay\w*|shop|store|cart|tickets?|jobs?|careers?|contact|staff|clergy|board|history|rental|venue|wedding|b[’']?nai mitzv\w*|bar mitzv\w*|bat mitzv\w*|school|preschool|camp|yahrzeit|memorial|sponsor\w*|privacy|terms)\b/

/** One occasion's page, not the schedule: an event, or a holiday's own
 *  timetable (Rodeph Shalom's calendar lists a page per morning minyan;
 *  Chabad's home page links its Sukkos schedule). Kept, well below. */
const ONE_OCCASION = /\b(events?|\d{4} \d{2} \d{2}|high holi\w*|holidays?|rosh hashan\w*|yom kippur|sukk(ot|os)|simchat torah|chanukah|hanukkah|purim|pesach|passover|shavu(ot|os)|tisha b\W?av|selich(ot|os))\b/

/** Where a shul's site keeps its files: ShulCloud's PDFs (a week's
 *  bulletin) are on its own host, not the shul's (Shaare Tefilla, Dec 20). */
const FILE_HOST = /(^|\.)shulcloud\.com$/

/** A calendar's other months, weeks and days are the calendar itself: its
 *  address with a date in the query (ShulCloud's
 *  "calendar?date_start_date=2027-01-01"), or a day, month or year asked
 *  for by name (Ohel Leah's "make-an-appointment/?daynum=19&month=dec&yr=2026",
 *  Dec 20, three pages of the six read). */
function withoutDate(url: URL): URL {
  const dateKey = [...url.searchParams.keys()].some((k) => /^(day\w*|month|mon|yr|year|date\w*|week\w*)$/i.test(k))
  if (dateKey || /\d{4}-\d{2}-\d{2}/.test(decodeURIComponent(url.search))) url.search = ''
  return url
}

/** Each holiday's days in the Jewish calendar (month as Intl's Hebrew
 *  calendar names it), for a page named for it. */
const HOLIDAYS: [RegExp, [string, number, number][]][] = [
  [/\b(high holi\w*|selich(ot|os))\b|\bhhd\d*\b/, [['Elul', 20, 29], ['Tishri', 1, 23]]],
  [/\brosh hashan\w*\b/, [['Tishri', 1, 2]]],
  [/\byom kippur\b/, [['Tishri', 10, 10]]],
  [/\b(sukk(ot|os)|simchat torah|shemini atzeret)\b/, [['Tishri', 15, 23]]],
  [/\b(chanukah|hanukkah)\b/, [['Kislev', 25, 30], ['Tevet', 1, 3]]],
  [/\bpurim\b/, [['Adar', 14, 15], ['Adar II', 14, 15]]],
  [/\b(pesach|passover)\b/, [['Nisan', 15, 22]]],
  [/\bshavu(ot|os)\b/, [['Sivan', 6, 7]]],
  [/\btisha b\W?av\b/, [['Av', 9, 10]]],
]
/** How far ahead of a holiday its page is the schedule. */
const HOLIDAY_AHEAD_DAYS = 30

/** Whether a page named for a holiday is in season: 'in' from a month
 *  before the holiday to its last day, 'out' the rest of the year, null
 *  for a page named for none. */
export function holidaySeason(words: string, today: string): 'in' | 'out' | null {
  const named = HOLIDAYS.filter(([re]) => re.test(words))
  if (!named.length) return null
  const hebrew = new Intl.DateTimeFormat('en-u-ca-hebrew', { month: 'long', day: 'numeric', timeZone: 'UTC' })
  const start = Date.parse(`${today}T12:00:00Z`)
  for (let i = 0; i <= HOLIDAY_AHEAD_DAYS; i++) {
    const parts = hebrew.formatToParts(new Date(start + i * 86_400_000))
    const month = parts.find((p) => p.type === 'month')?.value
    const day = Number(parts.find((p) => p.type === 'day')?.value)
    if (named.some(([, days]) => days.some(([m, from, to]) => m === month && day >= from && day <= to))) return 'in'
  }
  return 'out'
}

/** A page for a Jewish year that is over: "selichot-5786", "hhd5786",
 *  "high-holidays-5785" read in 5787 (the Philly dry run, Dec 20, kept
 *  all three as schedules, and BZBI's 5786 High Holy Days page in place
 *  of its services page). This year's and next year's stay. */
export function pastJewishYear(words: string, today: string): boolean {
  const years = words.match(/(?<!\d)5[78]\d\d(?!\d)/g)?.map(Number)
  if (!years?.length) return false
  const part = new Intl.DateTimeFormat('en-u-ca-hebrew', { year: 'numeric', timeZone: 'UTC' })
    .formatToParts(new Date(`${today}T12:00:00Z`))
    .find((p) => p.type === 'year')
  const now = Number(part?.value)
  return Number.isFinite(now) && Math.max(...years) < now
}

export type ScheduleLink = { url: string; text: string; score: number }

/** What a kind of place's links say when they lead to what its watch
 *  reads: a shul's to its times, a mikvah's to its hours. The finder is
 *  the same for both (Dec 20, the user: one finder, its words swapped). */
export type LinkWords = { says: readonly (readonly [RegExp, number])[]; never: RegExp; oneOccasion: RegExp }

export const SHUL_LINK_WORDS: LinkWords = { says: SAYS, never: NEVER, oneOccasion: ONE_OCCASION }

/** A mikvah's: its page of hours, then the pages it gives one kind of
 *  hours on (women's, men's, keilim), then booking, then where hours
 *  sometimes are. Contact pages count here: a small mikvah's hours are
 *  often only there (hoursPages.ts's HOURS_WORDS, which this replaces). */
export const MIKVAH_LINK_WORDS: LinkWords = {
  says: [
    [/\b(hours|schedule|times|open)\b/, 5],
    [/\b(women|womens|women[’']s|ladies|men|mens|men[’']s)\b/, 4],
    [/\b(keilim|kelim|kailim|dishes|utensils|vessels)\b/, 3.5],
    [/\b(appointments?|book|booking|reservations?)\b/, 3],
    [/\b(mikvah|mikveh|mikva|mikvaot)\b/, 2],
    [/\b(faqs?|contact|contact us|visit|visiting|what to expect|info|information)\b/, 1],
  ],
  // A mikvah's site is often its shul's (New Rochelle, Scarsdale): the
  // shul's davening times aren't the mikvah's hours.
  // A bride's appointments are her own, by day, not the mikvah's hours
  // (Ohel Leah's "Mikvah for Brides", Dec 21).
  // A Chabad house's other "times" (Dec 22): the zmanim, candle lighting
  // and "The Rebbe: Life & Times" were read ahead of the mikvah's pages on
  // Chabad Natick's and Tucson's sites.
  never: /\b(zmanim|halachic|candle\w*|lighting|therebbe|rebbe|life\W+(?:and\W+)?times|brides?|bridal|kallah|kallot|minyan\w*|davening|daven|services|shabbat|shabbos|donat\w*|give|giving|login|log in|sign in|dues|pay\w*|shop|store|cart|jobs?|careers?|blog|news|gallery|photos|sponsor\w*|dedicat\w*|privacy|terms)\b/,
  oneOccasion: /\b(events?|\d{4} \d{2} \d{2})\b/,
}

/** A site's page of events (Dec 25): the finder a shul's times and a
 *  mikvah's hours are found with, its words swapped. Until then an events
 *  source was the one address an admin gave, and most sites keep their
 *  events on a page nobody would guess (the Five Towns rehearsal: five
 *  sites, every one's events on its home page or a link from it). A page
 *  of past events, of davening times or of rentals is never it. */
export const EVENT_LINK_WORDS: LinkWords = {
  says: [
    [/\b(upcoming events?|events? calendar|calendar of events|events?)\b/, 5],
    [/\b(calendar|programs?|programming|happenings|upcoming|what[’']?s (on|happening))\b/, 4],
    [/\b(classes|learning|adult education|lectures?|community|youth|sisterhood|newsletter|bulletin|announcements)\b/, 1.5],
  ],
  never: /\b(past|archive\w*|donat\w*|give|giving|login|log in|sign in|dues|pay\w*|shop|store|cart|jobs?|careers?|contact|staff|clergy|board|history|rentals?|venue|weddings?|photos?|gallery|privacy|terms|minyan\w*|davening|daven|zmanim|sponsor\w*)\b/,
  // Nothing is one occasion's page here: an event's own page is an event.
  oneOccasion: /(?!)/,
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

/** A page for months that are over: its words name months and a year,
 *  and the last of them ended before this month. Young Israel of
 *  Hillcrest's home page links "calSeptemberOctober2026.pdf"; read in
 *  December it gave 0 to 30 lines, a guess each time at what the usual
 *  times were (Dec 19). Months with no year say nothing: a "December
 *  schedule" may be every December's. */
export function pastMonths(words: string, today: string): boolean {
  // Whole names can be glued together ("calSeptemberOctober2026"); short
  // ones ("Dec 6, 2025") and May only as words of their own.
  const named = [...words.matchAll(/(january|february|march|april|june|july|august|september|october|november|december)|\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)\b/g)].map((m) => ({
    month: m[1] ? MONTHS.indexOf(m[1]) : MONTHS.findIndex((n) => n.startsWith(m[2])),
    end: m.index + m[0].length,
  }))
  // A year can be glued to a month ("October2026"), not to other digits.
  const year = words.match(/(?<!\d)20\d\d(?!\d)/g)?.map(Number)
  if (!named.length || !year?.length) return false
  const last = named.at(-1)!.month
  // A year written right after the last month is its own ("Dec 6, 2025"
  // too); else the latest year the words name.
  const after = words.slice(named.at(-1)!.end).match(/^\W*(?:\d{1,2}\W+)?(20\d\d)(?!\d)/)
  const y = after ? Number(after[1]) : Math.max(...year)
  const [ty, tm] = today.split('-').map(Number)
  return y * 12 + last < ty * 12 + (tm - 1)
}

/** How old a file's own date may be before the file is that day's and no
 *  longer the shul's schedule. */
const FILE_DATE_DAYS = 60

/** A file whose name carries a day long past, as shuls name a week's
 *  bulletin: "Bulletin-8-12-22.pdf", "bulletin_2022-08-12.pdf". Only a
 *  whole date in a file's name, month first as American shuls write it. */
export function datedLongAgo(pathname: string, today: string): boolean {
  const file = decodeURIComponent(pathname.split('/').pop() ?? '')
  if (!/\.(?:pdf|docx?|jpe?g|png)$/i.test(file)) return false
  const iso = /(?<!\d)(20\d\d)[-_.](\d{1,2})[-_.](\d{1,2})(?!\d)/.exec(file)
  const us = /(?<!\d)(\d{1,2})[-_.](\d{1,2})[-_.]((?:20)?\d\d)(?!\d)/.exec(file)
  const [y, m, d] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : us ? [Number(us[3]) % 100 + 2000, Number(us[1]), Number(us[2])] : [0, 0, 0]
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false
  const on = Date.UTC(y, m - 1, d)
  return on + FILE_DATE_DAYS * 86_400_000 < Date.parse(`${today}T00:00:00Z`)
}

/** The words in a URL's path and query, as a link's text would say them. */
function pathWords(url: URL): string {
  return decodeURIComponent(url.pathname + url.search)
    .toLowerCase()
    .replace(/[-_/.=&?+]+/g, ' ')
}

function scoreOf(text: string, words: LinkWords): number {
  if (words.never.test(text)) return 0
  for (const [says, score] of words.says) if (says.test(text)) return score
  return 0
}

/** Links on a shul's page that may lead to its times, best first, each
 *  once at its best: by its text, else by its address (a little less). On
 *  the shul's own site only; never the page itself. */
export function scheduleLinks(html: string, base: string, today = new Date().toISOString().slice(0, 10), words: LinkWords = SHUL_LINK_WORDS): ScheduleLink[] {
  const page = new URL(base)
  page.hash = ''
  const own = siteOf(page.hostname)
  const found = new Map<string, ScheduleLink>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = htmlToText(m[2]).trim()
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue
    // Half a script, not an address (Society Hill's "' + esc(link) + '").
    if (/['"<>{}]|\s\+\s/.test(href)) continue
    let url: URL
    try {
      url = new URL(href, page)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol)) continue
    if (siteOf(url.hostname) !== own && !(FILE_HOST.test(url.hostname) && /\.pdf$/i.test(url.pathname))) continue
    url.hash = ''
    withoutDate(url)
    if (samePage(url.toString(), page.toString())) continue
    // As the link says it, for a found page's name; matched in lower case.
    // A link that is a picture says what its picture is called: B'nai
    // Jacob's schedule is a button, <img alt="schedule">, to its PDF
    // (Dec 22). With no words of its own the link was passed over.
    const pictured = [...m[3].matchAll(/<img\b[^>]*\balt\s*=\s*(["'])(.*?)\1/gi)].map((a) => a[2]).join(' ')
    const said = (htmlToText(m[3]).replace(/\s+/g, ' ').trim() || htmlToText(pictured).replace(/\s+/g, ' ').trim())
    const text = said.toLowerCase()
    const byText = scoreOf(text, words)
    let score = byText || scoreOf(pathWords(url), words) * 0.9
    if (score === 0) continue
    // A holiday's own page is the schedule in the month before it and
    // while it lasts, and not at all the rest of the year (Dec 21, the
    // user: "when we do we'd want the holiday schedule to show").
    const season = holidaySeason(`${text} ${pathWords(url)}`, today)
    if (season === 'out') continue
    if (season === null && words.oneOccasion.test(`${text} ${pathWords(url)}`)) score *= 0.3
    if (pastMonths(`${text} ${pathWords(url)}`, today)) continue
    // A file named for a day long past ("KI-Weekly-Bulletin-8-12-22.pdf")
    // is that day's, and a link that says it is the latest one comes
    // first. Kenesseth Israel's bulletin page links this week's as "Open
    // PDF", at an address with no ".pdf" on it, and it was passed over
    // for two files from 2022 that no longer opened (Dec 23, the fourth
    // set-aside batch: one of two shuls whose times were there and not
    // reached).
    if (datedLongAgo(url.pathname, today)) continue
    if (/\b(?:latest|current|this week['’]?s?)\b/.test(`${text} ${pathWords(url)}`)) score += 1.5
    if (pastJewishYear(`${text} ${pathWords(url)}`, today)) continue
    const key = pageKey(url.toString())
    const before = found.get(key)
    if (!before || before.score < score) found.set(key, { url: url.toString(), text: said, score })
  }
  return [...found.values()].sort((a, b) => b.score - a.score)
}

/** One page however it's written: http or https, www or not, a trailing
 *  slash or not. */
export function pageKey(raw: string): string {
  const url = new URL(raw)
  const path = url.pathname.replace(/\/+$/, '').toLowerCase()
  return `${url.hostname.replace(/^www\./, '').toLowerCase()}${path}${url.search}`
}

export const samePage = (a: string, b: string) => pageKey(a) === pageKey(b)

// ── Which of the pages found gives the times (Dec 18) ───────────────────────
// Every page found is read; the live watch's own rule then says which
// page speaks for each usual part (speaksFor: a page other than the home
// page, then the one giving the most), and dated times are kept from
// every page, for their dates. So a shul's times come from its website
// alone, with no page picked by a person.

/** A page found and what reading it gave, as lines
 *  ("Shacharis Mon–Fri 6:45 AM", "Mincha Fri Dec 18 4:20 PM"). */
export type PageRead = { url: string; lines: readonly string[] }

/** A line kept, and the page it came from. */
export type ChosenLine = { line: string; from: string; part: TimesPart }

/** A read line without the note timesReadLines adds after its time:
 *  "Maariv Sat Dec 19 5:33 PM (Social Hall)" is "Maariv Sat Dec 19 5:33 PM". */
const withoutNote = (line: string) => line.match(/^(.*?(?:AM|PM)(?: · (?:Summer|Winter))?) \(.*\)$/)?.[1] ?? line

/** The times a shul's pages give together: each usual part from the page
 *  that speaks for it, dated lines from every page, each as often as one page gives it. */
export function chooseTimes(pages: readonly PageRead[]): { speaks: Partial<Record<'weekday' | 'shabbos', string>>; lines: ChosenLine[] } {
  const all: PageParts[] = pages.map((p) => ({ url: p.url, parts: partsFromRead(p.lines) }))
  const speaks: Partial<Record<'weekday' | 'shabbos', string>> = {}
  for (const part of ['weekday', 'shabbos'] as const) {
    for (const p of all) {
      const given = p.parts.find((g) => g.part === part)
      if (given && !speaksFor(p.url, given, all)) {
        speaks[part] = p.url
        break
      }
    }
  }
  // Each line as many times as the page that gives it most: two pages
  // with one time are one minyan, a page that lists it twice has two
  // (Shomrai Emunah's two Mincha & Maariv at 4:30, Dec 18).
  // Counted by the line without its note (Dec 19): two pages word one
  // minyan's room differently, and it is still one minyan.
  const lines: ChosenLine[] = []
  const kept = new Map<string, number>()
  let onPage = new Map<string, number>()
  const keep = (line: string, from: string, part: TimesPart) => {
    const time = withoutNote(line)
    const n = (onPage.get(time) ?? 0) + 1
    onPage.set(time, n)
    if ((kept.get(time) ?? 0) >= n) return
    kept.set(time, n)
    lines.push({ line, from, part })
  }
  for (const p of pages) {
    onPage = new Map()
    for (const line of p.lines) {
      const parts = partsFromRead([line]).map((g) => g.part)
      if (parts.includes('week')) keep(line, p.url, 'week')
      else {
        const part = parts.find((x) => x !== 'week' && speaks[x] === p.url)
        if (part) keep(line, p.url, part)
      }
    }
  }
  return { speaks, lines }
}
